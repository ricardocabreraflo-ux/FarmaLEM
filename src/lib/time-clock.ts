import "server-only";
import { headers } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase-server";
import { upsertAttendance, listAttendanceForRange } from "@/lib/attendance";
import { mexicoCityToday, mondayOf, addDays } from "@/lib/dates";
import { getProfileById } from "@/lib/profiles";
import type { Profile } from "@/lib/profiles";
import { sendPunchWhatsAppNotification } from "@/lib/whatsapp";
import { sendPushToAdmins, sendPushToEmployee } from "@/lib/push";
import { buildEntradaDailyBrief, buildEntradaPromoPushes, buildSalidaStockoutSummary } from "@/lib/employee-notifications";
import { resolveLocation, clientIpFromHeaders, type ClientLocation } from "@/lib/geo";

export { mexicoCityToday };

export type ClockEventType = "Entrada" | "Salida";

export interface TimeClockEvent {
  id: string;
  employee_id: string;
  event_type: ClockEventType;
  occurred_at: string;
  is_late: boolean | null;
  late_minutes: number | null;
  is_early_exit: boolean | null;
  early_exit_minutes: number | null;
  latitude?: number | null;
  longitude?: number | null;
  location_accuracy_m?: number | null;
  location_source?: "gps" | "ip" | null;
  ip_address?: string | null;
  ip_city?: string | null;
  ip_region?: string | null;
}

/**
 * Tolerancia de 10 minutos: llegan a revisar valores y dejar su punto de
 * venta listo antes de abrir. Turnos sin horario definido (p. ej.
 * Administración) no tienen a qué compararse. Entre semana cada turno tiene
 * su propia hora; sábado y domingo solo hay un turno cubriendo todo el día,
 * así que llegan a la misma hora sin importar si ese fin de semana les tocó
 * el grupo matutino o vespertino (ver WEEKEND_ENTRADA_CUTOFF).
 */
const SHIFT_CUTOFF: Record<string, { hour: number; minute: number }> = {
  Matutino: { hour: 8, minute: 0 },
  Vespertino: { hour: 15, minute: 0 },
};

/** Sábado y domingo: un solo turno cubre todo el día, entra a las 8:30am. */
const WEEKEND_ENTRADA_CUTOFF = { hour: 8, minute: 30 };

/** Hora de cierre de sábado y domingo (para avisar si marcan Salida antes de tiempo). getDay(): 0 domingo, 6 sábado. */
const WEEKEND_SALIDA_TARGET: Record<number, { hour: number; minute: number }> = {
  6: { hour: 21, minute: 30 }, // sábado 9:30pm
  0: { hour: 21, minute: 0 }, // domingo 9:00pm
};

/** Hora en que termina la jornada entre semana de cada turno — para avisar del pago antes de que termine. */
const SHIFT_END: Record<string, { hour: number; minute: number }> = {
  Matutino: { hour: 15, minute: 0 },
  Vespertino: { hour: 22, minute: 0 },
};

/** Colchón de 10 min después de la hora de apertura (minutos 1-10 no cuentan); el retardo arranca en el minuto 11. */
const LATE_GRACE_MINUTES = 10;

/** Jornada entre semana, igual en los dos turnos (Matutino 8am-3pm, Vespertino 3pm-10pm) — para sacar pesos por minuto de retardo. */
const SHIFT_MINUTES = 7 * 60;

function mexicoCityTimeOfDay(iso: string): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(
    new Date(iso)
  );
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return { hour, minute };
}

/** 0 domingo ... 6 sábado, según el día en Ciudad de México. */
function mexicoCityWeekday(iso: string): number {
  return new Date(`${dateInMexico(iso)}T12:00:00`).getDay();
}

/** null si ese turno no tiene horario definido (no aplica tolerancia). Sábado/domingo siempre usan la hora de fin de semana, sin importar el turno. */
function computeLateness(shift: string, occurredAt: string): { isLate: boolean; lateMinutes: number } | null {
  if (shift !== "Matutino" && shift !== "Vespertino") return null;
  const weekday = mexicoCityWeekday(occurredAt);
  const cutoff = weekday === 0 || weekday === 6 ? WEEKEND_ENTRADA_CUTOFF : SHIFT_CUTOFF[shift];
  const { hour, minute } = mexicoCityTimeOfDay(occurredAt);
  const diff = hour * 60 + minute - (cutoff.hour * 60 + cutoff.minute);
  return { isLate: diff > LATE_GRACE_MINUTES, lateMinutes: Math.max(diff, 0) };
}

/** null entre semana (no hay una sola hora de salida fija que comparar). Sábado/domingo: si marcan Salida antes del cierre, avisa cuánto antes. */
function computeSalidaEarly(occurredAt: string): { isEarly: boolean; minutesEarly: number } | null {
  const weekday = mexicoCityWeekday(occurredAt);
  const target = WEEKEND_SALIDA_TARGET[weekday];
  if (!target) return null;
  const { hour, minute } = mexicoCityTimeOfDay(occurredAt);
  const diff = target.hour * 60 + target.minute - (hour * 60 + minute);
  return { isEarly: diff > 0, minutesEarly: Math.max(diff, 0) };
}

/** Cuántas Entradas con retardo lleva ese empleado esta semana (lunes a domingo) — incluye la de hoy si ya se guardó. */
export async function countLateEntriesThisWeek(employeeId: string): Promise<number> {
  const monday = mondayOf(mexicoCityToday());
  const sunday = addDays(monday, 6);
  const { start } = dayRange(monday);
  const { end } = dayRange(sunday);
  const { count, error } = await supabaseAdmin()
    .from("time_clock_events")
    .select("id", { count: "exact", head: true })
    .eq("employee_id", employeeId)
    .eq("event_type", "Entrada")
    .eq("is_late", true)
    .gte("occurred_at", start)
    .lte("occurred_at", end);
  if (error) throw new Error(`No se pudo contar los retardos: ${error.message}`);
  return count ?? 0;
}

export interface LatenessWeekDetail {
  workDate: string;
  lateMinutes: number;
  chargeable: boolean;
  charge: number;
}

export interface WeeklyLatenessCharge {
  lateCount: number;
  chargeableCount: number;
  totalCharge: number;
  details: LatenessWeekDetail[];
}

/**
 * Retardos (Entradas con is_late) de un empleado en la semana Lunes-Domingo
 * que empieza en esa fecha. Los primeros 2 retardos de la semana quedan solo
 * como aviso (igual que antes); a partir del 3° sí se cobra: minutos tarde ×
 * (sueldo del día de esa fecha ÷ minutos de la jornada, 7h). Usa el sueldo
 * que quedó guardado en asistencia ese día, no el sueldo actual, para que un
 * aumento de sueldo no cambie lo que ya se cobró en semanas pasadas.
 */
export async function weeklyLatenessCharge(employeeId: string, monday: string): Promise<WeeklyLatenessCharge> {
  const sunday = addDays(monday, 6);
  const [{ data: lateEvents, error }, attendanceRows] = await Promise.all([
    supabaseAdmin()
      .from("time_clock_events")
      .select("occurred_at, late_minutes")
      .eq("employee_id", employeeId)
      .eq("event_type", "Entrada")
      .eq("is_late", true)
      .gte("occurred_at", dayRange(monday).start)
      .lte("occurred_at", dayRange(sunday).end)
      .order("occurred_at", { ascending: true }),
    listAttendanceForRange(monday, sunday),
  ]);
  if (error) throw new Error(`No se pudieron leer los retardos: ${error.message}`);

  const rateByDate = new Map(attendanceRows.filter((a) => a.employee_id === employeeId).map((a) => [a.work_date, a.rate]));

  const details: LatenessWeekDetail[] = (lateEvents as { occurred_at: string; late_minutes: number | null }[]).map((e, idx) => {
    const workDate = dateInMexico(e.occurred_at);
    const lateMinutes = e.late_minutes ?? 0;
    const chargeable = idx >= 2;
    const rate = rateByDate.get(workDate) ?? 0;
    const charge = chargeable ? Math.round(lateMinutes * (rate / SHIFT_MINUTES) * 100) / 100 : 0;
    return { workDate, lateMinutes, chargeable, charge };
  });

  return {
    lateCount: details.length,
    chargeableCount: details.filter((d) => d.chargeable).length,
    totalCharge: Math.round(details.reduce((sum, d) => sum + d.charge, 0) * 100) / 100,
    details,
  };
}

/**
 * Si esa fecha es el último día que le toca trabajar al empleado esta semana
 * (Lunes-Domingo) — para anunciar el cobro de retardos justo antes de que
 * marque su Salida. Entre semana el turno fijo siempre es Lunes-Viernes;
 * quién dobla el fin de semana se alterna y lo dice el calendario de turnos
 * (shift_schedule). Si esa semana no tiene calendario capturado (no se ha
 * generado todavía), se asume que su último día es el viernes.
 */
export async function isLastWorkdayOfWeek(employeeId: string, date: string): Promise<boolean> {
  const monday = mondayOf(date);
  const sunday = addDays(monday, 6);
  const { data, error } = await supabaseAdmin()
    .from("shift_schedule")
    .select("work_date")
    .eq("employee_id", employeeId)
    .gte("work_date", monday)
    .lte("work_date", sunday)
    .order("work_date", { ascending: false })
    .limit(1);
  if (error) throw new Error(`No se pudo leer el calendario de turnos: ${error.message}`);
  const lastScheduled = (data as { work_date: string }[] | null)?.[0]?.work_date;
  if (lastScheduled) return lastScheduled === date;
  return new Date(`${date}T12:00:00`).getDay() === 5; // viernes, de reserva si no hay calendario esa semana
}

/** Lunes de la primera semana en que se empezó a calcular el descuento por retardos — no tiene caso arrastrar semanas de antes, nunca se cobraron. */
const LATENESS_TRACKING_START = "2026-12-14";

/** Qué semanas (de las que se le pasan) ya se marcaron como "ya se descontó" para ese empleado. */
async function listDiscountedWeeks(employeeId: string, weekStarts: string[]): Promise<Set<string>> {
  if (weekStarts.length === 0) return new Set();
  const { data, error } = await supabaseAdmin().from("lateness_discounts").select("week_start").eq("employee_id", employeeId).in("week_start", weekStarts);
  if (error) throw new Error(`No se pudieron leer los retardos descontados: ${error.message}`);
  return new Set((data as { week_start: string }[]).map((r) => r.week_start));
}

/**
 * Marca (o quita) que ya se le descontó a ese empleado el retardo de esa
 * semana. Si una semana se queda sin marcar, su monto se sigue arrastrando
 * (sumando) a las semanas siguientes hasta que se marque — para cuando una
 * semana se pagó completa por error y no se quiere perder ese descuento.
 */
export async function setLatenessDiscounted(employeeId: string, weekStart: string, discounted: boolean, actorId: string): Promise<void> {
  if (discounted) {
    const { error } = await supabaseAdmin()
      .from("lateness_discounts")
      .upsert({ employee_id: employeeId, week_start: weekStart, discounted: true, discounted_by: actorId, discounted_at: new Date().toISOString() }, { onConflict: "employee_id,week_start" });
    if (error) throw new Error(`No se pudo marcar como descontado: ${error.message}`);
  } else {
    const { error } = await supabaseAdmin().from("lateness_discounts").delete().eq("employee_id", employeeId).eq("week_start", weekStart);
    if (error) throw new Error(`No se pudo quitar la marca de descontado: ${error.message}`);
  }
}

export interface LatenessWeekRow {
  weekStart: string;
  weekEnd: string;
  lateCount: number;
  chargeableCount: number;
  charge: number;
  discounted: boolean;
}

/**
 * Todas las semanas de un empleado desde que se empezó a calcular esto
 * (LATENESS_TRACKING_START) hasta la semana que contiene throughDate, con su
 * cargo y si ya se marcó como descontada. Úsalo para saber el saldo
 * pendiente real: la suma de las que NO están marcadas, sin importar de qué
 * semana o mes vengan — eso es lo que se sigue arrastrando.
 */
export async function latenessWeeksThrough(employeeId: string, throughDate: string): Promise<LatenessWeekRow[]> {
  const lastMonday = mondayOf(throughDate);
  const mondays: string[] = [];
  for (let m = LATENESS_TRACKING_START; m <= lastMonday; m = addDays(m, 7)) mondays.push(m);
  if (mondays.length === 0) return [];

  const [charges, discounted] = await Promise.all([Promise.all(mondays.map((m) => weeklyLatenessCharge(employeeId, m))), listDiscountedWeeks(employeeId, mondays)]);

  return mondays.map((weekStart, i) => ({
    weekStart,
    weekEnd: addDays(weekStart, 6),
    lateCount: charges[i].lateCount,
    chargeableCount: charges[i].chargeableCount,
    charge: charges[i].totalCharge,
    discounted: discounted.has(weekStart),
  }));
}

/** Minutos que faltan para que termine la jornada de ese turno ese día (negativo si ya terminó). null si ese turno/día no tiene hora de fin definida. */
function minutesUntilShiftEnd(shift: string, date: string): number | null {
  const weekday = new Date(`${date}T12:00:00`).getDay();
  const end = weekday === 0 || weekday === 6 ? WEEKEND_SALIDA_TARGET[weekday] : SHIFT_END[shift];
  if (!end) return null;
  const now = mexicoCityTimeOfDay(new Date().toISOString());
  return end.hour * 60 + end.minute - (now.hour * 60 + now.minute);
}

/** Si ya estamos dentro de las `hoursBefore` horas previas a que termine la jornada de ese turno ese día (y todavía no termina). */
export function isWithinPaydayWindow(shift: string, date: string, hoursBefore = 2): boolean {
  const mins = minutesUntilShiftEnd(shift, date);
  return mins !== null && mins > 0 && mins <= hoursBefore * 60;
}

export interface PaydayBreakdown {
  salary: number;
  latenessCharge: number;
  total: number;
}

/**
 * Desglose de pago de la semana (lunes de esa semana a la fecha): lo que
 * lleva ganado por turnos pagados, menos lo que se le va a descontar por
 * retardos — incluyendo lo que se haya arrastrado de semanas anteriores sin
 * marcar como descontado (igual que en Sueldos y salarios).
 */
export async function paydayBreakdown(employeeId: string, weekMonday: string): Promise<PaydayBreakdown> {
  const sunday = addDays(weekMonday, 6);
  const rows = await listAttendanceForRange(weekMonday, sunday);
  const salary = rows.filter((r) => r.employee_id === employeeId && (r.status === "Asistió" || r.status === "Cubrió turno")).reduce((sum, r) => sum + r.rate, 0);
  const weeks = await latenessWeeksThrough(employeeId, sunday);
  const latenessCharge = weeks.filter((w) => !w.discounted).reduce((sum, w) => sum + w.charge, 0);
  return { salary, latenessCharge, total: salary - latenessCharge };
}

function dayRange(date: string) {
  return { start: `${date}T00:00:00.000-06:00`, end: `${date}T23:59:59.999-06:00` };
}

function todayRange() {
  const today = mexicoCityToday();
  return { today, ...dayRange(today) };
}

/** Última marca de hoy de un empleado (o null si aún no marca), para avisar en pantalla antes de que vuelva a marcar. */
export async function lastEventToday(employeeId: string): Promise<TimeClockEvent | null> {
  const { start, end } = todayRange();
  const { data, error } = await supabaseAdmin()
    .from("time_clock_events")
    .select()
    .eq("employee_id", employeeId)
    .gte("occurred_at", start)
    .lte("occurred_at", end)
    .order("occurred_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el reloj checador: ${error.message}`);
  return data as TimeClockEvent | null;
}

/** El siguiente movimiento esperado: si no ha marcado hoy o su último movimiento fue Salida, toca Entrada; si no, Salida. */
export async function nextEventType(employeeId: string): Promise<ClockEventType> {
  const last = await lastEventToday(employeeId);
  return !last || last.event_type === "Salida" ? "Entrada" : "Salida";
}

/**
 * Registra el siguiente movimiento (Entrada/Salida) del empleado. Ya con la
 * Entrada deja lista la asistencia del día como "Asistió" (se ve al toque en
 * Asistencia/Sueldos); la Salida solo queda en la bitácora del reloj.
 */
export interface RegisterPunchResult {
  type: ClockEventType;
  occurredAt: string;
  isLate: boolean | null;
  lateMinutes: number | null;
  weeklyLateCount: number | null;
  isEarlyExit: boolean | null;
  earlyExitMinutes: number | null;
}

export async function registerPunch(employee: Profile, createdBy: string, gpsLocation?: ClientLocation | null): Promise<RegisterPunchResult> {
  const type = await nextEventType(employee.id);
  const occurredAt = new Date().toISOString();
  const lateness = type === "Entrada" ? computeLateness(employee.shift, occurredAt) : null;
  const earlyExit = type === "Salida" ? computeSalidaEarly(occurredAt) : null;

  const h = await headers();
  const location = await resolveLocation(gpsLocation, clientIpFromHeaders(h));

  const { error } = await supabaseAdmin().from("time_clock_events").insert({
    employee_id: employee.id,
    event_type: type,
    occurred_at: occurredAt,
    is_late: lateness?.isLate ?? null,
    late_minutes: lateness?.lateMinutes ?? null,
    is_early_exit: earlyExit?.isEarly ?? null,
    early_exit_minutes: earlyExit?.minutesEarly ?? null,
    latitude: location.latitude,
    longitude: location.longitude,
    location_accuracy_m: location.locationAccuracyM,
    location_source: location.locationSource,
    ip_address: location.ipAddress,
    ip_city: location.ipCity,
    ip_region: location.ipRegion,
  });
  if (error) throw new Error(`No se pudo registrar el movimiento: ${error.message}`);

  const weeklyLateCount = lateness?.isLate ? await countLateEntriesThisWeek(employee.id) : null;
  const { today } = todayRange();

  if (type === "Entrada") {
    await upsertAttendance({
      workDate: today,
      employeeId: employee.id,
      shift: employee.shift,
      status: "Asistió",
      rate: employee.daily_rate,
      note: "Registrado por reloj checador",
      createdBy,
    });

    const [daily, promoPushes] = await Promise.all([buildEntradaDailyBrief(employee, today), buildEntradaPromoPushes()]);
    await sendPushToEmployee(employee.id, daily);
    for (const promo of promoPushes) await sendPushToEmployee(employee.id, promo);
  } else {
    const stockoutSummary = await buildSalidaStockoutSummary(employee, today);
    if (stockoutSummary) await sendPushToAdmins(stockoutSummary);
  }

  await sendPunchWhatsAppNotification({ employeeName: employee.full_name, type, shift: employee.shift, occurredAt });

  const timeLabel = new Date(occurredAt).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" });
  const latenessNote = lateness?.isLate ? ` · retardo de ${lateness.lateMinutes} min (van ${weeklyLateCount} esta semana)` : "";
  const earlyExitNote = earlyExit?.isEarly ? ` · salida anticipada, ${earlyExit.minutesEarly} min antes de su hora` : "";
  await sendPushToAdmins({
    title: `${lateness?.isLate || earlyExit?.isEarly ? "🔴" : type === "Entrada" ? "🟢" : "🔴"} ${employee.full_name}`,
    body: `Marcó su ${type} del turno ${employee.shift} a las ${timeLabel}${latenessNote}${earlyExitNote}`,
    url: "/admin/reloj/bitacora",
  });

  if (weeklyLateCount === 3) {
    await sendPushToAdmins({
      title: `🔴 ${employee.full_name} llegó a 3 retardos esta semana`,
      body: `Turno ${employee.shift} — ya van 3 retardos esta semana, aplica la consecuencia/descuento acordado.`,
      url: "/admin/reloj/bitacora",
    });
  }

  return {
    type,
    occurredAt,
    isLate: lateness?.isLate ?? null,
    lateMinutes: lateness?.lateMinutes ?? null,
    weeklyLateCount,
    isEarlyExit: earlyExit?.isEarly ?? null,
    earlyExitMinutes: earlyExit?.minutesEarly ?? null,
  };
}

export async function listEventsForDate(date: string): Promise<TimeClockEvent[]> {
  const { start, end } = dayRange(date);
  const { data, error } = await supabaseAdmin().from("time_clock_events").select().gte("occurred_at", start).lte("occurred_at", end).order("occurred_at", { ascending: true });
  if (error) throw new Error(`No se pudo leer el reloj checador: ${error.message}`);
  return data as TimeClockEvent[];
}

/** Igual que listEventsForDate pero para un rango de días (inclusive) — para ver varios días/la semana de un jalón en la bitácora. */
export async function listEventsForDateRange(startDate: string, endDate: string): Promise<TimeClockEvent[]> {
  const start = dayRange(startDate).start;
  const end = dayRange(endDate).end;
  const { data, error } = await supabaseAdmin().from("time_clock_events").select().gte("occurred_at", start).lte("occurred_at", end).order("occurred_at", { ascending: true });
  if (error) throw new Error(`No se pudo leer el reloj checador: ${error.message}`);
  return data as TimeClockEvent[];
}

export interface EditPunchTimeResult {
  employeeId: string;
  eventType: ClockEventType;
  previousOccurredAt: string;
}

/**
 * Corrige la hora de un marcaje ya registrado (p. ej. no hubo luz y se
 * capturó horas después) y recalcula puntualidad/salida anticipada con la
 * hora corregida, igual que si hubiera marcado a esa hora desde el inicio.
 */
export async function editPunchTime(eventId: string, newOccurredAt: string): Promise<EditPunchTimeResult> {
  const { data: event, error: fetchErr } = await supabaseAdmin().from("time_clock_events").select().eq("id", eventId).single();
  if (fetchErr || !event) throw new Error("No se encontró ese marcaje.");

  const employee = await getProfileById(event.employee_id);
  if (!employee) throw new Error("No se encontró al empleado.");

  const lateness = event.event_type === "Entrada" ? computeLateness(employee.shift, newOccurredAt) : null;
  const earlyExit = event.event_type === "Salida" ? computeSalidaEarly(newOccurredAt) : null;

  const { error } = await supabaseAdmin()
    .from("time_clock_events")
    .update({
      occurred_at: newOccurredAt,
      is_late: lateness?.isLate ?? null,
      late_minutes: lateness?.lateMinutes ?? null,
      is_early_exit: earlyExit?.isEarly ?? null,
      early_exit_minutes: earlyExit?.minutesEarly ?? null,
    })
    .eq("id", eventId);
  if (error) throw new Error(`No se pudo editar el marcaje: ${error.message}`);

  return { employeeId: event.employee_id, eventType: event.event_type, previousOccurredAt: event.occurred_at };
}

export interface DeletePunchResult {
  employeeId: string;
  eventType: ClockEventType;
  occurredAt: string;
}

/** Elimina un marcaje registrado por error (p. ej. le dieron clic a la persona equivocada). */
export async function deletePunchEvent(eventId: string): Promise<DeletePunchResult> {
  const { data: event, error: fetchErr } = await supabaseAdmin().from("time_clock_events").select().eq("id", eventId).single();
  if (fetchErr || !event) throw new Error("No se encontró ese marcaje.");

  const { error } = await supabaseAdmin().from("time_clock_events").delete().eq("id", eventId);
  if (error) throw new Error(`No se pudo eliminar el marcaje: ${error.message}`);

  return { employeeId: event.employee_id, eventType: event.event_type, occurredAt: event.occurred_at };
}

export interface AddMissingPunchResult {
  isLate: boolean | null;
  lateMinutes: number | null;
  isEarlyExit: boolean | null;
  earlyExitMinutes: number | null;
}

/**
 * Captura manualmente un marcaje que no quedó registrado (p. ej. no hubo luz
 * o internet ese día) y calcula puntualidad/salida anticipada como si
 * hubiera marcado a esa hora desde el reloj checador. No manda avisos de
 * push/WhatsApp ni toca Asistencia — es solo para que la hora cuente en la
 * bitácora y en el reporte semanal.
 */
export async function addMissingPunch(employeeId: string, eventType: ClockEventType, occurredAt: string): Promise<AddMissingPunchResult> {
  const employee = await getProfileById(employeeId);
  if (!employee) throw new Error("No se encontró al empleado.");

  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date(occurredAt));
  const { start, end } = dayRange(date);
  const { count, error: countErr } = await supabaseAdmin()
    .from("time_clock_events")
    .select("id", { count: "exact", head: true })
    .eq("employee_id", employeeId)
    .eq("event_type", eventType)
    .gte("occurred_at", start)
    .lte("occurred_at", end);
  if (countErr) throw new Error(`No se pudo verificar el día: ${countErr.message}`);
  if ((count ?? 0) > 0) throw new Error(`Ya hay un marcaje de ${eventType} ese día — usa "Editar hora" en la bitácora para corregirlo.`);

  const lateness = eventType === "Entrada" ? computeLateness(employee.shift, occurredAt) : null;
  const earlyExit = eventType === "Salida" ? computeSalidaEarly(occurredAt) : null;

  const { error } = await supabaseAdmin().from("time_clock_events").insert({
    employee_id: employeeId,
    event_type: eventType,
    occurred_at: occurredAt,
    is_late: lateness?.isLate ?? null,
    late_minutes: lateness?.lateMinutes ?? null,
    is_early_exit: earlyExit?.isEarly ?? null,
    early_exit_minutes: earlyExit?.minutesEarly ?? null,
  });
  if (error) throw new Error(`No se pudo registrar el marcaje: ${error.message}`);

  return {
    isLate: lateness?.isLate ?? null,
    lateMinutes: lateness?.lateMinutes ?? null,
    isEarlyExit: earlyExit?.isEarly ?? null,
    earlyExitMinutes: earlyExit?.minutesEarly ?? null,
  };
}

/** Todos los movimientos (Entrada y Salida) de un empleado entre dos fechas (inclusive) — para que vea su propio historial en Asistencia. */
export async function listEventsForEmployeeRange(employeeId: string, startDate: string, endDate: string): Promise<TimeClockEvent[]> {
  const start = dayRange(startDate).start;
  const end = dayRange(endDate).end;
  const { data, error } = await supabaseAdmin()
    .from("time_clock_events")
    .select()
    .eq("employee_id", employeeId)
    .gte("occurred_at", start)
    .lte("occurred_at", end)
    .order("occurred_at", { ascending: false });
  if (error) throw new Error(`No se pudo leer el reloj checador: ${error.message}`);
  return data as TimeClockEvent[];
}

function dateInMexico(iso: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date(iso));
}

/** Agrupa Entrada/Salida por día (a lo más una de cada una por día, el reloj alterna) para el historial personal. */
export function pairPunchesByDay(events: TimeClockEvent[]): [string, { entrada: string | null; salida: string | null }][] {
  const byDate = new Map<string, { entrada: string | null; salida: string | null }>();
  for (const e of events) {
    const d = dateInMexico(e.occurred_at);
    const entry = byDate.get(d) ?? { entrada: null, salida: null };
    if (e.event_type === "Entrada") entry.entrada = e.occurred_at;
    else entry.salida = e.occurred_at;
    byDate.set(d, entry);
  }
  return [...byDate.entries()].sort((a, b) => b[0].localeCompare(a[0]));
}

/** Entradas (no Salidas) entre dos fechas (inclusive), para el reporte semanal de nómina. */
export async function listEntradasForRange(startDate: string, endDate: string): Promise<TimeClockEvent[]> {
  const start = dayRange(startDate).start;
  const end = dayRange(endDate).end;
  const { data, error } = await supabaseAdmin()
    .from("time_clock_events")
    .select()
    .eq("event_type", "Entrada")
    .gte("occurred_at", start)
    .lte("occurred_at", end)
    .order("occurred_at", { ascending: true });
  if (error) throw new Error(`No se pudo leer el reloj checador: ${error.message}`);
  return data as TimeClockEvent[];
}

import "server-only";
import { listProfiles, getActiveEmployeeByShift } from "@/lib/profiles";
import { mexicoCityToday, mondayOf, addDays } from "@/lib/dates";
import { listBonusTiers, computeWeekFromRecords, tierProgress } from "@/lib/bonuses";
import { sendPushToEmployee, sendPushToEmployees } from "@/lib/push";
import { sendDueOperationalTaskPushes } from "@/lib/operational-tasks";
import { lastEventToday, isLastWorkdayOfWeek, weeklyLatenessCharge, paydayBreakdown } from "@/lib/time-clock";
import { listShiftScheduleForDate } from "@/lib/shift-schedule";

/**
 * Lógica de los recordatorios programados (pg_cron → /api/cron/notificaciones,
 * ver ese route handler). Cada función es un "kind" del cron; nunca truena el
 * flujo que la llama — un error en un empleado no debe tumbar a los demás.
 */

export async function notifyToldoAbrir(): Promise<void> {
  const emp = await getActiveEmployeeByShift("Matutino");
  if (!emp) return;
  await sendPushToEmployee(emp.id, { title: "☂️ Toldo", body: "Recuerda dejar el toldo a 45°.", url: "/admin/reloj" });
}

/**
 * Corre cada 5 minutos: manda el push (con botón "Ya lo hice") a quien le
 * toque cada tarea operativa configurada en Configuración → Tareas
 * operativas (toldo, luces, o lo que administración vaya agregando), justo
 * cuando le llega su hora. No depende de una hora fija en el código ni en
 * pg_cron — ese vive en la tabla operational_task_defs.
 */
export async function notifyOperationalTasksDue(): Promise<void> {
  await sendDueOperationalTaskPushes(5);
}

function money(n: number): string {
  return `$${n.toLocaleString("es-MX", { maximumFractionDigits: 0 })}`;
}

/** Corre el domingo por la noche: a cada vendedora activa le manda cómo le fue en su semana que acaba de terminar. */
export async function notifyBonoSemanal(): Promise<void> {
  const today = mexicoCityToday();
  const monday = mondayOf(today);
  const sunday = addDays(monday, 6);
  const month = addDays(monday, 3).slice(0, 7); // mes del jueves de esa semana, igual que weeksOfMonth()

  const employees = (await listProfiles()).filter((e) => e.role === "employee" && e.active && (e.shift === "Matutino" || e.shift === "Vespertino"));
  if (employees.length === 0) return;
  const tiers = await listBonusTiers(month);

  await Promise.all(
    employees.map(async (emp) => {
      try {
        const { sales, absent } = await computeWeekFromRecords(emp.id, monday, sunday);
        if (absent) {
          await sendPushToEmployee(emp.id, {
            title: "📅 Tu semana",
            body: "Esta semana tuviste una falta, así que no aplica bono — la próxima semana puedes ir de nuevo por tu meta. ¡Ánimo!",
            url: "/admin/reloj",
          });
          return;
        }

        const { ordered, currentTier, nextTier } = tierProgress(sales, emp.shift, tiers);
        if (ordered.length === 0) return; // sin metas configuradas ese mes

        if (currentTier) {
          const next = nextTier ? ` Si subes a ${money(nextTier.goal)} tu siguiente nivel te da ${money(nextTier.bonus)}.` : "";
          await sendPushToEmployee(emp.id, {
            title: "🎉 ¡Llegaste a tu meta!",
            body: `Esta semana vendiste ${money(sales)} y alcanzaste el nivel ${currentTier.level} (${money(currentTier.bonus)} de bono, se paga a fin de mes).${next}`,
            url: "/admin/reloj",
          });
        } else {
          const missing = nextTier ? nextTier.goal - sales : 0;
          await sendPushToEmployee(emp.id, {
            title: "💪 Esta semana no llegaste a la meta",
            body: `Vendiste ${money(sales)}. Te faltaron ${money(missing)} para tu primer nivel de bono — la próxima semana lo puedes lograr. ¡Échale ganas!`,
            url: "/admin/reloj",
          });
        }
      } catch (err) {
        console.error("[cron] bono_semanal:", emp.id, err instanceof Error ? err.message : err);
      }
    })
  );
}

function fmtMoney(n: number): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

/**
 * A qué turno le toca el aviso de retardos ahora mismo, según la hora de
 * Ciudad de México — 1 hora antes de que termine su jornada (entre semana,
 * cada turno fijo; fin de semana, quien esté doblando ese día). null si no
 * es ninguna de esas 4 horas (el cron corre justo en esos momentos, con 5
 * min de margen por si tarda en dispararse).
 */
function retardosShiftForNow(): "Matutino" | "Vespertino" | "weekend" | null {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  const weekday = new Date(`${mexicoCityToday()}T12:00:00`).getDay(); // 0 domingo ... 6 sábado
  const near = (h: number, m: number) => hour === h && Math.abs(minute - m) < 5;

  if (weekday >= 1 && weekday <= 5) {
    if (near(14, 0)) return "Matutino"; // termina 3:00pm
    if (near(21, 0)) return "Vespertino"; // termina 10:00pm
  } else if (weekday === 6 && near(20, 30)) {
    return "weekend"; // sábado, termina 9:30pm
  } else if (weekday === 0 && near(20, 0)) {
    return "weekend"; // domingo, termina 9:00pm
  }
  return null;
}

/**
 * Corre 4 veces al día (ver migración de cron jobs), una por cada hora de
 * "1 hora antes de que termine la jornada" entre semana y fin de semana. A
 * quien le toque ese turno hoy, ya haya marcado su Entrada y todavía no su
 * Salida, y hoy sea su último día de trabajo de la semana (el mismo cálculo
 * que usa el popup de /admin/reloj), le manda el mismo aviso de cuánto se le
 * va a descontar por retardos — para que ya lo sepa desde antes de hacer su
 * corte, no hasta que entre a marcar su Salida.
 */
export async function notifyRetardosAntesDeSalida(): Promise<void> {
  const bucket = retardosShiftForNow();
  if (!bucket) return;
  const today = mexicoCityToday();

  const allEmployees = (await listProfiles()).filter((e) => e.role === "employee" && e.active);
  let candidates = allEmployees;
  if (bucket === "weekend") {
    const scheduled = await listShiftScheduleForDate(today);
    const empIds = new Set(scheduled.filter((s) => s.employee_id).map((s) => s.employee_id as string));
    candidates = allEmployees.filter((e) => empIds.has(e.id));
  } else {
    candidates = allEmployees.filter((e) => e.shift === bucket);
  }
  if (candidates.length === 0) return;

  await Promise.all(
    candidates.map(async (emp) => {
      try {
        const last = await lastEventToday(emp.id);
        if (!last || last.event_type !== "Entrada") return; // no marcó Entrada hoy, o ya marcó su Salida
        if (!(await isLastWorkdayOfWeek(emp.id, today))) return;

        const charge = await weeklyLatenessCharge(emp.id, mondayOf(today));
        const body =
          charge.chargeableCount > 0
            ? `Esta semana llevas ${charge.lateCount} retardos — se te va a descontar ${fmtMoney(charge.totalCharge)} por los minutos tarde desde tu 3er retardo.`
            : charge.lateCount > 0
              ? `Esta semana llevas ${charge.lateCount} retardos, pero todavía sin descuento.`
              : "No tuviste retardos esta semana — sin descuento.";
        await sendPushToEmployee(emp.id, { title: "💸 Antes de marcar tu salida", body, url: "/admin/reloj" });
      } catch (err) {
        console.error("[cron] retardos_antes_salida:", emp.id, err instanceof Error ? err.message : err);
      }
    })
  );
}

/**
 * A qué turno le toca el aviso del desglose de pago ahora mismo — 2 horas
 * antes de que termine su jornada (1 hora más temprano que el aviso de solo
 * retardos de arriba, para darles tiempo de verlo con calma). Mismo criterio
 * de márgen de 5 min.
 */
function paydayShiftForNow(): "Matutino" | "Vespertino" | "weekend" | null {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  const weekday = new Date(`${mexicoCityToday()}T12:00:00`).getDay(); // 0 domingo ... 6 sábado
  const near = (h: number, m: number) => hour === h && Math.abs(minute - m) < 5;

  if (weekday >= 1 && weekday <= 5) {
    if (near(13, 0)) return "Matutino"; // termina 3:00pm
    if (near(20, 0)) return "Vespertino"; // termina 10:00pm
  } else if (weekday === 6 && near(19, 30)) {
    return "weekend"; // sábado, termina 9:30pm
  } else if (weekday === 0 && near(19, 0)) {
    return "weekend"; // domingo, termina 9:00pm
  }
  return null;
}

/**
 * Corre 4 veces al día (ver migración de cron jobs), 2 horas antes de que
 * termine la jornada entre semana y fin de semana. A quien le toque ese
 * turno hoy, ya haya marcado su Entrada y todavía no su Salida, y hoy sea su
 * último día de trabajo de la semana (su día de pago), le manda el desglose
 * completo: sueldo semanal, descuento por retardo y total a pagar.
 */
export async function notifyPaydayBreakdown(): Promise<void> {
  const bucket = paydayShiftForNow();
  if (!bucket) return;
  const today = mexicoCityToday();

  const allEmployees = (await listProfiles()).filter((e) => e.role === "employee" && e.active);
  let candidates = allEmployees;
  if (bucket === "weekend") {
    const scheduled = await listShiftScheduleForDate(today);
    const empIds = new Set(scheduled.filter((s) => s.employee_id).map((s) => s.employee_id as string));
    candidates = allEmployees.filter((e) => empIds.has(e.id));
  } else {
    candidates = allEmployees.filter((e) => e.shift === bucket);
  }
  if (candidates.length === 0) return;

  await Promise.all(
    candidates.map(async (emp) => {
      try {
        const last = await lastEventToday(emp.id);
        if (!last || last.event_type !== "Entrada") return; // no marcó Entrada hoy, o ya marcó su Salida
        if (!(await isLastWorkdayOfWeek(emp.id, today))) return;

        const { salary, latenessCharge, total } = await paydayBreakdown(emp.id, mondayOf(today));
        const body =
          latenessCharge > 0
            ? `Sueldo semanal: ${fmtMoney(salary)}. Descuento por retardo: -${fmtMoney(latenessCharge)}. Total a pagar: ${fmtMoney(total)}.`
            : `Sueldo semanal: ${fmtMoney(salary)}. Sin descuentos. Total a pagar: ${fmtMoney(total)}.`;
        await sendPushToEmployee(emp.id, { title: "🧾 Hoy es tu día de pago", body, url: "/admin/reloj" });
      } catch (err) {
        console.error("[cron] payday_breakdown:", emp.id, err instanceof Error ? err.message : err);
      }
    })
  );
}

/** Corre el día 28 de cada mes: recuerda a todo el equipo capturar lo próximo a caducar antes de que inicie el mes. */
export async function notifyCaducidadMensual(): Promise<void> {
  const employees = (await listProfiles()).filter((e) => e.role === "employee" && e.active);
  if (employees.length === 0) return;
  await sendPushToEmployees(employees.map((e) => e.id), {
    title: "📦 Revisión de caducidad",
    body: "Revisa tus muebles y captura los productos próximos a caducar antes de que inicie el mes.",
    url: "/admin/caducidad-corta",
  });
}

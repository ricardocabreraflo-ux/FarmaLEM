import "server-only";
import { supabaseAdmin } from "@/lib/supabase-server";

/**
 * Mínimos de Ley Federal del Trabajo (México). Si la farmacia paga más de
 * esto, cámbialos aquí — en el registro de cada vacación queda guardado el
 * % de prima que se usó ese día, así que un cambio futuro no altera los
 * registros ya capturados.
 */
export const PRIMA_VACACIONAL_PCT = 25; // Art. 80 LFT
export const AGUINALDO_DAYS = 15; // Art. 87 LFT

/**
 * Días de vacaciones por año de antigüedad cumplido — tabla vigente desde
 * el 1 de enero de 2023 ("Vacaciones dignas", reforma al Art. 76 LFT):
 * año 1 = 12 días, +2 por cada año hasta el año 5 (20 días), y de ahí en
 * adelante +2 días cada 5 años cumplidos (años 6–10 = 22, 11–15 = 24, …).
 */
export function vacationDaysForYear(yearsCompleted: number): number {
  if (yearsCompleted <= 0) return 0;
  if (yearsCompleted <= 5) return 10 + yearsCompleted * 2;
  const blocksAfterFive = Math.floor((yearsCompleted - 6) / 5) + 1;
  return 20 + blocksAfterFive * 2;
}

/** Años completos de antigüedad a una fecha dada (no cuenta el año en curso hasta el aniversario). */
export function yearsCompleted(hireDate: string, asOfDate: string): number {
  const hire = new Date(`${hireDate}T00:00:00`);
  const asOf = new Date(`${asOfDate}T00:00:00`);
  let years = asOf.getFullYear() - hire.getFullYear();
  const anniversaryPassed = asOf.getMonth() > hire.getMonth() || (asOf.getMonth() === hire.getMonth() && asOf.getDate() >= hire.getDate());
  if (!anniversaryPassed) years -= 1;
  return Math.max(0, years);
}

/** Suma de los días de vacaciones que ya generó en todos sus aniversarios cumplidos (antes de restar lo que ya tomó). */
export function cumulativeVacationDaysEntitled(hireDate: string | null, asOfDate: string): number {
  if (!hireDate) return 0;
  const years = yearsCompleted(hireDate, asOfDate);
  let total = 0;
  for (let y = 1; y <= years; y++) total += vacationDaysForYear(y);
  return total;
}

function addYears(dateStr: string, n: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setFullYear(d.getFullYear() + n);
  return d.toISOString().slice(0, 10);
}

export interface VacationPay {
  base: number;
  prima: number;
  total: number;
}

/** Pago de vacaciones: días × salario diario, más la prima vacacional (mínimo 25% de ese monto). */
export function vacationPay(days: number, dailyRate: number, primaPct: number = PRIMA_VACACIONAL_PCT): VacationPay {
  const base = days * dailyRate;
  const prima = base * (primaPct / 100);
  return { base, prima, total: base + prima };
}

export interface ProportionalVacation {
  anniversaryDate: string;
  entitledDaysAtAnniversary: number;
  daysElapsedInCycle: number;
  cycleLengthDays: number;
  proportionalDays: number;
  pay: VacationPay;
}

/**
 * Mientras no cumple su próximo aniversario, la ley no le da todavía el
 * derecho a esos días de vacaciones — pero esto muestra, a modo de
 * proyección (lo que se pagaría si la relación terminara hoy, antes de
 * llegar a ese aniversario), cuánto lleva "ganado" de forma proporcional:
 * de los días que le tocarán completos en su próximo aniversario, qué
 * fracción corresponde a lo que ya transcurrió de ese año de servicio.
 */
export function proportionalVacationToDate(hireDate: string | null, dailyRate: number, asOfDate: string, primaPct: number = PRIMA_VACACIONAL_PCT): ProportionalVacation | null {
  if (!hireDate) return null;
  const years = yearsCompleted(hireDate, asOfDate);
  const cycleStart = addYears(hireDate, years);
  const cycleEnd = addYears(hireDate, years + 1);
  const entitledDaysAtAnniversary = vacationDaysForYear(years + 1);

  const msPerDay = 86_400_000;
  const cycleLengthDays = Math.round((new Date(`${cycleEnd}T00:00:00`).getTime() - new Date(`${cycleStart}T00:00:00`).getTime()) / msPerDay);
  const effectiveAsOf = asOfDate < cycleEnd ? asOfDate : cycleEnd;
  const daysElapsedInCycle = Math.max(0, Math.round((new Date(`${effectiveAsOf}T00:00:00`).getTime() - new Date(`${cycleStart}T00:00:00`).getTime()) / msPerDay));
  const proportionalDays = Math.min(entitledDaysAtAnniversary, (daysElapsedInCycle / cycleLengthDays) * entitledDaysAtAnniversary);

  return {
    anniversaryDate: cycleEnd,
    entitledDaysAtAnniversary,
    daysElapsedInCycle,
    cycleLengthDays,
    proportionalDays,
    pay: vacationPay(proportionalDays, dailyRate, primaPct),
  };
}

export interface AguinaldoEstimate {
  daysWorkedThisYear: number;
  proportionalDays: number;
  amount: number;
}

/**
 * Aguinaldo proporcional a lo que lleva trabajado ese año calendario (a la
 * fecha que se calcule) — si entró antes del 1 de enero y sigue activo al
 * cierre del año, le toca completo; si entró a medio año o se calcula antes
 * de que termine el año, se prorratea.
 */
export function aguinaldoEstimate(hireDate: string | null, dailyRate: number, year: number, asOfDate: string, days: number = AGUINALDO_DAYS): AguinaldoEstimate {
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  const effectiveStart = hireDate && hireDate > yearStart ? hireDate : yearStart;
  const effectiveEnd = asOfDate < yearEnd ? asOfDate : yearEnd;
  if (effectiveStart > effectiveEnd) return { daysWorkedThisYear: 0, proportionalDays: 0, amount: 0 };

  const msPerDay = 86_400_000;
  const daysWorkedThisYear = Math.round((new Date(`${effectiveEnd}T00:00:00`).getTime() - new Date(`${effectiveStart}T00:00:00`).getTime()) / msPerDay) + 1;
  const proportionalDays = Math.min(days, (daysWorkedThisYear / 365) * days);
  return { daysWorkedThisYear, proportionalDays, amount: proportionalDays * dailyRate };
}

export interface VacationRecord {
  id: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  days: number;
  dailyRate: number;
  primaPct: number;
  createdBy: string;
  createdAt: string;
}

function rowToRecord(row: {
  id: string;
  employee_id: string;
  start_date: string;
  end_date: string;
  days: number;
  daily_rate: number;
  prima_pct: number;
  created_by: string;
  created_at: string;
}): VacationRecord {
  return {
    id: row.id,
    employeeId: row.employee_id,
    startDate: row.start_date,
    endDate: row.end_date,
    days: row.days,
    dailyRate: Number(row.daily_rate),
    primaPct: Number(row.prima_pct),
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export async function listVacationRecords(employeeId?: string): Promise<VacationRecord[]> {
  let query = supabaseAdmin().from("vacation_records").select().order("start_date", { ascending: false });
  if (employeeId) query = query.eq("employee_id", employeeId);
  const { data, error } = await query;
  if (error) throw new Error(`No se pudieron leer las vacaciones: ${error.message}`);
  return (data ?? []).map(rowToRecord);
}

export async function getVacationRecord(id: string): Promise<VacationRecord | null> {
  const { data, error } = await supabaseAdmin().from("vacation_records").select().eq("id", id).maybeSingle();
  if (error || !data) return null;
  return rowToRecord(data);
}

export interface CreateVacationRecordInput {
  employeeId: string;
  startDate: string;
  endDate: string;
  days: number;
  dailyRate: number;
  primaPct?: number;
  createdBy: string;
}

export async function createVacationRecord(input: CreateVacationRecordInput): Promise<void> {
  const { error } = await supabaseAdmin().from("vacation_records").insert({
    employee_id: input.employeeId,
    start_date: input.startDate,
    end_date: input.endDate,
    days: input.days,
    daily_rate: input.dailyRate,
    prima_pct: input.primaPct ?? PRIMA_VACACIONAL_PCT,
    created_by: input.createdBy,
  });
  if (error) throw new Error(`No se pudo registrar: ${error.message}`);
}

export async function deleteVacationRecord(id: string): Promise<void> {
  const { error } = await supabaseAdmin().from("vacation_records").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

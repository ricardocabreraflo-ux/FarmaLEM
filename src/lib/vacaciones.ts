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
 * Aguinaldo proporcional a lo trabajado en el año — asume que sigue activa
 * hasta el 31 de diciembre de ese año (el cálculo se hace completo, como si
 * ya hubiera terminado el año; no se corta en "hoy"). Si entró antes del 1
 * de enero, le toca completo; si entró a medio año, se prorratea desde su
 * fecha de ingreso. `days` es ajustable por si la farmacia paga más de los
 * 15 mínimos de ley.
 */
export function aguinaldoEstimate(hireDate: string | null, dailyRate: number, year: number, days: number = AGUINALDO_DAYS): AguinaldoEstimate {
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  const effectiveStart = hireDate && hireDate > yearStart ? hireDate : yearStart;
  if (effectiveStart > yearEnd) return { daysWorkedThisYear: 0, proportionalDays: 0, amount: 0 };

  const msPerDay = 86_400_000;
  const daysWorkedThisYear = Math.round((new Date(`${yearEnd}T00:00:00`).getTime() - new Date(`${effectiveStart}T00:00:00`).getTime()) / msPerDay) + 1;
  const proportionalDays = Math.min(days, (daysWorkedThisYear / 365) * days);
  return { daysWorkedThisYear, proportionalDays, amount: proportionalDays * dailyRate };
}

/**
 * Fondo de ahorro: se les empieza a descontar hasta que cumplen un año
 * laborado, arrancando el lunes siguiente a ese aniversario — y se junta
 * durante 53 semanas (empleado + lo que aporta la farmacia) para
 * entregárselo completo al terminar el ciclo. La base semanal es el
 * salario diario × 7, sin importar faltas (no depende de asistencia).
 */
export const SAVINGS_FUND_EMPLOYEE_PCT = 3.5;
export const SAVINGS_FUND_EMPLOYER_PCT = 3.5;
export const SAVINGS_FUND_DAYS_PER_WEEK = 7;
export const SAVINGS_FUND_TOTAL_WEEKS = 53;

function addDaysStr(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/** El lunes de esa misma fecha, o el siguiente si no cae en lunes. */
function mondayOnOrAfter(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  const dow = d.getDay(); // 0=domingo … 6=sábado
  const diff = dow === 1 ? 0 : dow === 0 ? 1 : 8 - dow;
  return addDaysStr(dateStr, diff);
}

export interface SavingsFundProjection {
  eligible: boolean;
  anniversaryDate: string | null;
  cycleStart: string | null;
  cycleEnd: string | null;
  weeklyBase: number;
  employeeWeekly: number;
  employerWeekly: number;
  weeksElapsed: number;
  totalWeeks: number;
  accumulatedEmployee: number;
  accumulatedEmployer: number;
  accumulatedTotal: number;
  projectedEmployeeFull: number;
  projectedEmployerFull: number;
  projectedTotalFull: number;
}

export function savingsFundProjection(
  hireDate: string | null,
  dailyRate: number,
  asOfDate: string,
  employeePct: number = SAVINGS_FUND_EMPLOYEE_PCT,
  employerPct: number = SAVINGS_FUND_EMPLOYER_PCT,
  daysPerWeek: number = SAVINGS_FUND_DAYS_PER_WEEK,
  totalWeeks: number = SAVINGS_FUND_TOTAL_WEEKS
): SavingsFundProjection {
  const weeklyBase = dailyRate * daysPerWeek;
  const employeeWeekly = weeklyBase * (employeePct / 100);
  const employerWeekly = weeklyBase * (employerPct / 100);
  const projectedEmployeeFull = employeeWeekly * totalWeeks;
  const projectedEmployerFull = employerWeekly * totalWeeks;

  if (!hireDate) {
    return {
      eligible: false,
      anniversaryDate: null,
      cycleStart: null,
      cycleEnd: null,
      weeklyBase,
      employeeWeekly,
      employerWeekly,
      weeksElapsed: 0,
      totalWeeks,
      accumulatedEmployee: 0,
      accumulatedEmployer: 0,
      accumulatedTotal: 0,
      projectedEmployeeFull,
      projectedEmployerFull,
      projectedTotalFull: projectedEmployeeFull + projectedEmployerFull,
    };
  }

  const anniversaryDate = addYears(hireDate, 1);
  const cycleStart = mondayOnOrAfter(anniversaryDate);
  const cycleEnd = addDaysStr(cycleStart, totalWeeks * 7 - 1);
  const eligible = asOfDate >= cycleStart;

  let weeksElapsed = 0;
  if (eligible) {
    const msPerDay = 86_400_000;
    const effectiveAsOf = asOfDate < cycleEnd ? asOfDate : cycleEnd;
    const daysElapsed = Math.round((new Date(`${effectiveAsOf}T00:00:00`).getTime() - new Date(`${cycleStart}T00:00:00`).getTime()) / msPerDay) + 1;
    weeksElapsed = Math.min(totalWeeks, Math.floor(daysElapsed / 7));
  }

  const accumulatedEmployee = employeeWeekly * weeksElapsed;
  const accumulatedEmployer = employerWeekly * weeksElapsed;

  return {
    eligible,
    anniversaryDate,
    cycleStart,
    cycleEnd,
    weeklyBase,
    employeeWeekly,
    employerWeekly,
    weeksElapsed,
    totalWeeks,
    accumulatedEmployee,
    accumulatedEmployer,
    accumulatedTotal: accumulatedEmployee + accumulatedEmployer,
    projectedEmployeeFull,
    projectedEmployerFull,
    projectedTotalFull: projectedEmployeeFull + projectedEmployerFull,
  };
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

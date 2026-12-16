import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminSession } from "@/lib/admin-auth";
import { mexicoCityToday, addDays, mondayOf } from "@/lib/dates";
import { getProfileById, listProfiles } from "@/lib/profiles";
import {
  listVacationRecords,
  yearsCompleted,
  vacationDaysForYear,
  cumulativeVacationDaysEntitled,
  vacationPay,
  aguinaldoEstimate,
  proportionalVacationToDate,
  savingsFundProjection,
  PRIMA_VACACIONAL_PCT,
  AGUINALDO_DAYS,
  SAVINGS_FUND_EMPLOYEE_PCT,
  SAVINGS_FUND_EMPLOYER_PCT,
  SAVINGS_FUND_TOTAL_WEEKS,
} from "@/lib/vacaciones";
import { listAttendanceForRange } from "@/lib/attendance";
import { primaDominicalForWeek, PRIMA_DOMINICAL_PCT } from "@/lib/percepciones";
import { AdminShell } from "@/components/admin/AdminShell";
import { VacationsList, type EmployeeVacationRow } from "@/components/admin/VacationsList";
import { PrimaVacacionalSection } from "@/components/admin/PrimaVacacionalSection";
import { ResetVacacionesValuesButton } from "@/components/admin/ResetVacacionesValuesButton";
import { EditPrimaDominicalPct } from "@/components/admin/EditPrimaDominicalPct";

export const metadata: Metadata = { title: "Vacaciones y aguinaldo" };
export const dynamic = "force-dynamic";

const PAID_STATUSES = new Set(["Asistió", "Cubrió turno"]);

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

function fmtDatePD(v: string) {
  return new Date(`${v}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
}

function rangeLabel(monday: string, sunday: string) {
  const start = new Date(`${monday}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "short" });
  const end = new Date(`${sunday}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
  return `${start} al ${end}`;
}

export default async function VacacionesPage({ searchParams }: { searchParams: Promise<{ inicio?: string }> }) {
  const session = await requireAdminSession();
  const today = mexicoCityToday();
  const year = Number(today.slice(0, 4));
  const { inicio } = await searchParams;
  const monday = mondayOf(inicio || today);
  const sunday = addDays(monday, 6);

  const [profile, employees, allRecords, primaDominicalAttendance] = await Promise.all([
    getProfileById(session.uid),
    listProfiles(),
    listVacationRecords(),
    listAttendanceForRange(sunday, sunday),
  ]);
  const activeEmployees = employees.filter((e) => e.role === "employee" && e.active);

  const primaDominicalRows = activeEmployees.map((e) => {
    const sundayRow = primaDominicalAttendance.find((a) => a.employee_id === e.id);
    const workedSunday = sundayRow ? PAID_STATUSES.has(sundayRow.status) : false;
    const pct = e.prima_dominical_pct ?? PRIMA_DOMINICAL_PCT;
    return { employee: e, pct, result: primaDominicalForWeek(e.daily_rate, workedSunday, pct) };
  });
  const primaDominicalTotal = primaDominicalRows.reduce((sum, r) => sum + r.result.amount, 0);

  const rows: EmployeeVacationRow[] = activeEmployees.map((e) => {
    const records = allRecords.filter((r) => r.employeeId === e.id);
    const years = e.hire_date ? yearsCompleted(e.hire_date, today) : 0;
    const daysThisAnniversary = vacationDaysForYear(years);
    const cumulativeEntitled = cumulativeVacationDaysEntitled(e.hire_date, today);
    const daysTaken = records.reduce((sum, r) => sum + r.days, 0);
    const daysAvailable = Math.max(0, cumulativeEntitled - daysTaken);
    const primaPct = e.prima_vacacional_pct ?? PRIMA_VACACIONAL_PCT;
    const pendingPay = vacationPay(daysAvailable, e.daily_rate, primaPct);
    const aguinaldoDays = e.aguinaldo_days ?? AGUINALDO_DAYS;
    const aguinaldo = aguinaldoEstimate(e.hire_date, e.daily_rate, year, aguinaldoDays);
    const proportionalVacation = proportionalVacationToDate(e.hire_date, e.daily_rate, today, primaPct);
    const savingsFund = savingsFundProjection(e.hire_date, e.daily_rate, today);

    return {
      employeeId: e.id,
      fullName: e.full_name,
      shift: e.shift,
      hireDate: e.hire_date,
      dailyRate: e.daily_rate,
      years,
      daysThisAnniversary,
      daysAvailable,
      primaPct,
      pendingPay,
      aguinaldoDays,
      aguinaldo,
      proportionalVacation,
      savingsFund,
      records: records.map((r) => ({
        id: r.id,
        startDate: r.startDate,
        endDate: r.endDate,
        days: r.days,
        pay: vacationPay(r.days, r.dailyRate, r.primaPct),
      })),
    };
  });

  return (
    <AdminShell activeHref="/admin/vacaciones" userName={profile?.full_name ?? "Sin nombre"} userRole={session.role}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-2xl text-admin-ink">Vacaciones y aguinaldo</h1>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/admin/vacaciones/aguinaldo/imprimir?anio=${year}`}
            target="_blank"
            className="rounded-full border border-admin-border px-5 py-2.5 text-[0.85rem] font-semibold text-admin-ink"
          >
            Imprimir aguinaldo {year}
          </Link>
          <ResetVacacionesValuesButton />
        </div>
      </div>
      <p className="mt-1.5 text-[0.86rem] text-admin-ink-soft">
        Calculado con la fecha de ingreso y el salario diario de cada empleada. Usa los mínimos de la Ley Federal del Trabajo vigente: tabla de
        días por antigüedad (&ldquo;Vacaciones dignas&rdquo;, desde 2023), prima vacacional del {PRIMA_VACACIONAL_PCT}% (editable por empleada) y
        aguinaldo de {AGUINALDO_DAYS} días (editable por empleada) proporcional a lo trabajado en el año, asumiendo que sigue activa hasta el 31 de
        diciembre.
      </p>
      <p className="mt-1 text-[0.86rem] text-admin-ink-soft">
        El Fondo de ahorro arranca el lunes siguiente a cumplir un año de antigüedad: {SAVINGS_FUND_EMPLOYEE_PCT}% se le descuenta a la empleada y
        la farmacia aporta otro {SAVINGS_FUND_EMPLOYER_PCT}%, acumulado durante {SAVINGS_FUND_TOTAL_WEEKS} semanas.
      </p>

      <VacationsList rows={rows} year={year} />

      <PrimaVacacionalSection
        rows={activeEmployees.map((e) => {
          const row = rows.find((r) => r.employeeId === e.id)!;
          const proportionalDays = e.prima_vacacional_dias_override ?? row.proportionalVacation?.proportionalDays ?? 0;
          return {
            employeeId: row.employeeId,
            fullName: row.fullName,
            shift: row.shift,
            dailyRate: row.dailyRate,
            daysAvailable: row.daysAvailable,
            proportionalDays,
            primaPct: row.primaPct,
            primaAmount: vacationPay(proportionalDays, row.dailyRate, row.primaPct).prima,
          };
        })}
      />

      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-xl text-admin-ink">Prima dominical</h2>
          <Link
            href={`/admin/prima-dominical/imprimir?inicio=${monday}`}
            target="_blank"
            className="rounded-full border border-admin-border px-5 py-2.5 text-[0.85rem] font-semibold text-admin-ink"
          >
            Imprimir
          </Link>
        </div>
        <p className="mt-1.5 text-[0.86rem] text-admin-ink-soft">
          Semana del {rangeLabel(monday, sunday)}. Quien trabajó ese domingo ({fmtDatePD(sunday)}) tiene derecho a un pago extra de al menos{" "}
          {PRIMA_DOMINICAL_PCT}% sobre su salario diario (Art. 71 LFT), editable por empleada.
        </p>
        <p className="mt-1 text-[0.82rem] text-admin-ink-soft">
          El séptimo día (descanso semanal, Art. 69 LFT) ya está incluido en la tarifa diaria de cada empleada — no se calcula aparte.
        </p>

        <div className="mt-4 flex items-center gap-3">
          <Link href={`/admin/vacaciones?inicio=${addDays(monday, -7)}`} className="rounded-full border border-admin-border px-4 py-2 text-[0.82rem] font-semibold text-admin-ink">
            &larr; Semana anterior
          </Link>
          <Link href="/admin/vacaciones" className="rounded-full border border-admin-border px-4 py-2 text-[0.82rem] font-semibold text-admin-ink">
            Semana actual
          </Link>
          <Link href={`/admin/vacaciones?inicio=${addDays(monday, 7)}`} className="rounded-full border border-admin-border px-4 py-2 text-[0.82rem] font-semibold text-admin-ink">
            Semana siguiente &rarr;
          </Link>
        </div>

        <div className="mt-5 overflow-hidden rounded-2xl border border-admin-border bg-admin-surface">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[0.85rem]">
              <thead>
                <tr className="border-b border-admin-border text-admin-ink-soft">
                  <th className="px-4 py-3 font-medium">Empleada</th>
                  <th className="px-4 py-3 text-right font-medium">Salario diario</th>
                  <th className="px-4 py-3 text-center font-medium">¿Trabajó el domingo?</th>
                  <th className="px-4 py-3 text-right font-medium">Prima dominical</th>
                </tr>
              </thead>
              <tbody>
                {primaDominicalRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-admin-ink-soft">
                      Sin empleadas activas.
                    </td>
                  </tr>
                ) : (
                  primaDominicalRows.map(({ employee, pct, result }) => (
                    <tr key={employee.id} className="border-b border-admin-border last:border-0">
                      <td className="px-4 py-3">
                        <span className="font-semibold text-admin-ink">{employee.full_name}</span>
                        <p className="text-[0.76rem] text-admin-ink-soft">{employee.shift}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-data tabular-nums text-admin-ink-soft">{fmtMoney(employee.daily_rate)}</td>
                      <td className="px-4 py-3 text-center">
                        {result.workedSunday ? (
                          <span className="rounded-full bg-admin-ok-bg px-2.5 py-1 text-[0.76rem] font-semibold text-admin-ok-text">Sí</span>
                        ) : (
                          <span className="rounded-full bg-admin-bg px-2.5 py-1 text-[0.76rem] font-semibold text-admin-ink-soft">No</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="block font-data tabular-nums text-admin-ink">{fmtMoney(result.amount)}</span>
                        <div className="mt-0.5 flex justify-end">
                          <EditPrimaDominicalPct employeeId={employee.id} pct={pct} />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {primaDominicalRows.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-admin-border font-bold text-admin-ink">
                    <td className="px-4 py-3" colSpan={3}>
                      Total de la semana
                    </td>
                    <td className="px-4 py-3 text-right font-data tabular-nums">{fmtMoney(primaDominicalTotal)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </section>
    </AdminShell>
  );
}

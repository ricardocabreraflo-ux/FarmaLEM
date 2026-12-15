import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminSession } from "@/lib/admin-auth";
import { mexicoCityToday } from "@/lib/dates";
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
import { AdminShell } from "@/components/admin/AdminShell";
import { VacationsList, type EmployeeVacationRow } from "@/components/admin/VacationsList";
import { PrimaVacacionalSection } from "@/components/admin/PrimaVacacionalSection";
import { ResetVacacionesValuesButton } from "@/components/admin/ResetVacacionesValuesButton";

export const metadata: Metadata = { title: "Vacaciones y aguinaldo" };
export const dynamic = "force-dynamic";

export default async function VacacionesPage() {
  const session = await requireAdminSession();
  const today = mexicoCityToday();
  const year = Number(today.slice(0, 4));

  const [profile, employees, allRecords] = await Promise.all([getProfileById(session.uid), listProfiles(), listVacationRecords()]);
  const activeEmployees = employees.filter((e) => e.role === "employee" && e.active);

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
    </AdminShell>
  );
}

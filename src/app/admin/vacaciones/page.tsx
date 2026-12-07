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
  PRIMA_VACACIONAL_PCT,
  AGUINALDO_DAYS,
} from "@/lib/vacaciones";
import { AdminShell } from "@/components/admin/AdminShell";
import { VacationsList, type EmployeeVacationRow } from "@/components/admin/VacationsList";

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
    const pendingPay = vacationPay(daysAvailable, e.daily_rate);
    const aguinaldo = aguinaldoEstimate(e.hire_date, e.daily_rate, year, today);
    const proportionalVacation = proportionalVacationToDate(e.hire_date, e.daily_rate, today);

    return {
      employeeId: e.id,
      fullName: e.full_name,
      shift: e.shift,
      hireDate: e.hire_date,
      dailyRate: e.daily_rate,
      years,
      daysThisAnniversary,
      daysAvailable,
      pendingPay,
      aguinaldo,
      proportionalVacation,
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
        <Link
          href={`/admin/vacaciones/aguinaldo/imprimir?anio=${year}`}
          target="_blank"
          className="rounded-full border border-admin-border px-5 py-2.5 text-[0.85rem] font-semibold text-admin-ink"
        >
          Imprimir aguinaldo {year}
        </Link>
      </div>
      <p className="mt-1.5 text-[0.86rem] text-admin-ink-soft">
        Calculado con la fecha de ingreso y el salario diario de cada empleada. Usa los mínimos de la Ley Federal del Trabajo vigente: tabla de
        días por antigüedad (&ldquo;Vacaciones dignas&rdquo;, desde 2023), prima vacacional del {PRIMA_VACACIONAL_PCT}% y aguinaldo de{" "}
        {AGUINALDO_DAYS} días proporcional a lo trabajado en el año — si la farmacia paga más que eso, dímelo y lo ajusto.
      </p>

      <VacationsList rows={rows} year={year} />
    </AdminShell>
  );
}

import type { Metadata } from "next";
import { requireAdminSession } from "@/lib/admin-auth";
import { mexicoCityToday } from "@/lib/dates";
import { getProfileById } from "@/lib/profiles";
import { listHolidaysForMonth, listHolidaysForYear } from "@/lib/attendance";
import { AdminShell } from "@/components/admin/AdminShell";
import { MonthPicker } from "@/components/admin/MonthPicker";
import { HolidayCalendar } from "@/components/admin/HolidayCalendar";
import { HolidayYearList } from "@/components/admin/HolidayYearList";

export const metadata: Metadata = { title: "Días festivos" };
export const dynamic = "force-dynamic";

export default async function DiasFestivosPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const session = await requireAdminSession();
  const { mes } = await searchParams;
  const month = mes || mexicoCityToday().slice(0, 7);
  const year = month.slice(0, 4);

  const [profile, holidays, yearHolidays] = await Promise.all([
    getProfileById(session.uid),
    listHolidaysForMonth(month),
    listHolidaysForYear(year),
  ]);

  return (
    <AdminShell activeHref="/admin/dias-festivos" userName={profile?.full_name ?? "Sin nombre"} userRole={session.role}>
      <h1 className="font-display text-2xl text-admin-ink">Días festivos</h1>
      <p className="mt-1.5 text-[0.86rem] text-admin-ink-soft">
        Toca un día para marcarlo (o quitarlo) como día festivo para todo el personal activo. Se paga el sueldo normal del día aunque nadie trabaje, no quita
        el bono de la semana, y no se cuenta como falta.
      </p>

      <MonthPicker month={month} basePath="/admin/dias-festivos" />

      <div className="mt-5">
        <HolidayCalendar key={month} month={month} initialHolidays={Array.from(holidays)} />
      </div>

      <HolidayYearList key={yearHolidays.join(",")} year={year} initialHolidays={yearHolidays} />
    </AdminShell>
  );
}

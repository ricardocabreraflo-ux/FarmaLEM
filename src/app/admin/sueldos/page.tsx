import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminSession } from "@/lib/admin-auth";
import { mexicoCityToday, monthEnd } from "@/lib/dates";
import { getProfileById, listProfiles } from "@/lib/profiles";
import { listAttendanceForMonth } from "@/lib/attendance";
import { listBonusWeeks, listBonusTiers, earnedBonus, autoGenerateBonusWeeks, weeksOfMonth } from "@/lib/bonuses";
import { listExtraBonuses } from "@/lib/extra-bonuses";
import { listPayrollStatus } from "@/lib/payroll";
import { latenessWeeksThrough } from "@/lib/time-clock";
import { AdminShell } from "@/components/admin/AdminShell";
import { PayrollList, type PayrollRow } from "@/components/admin/PayrollList";
import { MonthPicker } from "@/components/admin/MonthPicker";
import { LatenessDiscountCheckbox } from "@/components/admin/LatenessDiscountCheckbox";

export const metadata: Metadata = { title: "Sueldos y salarios" };
export const dynamic = "force-dynamic";

const PAID_STATUSES = new Set(["Asistió", "Cubrió turno", "Día festivo"]);

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

function fmtDateShort(v: string) {
  return new Date(`${v}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "short" });
}

export default async function SueldosPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const session = await requireAdminSession();
  const { mes } = await searchParams;
  const month = mes || mexicoCityToday().slice(0, 7);

  await autoGenerateBonusWeeks(month, session.uid);

  const [profile, employees, attendance, weeks, tiers, extraBonuses, payroll] = await Promise.all([
    getProfileById(session.uid),
    listProfiles(),
    listAttendanceForMonth(month),
    listBonusWeeks(month),
    listBonusTiers(month),
    listExtraBonuses(),
    listPayrollStatus(month),
  ]);

  const monthExtraBonuses = extraBonuses.filter((b) => b.month === month);
  const activeEmployees = employees.filter((e) => e.role === "employee" && e.active);
  const paidByEmployee = new Map(payroll.map((p) => [p.employee_id, p.status === "Pagado"]));

  // Semana de ese mes (igual que Bonos semanales, por su jueves) a la que se
  // le asigna el descuento por retardos, ya calculado desde el 3er retardo.
  // Lo que no se marque como "descontado" se sigue arrastrando a las
  // semanas siguientes (ver latenessWeeksThrough), así que aquí se junta todo
  // lo pendiente desde que se empezó a calcular hasta este mes, y se separa
  // en lo de este mes (con su checkbox) y lo que venía de meses anteriores.
  const monthWeeks = weeksOfMonth(month);
  const today = mexicoCityToday();
  const through = monthEnd(month) > today ? today : monthEnd(month);
  const monthWeekStarts = new Set(monthWeeks.map((w) => w.startDate));

  const latenessByEmployeeRaw = await Promise.all(
    activeEmployees.map(async (e) => ({ employee: e, weeks: await latenessWeeksThrough(e.id, through) }))
  );

  const latenessRows = latenessByEmployeeRaw.flatMap(({ employee: e, weeks: all }) => {
    const byWeekStart = new Map(all.map((w) => [w.weekStart, w]));
    return monthWeeks
      .filter((mw) => mw.startDate <= through)
      .map((mw) => ({
        employeeId: e.id,
        employeeName: e.full_name,
        week: byWeekStart.get(mw.startDate) ?? { weekStart: mw.startDate, weekEnd: mw.endDate, lateCount: 0, chargeableCount: 0, charge: 0, discounted: false },
      }));
  });
  const pendingBeforeByEmployee = new Map<string, number>();
  const latenessByEmployee = new Map<string, number>();
  for (const { employee: e, weeks: all } of latenessByEmployeeRaw) {
    const priorPending = all.filter((w) => !monthWeekStarts.has(w.weekStart) && !w.discounted).reduce((sum, w) => sum + w.charge, 0);
    const currentPending = all.filter((w) => monthWeekStarts.has(w.weekStart) && !w.discounted).reduce((sum, w) => sum + w.charge, 0);
    pendingBeforeByEmployee.set(e.id, priorPending);
    latenessByEmployee.set(e.id, priorPending + currentPending);
  }
  const totalPendingBefore = Array.from(pendingBeforeByEmployee.values()).reduce((sum, v) => sum + v, 0);

  const rows: PayrollRow[] = activeEmployees.map((e) => {
    const list = attendance.filter((a) => a.employee_id === e.id);
    const daysWorked = list.filter((a) => PAID_STATUSES.has(a.status)).length;
    const misses = list.filter((a) => a.status === "Falta").length;
    const salary = list.filter((a) => PAID_STATUSES.has(a.status)).reduce((sum, a) => sum + a.rate, 0);
    const weeklyBonus = weeks.filter((w) => w.employee_id === e.id).reduce((sum, w) => sum + earnedBonus(w, tiers), 0);
    const extraBonus = monthExtraBonuses.filter((b) => b.employee_id === e.id).reduce((sum, b) => sum + b.amount, 0);
    const bonus = weeklyBonus + extraBonus;
    const latenessCharge = latenessByEmployee.get(e.id) ?? 0;
    return {
      employeeId: e.id,
      name: e.full_name,
      daysWorked,
      misses,
      salary,
      bonus,
      latenessCharge,
      total: salary + bonus - latenessCharge,
      paid: paidByEmployee.get(e.id) ?? false,
    };
  });

  const totalSalaries = rows.reduce((sum, r) => sum + r.salary, 0);
  const totalBonuses = rows.reduce((sum, r) => sum + r.bonus, 0);
  const totalLateness = rows.reduce((sum, r) => sum + r.latenessCharge, 0);
  const totalToPay = rows.reduce((sum, r) => sum + r.total, 0);

  return (
    <AdminShell activeHref="/admin/sueldos" userName={profile?.full_name ?? "Sin nombre"} userRole={session.role}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-2xl text-admin-ink">Sueldos y salarios</h1>
        <div className="flex flex-wrap gap-3">
          <Link href="/admin/sueldos/comprobante-semanal" className="rounded-full border border-admin-border px-5 py-2.5 text-[0.85rem] font-semibold text-admin-ink">
            Comprobante semanal
          </Link>
          <Link href={`/admin/sueldos/comprobante?mes=${month}`} className="rounded-full border border-admin-border px-5 py-2.5 text-[0.85rem] font-semibold text-admin-ink">
            Comprobante mensual
          </Link>
        </div>
      </div>
      <p className="mt-1.5 text-[0.86rem] text-admin-ink-soft">Calculado desde turnos pagados y bonos semanales.</p>

      <MonthPicker month={month} basePath="/admin/sueldos" />

      <section className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-admin-border bg-admin-surface p-4">
          <span className="text-[0.78rem] text-admin-ink-soft">Sueldos</span>
          <p className="mt-1 font-display text-lg text-admin-ink">{fmtMoney(totalSalaries)}</p>
        </div>
        <div className="rounded-2xl border border-admin-border bg-admin-surface p-4">
          <span className="text-[0.78rem] text-admin-ink-soft">Bonos</span>
          <p className="mt-1 font-display text-lg text-admin-ink">{fmtMoney(totalBonuses)}</p>
        </div>
        <div className="rounded-2xl border border-admin-border bg-admin-surface p-4">
          <span className="text-[0.78rem] text-admin-ink-soft">Descuento por retardos</span>
          <p className="mt-1 font-display text-lg text-admin-bad-text">{totalLateness > 0 ? `-${fmtMoney(totalLateness)}` : fmtMoney(0)}</p>
        </div>
        <div className="rounded-2xl border border-admin-border bg-admin-surface p-4">
          <span className="text-[0.78rem] text-admin-ink-soft">Total a pagar</span>
          <p className="mt-1 font-display text-lg text-admin-ink">{fmtMoney(totalToPay)}</p>
        </div>
      </section>

      <div className="mt-6">
        <PayrollList rows={rows} month={month} />
      </div>

      <section id="retardos" className="mt-8 scroll-mt-4">
        <h2 className="font-display text-lg text-admin-ink">Retardos</h2>
        <p className="mt-1 text-[0.86rem] text-admin-ink-soft">
          Los primeros 2 retardos de cada semana solo quedan como aviso; a partir del 3° se cobra por los minutos tarde, proporcional al sueldo del día. Lo
          que no se marque como &ldquo;Descontado&rdquo; se sigue sumando a la semana siguiente.
        </p>
        <div className="mt-3 overflow-hidden rounded-2xl border border-admin-border bg-admin-surface">
          {latenessRows.length === 0 && totalPendingBefore === 0 ? (
            <p className="px-5 py-8 text-center text-admin-ink-soft">Sin retardos este mes.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[0.86rem]">
                <thead>
                  <tr className="border-b border-admin-border text-admin-ink-soft">
                    <th className="px-5 py-3 font-medium">Empleado</th>
                    <th className="px-5 py-3 font-medium">Semana</th>
                    <th className="px-5 py-3 text-right font-medium">Retardos</th>
                    <th className="px-5 py-3 text-right font-medium">Cobrables (desde el 3°)</th>
                    <th className="px-5 py-3 text-right font-medium">Descuento</th>
                    <th className="px-5 py-3 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {latenessRows.map((r) => (
                    <tr key={`${r.employeeId}-${r.week.weekStart}`} className="border-b border-admin-border last:border-0">
                      <td className="px-5 py-3 font-semibold text-admin-ink">{r.employeeName}</td>
                      <td className="px-5 py-3 text-admin-ink-soft">
                        {fmtDateShort(r.week.weekStart)}–{fmtDateShort(r.week.weekEnd)}
                      </td>
                      <td className="px-5 py-3 text-right text-admin-ink-soft">{r.week.lateCount}</td>
                      <td className="px-5 py-3 text-right text-admin-ink-soft">{r.week.chargeableCount}</td>
                      <td className="px-5 py-3 text-right font-data tabular-nums font-semibold text-admin-bad-text">
                        {r.week.charge > 0 ? `-${fmtMoney(r.week.charge)}` : fmtMoney(0)}
                      </td>
                      <td className="px-5 py-3">
                        {r.week.charge > 0 && (
                          <LatenessDiscountCheckbox employeeId={r.employeeId} employeeName={r.employeeName} weekStart={r.week.weekStart} initialDiscounted={r.week.discounted} />
                        )}
                      </td>
                    </tr>
                  ))}
                  {activeEmployees.map((e) => {
                    const pending = pendingBeforeByEmployee.get(e.id) ?? 0;
                    if (pending <= 0) return null;
                    return (
                      <tr key={`${e.id}-pendiente-anterior`} className="border-b border-admin-border bg-admin-bg last:border-0">
                        <td className="px-5 py-3 font-semibold text-admin-ink">{e.full_name}</td>
                        <td className="px-5 py-3 text-admin-ink-soft" colSpan={3}>
                          Pendiente de meses anteriores (revisa el mes donde salió para marcarlo)
                        </td>
                        <td className="px-5 py-3 text-right font-data tabular-nums font-semibold text-admin-bad-text">-{fmtMoney(pending)}</td>
                        <td className="px-5 py-3"></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </AdminShell>
  );
}

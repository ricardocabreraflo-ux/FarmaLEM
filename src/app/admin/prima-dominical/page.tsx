import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminSession } from "@/lib/admin-auth";
import { getProfileById, listProfiles } from "@/lib/profiles";
import { listAttendanceForRange } from "@/lib/attendance";
import { mexicoCityToday, addDays, mondayOf } from "@/lib/dates";
import { primaDominicalForWeek, PRIMA_DOMINICAL_PCT } from "@/lib/percepciones";
import { AdminShell } from "@/components/admin/AdminShell";
import { EditPrimaDominicalPct } from "@/components/admin/EditPrimaDominicalPct";

export const metadata: Metadata = { title: "Prima dominical" };
export const dynamic = "force-dynamic";

const PAID_STATUSES = new Set(["Asistió", "Cubrió turno"]);

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

function fmtDate(v: string) {
  return new Date(`${v}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
}

function rangeLabel(monday: string, sunday: string) {
  const start = new Date(`${monday}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "short" });
  const end = new Date(`${sunday}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
  return `${start} al ${end}`;
}

export default async function PrimaDominicalPage({ searchParams }: { searchParams: Promise<{ inicio?: string }> }) {
  const session = await requireAdminSession();
  const { inicio } = await searchParams;
  const monday = mondayOf(inicio || mexicoCityToday());
  const sunday = addDays(monday, 6);

  const [profile, employees, attendance] = await Promise.all([getProfileById(session.uid), listProfiles(), listAttendanceForRange(sunday, sunday)]);
  const activeEmployees = employees.filter((e) => e.role === "employee" && e.active);

  const rows = activeEmployees.map((e) => {
    const sundayRow = attendance.find((a) => a.employee_id === e.id);
    const workedSunday = sundayRow ? PAID_STATUSES.has(sundayRow.status) : false;
    const pct = e.prima_dominical_pct ?? PRIMA_DOMINICAL_PCT;
    return { employee: e, pct, result: primaDominicalForWeek(e.daily_rate, workedSunday, pct) };
  });
  const total = rows.reduce((sum, r) => sum + r.result.amount, 0);

  return (
    <AdminShell activeHref="/admin/prima-dominical" userName={profile?.full_name ?? "Sin nombre"} userRole={session.role}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-2xl text-admin-ink">Prima dominical</h1>
        <Link
          href={`/admin/prima-dominical/imprimir?inicio=${monday}`}
          target="_blank"
          className="rounded-full border border-admin-border px-5 py-2.5 text-[0.85rem] font-semibold text-admin-ink"
        >
          Imprimir
        </Link>
      </div>
      <p className="mt-1.5 text-[0.86rem] text-admin-ink-soft">
        Semana del {rangeLabel(monday, sunday)}. Quien trabajó ese domingo ({fmtDate(sunday)}) tiene derecho a un pago extra de al menos{" "}
        {PRIMA_DOMINICAL_PCT}% sobre su salario diario (Art. 71 LFT), editable por empleada.
      </p>
      <p className="mt-1 text-[0.82rem] text-admin-ink-soft">
        El séptimo día (descanso semanal, Art. 69 LFT) ya está incluido en la tarifa diaria de cada empleada — no se calcula aparte.
      </p>

      <div className="mt-4 flex items-center gap-3">
        <Link href={`/admin/prima-dominical?inicio=${addDays(monday, -7)}`} className="rounded-full border border-admin-border px-4 py-2 text-[0.82rem] font-semibold text-admin-ink">
          &larr; Semana anterior
        </Link>
        <Link href="/admin/prima-dominical" className="rounded-full border border-admin-border px-4 py-2 text-[0.82rem] font-semibold text-admin-ink">
          Semana actual
        </Link>
        <Link href={`/admin/prima-dominical?inicio=${addDays(monday, 7)}`} className="rounded-full border border-admin-border px-4 py-2 text-[0.82rem] font-semibold text-admin-ink">
          Semana siguiente &rarr;
        </Link>
      </div>

      <section className="mt-5 overflow-hidden rounded-2xl border border-admin-border bg-admin-surface">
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
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-admin-ink-soft">
                    Sin empleadas activas.
                  </td>
                </tr>
              ) : (
                rows.map(({ employee, pct, result }) => (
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
            {rows.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-admin-border font-bold text-admin-ink">
                  <td className="px-4 py-3" colSpan={3}>
                    Total de la semana
                  </td>
                  <td className="px-4 py-3 text-right font-data tabular-nums">{fmtMoney(total)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    </AdminShell>
  );
}

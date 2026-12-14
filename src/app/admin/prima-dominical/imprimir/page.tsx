import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminSession } from "@/lib/admin-auth";
import { listProfiles } from "@/lib/profiles";
import { listAttendanceForRange } from "@/lib/attendance";
import { mexicoCityToday, addDays, mondayOf } from "@/lib/dates";
import { primaDominicalForWeek, PRIMA_DOMINICAL_PCT } from "@/lib/percepciones";
import { PrintButton } from "@/components/admin/PrintButton";

export const metadata: Metadata = { title: "Prima dominical" };
export const dynamic = "force-dynamic";

const PAID_STATUSES = new Set(["Asistió", "Cubrió turno"]);

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

function fmtDate(v: string) {
  return new Date(`${v}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" });
}

function rangeLabel(monday: string, sunday: string) {
  const start = new Date(`${monday}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "short" });
  const end = new Date(`${sunday}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
  return `${start} al ${end}`;
}

export default async function PrimaDominicalImprimirPage({ searchParams }: { searchParams: Promise<{ inicio?: string }> }) {
  await requireAdminSession();
  const { inicio } = await searchParams;
  const monday = mondayOf(inicio || mexicoCityToday());
  const sunday = addDays(monday, 6);

  const [employees, attendance] = await Promise.all([listProfiles(), listAttendanceForRange(sunday, sunday)]);
  const activeEmployees = employees.filter((e) => e.role === "employee" && e.active);

  const rows = activeEmployees.map((e) => {
    const sundayRow = attendance.find((a) => a.employee_id === e.id);
    const workedSunday = sundayRow ? PAID_STATUSES.has(sundayRow.status) : false;
    const pct = e.prima_dominical_pct ?? PRIMA_DOMINICAL_PCT;
    return { employee: e, pct, result: primaDominicalForWeek(e.daily_rate, workedSunday, pct) };
  });
  const paidRows = rows.filter((r) => r.result.workedSunday);
  const total = rows.reduce((sum, r) => sum + r.result.amount, 0);

  return (
    <main className="mx-auto w-full max-w-[760px] bg-white px-6 py-10 text-slate-900">
      <style>{`@media print { .print\\:hidden { display: none !important; } body { background: #fff; } }`}</style>

      <Link href="/admin/prima-dominical" className="text-[0.85rem] font-semibold text-emerald-700 print:hidden">
        &larr; Volver a Prima dominical
      </Link>
      <div className="mt-2 flex items-center justify-between">
        <h1 className="font-display text-xl text-slate-900">FarmaLEM &middot; Prima dominical &middot; {rangeLabel(monday, sunday)}</h1>
        <PrintButton />
      </div>
      <p className="mt-1 text-[0.84rem] text-slate-500">
        Domingo {fmtDate(sunday)} &middot; mínimo de ley: {PRIMA_DOMINICAL_PCT}% sobre el salario diario (Art. 71 LFT) a quien lo haya trabajado.
      </p>

      <table className="mt-6 w-full border-collapse text-[0.88rem]">
        <thead>
          <tr className="border-b-2 border-slate-300 text-left text-slate-500">
            <th className="py-2 pr-3 font-medium">Empleada</th>
            <th className="py-2 pr-3 text-right font-medium">Salario diario</th>
            <th className="py-2 pr-3 text-center font-medium">Trabajó el domingo</th>
            <th className="py-2 pr-3 text-right font-medium">%</th>
            <th className="py-2 text-right font-medium">Prima dominical</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="py-4 text-slate-500">
                Sin empleadas activas.
              </td>
            </tr>
          ) : (
            rows.map(({ employee, pct, result }) => (
              <tr key={employee.id} className="border-b border-slate-200 [break-inside:avoid]">
                <td className="py-2 pr-3 font-semibold text-slate-900">
                  {employee.full_name} <span className="font-normal text-slate-500">&middot; {employee.shift}</span>
                </td>
                <td className="py-2 pr-3 text-right font-data tabular-nums text-slate-600">{fmtMoney(employee.daily_rate)}</td>
                <td className="py-2 pr-3 text-center text-slate-600">{result.workedSunday ? "Sí" : "No"}</td>
                <td className="py-2 pr-3 text-right font-data tabular-nums text-slate-600">{pct}%</td>
                <td className="py-2 text-right font-data tabular-nums font-semibold text-slate-900">{fmtMoney(result.amount)}</td>
              </tr>
            ))
          )}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-slate-300 font-bold text-slate-900">
            <td className="py-2 pr-3" colSpan={4}>
              Total
            </td>
            <td className="py-2 text-right font-data tabular-nums">{fmtMoney(total)}</td>
          </tr>
        </tfoot>
      </table>

      <div className="mt-10 flex flex-col gap-10">
        {paidRows.length === 0 ? (
          <p className="text-[0.85rem] text-slate-500">Nadie trabajó este domingo.</p>
        ) : (
          paidRows.map(({ employee }) => (
            <div key={employee.id} className="flex items-end justify-between gap-8 [break-inside:avoid]">
              <span className="text-[0.85rem] text-slate-700">{employee.full_name}</span>
              <span className="w-2/5 border-t border-slate-400 pt-1.5 text-center text-[0.78rem] text-slate-500">Firma</span>
            </div>
          ))
        )}
      </div>
    </main>
  );
}

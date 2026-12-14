import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminSession } from "@/lib/admin-auth";
import { mexicoCityToday } from "@/lib/dates";
import { listProfiles } from "@/lib/profiles";
import { aguinaldoEstimate, AGUINALDO_DAYS } from "@/lib/vacaciones";
import { PrintButton } from "@/components/admin/PrintButton";

export const metadata: Metadata = { title: "Aguinaldo" };
export const dynamic = "force-dynamic";

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

export default async function AguinaldoImprimirPage({ searchParams }: { searchParams: Promise<{ anio?: string }> }) {
  await requireAdminSession();
  const { anio } = await searchParams;
  const today = mexicoCityToday();
  const year = anio ? Number(anio) : Number(today.slice(0, 4));

  const employees = await listProfiles();
  const activeEmployees = employees.filter((e) => e.role === "employee" && e.active);
  const rows = activeEmployees.map((e) => {
    const days = e.aguinaldo_days ?? AGUINALDO_DAYS;
    return { employee: e, days, estimate: aguinaldoEstimate(e.hire_date, e.daily_rate, year, days) };
  });
  const total = rows.reduce((sum, r) => sum + r.estimate.amount, 0);

  return (
    <main className="mx-auto w-full max-w-[760px] bg-white px-6 py-10 text-slate-900">
      <style>{`@media print { .print\\:hidden { display: none !important; } body { background: #fff; } }`}</style>

      <Link href="/admin/vacaciones" className="text-[0.85rem] font-semibold text-emerald-700 print:hidden">
        &larr; Volver a Vacaciones y aguinaldo
      </Link>
      <div className="mt-2 flex items-center justify-between">
        <h1 className="font-display text-xl text-slate-900">FarmaLEM &middot; Aguinaldo {year}</h1>
        <PrintButton />
      </div>
      <p className="mt-1 text-[0.84rem] text-slate-500">
        Mínimo de ley: {AGUINALDO_DAYS} días de salario por año (editable por empleada en el panel), proporcional a lo trabajado en {year} y
        asumiendo que sigue activa hasta el 31 de diciembre.
      </p>

      <table className="mt-6 w-full border-collapse text-[0.88rem]">
        <thead>
          <tr className="border-b-2 border-slate-300 text-left text-slate-500">
            <th className="py-2 pr-3 font-medium">Empleada</th>
            <th className="py-2 pr-3 text-right font-medium">Salario diario</th>
            <th className="py-2 pr-3 text-right font-medium">Días de aguinaldo</th>
            <th className="py-2 pr-3 text-right font-medium">Días trabajados</th>
            <th className="py-2 pr-3 text-right font-medium">Días proporcionales</th>
            <th className="py-2 text-right font-medium">Aguinaldo</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="py-4 text-slate-500">
                Sin empleadas activas.
              </td>
            </tr>
          ) : (
            rows.map(({ employee, days, estimate }) => (
              <tr key={employee.id} className="border-b border-slate-200 [break-inside:avoid]">
                <td className="py-2 pr-3 font-semibold text-slate-900">
                  {employee.full_name} <span className="font-normal text-slate-500">&middot; {employee.shift}</span>
                </td>
                <td className="py-2 pr-3 text-right font-data tabular-nums text-slate-600">{fmtMoney(employee.daily_rate)}</td>
                <td className="py-2 pr-3 text-right font-data tabular-nums text-slate-600">{days}</td>
                <td className="py-2 pr-3 text-right font-data tabular-nums text-slate-600">{estimate.daysWorkedThisYear}</td>
                <td className="py-2 pr-3 text-right font-data tabular-nums text-slate-600">{estimate.proportionalDays.toFixed(2)}</td>
                <td className="py-2 text-right font-data tabular-nums font-semibold text-slate-900">{fmtMoney(estimate.amount)}</td>
              </tr>
            ))
          )}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-slate-300 font-bold text-slate-900">
            <td className="py-2 pr-3" colSpan={5}>
              Total
            </td>
            <td className="py-2 text-right font-data tabular-nums">{fmtMoney(total)}</td>
          </tr>
        </tfoot>
      </table>

      <div className="mt-10 flex flex-col gap-10">
        {rows.map(({ employee }) => (
          <div key={employee.id} className="flex items-end justify-between gap-8 [break-inside:avoid]">
            <span className="text-[0.85rem] text-slate-700">{employee.full_name}</span>
            <span className="w-2/5 border-t border-slate-400 pt-1.5 text-center text-[0.78rem] text-slate-500">Firma</span>
          </div>
        ))}
      </div>
    </main>
  );
}

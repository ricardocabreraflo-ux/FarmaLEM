import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminSession } from "@/lib/admin-auth";
import { getProfileById } from "@/lib/profiles";
import { mexicoCityToday } from "@/lib/dates";
import { yearsCompleted, cumulativeVacationDaysEntitled, listVacationRecords, vacationPay, PRIMA_VACACIONAL_PCT } from "@/lib/vacaciones";
import { PrintButton } from "@/components/admin/PrintButton";

export const metadata: Metadata = { title: "Prima vacacional" };
export const dynamic = "force-dynamic";

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

function fmtDate(v: string) {
  return new Date(`${v}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" });
}

export default async function PrimaVacacionalImprimirPage({ params }: { params: Promise<{ employeeId: string }> }) {
  await requireAdminSession();
  const { employeeId } = await params;
  const employee = await getProfileById(employeeId);
  if (!employee) notFound();

  const today = mexicoCityToday();
  const years = employee.hire_date ? yearsCompleted(employee.hire_date, today) : null;
  const cumulativeEntitled = cumulativeVacationDaysEntitled(employee.hire_date, today);
  const records = await listVacationRecords(employeeId);
  const daysTaken = records.reduce((sum, r) => sum + r.days, 0);
  const daysAvailable = Math.max(0, cumulativeEntitled - daysTaken);
  const primaPct = employee.prima_vacacional_pct ?? PRIMA_VACACIONAL_PCT;
  const pay = vacationPay(daysAvailable, employee.daily_rate, primaPct);

  return (
    <main className="mx-auto w-full max-w-[760px] bg-white px-6 py-10 text-slate-900">
      <style>{`@media print { .print\\:hidden { display: none !important; } body { background: #fff; } }`}</style>

      <Link href="/admin/vacaciones" className="text-[0.85rem] font-semibold text-emerald-700 print:hidden">
        &larr; Volver a Vacaciones y aguinaldo
      </Link>
      <div className="mt-2 flex items-center justify-between">
        <h1 className="font-display text-xl text-slate-900">FarmaLEM &middot; Prima vacacional</h1>
        <PrintButton />
      </div>
      <p className="mt-1 text-[0.84rem] text-slate-500">
        Corte al {fmtDate(today)} &middot; mínimo de ley: {PRIMA_VACACIONAL_PCT}% sobre los días de vacaciones disponibles (Art. 80 LFT), editable
        por empleada.
      </p>

      <section className="mt-8 grid grid-cols-2 gap-4 text-[0.88rem]">
        <div>
          <span className="text-slate-500">Empleada</span>
          <p className="font-semibold text-slate-900">{employee.full_name}</p>
        </div>
        <div>
          <span className="text-slate-500">Turno</span>
          <p className="font-semibold text-slate-900">{employee.shift}</p>
        </div>
        <div>
          <span className="text-slate-500">Fecha de ingreso</span>
          <p className="font-semibold text-slate-900">{employee.hire_date ? fmtDate(employee.hire_date) : "—"}</p>
        </div>
        <div>
          <span className="text-slate-500">Antigüedad</span>
          <p className="font-semibold text-slate-900">{years !== null ? `${years} año${years === 1 ? "" : "s"}` : "—"}</p>
        </div>
      </section>

      <table className="mt-8 w-full border-collapse text-[0.88rem]">
        <tbody>
          <tr className="border-b border-slate-200">
            <td className="py-2 text-slate-700">Días de vacaciones disponibles</td>
            <td className="py-2 text-right font-data tabular-nums text-slate-900">{daysAvailable}</td>
          </tr>
          <tr className="border-b border-slate-200">
            <td className="py-2 text-slate-700">Salario diario</td>
            <td className="py-2 text-right font-data tabular-nums text-slate-900">{fmtMoney(employee.daily_rate)}</td>
          </tr>
          <tr className="border-b border-slate-200">
            <td className="py-2 text-slate-700">Prima vacacional ({primaPct}%)</td>
            <td className="py-2 text-right font-data tabular-nums text-slate-900">{fmtMoney(pay.prima)}</td>
          </tr>
          <tr>
            <td className="py-2 font-bold text-slate-900">Total de prima vacacional a pagar</td>
            <td className="py-2 text-right font-data tabular-nums font-bold text-slate-900">{fmtMoney(pay.prima)}</td>
          </tr>
        </tbody>
      </table>

      <div className="mt-16 flex justify-between gap-8">
        <span className="w-2/5 border-t border-slate-400 pt-1.5 text-center text-[0.8rem] text-slate-500">Firma de empleada</span>
        <span className="w-2/5 border-t border-slate-400 pt-1.5 text-center text-[0.8rem] text-slate-500">Firma de Administración</span>
      </div>
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminSession } from "@/lib/admin-auth";
import { getProfileById } from "@/lib/profiles";
import { getVacationRecord, vacationPay, yearsCompleted } from "@/lib/vacaciones";
import { PrintButton } from "@/components/admin/PrintButton";

export const metadata: Metadata = { title: "Formato de vacaciones" };
export const dynamic = "force-dynamic";

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

function fmtDate(v: string) {
  return new Date(`${v}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" });
}

export default async function FormatoVacacionesPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminSession();
  const { id } = await params;
  const record = await getVacationRecord(id);
  if (!record) notFound();

  const employee = await getProfileById(record.employeeId);
  const pay = vacationPay(record.days, record.dailyRate, record.primaPct);
  const years = employee?.hire_date ? yearsCompleted(employee.hire_date, record.startDate) : null;

  return (
    <main className="mx-auto w-full max-w-[760px] bg-white px-6 py-10 text-slate-900">
      <style>{`@media print { .print\\:hidden { display: none !important; } body { background: #fff; } }`}</style>

      <Link href="/admin/vacaciones" className="text-[0.85rem] font-semibold text-emerald-700 print:hidden">
        &larr; Volver a Vacaciones y aguinaldo
      </Link>
      <div className="mt-2 flex items-center justify-between">
        <h1 className="font-display text-xl text-slate-900">FarmaLEM &middot; Formato de vacaciones</h1>
        <PrintButton />
      </div>

      <section className="mt-8 grid grid-cols-2 gap-4 text-[0.88rem]">
        <div>
          <span className="text-slate-500">Empleada</span>
          <p className="font-semibold text-slate-900">{employee?.full_name ?? "Desconocido"}</p>
        </div>
        <div>
          <span className="text-slate-500">Turno</span>
          <p className="font-semibold text-slate-900">{employee?.shift ?? "—"}</p>
        </div>
        <div>
          <span className="text-slate-500">Fecha de ingreso</span>
          <p className="font-semibold text-slate-900">{employee?.hire_date ? fmtDate(employee.hire_date) : "—"}</p>
        </div>
        <div>
          <span className="text-slate-500">Antigüedad al inicio del periodo</span>
          <p className="font-semibold text-slate-900">{years !== null ? `${years} año${years === 1 ? "" : "s"}` : "—"}</p>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="font-display text-base text-slate-900">Periodo de vacaciones</h2>
        <p className="mt-1 text-[0.88rem] text-slate-700">
          Del {fmtDate(record.startDate)} al {fmtDate(record.endDate)} &middot; <b>{record.days} días</b>
        </p>
      </section>

      <table className="mt-6 w-full border-collapse text-[0.88rem]">
        <tbody>
          <tr className="border-b border-slate-200">
            <td className="py-2 text-slate-700">
              Días de vacaciones ({record.days} &times; {fmtMoney(record.dailyRate)})
            </td>
            <td className="py-2 text-right font-data tabular-nums text-slate-900">{fmtMoney(pay.base)}</td>
          </tr>
          <tr className="border-b border-slate-200">
            <td className="py-2 text-slate-700">Prima vacacional ({record.primaPct}%)</td>
            <td className="py-2 text-right font-data tabular-nums text-slate-900">{fmtMoney(pay.prima)}</td>
          </tr>
          <tr>
            <td className="py-2 font-bold text-slate-900">Total a pagar</td>
            <td className="py-2 text-right font-data tabular-nums font-bold text-slate-900">{fmtMoney(pay.total)}</td>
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

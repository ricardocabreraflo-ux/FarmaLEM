import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminSession } from "@/lib/admin-auth";
import { getProfileById } from "@/lib/profiles";
import { listAttendanceForRange } from "@/lib/attendance";
import { listBonusWeeksStarting, listBonusTiers, earnedBonus, autoGenerateBonusWeeks } from "@/lib/bonuses";
import { mexicoCityToday } from "@/lib/time-clock";
import { addDays, mondayOf } from "@/lib/dates";
import { PrintButton } from "@/components/admin/PrintButton";

export const metadata: Metadata = { title: "Recibo de pago (ticket)" };
export const dynamic = "force-dynamic";

const PAID_STATUSES = new Set(["Asistió", "Cubrió turno", "Día festivo"]);

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

function dayLabel(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("es-MX", { weekday: "short", day: "2-digit" });
}

function rangeLabel(monday: string, sunday: string) {
  const start = new Date(`${monday}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "short" });
  const end = new Date(`${sunday}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
  return `${start} al ${end}`;
}

export default async function ComprobanteTicketPage({ searchParams }: { searchParams: Promise<{ inicio?: string; empleado?: string }> }) {
  const session = await requireAdminSession();
  const { inicio, empleado } = await searchParams;
  if (!empleado) notFound();

  const monday = mondayOf(inicio || mexicoCityToday());
  const sunday = addDays(monday, 6);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  await autoGenerateBonusWeeks(monday.slice(0, 7), session.uid);

  const [employee, attendance, weeks] = await Promise.all([
    getProfileById(empleado),
    listAttendanceForRange(monday, sunday),
    listBonusWeeksStarting(monday),
  ]);
  if (!employee) notFound();

  const empDays = days.map((d) => attendance.find((a) => a.employee_id === employee.id && a.work_date === d) ?? null);
  const salary = empDays.reduce((sum, a) => sum + (a && PAID_STATUSES.has(a.status) ? a.rate : 0), 0);
  const empWeek = weeks.find((w) => w.employee_id === employee.id) ?? null;
  const tiers = empWeek ? await listBonusTiers(empWeek.month) : [];
  const bonus = empWeek ? earnedBonus(empWeek, tiers) : 0;

  return (
    <main className="mx-auto w-[58mm] bg-white px-2 py-4 font-mono text-[11px] leading-snug text-black">
      <style>{`
        @media print {
          @page { size: 58mm auto; margin: 0; }
          .print\\:hidden { display: none !important; }
          body { background: #fff; }
        }
      `}</style>

      <Link href={`/admin/sueldos/comprobante-semanal?inicio=${monday}`} className="text-[11px] font-semibold text-emerald-700 print:hidden">
        &larr; Volver
      </Link>
      <div className="mt-1 print:hidden">
        <PrintButton />
      </div>

      <div className="mt-3 text-center">
        <p className="font-bold uppercase">FarmaLEM</p>
        <p>Recibo de pago</p>
        <p>{rangeLabel(monday, sunday)}</p>
      </div>
      <div className="my-2 border-t border-dashed border-black" />

      <p className="font-bold">{employee.full_name}</p>
      <p>{employee.shift}</p>

      <div className="my-2 border-t border-dashed border-black" />

      {days.map((d, i) => {
        const a = empDays[i];
        const paid = a ? PAID_STATUSES.has(a.status) : false;
        return (
          <div key={d} className="flex justify-between gap-2">
            <span className="capitalize">{dayLabel(d)}</span>
            <span className="text-right tabular-nums">{paid ? fmtMoney(a!.rate) : (a?.status ?? "—")}</span>
          </div>
        );
      })}

      <div className="my-2 border-t border-dashed border-black" />

      <div className="flex justify-between font-bold">
        <span>Sueldo</span>
        <span className="tabular-nums">{fmtMoney(salary)}</span>
      </div>
      <div className="flex justify-between">
        <span>Bono semanal</span>
        <span className="tabular-nums">{fmtMoney(bonus)}</span>
      </div>
      {empWeek && <p className="text-[10px] text-neutral-700">({fmtMoney(empWeek.sales)} en ventas{empWeek.absent ? " · con falta" : ""})</p>}

      <div className="my-2 border-t border-dashed border-black" />

      <div className="flex justify-between text-[13px] font-bold">
        <span>TOTAL</span>
        <span className="tabular-nums">{fmtMoney(salary + bonus)}</span>
      </div>

      <div className="mt-8 border-t border-black pt-1 text-center">Firma de recibido</div>
    </main>
  );
}

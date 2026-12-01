import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/admin-auth";
import { mexicoCityToday } from "@/lib/dates";
import { getProfileById, listProfiles } from "@/lib/profiles";
import { listBonusTiers, listBonusWeeks, earnedBonus, targetForWeek, autoGenerateBonusWeeks } from "@/lib/bonuses";
import { canAccessModule } from "@/lib/panel-modules";
import { AdminShell } from "@/components/admin/AdminShell";
import { MonthPicker } from "@/components/admin/MonthPicker";
import { RecalculateMonthButton } from "@/components/admin/RecalculateMonthButton";

export const metadata: Metadata = { title: "Bonos semanales" };
export const dynamic = "force-dynamic";

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

export default async function BonosPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const session = await requireSession();
  const isAdmin = session.role === "admin";
  const profileForAccess = await getProfileById(session.uid);
  if (!(await canAccessModule("/admin/bonos", isAdmin, profileForAccess?.role_id ?? null))) redirect("/admin");

  const { mes } = await searchParams;
  const month = mes || mexicoCityToday().slice(0, 7);

  // Rellena en automático las semanas de este mes que ya terminaron y
  // todavía no tienen fila — así no hay que esperar a que alguien entre a
  // "Calcular semana" a mano. Es una escritura, así que solo admin la dispara.
  if (isAdmin) await autoGenerateBonusWeeks(month, session.uid);

  const profile = profileForAccess;
  const [employees, allWeeks, tiers] = await Promise.all([listProfiles(), listBonusWeeks(month), listBonusTiers(month)]);
  const nameById = new Map(employees.map((e) => [e.id, e.full_name]));

  // Una vendedora solo ve sus propias semanas, de solo lectura — nunca las de sus compañeras ni las de otros meses ajenas.
  const weeks = isAdmin ? allWeeks : allWeeks.filter((w) => w.employee_id === session.uid);

  const totalEarned = weeks.reduce((sum, w) => sum + earnedBonus(w, tiers), 0);
  const weeksWithBonus = weeks.filter((w) => earnedBonus(w, tiers) > 0).length;
  const weeksLostByAbsence = weeks.filter((w) => w.absent).length;

  return (
    <AdminShell activeHref="/admin/bonos" userName={profile?.full_name ?? "Sin nombre"} userRole={session.role}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-2xl text-admin-ink">Bonos semanales</h1>
        <div className="flex flex-wrap gap-2">
          <Link href={`/admin/bonos/reporte?mes=${month}`} target="_blank" className="rounded-full border border-admin-border px-5 py-2.5 text-[0.85rem] font-semibold text-admin-ink">
            Imprimir
          </Link>
          {isAdmin && (
            <>
              <Link href={`/admin/bonos/metas?mes=${month}`} className="rounded-full border border-admin-border px-5 py-2.5 text-[0.85rem] font-semibold text-admin-ink">
                Configurar metas
              </Link>
              <RecalculateMonthButton month={month} />
              <Link
                href={`/admin/bonos/nuevo?mes=${month}`}
                className="rounded-full bg-admin-primary px-5 py-2.5 text-[0.85rem] font-semibold text-white transition-transform duration-150 ease-out active:scale-[0.97]"
              >
                + Calcular semana
              </Link>
            </>
          )}
        </div>
      </div>
      <p className="mt-1.5 text-[0.86rem] text-admin-ink-soft">Pirámide de cuatro niveles; una falta elimina solamente el bono de esa semana.</p>

      <MonthPicker month={month} basePath="/admin/bonos" />

      <section className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-admin-border bg-admin-surface p-4">
          <span className="text-[0.78rem] text-admin-ink-soft">Bonos ganados</span>
          <p className="mt-1 font-display text-lg text-admin-ink">{fmtMoney(totalEarned)}</p>
        </div>
        <div className="rounded-2xl border border-admin-border bg-admin-surface p-4">
          <span className="text-[0.78rem] text-admin-ink-soft">Semanas con bono</span>
          <p className="mt-1 font-display text-lg text-admin-ink">{weeksWithBonus}</p>
        </div>
        <div className="rounded-2xl border border-admin-border bg-admin-surface p-4">
          <span className="text-[0.78rem] text-admin-ink-soft">Perdidos por ausencia</span>
          <p className="mt-1 font-display text-lg text-admin-ink">{weeksLostByAbsence}</p>
        </div>
      </section>

      <div className="mt-6 flex flex-col gap-5">
        <section className="overflow-hidden rounded-2xl border border-admin-border bg-admin-surface">
          <h2 className="border-b border-admin-border px-5 py-3 font-display text-base text-admin-ink">Resultados semanales</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[0.84rem]">
              <thead>
                <tr className="border-b border-admin-border text-admin-ink-soft">
                  <th className="px-4 py-3 font-medium">Semana</th>
                  <th className="px-4 py-3 font-medium">Empleado</th>
                  <th className="px-4 py-3 text-right font-medium">Ventas</th>
                  <th className="px-4 py-3 text-right font-medium">Meta alcanzada</th>
                  <th className="px-4 py-3 text-right font-medium">Bono</th>
                  <th className="px-4 py-3 font-medium">Resultado</th>
                  {isAdmin && <th className="px-4 py-3"></th>}
                </tr>
              </thead>
              <tbody>
                {weeks.length === 0 && (
                  <tr>
                    <td colSpan={isAdmin ? 7 : 6} className="px-4 py-8 text-center text-admin-ink-soft">
                      Sin semanas calculadas
                    </td>
                  </tr>
                )}
                {weeks.map((w) => {
                  const bonus = earnedBonus(w, tiers);
                  return (
                    <tr key={w.id} className="border-b border-admin-border last:border-0">
                      <td className="px-4 py-3 whitespace-nowrap text-admin-ink-soft">Semana {w.week}</td>
                      <td className="px-4 py-3 whitespace-nowrap font-semibold text-admin-ink">{nameById.get(w.employee_id) ?? "Desconocido"}</td>
                      <td className="px-4 py-3 text-right font-data tabular-nums whitespace-nowrap text-admin-ink">{fmtMoney(w.sales)}</td>
                      <td className="px-4 py-3 text-right font-data tabular-nums whitespace-nowrap text-admin-ink-soft">{bonus > 0 ? fmtMoney(targetForWeek(w, tiers)) : "—"}</td>
                      <td className="px-4 py-3 text-right font-data tabular-nums whitespace-nowrap text-admin-ink">{fmtMoney(bonus)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-1 text-[0.72rem] font-semibold whitespace-nowrap ${
                            w.absent ? "bg-admin-bad-bg text-admin-bad-text" : bonus > 0 ? "bg-admin-ok-bg text-admin-ok-text" : "bg-admin-pending-bg text-admin-pending-text"
                          }`}
                        >
                          {w.absent ? "Falta" : bonus > 0 ? "Nivel alcanzado" : "Sin meta"}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <Link href={`/admin/bonos/${w.id}?mes=${month}`} className="font-semibold text-admin-primary hover:underline">
                            Editar
                          </Link>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-admin-border bg-admin-surface">
          <h2 className="border-b border-admin-border px-5 py-3 font-display text-base text-admin-ink">Pirámide de metas &middot; {month}</h2>
          {tiers.length === 0 ? (
            <p className="px-5 py-8 text-center text-[0.84rem] text-admin-ink-soft">Configura las metas de este mes</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x sm:divide-admin-border">
              {(["Matutino", "Vespertino"] as const).map((shift) => (
                <div key={shift} className="border-t border-admin-border first:border-t-0 sm:border-t-0">
                  <p className="px-4 py-2.5 text-[0.78rem] font-bold text-admin-ink-soft uppercase">{shift}</p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[0.84rem]">
                      <thead>
                        <tr className="border-y border-admin-border text-admin-ink-soft">
                          <th className="px-4 py-2.5 font-medium">Nivel</th>
                          <th className="px-4 py-2.5 text-right font-medium">Meta semanal</th>
                          <th className="px-4 py-2.5 text-right font-medium">Promedio diario</th>
                          <th className="px-4 py-2.5 text-right font-medium">Bono</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tiers
                          .filter((t) => t.shift === shift)
                          .map((t) => (
                            <tr key={t.id} className="border-b border-admin-border last:border-0">
                              <td className="px-4 py-3 text-admin-ink-soft">{t.level}</td>
                              <td className="px-4 py-3 text-right font-data tabular-nums whitespace-nowrap text-admin-ink">{fmtMoney(t.goal)}</td>
                              <td className="px-4 py-3 text-right font-data tabular-nums whitespace-nowrap text-admin-ink-soft">{fmtMoney(t.goal / 7)}</td>
                              <td className="px-4 py-3 text-right font-data tabular-nums whitespace-nowrap text-admin-ink">{fmtMoney(t.bonus)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AdminShell>
  );
}

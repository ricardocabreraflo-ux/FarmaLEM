import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminSession } from "@/lib/admin-auth";
import { getProfileById, listProfiles } from "@/lib/profiles";
import { listEventsForDateRange, mexicoCityToday } from "@/lib/time-clock";
import { addDays, mondayOf } from "@/lib/dates";
import { mapsLink } from "@/lib/geo";
import { AdminShell } from "@/components/admin/AdminShell";
import { PunchActions } from "@/components/admin/PunchActions";

export const metadata: Metadata = { title: "Bitácora del reloj checador" };
export const dynamic = "force-dynamic";

function fmtDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("es-MX", { weekday: "short", day: "2-digit", month: "short" });
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "America/Mexico_City" });
}

function eventDate(iso: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date(iso));
}

export default async function BitacoraRelojPage({ searchParams }: { searchParams: Promise<{ inicio?: string }> }) {
  const session = await requireAdminSession();
  const { inicio } = await searchParams;
  const monday = mondayOf(inicio || mexicoCityToday());
  const sunday = addDays(monday, 6);

  const [profile, employees, events] = await Promise.all([getProfileById(session.uid), listProfiles(), listEventsForDateRange(monday, sunday)]);
  const nameById = new Map(employees.map((e) => [e.id, e.full_name]));
  const hasConfirmPin = !!profile?.confirm_pin_hash;

  const rangeLabel = `${new Date(`${monday}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "short" })} al ${new Date(
    `${sunday}T12:00:00`,
  ).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" })}`;

  return (
    <AdminShell activeHref="/admin/reloj" userName={profile?.full_name ?? "Sin nombre"} userRole={session.role}>
      <h1 className="font-display text-2xl text-admin-ink">Bitácora del reloj checador</h1>
      <p className="mt-1.5 text-[0.86rem] text-admin-ink-soft">Cada Entrada/Salida marcada desde el reloj checador · {rangeLabel}</p>

      <Link href="/admin/reloj/semana" className="mt-2 inline-block text-[0.85rem] font-semibold text-admin-primary hover:underline">
        Ver reporte semanal de entradas (para pagar la semana) &rarr;
      </Link>
      <Link href="/admin/reloj/sesiones" className="mt-1 block text-[0.85rem] font-semibold text-admin-primary hover:underline">
        Ver historial de inicios de sesión (hora, ubicación y equipo) &rarr;
      </Link>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Link href={`/admin/reloj/bitacora?inicio=${addDays(monday, -7)}`} className="rounded-full border border-admin-border px-4 py-2 text-[0.82rem] font-semibold text-admin-ink">
          &larr; Semana anterior
        </Link>
        <Link href="/admin/reloj/bitacora" className="rounded-full border border-admin-border px-4 py-2 text-[0.82rem] font-semibold text-admin-ink">
          Semana actual
        </Link>
        <Link href={`/admin/reloj/bitacora?inicio=${addDays(monday, 7)}`} className="rounded-full border border-admin-border px-4 py-2 text-[0.82rem] font-semibold text-admin-ink">
          Semana siguiente &rarr;
        </Link>
      </div>

      <section className="mt-5 overflow-hidden rounded-2xl border border-admin-border bg-admin-surface">
        {events.length === 0 ? (
          <p className="px-5 py-8 text-center text-admin-ink-soft">Sin movimientos esta semana.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[0.86rem]">
              <thead>
                <tr className="border-b border-admin-border text-admin-ink-soft">
                  <th className="px-5 py-3 font-medium">Día</th>
                  <th className="px-5 py-3 font-medium">Hora</th>
                  <th className="px-5 py-3 font-medium">Empleado</th>
                  <th className="px-5 py-3 font-medium">Movimiento</th>
                  <th className="px-5 py-3 font-medium">Puntualidad</th>
                  <th className="px-5 py-3 font-medium">Ubicación</th>
                  <th className="px-5 py-3 font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id} className="border-b border-admin-border last:border-0">
                    <td className="px-5 py-3 text-admin-ink-soft capitalize">{fmtDate(eventDate(e.occurred_at))}</td>
                    <td className="px-5 py-3 font-data tabular-nums text-admin-ink-soft">{fmtTime(e.occurred_at)}</td>
                    <td className="px-5 py-3 font-semibold text-admin-ink">{nameById.get(e.employee_id) ?? "Desconocido"}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[0.76rem] font-semibold ${
                          e.event_type === "Entrada" ? "bg-admin-ok-bg text-admin-ok-text" : "bg-admin-pending-bg text-admin-pending-text"
                        }`}
                      >
                        {e.event_type}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      {e.event_type === "Entrada" ? (
                        e.is_late == null ? (
                          "—"
                        ) : e.is_late ? (
                          <span className="rounded-full bg-admin-bad-bg px-2.5 py-1 text-[0.76rem] font-semibold text-admin-bad-text">
                            Retardo {e.late_minutes} min
                          </span>
                        ) : (
                          <span className="text-admin-ink-soft">A tiempo</span>
                        )
                      ) : e.is_early_exit == null ? (
                        "—"
                      ) : e.is_early_exit ? (
                        <span className="rounded-full bg-admin-bad-bg px-2.5 py-1 text-[0.76rem] font-semibold text-admin-bad-text">
                          Salida {e.early_exit_minutes} min antes
                        </span>
                      ) : (
                        <span className="text-admin-ink-soft">A tiempo</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      {e.latitude != null && e.longitude != null ? (
                        <a href={mapsLink(e.latitude, e.longitude)} target="_blank" rel="noreferrer" className="font-semibold text-admin-primary hover:underline">
                          {e.location_source === "gps" ? "Ver ubicación exacta" : "Ver ciudad aproximada"}
                        </a>
                      ) : e.ip_city ? (
                        <span className="text-admin-ink-soft">
                          {e.ip_city}
                          {e.ip_region ? `, ${e.ip_region}` : ""}
                        </span>
                      ) : (
                        <span className="text-admin-ink-soft">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <PunchActions eventId={e.id} occurredAt={e.occurred_at} hasConfirmPin={hasConfirmPin} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminShell>
  );
}

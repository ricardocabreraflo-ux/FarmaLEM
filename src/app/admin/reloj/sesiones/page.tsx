import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminSession } from "@/lib/admin-auth";
import { getProfileById, listProfiles } from "@/lib/profiles";
import { listLoginHistory } from "@/lib/login-history";
import { mapsLink } from "@/lib/geo";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata: Metadata = { title: "Inicios de sesión" };
export const dynamic = "force-dynamic";

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString("es-MX", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" });
}

export default async function SesionesPage() {
  const session = await requireAdminSession();
  const [profile, employees, rows] = await Promise.all([getProfileById(session.uid), listProfiles(), listLoginHistory()]);
  const nameById = new Map(employees.map((e) => [e.id, e.full_name]));

  return (
    <AdminShell activeHref="/admin/reloj/sesiones" userName={profile?.full_name ?? "Sin nombre"} userRole={session.role}>
      <h1 className="font-display text-2xl text-admin-ink">Inicios de sesión</h1>
      <p className="mt-1.5 text-[0.86rem] text-admin-ink-soft">A qué hora, desde dónde y en qué equipo entró cada quien al panel (solo el equipo, no administración).</p>

      <Link href="/admin/reloj/bitacora" className="mt-2 inline-block text-[0.85rem] font-semibold text-admin-primary hover:underline">
        ← Volver a la bitácora del reloj checador
      </Link>

      <section className="mt-5 overflow-hidden rounded-2xl border border-admin-border bg-admin-surface">
        {rows.length === 0 ? (
          <p className="px-5 py-8 text-center text-admin-ink-soft">Sin inicios de sesión registrados todavía.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[0.86rem]">
              <thead>
                <tr className="border-b border-admin-border text-admin-ink-soft">
                  <th className="px-5 py-3 font-medium">Fecha y hora</th>
                  <th className="px-5 py-3 font-medium">Empleada</th>
                  <th className="px-5 py-3 font-medium">Cómo entró</th>
                  <th className="px-5 py-3 font-medium">Equipo</th>
                  <th className="px-5 py-3 font-medium">Ubicación</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-admin-border last:border-0">
                    <td className="px-5 py-3 font-data tabular-nums text-admin-ink-soft">{fmtDateTime(r.occurred_at)}</td>
                    <td className="px-5 py-3 font-semibold text-admin-ink">{nameById.get(r.employee_id) ?? "Desconocida"}</td>
                    <td className="px-5 py-3 text-admin-ink-soft">{r.method === "pin" ? "PIN rápido" : "Usuario y contraseña"}</td>
                    <td className="px-5 py-3 text-admin-ink-soft">{r.device_label ?? "—"}</td>
                    <td className="px-5 py-3">
                      {r.latitude != null && r.longitude != null ? (
                        <a href={mapsLink(r.latitude, r.longitude)} target="_blank" rel="noreferrer" className="font-semibold text-admin-primary hover:underline">
                          {r.location_source === "gps" ? "Ver ubicación exacta" : "Ver ciudad aproximada"}
                        </a>
                      ) : r.ip_city ? (
                        <span className="text-admin-ink-soft">
                          {r.ip_city}
                          {r.ip_region ? `, ${r.ip_region}` : ""}
                        </span>
                      ) : (
                        <span className="text-admin-ink-soft">—</span>
                      )}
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

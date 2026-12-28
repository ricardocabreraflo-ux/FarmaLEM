"use client";

import { useState, useTransition } from "react";
import { punchForSession } from "@/app/admin/reloj/actions";
import { getClientLocation } from "@/lib/client-geo";
import { LatenessNotice } from "@/components/admin/LatenessNotice";
import { EarlyExitNotice } from "@/components/admin/EarlyExitNotice";
import { SalidaLatenessPopup } from "@/components/admin/SalidaLatenessPopup";
import { PaydayBreakdownPopup } from "@/components/admin/PaydayBreakdownPopup";

type EventInfo = {
  type: "Entrada" | "Salida";
  time: string;
  isLate?: boolean | null;
  lateMinutes?: number | null;
  weeklyLateCount?: number | null;
  isEarlyExit?: boolean | null;
  earlyExitMinutes?: number | null;
} | null;

type SalidaAnnouncement = { lateCount: number; chargeableCount: number; totalCharge: number } | null;
type PaydayAnnouncement = { salary: number; latenessCharge: number; total: number } | null;

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" });
}

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

/**
 * Marca la Entrada/Salida de quien ya inició sesión, sin volver a pedir PIN
 * (ese PIN ya se usó para entrar desde /admin/turno). Muestra siempre la
 * última marca del día para que no se vuelva a marcar por duda o confusión.
 */
export function PunchPanel({
  employeeName,
  initialLastEvent,
  salidaAnnouncement,
  paydayAnnouncement,
}: {
  employeeName: string;
  initialLastEvent: EventInfo;
  salidaAnnouncement?: SalidaAnnouncement;
  paydayAnnouncement?: PaydayAnnouncement;
}) {
  const [lastEvent, setLastEvent] = useState<EventInfo>(initialLastEvent);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const nextType: "Entrada" | "Salida" = !lastEvent || lastEvent.type === "Salida" ? "Entrada" : "Salida";

  function punch() {
    setError(null);
    startTransition(async () => {
      const location = await getClientLocation();
      const res = await punchForSession(location);
      if (res.ok && res.type && res.time) {
        setLastEvent({
          type: res.type,
          time: res.time,
          isLate: res.isLate,
          lateMinutes: res.lateMinutes,
          weeklyLateCount: res.weeklyLateCount,
          isEarlyExit: res.isEarlyExit,
          earlyExitMinutes: res.earlyExitMinutes,
        });
      } else {
        setError(res.error ?? "No se pudo registrar.");
      }
    });
  }

  return (
    <div className="w-full rounded-2xl border border-admin-border bg-admin-surface p-5 text-center">
      <p className="text-[0.85rem] text-admin-ink-soft">{employeeName}</p>
      {lastEvent ? (
        <>
          <p className="mt-1 text-[0.9rem] font-semibold text-admin-ok-text">
            Ya marcaste tu {lastEvent.type} a las {fmtTime(lastEvent.time)}
          </p>
          {lastEvent.type === "Entrada" ? (
            <LatenessNotice isLate={lastEvent.isLate} lateMinutes={lastEvent.lateMinutes} weeklyLateCount={lastEvent.weeklyLateCount} />
          ) : (
            <EarlyExitNotice isEarlyExit={lastEvent.isEarlyExit} earlyExitMinutes={lastEvent.earlyExitMinutes} />
          )}
        </>
      ) : (
        <p className="mt-1 text-[0.9rem] text-admin-ink-soft">Aún no marcas tu entrada hoy.</p>
      )}

      {nextType === "Salida" && paydayAnnouncement && (
        <PaydayBreakdownPopup salary={paydayAnnouncement.salary} latenessCharge={paydayAnnouncement.latenessCharge} total={paydayAnnouncement.total} />
      )}

      {nextType === "Salida" && salidaAnnouncement && (
        <>
          {!paydayAnnouncement && (
            <SalidaLatenessPopup
              lateCount={salidaAnnouncement.lateCount}
              chargeableCount={salidaAnnouncement.chargeableCount}
              totalCharge={salidaAnnouncement.totalCharge}
            />
          )}
          <div
            className={`mt-3 rounded-xl border px-3 py-2.5 text-[0.84rem] font-semibold ${
              salidaAnnouncement.chargeableCount > 0 ? "border-admin-bad-text/30 bg-admin-bad-bg text-admin-bad-text" : "border-admin-border bg-admin-primary-soft text-admin-ink"
            }`}
          >
            {salidaAnnouncement.chargeableCount > 0
              ? `Antes de marcar tu salida: esta semana llevas ${salidaAnnouncement.lateCount} retardo${salidaAnnouncement.lateCount === 1 ? "" : "s"}, se te va a descontar ${fmtMoney(salidaAnnouncement.totalCharge)} por los minutos tarde desde tu 3er retardo.`
              : salidaAnnouncement.lateCount > 0
                ? `Antes de marcar tu salida: llevas ${salidaAnnouncement.lateCount} retardo${salidaAnnouncement.lateCount === 1 ? "" : "s"} esta semana, pero sin descuento todavía.`
                : "Antes de marcar tu salida: no tuviste retardos esta semana, no hay descuento."}
          </div>
        </>
      )}

      {error && <p className="mt-2 text-[0.85rem] font-semibold text-admin-bad-text">{error}</p>}

      <button
        type="button"
        disabled={pending}
        onClick={punch}
        className="mt-4 w-full rounded-2xl bg-admin-primary px-6 py-4 text-[1.05rem] font-bold text-white transition-transform duration-150 ease-out active:scale-[0.97] disabled:opacity-60"
      >
        {pending ? "Registrando…" : `Marcar mi ${nextType}`}
      </button>
    </div>
  );
}

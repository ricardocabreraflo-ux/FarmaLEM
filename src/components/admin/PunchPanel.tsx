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

const PIN_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "borrar", "0", "enviar"];

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" });
}

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

/**
 * Marca la Entrada/Salida de quien ya inició sesión. Pide el PIN corto antes
 * de registrar — así, si el equipo se quedó con la sesión de otro turno
 * abierta, un clic por error no le marca la entrada a quien no es. Muestra
 * siempre la última marca del día para que no se vuelva a marcar por duda.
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
  const [askingPin, setAskingPin] = useState(false);
  const [pin, setPin] = useState("");

  const nextType: "Entrada" | "Salida" = !lastEvent || lastEvent.type === "Salida" ? "Entrada" : "Salida";

  function startPunch() {
    setError(null);
    setPin("");
    setAskingPin(true);
  }

  function cancelPunch() {
    setAskingPin(false);
    setPin("");
    setError(null);
  }

  function pressKey(key: string) {
    if (pending) return;
    if (key === "borrar") return setPin((p) => p.slice(0, -1));
    if (key === "enviar") return submitPin(pin);
    if (pin.length < 6) setPin((p) => p + key);
  }

  function submitPin(value: string) {
    if (!value) return;
    setError(null);
    startTransition(async () => {
      const location = await getClientLocation();
      const res = await punchForSession(location, value);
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
        setAskingPin(false);
        setPin("");
      } else {
        setError(res.error ?? "No se pudo registrar.");
        setPin("");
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

      {askingPin ? (
        <div className="mt-4">
          <p className="text-[0.84rem] text-admin-ink-soft">Captura tu PIN para confirmar tu {nextType.toLowerCase()}.</p>
          <div className="mt-2 flex h-14 w-full items-center justify-center gap-3 rounded-2xl border border-admin-border bg-admin-input-bg text-2xl tracking-[0.6em] text-admin-ink">
            {"•".repeat(pin.length) || <span className="text-admin-ink-soft">&nbsp;</span>}
          </div>
          <div className="mt-3 grid w-full grid-cols-3 gap-3">
            {PIN_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                disabled={pending}
                onClick={() => pressKey(key)}
                className={`flex h-14 items-center justify-center rounded-2xl text-xl font-bold transition-transform duration-150 ease-out active:scale-95 disabled:opacity-60 ${
                  key === "enviar"
                    ? "bg-admin-primary text-white"
                    : key === "borrar"
                      ? "border border-admin-border text-admin-ink-soft"
                      : "border border-admin-border bg-admin-surface text-admin-ink"
                }`}
              >
                {key === "borrar" ? "⌫" : key === "enviar" ? "OK" : key}
              </button>
            ))}
          </div>
          <button type="button" onClick={cancelPunch} disabled={pending} className="mt-3 text-[0.82rem] font-semibold text-admin-ink-soft hover:underline disabled:opacity-60">
            Cancelar
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={startPunch}
          className="mt-4 w-full rounded-2xl bg-admin-primary px-6 py-4 text-[1.05rem] font-bold text-white transition-transform duration-150 ease-out active:scale-[0.97]"
        >
          Marcar mi {nextType}
        </button>
      )}
    </div>
  );
}

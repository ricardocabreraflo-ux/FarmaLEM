"use client";

import { useState } from "react";

interface Props {
  lateCount: number;
  chargeableCount: number;
  totalCharge: number;
}

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

/**
 * Popup grande que se abre solo, a un lado de la pantalla, al entrar al
 * panel cuando hoy es el último día de trabajo de la semana y todavía no
 * marca su Salida — para que no se les pase por alto cuánto se les va a
 * descontar por sus retardos antes de irse. Se cierra con "Entendido"; el
 * aviso más chico debajo del botón se queda de respaldo por si lo cierran
 * sin leerlo.
 */
export function SalidaLatenessPopup({ lateCount, chargeableCount, totalCharge }: Props) {
  const [open, setOpen] = useState(true);
  if (!open) return null;

  const hasCharge = chargeableCount > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 sm:justify-end sm:pr-10">
      <div className="w-full max-w-[400px] rounded-3xl bg-admin-surface p-7 text-center shadow-2xl">
        <div className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full text-5xl ${hasCharge ? "bg-admin-bad-bg" : "bg-admin-ok-bg"}`}>
          {hasCharge ? "💸" : "✅"}
        </div>
        <h2 className="mt-4 font-display text-2xl text-admin-ink">Antes de marcar tu salida</h2>

        {hasCharge ? (
          <p className="mt-3 text-[1.1rem] leading-relaxed text-admin-ink">
            Esta semana llevas <strong>{lateCount}</strong> retardo{lateCount === 1 ? "" : "s"}. Se te va a descontar
            <br />
            <strong className="text-3xl text-admin-bad-text">{fmtMoney(totalCharge)}</strong>
            <br />
            por los minutos tarde desde tu 3er retardo.
          </p>
        ) : lateCount > 0 ? (
          <p className="mt-3 text-[1.1rem] leading-relaxed text-admin-ink">
            Esta semana llevas <strong>{lateCount}</strong> retardo{lateCount === 1 ? "" : "s"}, pero todavía sin descuento.
          </p>
        ) : (
          <p className="mt-3 text-[1.1rem] leading-relaxed text-admin-ink">No tuviste retardos esta semana — sin descuento.</p>
        )}

        <button
          type="button"
          onClick={() => setOpen(false)}
          className="mt-6 w-full rounded-2xl bg-admin-primary px-6 py-4 text-[1.05rem] font-bold text-white transition-transform duration-150 ease-out active:scale-[0.97]"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";

interface Props {
  salary: number;
  latenessCharge: number;
  total: number;
}

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

/**
 * Popup grande que se abre solo, 2 horas antes de que termine la jornada en
 * el último día de trabajo de la semana (el día de pago), con el desglose
 * completo de lo que se va a cobrar: sueldo semanal, descuento por retardo
 * (si acaso) y total a pagar. Reemplaza al popup de solo-retardos de ese
 * mismo momento para no encimar dos avisos — ver /admin/reloj/page.tsx.
 */
export function PaydayBreakdownPopup({ salary, latenessCharge, total }: Props) {
  const [open, setOpen] = useState(true);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 sm:justify-end sm:pr-10">
      <div className="w-full max-w-[400px] rounded-3xl bg-admin-surface p-7 text-center shadow-2xl">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-admin-primary-soft text-5xl">🧾</div>
        <h2 className="mt-4 font-display text-2xl text-admin-ink">Hoy es tu día de pago</h2>
        <p className="mt-1.5 text-[0.9rem] text-admin-ink-soft">Así se calcula lo que vas a cobrar esta semana.</p>

        <div className="mt-5 flex flex-col gap-3 text-left">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-admin-border px-4 py-3">
            <span className="flex items-center gap-2 text-[0.92rem] font-semibold text-admin-ink">
              <span className="text-xl">💰</span> Sueldo semanal
            </span>
            <span className="font-data tabular-nums text-[1.05rem] font-bold text-admin-ink">{fmtMoney(salary)}</span>
          </div>

          {latenessCharge > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-admin-bad-text/30 bg-admin-bad-bg px-4 py-3">
              <span className="flex items-center gap-2 text-[0.92rem] font-semibold text-admin-bad-text">
                <span className="text-xl">⏰</span> Descuento por retardo
              </span>
              <span className="font-data tabular-nums text-[1.05rem] font-bold text-admin-bad-text">-{fmtMoney(latenessCharge)}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 rounded-xl bg-admin-ok-bg px-4 py-3">
            <span className="flex items-center gap-2 text-[0.92rem] font-semibold text-admin-ok-text">
              <span className="text-xl">✅</span> Total a pagar
            </span>
            <span className="font-data tabular-nums text-[1.25rem] font-bold text-admin-ok-text">{fmtMoney(total)}</span>
          </div>
        </div>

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

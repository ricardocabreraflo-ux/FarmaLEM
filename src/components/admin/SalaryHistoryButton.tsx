"use client";

import { useState } from "react";

function fmtDateTime(iso: string) {
  const d = new Date(iso);
  const date = d.toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
  const time = d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
  return `${date}, ${time}`;
}

export interface SalaryHistoryRow {
  fullName: string;
  changes: { id: string; createdAt: string; detail: string; changedByName: string }[];
}

function ClockIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function SalaryHistoryButton({ row }: { row: SalaryHistoryRow }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`Historial de sueldo de ${row.fullName}`}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-admin-border text-admin-ink-soft hover:bg-admin-bg"
      >
        <ClockIcon className="h-4 w-4" />
      </button>
      {open && <SalaryHistoryModal row={row} onClose={() => setOpen(false)} />}
    </>
  );
}

function SalaryHistoryModal({ row, onClose }: { row: SalaryHistoryRow; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" onClick={onClose}>
      <div className="w-full max-w-[560px] rounded-2xl bg-admin-surface p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg text-admin-ink">Historial de sueldo</h2>
            <p className="mt-0.5 text-[0.84rem] text-admin-ink-soft">{row.fullName}</p>
          </div>
          <button type="button" onClick={onClose} className="text-[0.85rem] font-semibold text-admin-ink-soft hover:underline">
            Cerrar
          </button>
        </div>

        {row.changes.length === 0 ? (
          <p className="mt-4 text-[0.84rem] text-admin-ink-soft">Sin cambios de salario registrados todavía.</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-lg border border-admin-border">
            <table className="w-full text-left text-[0.82rem]">
              <thead>
                <tr className="border-b border-admin-border bg-admin-bg/60 text-admin-ink-soft">
                  <th className="px-3 py-2 font-medium">Fecha</th>
                  <th className="px-3 py-2 font-medium">Cambio</th>
                  <th className="px-3 py-2 font-medium">Quién lo hizo</th>
                </tr>
              </thead>
              <tbody>
                {row.changes.map((c) => (
                  <tr key={c.id} className="border-b border-admin-border last:border-0">
                    <td className="whitespace-nowrap px-3 py-2 text-admin-ink-soft">{fmtDateTime(c.createdAt)}</td>
                    <td className="px-3 py-2 font-data tabular-nums font-semibold text-admin-ink">{c.detail.split(":").slice(1).join(":").trim()}</td>
                    <td className="px-3 py-2 text-admin-ink-soft">{c.changedByName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

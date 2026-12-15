"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deleteVacationRecordAction } from "@/app/admin/vacaciones/actions";

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

function fmtDate(v: string) {
  return new Date(`${v}T12:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
}

interface Money {
  base: number;
  prima: number;
  total: number;
}

export interface VacationLedgerRow {
  employeeId: string;
  fullName: string;
  daysAvailable: number;
  records: { id: string; startDate: string; endDate: string; days: number; pay: Money }[];
}

function TableIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <line x1="9" y1="10" x2="9" y2="20" />
    </svg>
  );
}

export function VacationLedgerButton({ row }: { row: VacationLedgerRow }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`Días de vacaciones de ${row.fullName}`}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-admin-border text-admin-ink-soft hover:bg-admin-bg"
      >
        <TableIcon className="h-4 w-4" />
      </button>
      {open && <VacationLedgerModal row={row} onClose={() => setOpen(false)} />}
    </>
  );
}

function VacationLedgerModal({ row, onClose }: { row: VacationLedgerRow; onClose: () => void }) {
  const router = useRouter();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

  function runDelete(id: string) {
    setBusy(true);
    startTransition(async () => {
      await deleteVacationRecordAction(id);
      setBusy(false);
      setDeletingId(null);
      router.refresh();
    });
  }

  const totalTaken = row.records.reduce((sum, r) => sum + r.days, 0);
  const cumulativeEntitled = row.daysAvailable + totalTaken;
  const sorted = [...row.records].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const ledger = sorted.reduce<{ record: (typeof sorted)[number]; balance: number }[]>((acc, r) => {
    const prevBalance = acc.length > 0 ? acc[acc.length - 1].balance : cumulativeEntitled;
    return [...acc, { record: r, balance: prevBalance - r.days }];
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" onClick={onClose}>
      <div className="w-full max-w-[640px] rounded-2xl bg-admin-surface p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg text-admin-ink">Control de vacaciones</h2>
            <p className="mt-0.5 text-[0.84rem] text-admin-ink-soft">{row.fullName}</p>
          </div>
          <button type="button" onClick={onClose} className="text-[0.85rem] font-semibold text-admin-ink-soft hover:underline">
            Cerrar
          </button>
        </div>

        {row.records.length === 0 ? (
          <p className="mt-4 text-[0.84rem] text-admin-ink-soft">
            Sin vacaciones registradas todavía. Tiene <b className="text-admin-ink">{row.daysAvailable}</b> días disponibles.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-lg border border-admin-border">
            <table className="w-full text-left text-[0.82rem]">
              <thead>
                <tr className="border-b border-admin-border bg-admin-bg/60 text-admin-ink-soft">
                  <th className="px-3 py-2 font-medium">Periodo</th>
                  <th className="px-3 py-2 text-right font-medium">Días tomados</th>
                  <th className="px-3 py-2 text-right font-medium">Saldo restante</th>
                  <th className="px-3 py-2 text-right font-medium">Pago</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-admin-border">
                  <td className="px-3 py-2 text-admin-ink-soft" colSpan={2}>
                    Días acumulados a la fecha
                  </td>
                  <td className="px-3 py-2 text-right font-data tabular-nums font-semibold text-admin-ink">{cumulativeEntitled}</td>
                  <td></td>
                  <td></td>
                </tr>
                {ledger.map(({ record: r, balance }) => (
                  <tr key={r.id} className="border-b border-admin-border last:border-0">
                    <td className="px-3 py-2 text-admin-ink">
                      {fmtDate(r.startDate)} al {fmtDate(r.endDate)}
                    </td>
                    <td className="px-3 py-2 text-right font-data tabular-nums text-admin-ink">{r.days}</td>
                    <td className="px-3 py-2 text-right font-data tabular-nums font-semibold text-admin-ink">{balance}</td>
                    <td className="px-3 py-2 text-right font-data tabular-nums text-admin-ink">{fmtMoney(r.pay.total)}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-3 whitespace-nowrap">
                        <Link href={`/admin/vacaciones/${r.id}/imprimir`} target="_blank" className="font-semibold text-admin-primary hover:underline">
                          Imprimir
                        </Link>
                        {deletingId === r.id ? (
                          <span className="flex items-center gap-2">
                            <span className="text-admin-bad-text">¿Borrar?</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => runDelete(r.id)}
                              className="font-semibold text-admin-bad-text hover:underline disabled:opacity-60"
                            >
                              Sí
                            </button>
                            <button type="button" onClick={() => setDeletingId(null)} className="text-admin-ink-soft hover:underline">
                              No
                            </button>
                          </span>
                        ) : (
                          <button type="button" onClick={() => setDeletingId(r.id)} className="font-semibold text-admin-bad-text hover:underline">
                            Borrar
                          </button>
                        )}
                      </div>
                    </td>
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

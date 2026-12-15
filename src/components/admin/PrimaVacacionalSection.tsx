"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EditPrimaVacacionalPct } from "@/components/admin/EditPrimaVacacionalPct";
import { EditPrimaVacacionalDias } from "@/components/admin/EditPrimaVacacionalDias";
import { VacationRecordModal } from "@/components/admin/VacationRecordModal";

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

export interface PrimaVacacionalRow {
  employeeId: string;
  fullName: string;
  shift: string;
  dailyRate: number;
  daysAvailable: number;
  proportionalDays: number;
  primaPct: number;
  primaAmount: number;
}

export function PrimaVacacionalSection({ rows }: { rows: PrimaVacacionalRow[] }) {
  const router = useRouter();
  const [modalFor, setModalFor] = useState<PrimaVacacionalRow | null>(null);

  if (rows.length === 0) return null;

  return (
    <section className="mt-6 overflow-hidden rounded-2xl border border-admin-border bg-admin-surface">
      <div className="border-b border-admin-border px-4 py-3.5">
        <h2 className="font-display text-base text-admin-ink">Prima vacacional</h2>
        <p className="mt-0.5 text-[0.78rem] text-admin-ink-soft">
          Lo que llevaría ganado de prima vacacional de forma proporcional a hoy, aunque todavía no cumpla su próximo aniversario — aparte del
          aguinaldo. Los días y el % son editables por empleada aquí mismo. Cada quien tiene su propio recibo para imprimir y firmar.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[0.85rem]">
          <thead>
            <tr className="border-b border-admin-border text-admin-ink-soft">
              <th className="px-4 py-3 font-medium">Empleada</th>
              <th className="px-4 py-3 text-right font-medium">Días (proporcional a hoy)</th>
              <th className="px-4 py-3 text-right font-medium">Prima</th>
              <th className="px-4 py-3 text-right font-medium">Monto</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.employeeId} className="border-b border-admin-border last:border-0">
                <td className="px-4 py-3">
                  <span className="font-semibold text-admin-ink">{row.fullName}</span>
                  <p className="text-[0.76rem] text-admin-ink-soft">{row.shift}</p>
                </td>
                <td className="px-4 py-3 text-right">
                  <span className="block font-data tabular-nums text-admin-ink">{row.proportionalDays.toFixed(2)}</span>
                  <div className="mt-0.5 flex justify-end">
                    <EditPrimaVacacionalDias employeeId={row.employeeId} days={row.proportionalDays} />
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  <span className="block text-admin-ink-soft">{row.primaPct}%</span>
                  <div className="mt-0.5 flex justify-end">
                    <EditPrimaVacacionalPct employeeId={row.employeeId} pct={row.primaPct} />
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-data tabular-nums font-semibold text-admin-ink">{fmtMoney(row.primaAmount)}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-3 whitespace-nowrap">
                    <Link
                      href={`/admin/vacaciones/prima-vacacional/${row.employeeId}/imprimir`}
                      target="_blank"
                      className="font-semibold text-admin-primary hover:underline"
                    >
                      Imprimir
                    </Link>
                    <button
                      type="button"
                      onClick={() => setModalFor(row)}
                      className="rounded-full bg-admin-primary px-4 py-1.5 text-[0.8rem] font-semibold text-white"
                    >
                      Registrar
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalFor && (
        <VacationRecordModal
          employeeId={modalFor.employeeId}
          fullName={modalFor.fullName}
          dailyRate={modalFor.dailyRate}
          daysAvailable={modalFor.daysAvailable}
          defaultPrimaPct={modalFor.primaPct}
          onClose={() => setModalFor(null)}
          onSaved={() => {
            setModalFor(null);
            router.refresh();
          }}
        />
      )}
    </section>
  );
}

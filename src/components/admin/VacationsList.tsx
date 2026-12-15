"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deleteVacationRecordAction } from "@/app/admin/vacaciones/actions";
import { VacationRecordModal } from "@/components/admin/VacationRecordModal";
import { EditAguinaldoDays } from "@/components/admin/EditAguinaldoDays";
import { EditPrimaVacacionalPct } from "@/components/admin/EditPrimaVacacionalPct";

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

interface ProportionalVacation {
  anniversaryDate: string;
  entitledDaysAtAnniversary: number;
  daysElapsedInCycle: number;
  cycleLengthDays: number;
  proportionalDays: number;
  pay: Money;
}

interface SavingsFund {
  eligible: boolean;
  anniversaryDate: string | null;
  cycleStart: string | null;
  cycleEnd: string | null;
  weeklyBase: number;
  employeeWeekly: number;
  employerWeekly: number;
  weeksElapsed: number;
  totalWeeks: number;
  accumulatedEmployee: number;
  accumulatedEmployer: number;
  accumulatedTotal: number;
  projectedEmployeeFull: number;
  projectedEmployerFull: number;
  projectedTotalFull: number;
}

export interface EmployeeVacationRow {
  employeeId: string;
  fullName: string;
  shift: string;
  hireDate: string | null;
  dailyRate: number;
  years: number;
  daysThisAnniversary: number;
  daysAvailable: number;
  primaPct: number;
  pendingPay: Money;
  aguinaldoDays: number;
  aguinaldo: { daysWorkedThisYear: number; proportionalDays: number; amount: number };
  proportionalVacation: ProportionalVacation | null;
  savingsFund: SavingsFund;
  records: { id: string; startDate: string; endDate: string; days: number; pay: Money }[];
}

export function VacationsList({ rows, year }: { rows: EmployeeVacationRow[]; year: number }) {
  const router = useRouter();
  const [modalFor, setModalFor] = useState<EmployeeVacationRow | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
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

  if (rows.length === 0) {
    return <p className="mt-6 rounded-2xl border border-admin-border bg-admin-surface px-5 py-8 text-center text-admin-ink-soft">Sin empleadas activas.</p>;
  }

  return (
    <>
      <section className="mt-6 overflow-hidden rounded-2xl border border-admin-border bg-admin-surface">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[0.85rem]">
            <thead>
              <tr className="border-b border-admin-border text-admin-ink-soft">
                <th className="px-4 py-3 font-medium">Empleada</th>
                <th className="px-4 py-3 font-medium">Ingreso</th>
                <th className="px-4 py-3 text-right font-medium">Antigüedad</th>
                <th className="px-4 py-3 text-right font-medium">Días disponibles</th>
                <th className="px-4 py-3 text-right font-medium">Pago si toma todos</th>
                <th className="px-4 py-3 text-right font-medium">Aguinaldo {year}</th>
                <th className="px-4 py-3 text-right font-medium">Fondo de ahorro</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <RowGroup
                  key={row.employeeId}
                  row={row}
                  expanded={expandedId === row.employeeId}
                  onToggleExpand={() => setExpandedId(expandedId === row.employeeId ? null : row.employeeId)}
                  onRegister={() => setModalFor(row)}
                  deletingId={deletingId}
                  onAskDelete={setDeletingId}
                  onConfirmDelete={runDelete}
                  busy={busy}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>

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
    </>
  );
}

function RowGroup({
  row,
  expanded,
  onToggleExpand,
  onRegister,
  deletingId,
  onAskDelete,
  onConfirmDelete,
  busy,
}: {
  row: EmployeeVacationRow;
  expanded: boolean;
  onToggleExpand: () => void;
  onRegister: () => void;
  deletingId: string | null;
  onAskDelete: (id: string | null) => void;
  onConfirmDelete: (id: string) => void;
  busy: boolean;
}) {
  return (
    <>
      <tr className="border-b border-admin-border">
        <td className="px-4 py-3">
          <span className="font-semibold text-admin-ink">{row.fullName}</span>
          <p className="text-[0.76rem] text-admin-ink-soft">{row.shift}</p>
        </td>
        <td className="px-4 py-3 text-admin-ink-soft">{row.hireDate ? fmtDate(row.hireDate) : "—"}</td>
        <td className="px-4 py-3 text-right text-admin-ink-soft">{row.years} año{row.years === 1 ? "" : "s"}</td>
        <td className="px-4 py-3 text-right font-data tabular-nums text-admin-ink">{row.daysAvailable}</td>
        <td className="px-4 py-3 text-right">
          <span className="block font-data tabular-nums text-admin-ink">{fmtMoney(row.pendingPay.total)}</span>
          <div className="mt-0.5 flex justify-end">
            <EditPrimaVacacionalPct employeeId={row.employeeId} pct={row.primaPct} />
          </div>
        </td>
        <td className="px-4 py-3 text-right">
          <span className="block font-data tabular-nums text-admin-ink">{fmtMoney(row.aguinaldo.amount)}</span>
          <div className="mt-0.5 flex justify-end">
            <EditAguinaldoDays employeeId={row.employeeId} days={row.aguinaldoDays} />
          </div>
        </td>
        <td className="px-4 py-3 text-right">
          {row.savingsFund.eligible ? (
            <span className="font-data tabular-nums text-admin-ink">{fmtMoney(row.savingsFund.accumulatedTotal)}</span>
          ) : (
            <span className="text-[0.76rem] text-admin-ink-soft">Inicia {row.savingsFund.cycleStart ? fmtDate(row.savingsFund.cycleStart) : "—"}</span>
          )}
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center justify-end gap-3 whitespace-nowrap">
            <button type="button" onClick={onToggleExpand} className="text-[0.8rem] font-semibold text-admin-ink-soft hover:underline">
              {expanded ? "Ocultar cálculo" : "Ver cálculo"}
            </button>
            <button type="button" onClick={onRegister} className="rounded-full bg-admin-primary px-4 py-1.5 text-[0.8rem] font-semibold text-white">
              Registrar
            </button>
          </div>
        </td>
      </tr>
      {expanded && (
        <tr className="border-b border-admin-border bg-admin-bg/40">
          <td colSpan={8} className="px-4 py-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="rounded-xl border border-admin-border bg-admin-surface p-3.5 text-[0.82rem]">
                <h4 className="font-semibold text-admin-ink">Cómo se calculó el aguinaldo</h4>
                <ul className="mt-1.5 flex flex-col gap-1 text-admin-ink-soft">
                  <li>
                    Salario diario usado como base: <b className="text-admin-ink">{fmtMoney(row.dailyRate)}</b>
                  </li>
                  <li>
                    Días de aguinaldo (editable arriba): <b className="text-admin-ink">{row.aguinaldoDays}</b>
                  </li>
                  <li>
                    Días trabajados en el año: <b className="text-admin-ink">{row.aguinaldo.daysWorkedThisYear}</b> de 365
                  </li>
                  <li>
                    Proporcional: {row.aguinaldo.daysWorkedThisYear} ÷ 365 &times; {row.aguinaldoDays} días ={" "}
                    <b className="font-data tabular-nums text-admin-ink">{row.aguinaldo.proportionalDays.toFixed(2)} días</b>
                  </li>
                  <li>
                    Monto: {row.aguinaldo.proportionalDays.toFixed(2)} &times; {fmtMoney(row.dailyRate)} ={" "}
                    <b className="font-data tabular-nums text-admin-ink">{fmtMoney(row.aguinaldo.amount)}</b>
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-admin-border bg-admin-surface p-3.5 text-[0.82rem]">
                <h4 className="font-semibold text-admin-ink">Vacaciones proporcionales a hoy</h4>
                {row.proportionalVacation ? (
                  <ul className="mt-1.5 flex flex-col gap-1 text-admin-ink-soft">
                    <li>
                      Prima vacacional de esta empleada (editable arriba): <b className="text-admin-ink">{row.primaPct}%</b>
                    </li>
                    <li>
                      Si cumple su próximo aniversario ({fmtDate(row.proportionalVacation.anniversaryDate)}), le tocarán{" "}
                      <b className="text-admin-ink">{row.proportionalVacation.entitledDaysAtAnniversary} días</b> completos
                    </li>
                    <li>
                      Lleva <b className="text-admin-ink">{row.proportionalVacation.daysElapsedInCycle}</b> de {row.proportionalVacation.cycleLengthDays} días de
                      ese ciclo
                    </li>
                    <li>
                      Proporcional a hoy: {row.proportionalVacation.daysElapsedInCycle} ÷ {row.proportionalVacation.cycleLengthDays} &times;{" "}
                      {row.proportionalVacation.entitledDaysAtAnniversary} ={" "}
                      <b className="font-data tabular-nums text-admin-ink">{row.proportionalVacation.proportionalDays.toFixed(2)} días</b>
                    </li>
                    <li>
                      Pago si se le liquidara hoy: {row.proportionalVacation.proportionalDays.toFixed(2)} &times; {fmtMoney(row.dailyRate)} +{" "}
                      {row.primaPct}% prima ={" "}
                      <b className="font-data tabular-nums text-admin-ink">{fmtMoney(row.proportionalVacation.pay.total)}</b>
                    </li>
                  </ul>
                ) : (
                  <p className="mt-1.5 text-admin-ink-soft">Sin fecha de ingreso capturada.</p>
                )}
              </div>

              <div className="rounded-xl border border-admin-border bg-admin-surface p-3.5 text-[0.82rem]">
                <h4 className="font-semibold text-admin-ink">Fondo de ahorro</h4>
                {row.savingsFund.anniversaryDate ? (
                  <ul className="mt-1.5 flex flex-col gap-1 text-admin-ink-soft">
                    <li>
                      Arranca el <b className="text-admin-ink">{fmtDate(row.savingsFund.cycleStart!)}</b> (lunes siguiente a cumplir el año, el{" "}
                      {fmtDate(row.savingsFund.anniversaryDate)})
                    </li>
                    <li>
                      Base semanal: {fmtMoney(row.dailyRate)} &times; 7 = <b className="text-admin-ink">{fmtMoney(row.savingsFund.weeklyBase)}</b>
                    </li>
                    <li>
                      Aporte semanal: empleada {fmtMoney(row.savingsFund.employeeWeekly)} + farmacia {fmtMoney(row.savingsFund.employerWeekly)}
                    </li>
                    {row.savingsFund.eligible ? (
                      <li>
                        Lleva <b className="text-admin-ink">{row.savingsFund.weeksElapsed}</b> de {row.savingsFund.totalWeeks} semanas: acumulado{" "}
                        <b className="font-data tabular-nums text-admin-ink">{fmtMoney(row.savingsFund.accumulatedTotal)}</b>
                      </li>
                    ) : (
                      <li>Todavía no le aplica el descuento.</li>
                    )}
                    <li>
                      Si completa las {row.savingsFund.totalWeeks} semanas, recibiría{" "}
                      <b className="font-data tabular-nums text-admin-ink">{fmtMoney(row.savingsFund.projectedTotalFull)}</b>
                    </li>
                  </ul>
                ) : (
                  <p className="mt-1.5 text-admin-ink-soft">Sin fecha de ingreso capturada.</p>
                )}
              </div>
            </div>

            <div className="mt-4">
              <h4 className="text-[0.82rem] font-semibold text-admin-ink">Control de vacaciones tomadas ({row.records.length})</h4>
              {row.records.length === 0 ? (
                <p className="mt-1.5 text-[0.82rem] text-admin-ink-soft">
                  Sin vacaciones registradas todavía. Tiene <b className="text-admin-ink">{row.daysAvailable}</b> días disponibles.
                </p>
              ) : (
                <RecordsLedger row={row} deletingId={deletingId} onAskDelete={onAskDelete} onConfirmDelete={onConfirmDelete} busy={busy} />
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function RecordsLedger({
  row,
  deletingId,
  onAskDelete,
  onConfirmDelete,
  busy,
}: {
  row: EmployeeVacationRow;
  deletingId: string | null;
  onAskDelete: (id: string | null) => void;
  onConfirmDelete: (id: string) => void;
  busy: boolean;
}) {
  const totalTaken = row.records.reduce((sum, r) => sum + r.days, 0);
  const cumulativeEntitled = row.daysAvailable + totalTaken;
  const sorted = [...row.records].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const ledger = sorted.reduce<{ record: (typeof sorted)[number]; balance: number }[]>((acc, r) => {
    const prevBalance = acc.length > 0 ? acc[acc.length - 1].balance : cumulativeEntitled;
    return [...acc, { record: r, balance: prevBalance - r.days }];
  }, []);

  return (
    <div className="mt-1.5 overflow-x-auto rounded-lg border border-admin-border">
      <table className="w-full text-left text-[0.8rem]">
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
                      <button type="button" disabled={busy} onClick={() => onConfirmDelete(r.id)} className="font-semibold text-admin-bad-text hover:underline disabled:opacity-60">
                        Sí
                      </button>
                      <button type="button" onClick={() => onAskDelete(null)} className="text-admin-ink-soft hover:underline">
                        No
                      </button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => onAskDelete(r.id)} className="font-semibold text-admin-bad-text hover:underline">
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
  );
}

"use client";

import { useMemo, useState, useTransition } from "react";
import { createVacationRecordAction } from "@/app/admin/vacaciones/actions";

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
}

function daysBetween(start: string, end: string): number {
  if (!start || !end) return 0;
  const ms = new Date(`${end}T00:00:00`).getTime() - new Date(`${start}T00:00:00`).getTime();
  return Math.max(0, Math.round(ms / 86_400_000) + 1);
}

export function VacationRecordModal({
  employeeId,
  fullName,
  dailyRate,
  daysAvailable,
  defaultPrimaPct,
  onClose,
  onSaved,
}: {
  employeeId: string;
  fullName: string;
  dailyRate: number;
  daysAvailable: number;
  defaultPrimaPct: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [days, setDays] = useState(String(daysBetween(today, today)));
  const [daysTouched, setDaysTouched] = useState(false);
  const [primaPct, setPrimaPct] = useState(String(defaultPrimaPct));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function updateRange(nextStart: string, nextEnd: string) {
    setStartDate(nextStart);
    setEndDate(nextEnd);
    if (!daysTouched) setDays(String(daysBetween(nextStart, nextEnd)));
  }

  const daysNum = Number(days) || 0;
  const primaNum = Number(primaPct) || 0;
  const pay = useMemo(() => {
    const base = daysNum * dailyRate;
    const prima = base * (primaNum / 100);
    return { base, prima, total: base + prima };
  }, [daysNum, dailyRate, primaNum]);

  function submit() {
    setError(null);
    if (!(daysNum > 0)) {
      setError("Los días deben ser mayor a 0.");
      return;
    }
    startTransition(async () => {
      const res = await createVacationRecordAction({ employeeId, startDate, endDate, days: daysNum, dailyRate, primaPct: primaNum });
      if (!res.ok) {
        setError(res.error ?? "No se pudo registrar.");
        return;
      }
      onSaved();
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <div className="w-full max-w-[420px] rounded-2xl bg-admin-surface p-6 shadow-xl">
        <h2 className="font-display text-lg text-admin-ink">Registrar vacaciones</h2>
        <p className="mt-1 text-[0.84rem] text-admin-ink-soft">{fullName}</p>

        <div className="mt-4 flex flex-col gap-3">
          <div className="flex gap-3">
            <label className="flex-1 text-[0.82rem] font-semibold text-admin-ink">
              Desde
              <input
                type="date"
                value={startDate}
                onChange={(e) => updateRange(e.target.value, endDate < e.target.value ? e.target.value : endDate)}
                className="mt-1 w-full rounded-lg border border-admin-border bg-admin-input-bg px-3 py-2 text-admin-ink outline-none"
              />
            </label>
            <label className="flex-1 text-[0.82rem] font-semibold text-admin-ink">
              Hasta
              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => updateRange(startDate, e.target.value)}
                className="mt-1 w-full rounded-lg border border-admin-border bg-admin-input-bg px-3 py-2 text-admin-ink outline-none"
              />
            </label>
          </div>

          <label className="text-[0.82rem] font-semibold text-admin-ink">
            Días de vacaciones
            <input
              type="number"
              min="1"
              value={days}
              onChange={(e) => {
                setDaysTouched(true);
                setDays(e.target.value);
              }}
              className="mt-1 w-full rounded-lg border border-admin-border bg-admin-input-bg px-3 py-2 text-admin-ink outline-none"
            />
          </label>
          <p className="text-[0.76rem] text-admin-ink-soft">Tiene {daysAvailable} días disponibles antes de este registro.</p>

          <label className="text-[0.82rem] font-semibold text-admin-ink">
            Prima vacacional (%)
            <input
              type="number"
              min="0"
              step="0.1"
              value={primaPct}
              onChange={(e) => setPrimaPct(e.target.value)}
              className="mt-1 w-full rounded-lg border border-admin-border bg-admin-input-bg px-3 py-2 text-admin-ink outline-none"
            />
          </label>

          <div className="rounded-xl bg-admin-primary-soft px-4 py-3 text-[0.84rem] text-admin-primary-deep">
            <div className="flex justify-between">
              <span>Días ({fmtMoney(dailyRate)}/día)</span>
              <span className="font-data tabular-nums">{fmtMoney(pay.base)}</span>
            </div>
            <div className="flex justify-between">
              <span>Prima vacacional ({primaNum}%)</span>
              <span className="font-data tabular-nums">{fmtMoney(pay.prima)}</span>
            </div>
            <div className="mt-1 flex justify-between border-t border-admin-primary/30 pt-1 font-bold">
              <span>Total a pagar</span>
              <span className="font-data tabular-nums">{fmtMoney(pay.total)}</span>
            </div>
          </div>

          {error && <p className="rounded-lg bg-admin-bad-bg px-4 py-2 text-[0.82rem] text-admin-bad-text">{error}</p>}
        </div>

        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-full border border-admin-border px-5 py-2.5 text-[0.86rem] font-semibold text-admin-ink-soft">
            Cancelar
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={submit}
            className="rounded-full bg-admin-primary px-6 py-2.5 text-[0.86rem] font-semibold text-white disabled:opacity-60"
          >
            {pending ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { toggleHolidayAction } from "@/app/admin/dias-festivos/actions";

function fmtDate(date: string) {
  const label = new Date(`${date}T12:00:00`).toLocaleDateString("es-MX", { weekday: "long", day: "2-digit", month: "long" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function HolidayYearList({ year, initialHolidays }: { year: string; initialHolidays: string[] }) {
  const [holidays, setHolidays] = useState(initialHolidays);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function quitar(date: string) {
    setError(null);
    setHolidays((prev) => prev.filter((d) => d !== date));
    startTransition(async () => {
      const result = await toggleHolidayAction(date, true);
      if (!result.ok) {
        setError(result.error ?? "No se pudo quitar el día festivo.");
        setHolidays((prev) => [...prev, date].sort());
      }
    });
  }

  return (
    <div className="mt-6">
      <h2 className="font-display text-lg text-admin-ink">Días festivos de {year}</h2>
      {error && <p className="mt-2 rounded-lg bg-admin-bad-bg px-4 py-3 text-[0.82rem] font-semibold text-admin-bad-text">{error}</p>}
      <div className="mt-3 overflow-hidden rounded-2xl border border-admin-border bg-admin-surface">
        {holidays.length === 0 ? (
          <p className="px-5 py-8 text-center text-admin-ink-soft">Sin días festivos marcados en {year}.</p>
        ) : (
          <ul>
            {holidays.map((date) => (
              <li key={date} className="flex items-center justify-between border-b border-admin-border px-5 py-3 text-[0.86rem] last:border-0">
                <span className="font-semibold text-admin-ink">{fmtDate(date)}</span>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => quitar(date)}
                  className="text-[0.82rem] font-semibold text-admin-bad-text hover:underline disabled:opacity-60"
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

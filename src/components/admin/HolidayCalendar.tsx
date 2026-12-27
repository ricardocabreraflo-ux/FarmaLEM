"use client";

import { useState, useTransition } from "react";
import { buildMonthWeeks } from "@/lib/calendar-weeks";
import { toggleHolidayAction } from "@/app/admin/dias-festivos/actions";

const WEEKDAY_LABELS = ["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"];

export function HolidayCalendar({ month, initialHolidays }: { month: string; initialHolidays: string[] }) {
  const [holidays, setHolidays] = useState(new Set(initialHolidays));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const weeks = buildMonthWeeks(month);

  function toggle(date: string) {
    const wasHoliday = holidays.has(date);
    setError(null);
    setHolidays((prev) => {
      const next = new Set(prev);
      if (wasHoliday) next.delete(date);
      else next.add(date);
      return next;
    });
    startTransition(async () => {
      const result = await toggleHolidayAction(date, wasHoliday);
      if (!result.ok) {
        setError(result.error ?? "No se pudo cambiar el día festivo.");
        setHolidays((prev) => {
          const next = new Set(prev);
          if (wasHoliday) next.add(date);
          else next.delete(date);
          return next;
        });
      }
    });
  }

  return (
    <div>
      {error && <p className="mb-3 rounded-lg bg-admin-bad-bg px-4 py-3 text-[0.82rem] font-semibold text-admin-bad-text">{error}</p>}
      <div className="overflow-hidden rounded-2xl border border-admin-border bg-admin-surface">
        <div className="grid grid-cols-7 border-b border-admin-border bg-admin-bg text-center text-[0.72rem] font-semibold text-admin-ink-soft">
          {WEEKDAY_LABELS.map((label) => (
            <div key={label} className="px-2 py-2">
              {label}
            </div>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week.label} className="grid grid-cols-7">
            {week.days.map((day) => {
              const isHoliday = holidays.has(day.date);
              return (
                <button
                  key={day.date}
                  type="button"
                  disabled={pending}
                  onClick={() => toggle(day.date)}
                  className={`flex min-h-[72px] flex-col items-center justify-center gap-1 border-b border-r border-admin-border px-1 py-2 text-[0.8rem] transition-colors last:border-r-0 disabled:opacity-60 ${
                    day.inMonth ? "" : "opacity-30"
                  } ${isHoliday ? "bg-admin-pending-bg text-admin-pending-text" : "hover:bg-admin-bg"}`}
                >
                  <span className="font-semibold">{day.dayNum}</span>
                  {isHoliday && <span className="text-[0.62rem] font-bold">🎉 FESTIVO</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

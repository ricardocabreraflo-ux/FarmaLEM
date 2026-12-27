"use client";

import { useState, useTransition } from "react";
import { toggleLatenessDiscountedAction } from "@/app/admin/sueldos/actions";

/**
 * Check para marcar que ya se le descontó a ese empleado el retardo de esa
 * semana. Si se queda sin marcar, el monto se sigue arrastrando a las
 * semanas siguientes (ver src/lib/time-clock.ts, latenessWeeksThrough).
 */
export function LatenessDiscountCheckbox({
  employeeId,
  employeeName,
  weekStart,
  initialDiscounted,
}: {
  employeeId: string;
  employeeName: string;
  weekStart: string;
  initialDiscounted: boolean;
}) {
  const [discounted, setDiscounted] = useState(initialDiscounted);
  const [pending, startTransition] = useTransition();

  return (
    <label className="flex items-center justify-end gap-2 text-[0.8rem] font-semibold text-admin-ink-soft">
      <span>{discounted ? "Descontado" : "Sin descontar"}</span>
      <input
        type="checkbox"
        checked={discounted}
        disabled={pending}
        onChange={() => {
          const next = !discounted;
          setDiscounted(next);
          startTransition(async () => {
            await toggleLatenessDiscountedAction(employeeId, weekStart, employeeName, discounted);
          });
        }}
        className="h-4 w-4 accent-admin-primary disabled:opacity-60"
      />
    </label>
  );
}

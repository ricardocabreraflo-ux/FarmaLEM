"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updatePrimaVacacionalDiasAction } from "@/app/admin/vacaciones/actions";

export function EditPrimaVacacionalDias({ employeeId, days }: { employeeId: string; days: number }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(days));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setValue(String(days));
          setEditing(true);
        }}
        className="text-[0.72rem] font-semibold text-admin-primary hover:underline"
      >
        {days.toFixed(2)} días · editar
      </button>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <div className="flex items-center gap-2">
        <input
          type="number"
          min="0"
          step="0.01"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-20 rounded-lg border border-admin-border bg-admin-bg px-2.5 py-1.5 text-admin-ink outline-none"
        />
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              const result = await updatePrimaVacacionalDiasAction(employeeId, Number(value || 0));
              if (result.error) {
                setError(result.error);
                return;
              }
              setEditing(false);
              router.refresh();
            })
          }
          className="rounded-full bg-admin-primary px-3.5 py-1.5 text-[0.78rem] font-semibold text-white disabled:opacity-60"
        >
          {pending ? "…" : "Guardar"}
        </button>
        <button type="button" onClick={() => setEditing(false)} className="text-[0.78rem] text-admin-ink-soft">
          Cancelar
        </button>
      </div>
      {error && <p className="max-w-[12rem] text-[0.74rem] text-admin-bad-text">{error}</p>}
    </div>
  );
}

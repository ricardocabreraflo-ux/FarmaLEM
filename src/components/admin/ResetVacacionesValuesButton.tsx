"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { resetVacacionesOverridesAction } from "@/app/admin/vacaciones/actions";

export function ResetVacacionesValuesButton() {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (confirming) {
    return (
      <span className="flex flex-wrap items-center gap-2 rounded-full border border-admin-bad-text/40 bg-admin-bad-bg px-4 py-2 text-[0.82rem]">
        <span className="text-admin-bad-text">¿Regresar días de aguinaldo y % de prima vacacional de todas al mínimo de ley?</span>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await resetVacacionesOverridesAction();
              setConfirming(false);
              router.refresh();
            })
          }
          className="font-semibold text-admin-bad-text hover:underline disabled:opacity-60"
        >
          {pending ? "…" : "Sí, regresar"}
        </button>
        <button type="button" onClick={() => setConfirming(false)} className="text-admin-ink-soft hover:underline">
          Cancelar
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      className="rounded-full border border-admin-border px-5 py-2.5 text-[0.85rem] font-semibold text-admin-ink"
    >
      Regresar valores
    </button>
  );
}

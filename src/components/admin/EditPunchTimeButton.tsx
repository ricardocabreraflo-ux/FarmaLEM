"use client";

import { useState, useTransition } from "react";
import { editPunchTimeAction } from "@/app/admin/reloj/bitacora/actions";

function toLocalInputValue(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function EditPunchTimeButton({ eventId, occurredAt }: { eventId: string; occurredAt: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function startEdit() {
    setValue(toLocalInputValue(occurredAt));
    setError(null);
    setEditing(true);
  }

  function save() {
    setError(null);
    startTransition(async () => {
      const res = await editPunchTimeAction(eventId, value);
      if (res.ok) setEditing(false);
      else setError(res.error ?? "No se pudo guardar.");
    });
  }

  if (!editing) {
    return (
      <button type="button" onClick={startEdit} className="text-[0.78rem] font-semibold text-admin-primary hover:underline">
        Editar hora
      </button>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <input
        type="datetime-local"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="rounded-lg border border-admin-border bg-admin-input-bg px-2 py-1 text-[0.8rem] text-admin-ink"
      />
      {error && <p className="text-[0.76rem] font-semibold text-admin-bad-text">{error}</p>}
      <div className="flex gap-3">
        <button type="button" disabled={pending} onClick={save} className="text-[0.78rem] font-semibold text-admin-primary hover:underline disabled:opacity-60">
          {pending ? "Guardando…" : "Guardar"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => setEditing(false)}
          className="text-[0.78rem] font-semibold text-admin-ink-soft hover:underline disabled:opacity-60"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

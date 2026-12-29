"use client";

import { useState, useTransition } from "react";
import { editPunchTimeAction, setConfirmPinAction } from "@/app/admin/reloj/bitacora/actions";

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

const inputClass = "rounded-lg border border-admin-border bg-admin-input-bg px-2 py-1 text-[0.8rem] text-admin-ink";

export function EditPunchTimeButton({ eventId, occurredAt, hasConfirmPin }: { eventId: string; occurredAt: string; hasConfirmPin: boolean }) {
  const [editing, setEditing] = useState(false);
  const [pinReady, setPinReady] = useState(hasConfirmPin);
  const [value, setValue] = useState("");
  const [pin, setPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [newPinConfirm, setNewPinConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function startEdit() {
    setValue(toLocalInputValue(occurredAt));
    setPin("");
    setNewPin("");
    setNewPinConfirm("");
    setError(null);
    setEditing(true);
  }

  function cancel() {
    setEditing(false);
    setError(null);
  }

  function createPin() {
    setError(null);
    startTransition(async () => {
      const res = await setConfirmPinAction(newPin, newPinConfirm);
      if (res.ok) {
        setPinReady(true);
        setNewPin("");
        setNewPinConfirm("");
      } else {
        setError(res.error ?? "No se pudo crear el NIP.");
      }
    });
  }

  function save() {
    setError(null);
    startTransition(async () => {
      const res = await editPunchTimeAction(eventId, value, pin);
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

  if (!pinReady) {
    return (
      <div className="flex flex-col items-start gap-1.5">
        <p className="text-[0.76rem] text-admin-ink-soft">Primero crea tu NIP de confirmación (4 dígitos) para poder editar marcajes.</p>
        <input type="password" inputMode="numeric" maxLength={6} placeholder="NIP" value={newPin} onChange={(e) => setNewPin(e.target.value)} className={inputClass} />
        <input
          type="password"
          inputMode="numeric"
          maxLength={6}
          placeholder="Confirmar NIP"
          value={newPinConfirm}
          onChange={(e) => setNewPinConfirm(e.target.value)}
          className={inputClass}
        />
        {error && <p className="text-[0.76rem] font-semibold text-admin-bad-text">{error}</p>}
        <div className="flex gap-3">
          <button type="button" disabled={pending} onClick={createPin} className="text-[0.78rem] font-semibold text-admin-primary hover:underline disabled:opacity-60">
            {pending ? "Guardando…" : "Crear NIP"}
          </button>
          <button type="button" disabled={pending} onClick={cancel} className="text-[0.78rem] font-semibold text-admin-ink-soft hover:underline disabled:opacity-60">
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <input type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} className={inputClass} />
      <input type="password" inputMode="numeric" maxLength={6} placeholder="Tu NIP" value={pin} onChange={(e) => setPin(e.target.value)} className={inputClass} />
      {error && <p className="text-[0.76rem] font-semibold text-admin-bad-text">{error}</p>}
      <div className="flex gap-3">
        <button type="button" disabled={pending} onClick={save} className="text-[0.78rem] font-semibold text-admin-primary hover:underline disabled:opacity-60">
          {pending ? "Guardando…" : "Guardar"}
        </button>
        <button type="button" disabled={pending} onClick={cancel} className="text-[0.78rem] font-semibold text-admin-ink-soft hover:underline disabled:opacity-60">
          Cancelar
        </button>
      </div>
    </div>
  );
}

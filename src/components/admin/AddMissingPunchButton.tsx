"use client";

import { useState, useTransition } from "react";
import { addMissingPunchAction, setConfirmPinAction } from "@/app/admin/reloj/bitacora/actions";

const inputClass = "rounded border border-slate-300 px-1.5 py-0.5 text-[0.78rem] text-slate-900";
const linkClass = "text-[0.76rem] font-semibold text-emerald-700 hover:underline disabled:opacity-60";
const cancelLinkClass = "text-[0.76rem] font-semibold text-slate-400 hover:underline disabled:opacity-60";

/** Para llenar un "—" del reporte semanal cuando no hubo luz/internet y la entrada no quedó registrada ese día. */
export function AddMissingPunchButton({ employeeId, date, hasConfirmPin }: { employeeId: string; date: string; hasConfirmPin: boolean }) {
  const [open, setOpen] = useState(false);
  const [pinReady, setPinReady] = useState(hasConfirmPin);
  const [time, setTime] = useState("");
  const [pin, setPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [newPinConfirm, setNewPinConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function start() {
    setTime("");
    setPin("");
    setNewPin("");
    setNewPinConfirm("");
    setError(null);
    setOpen(true);
  }

  function cancel() {
    setOpen(false);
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
      const res = await addMissingPunchAction(employeeId, date, time, "Entrada", pin);
      if (res.ok) setOpen(false);
      else setError(res.error ?? "No se pudo guardar.");
    });
  }

  if (!open) {
    return (
      <button type="button" onClick={start} className={`${linkClass} print:hidden`}>
        + Agregar
      </button>
    );
  }

  if (!pinReady) {
    return (
      <div className="flex flex-col items-start gap-1 print:hidden">
        <p className="text-[0.72rem] text-slate-500">Primero crea tu NIP de confirmación (4 dígitos).</p>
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
        {error && <p className="text-[0.72rem] font-semibold text-red-700">{error}</p>}
        <div className="flex gap-2">
          <button type="button" disabled={pending} onClick={createPin} className={linkClass}>
            {pending ? "Guardando…" : "Crear NIP"}
          </button>
          <button type="button" disabled={pending} onClick={cancel} className={cancelLinkClass}>
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1 print:hidden">
      <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputClass} />
      <input type="password" inputMode="numeric" maxLength={6} placeholder="Tu NIP" value={pin} onChange={(e) => setPin(e.target.value)} className={inputClass} />
      {error && <p className="text-[0.72rem] font-semibold text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={pending} onClick={save} className={linkClass}>
          {pending ? "Guardando…" : "Guardar"}
        </button>
        <button type="button" disabled={pending} onClick={cancel} className={cancelLinkClass}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

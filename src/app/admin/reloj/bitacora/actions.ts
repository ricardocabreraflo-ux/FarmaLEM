"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession, type Session } from "@/lib/admin-auth";
import { addMissingPunch, deletePunchEvent, editPunchTime, type ClockEventType } from "@/lib/time-clock";
import { getProfileById, setConfirmPin } from "@/lib/profiles";
import { hashPassword, verifyPassword } from "@/lib/password";
import { logAction } from "@/lib/history";

export interface EditPunchActionResult {
  ok: boolean;
  error?: string;
}

/** Crea o reemplaza el NIP corto de confirmación de administración (aparte de la contraseña de /admin/login). */
export async function setConfirmPinAction(pin: string, confirmPin: string): Promise<EditPunchActionResult> {
  const session = await requireAdminSession();
  if (!/^\d{4,6}$/.test(pin)) return { ok: false, error: "El NIP debe tener entre 4 y 6 dígitos." };
  if (pin !== confirmPin) return { ok: false, error: "Los NIP no coinciden." };

  await setConfirmPin(session.uid, hashPassword(pin));
  revalidatePath("/admin/reloj/bitacora");
  return { ok: true };
}

/** Exige sesión de administración y verifica el NIP de confirmación antes de una acción sensible sobre un marcaje. */
async function requireConfirmPin(confirmPin: string): Promise<{ ok: true; session: Session } | { ok: false; error: string }> {
  const session = await requireAdminSession();
  const admin = await getProfileById(session.uid);
  if (!admin?.confirm_pin_hash) return { ok: false, error: "Primero crea tu NIP de confirmación." };
  if (!confirmPin || !verifyPassword(confirmPin, admin.confirm_pin_hash)) {
    return { ok: false, error: "NIP incorrecto." };
  }
  return { ok: true, session };
}

/**
 * `localDateTime` viene del input datetime-local tal cual lo capturó el
 * admin (hora de Ciudad de México, sin zona) — México está fijo en UTC-6
 * desde 2022, así que se ancla con ese offset para guardar la hora real.
 * Pide el NIP de confirmación de administración antes de aplicar el cambio.
 */
export async function editPunchTimeAction(eventId: string, localDateTime: string, confirmPin: string): Promise<EditPunchActionResult> {
  const check = await requireConfirmPin(confirmPin);
  if (!check.ok) return check;
  if (!localDateTime) return { ok: false, error: "Falta la hora." };

  const newOccurredAt = new Date(`${localDateTime}:00-06:00`).toISOString();
  if (Number.isNaN(new Date(newOccurredAt).getTime())) return { ok: false, error: "Hora inválida." };

  try {
    const { employeeId, eventType, previousOccurredAt } = await editPunchTime(eventId, newOccurredAt);
    const employee = await getProfileById(employeeId);
    await logAction(check.session.uid, `Corrigió hora de ${eventType}`, `${employee?.full_name ?? "Empleado"}: ${previousOccurredAt} → ${newOccurredAt}`);
    revalidatePath("/admin/reloj/bitacora");
    revalidatePath("/admin/reloj/semana");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo editar el marcaje." };
  }
}

/**
 * Captura un marcaje que no quedó registrado (p. ej. no hubo luz o internet
 * ese día) para que su hora cuente en la bitácora y en los retardos.
 * `date` es la fecha (YYYY-MM-DD) y `localTime` la hora (HH:MM) capturadas
 * por el admin — ambas en hora de Ciudad de México (UTC-6 fijo). Pide el NIP
 * de confirmación de administración.
 */
export async function addMissingPunchAction(
  employeeId: string,
  date: string,
  localTime: string,
  eventType: ClockEventType,
  confirmPin: string,
): Promise<EditPunchActionResult> {
  const check = await requireConfirmPin(confirmPin);
  if (!check.ok) return check;
  if (!localTime) return { ok: false, error: "Falta la hora." };

  const occurredAt = new Date(`${date}T${localTime}:00-06:00`).toISOString();
  if (Number.isNaN(new Date(occurredAt).getTime())) return { ok: false, error: "Hora inválida." };

  try {
    await addMissingPunch(employeeId, eventType, occurredAt);
    const employee = await getProfileById(employeeId);
    await logAction(check.session.uid, `Capturó ${eventType} faltante`, `${employee?.full_name ?? "Empleado"}: ${occurredAt}`);
    revalidatePath("/admin/reloj/bitacora");
    revalidatePath("/admin/reloj/semana");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo registrar el marcaje." };
  }
}

/** Elimina un marcaje registrado por error (p. ej. le dieron clic a la persona equivocada). Pide el NIP de confirmación. */
export async function deletePunchAction(eventId: string, confirmPin: string): Promise<EditPunchActionResult> {
  const check = await requireConfirmPin(confirmPin);
  if (!check.ok) return check;

  try {
    const { employeeId, eventType, occurredAt } = await deletePunchEvent(eventId);
    const employee = await getProfileById(employeeId);
    await logAction(check.session.uid, `Eliminó marcaje de ${eventType}`, `${employee?.full_name ?? "Empleado"}: ${occurredAt}`);
    revalidatePath("/admin/reloj/bitacora");
    revalidatePath("/admin/reloj/semana");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo eliminar el marcaje." };
  }
}

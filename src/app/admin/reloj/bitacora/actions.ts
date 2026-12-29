"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/admin-auth";
import { editPunchTime } from "@/lib/time-clock";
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

/**
 * `localDateTime` viene del input datetime-local tal cual lo capturó el
 * admin (hora de Ciudad de México, sin zona) — México está fijo en UTC-6
 * desde 2022, así que se ancla con ese offset para guardar la hora real.
 * Pide el NIP de confirmación de administración antes de aplicar el cambio.
 */
export async function editPunchTimeAction(eventId: string, localDateTime: string, confirmPin: string): Promise<EditPunchActionResult> {
  const session = await requireAdminSession();
  if (!localDateTime) return { ok: false, error: "Falta la hora." };

  const admin = await getProfileById(session.uid);
  if (!admin?.confirm_pin_hash) return { ok: false, error: "Primero crea tu NIP de confirmación." };
  if (!confirmPin || !verifyPassword(confirmPin, admin.confirm_pin_hash)) {
    return { ok: false, error: "NIP incorrecto." };
  }

  const newOccurredAt = new Date(`${localDateTime}:00-06:00`).toISOString();
  if (Number.isNaN(new Date(newOccurredAt).getTime())) return { ok: false, error: "Hora inválida." };

  try {
    const { employeeId, eventType, previousOccurredAt } = await editPunchTime(eventId, newOccurredAt);
    const employee = await getProfileById(employeeId);
    await logAction(session.uid, `Corrigió hora de ${eventType}`, `${employee?.full_name ?? "Empleado"}: ${previousOccurredAt} → ${newOccurredAt}`);
    revalidatePath("/admin/reloj/bitacora");
    revalidatePath("/admin/reloj/semana");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo editar el marcaje." };
  }
}

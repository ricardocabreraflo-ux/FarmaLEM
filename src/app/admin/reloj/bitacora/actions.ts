"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/admin-auth";
import { editPunchTime } from "@/lib/time-clock";
import { getProfileById } from "@/lib/profiles";
import { logAction } from "@/lib/history";

export interface EditPunchActionResult {
  ok: boolean;
  error?: string;
}

/**
 * `localDateTime` viene del input datetime-local tal cual lo capturó el
 * admin (hora de Ciudad de México, sin zona) — México está fijo en UTC-6
 * desde 2022, así que se ancla con ese offset para guardar la hora real.
 */
export async function editPunchTimeAction(eventId: string, localDateTime: string): Promise<EditPunchActionResult> {
  const session = await requireAdminSession();
  if (!localDateTime) return { ok: false, error: "Falta la hora." };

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

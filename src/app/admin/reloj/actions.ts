"use server";

import { requireSession } from "@/lib/admin-auth";
import { getProfileById } from "@/lib/profiles";
import { registerPunch } from "@/lib/time-clock";
import type { ClientLocation } from "@/lib/geo";
import { logAction } from "@/lib/history";
import { confirmOperationalTask, type ConfirmTaskResult } from "@/lib/operational-tasks";
import { confirmActivity, isActivityKey } from "@/lib/activity-reminders";
import { confirmDeepClean, isDeepCleanKey } from "@/lib/deep-clean";

export interface PunchResult {
  ok: boolean;
  error?: string;
  employeeName?: string;
  type?: "Entrada" | "Salida";
  time?: string;
  isLate?: boolean | null;
  lateMinutes?: number | null;
  weeklyLateCount?: number | null;
  isEarlyExit?: boolean | null;
  earlyExitMinutes?: number | null;
}

/** Marca la Entrada/Salida de quien ya inició sesión (turno de confianza): sin volver a pedir PIN. */
export async function punchForSession(gpsLocation?: ClientLocation | null): Promise<PunchResult> {
  const session = await requireSession();
  const employee = await getProfileById(session.uid);
  if (!employee) return { ok: false, error: "No se encontró tu usuario." };

  try {
    const { type, occurredAt, isLate, lateMinutes, weeklyLateCount, isEarlyExit, earlyExitMinutes } = await registerPunch(employee, session.uid, gpsLocation);
    await logAction(session.uid, `Reloj checador · ${type}`, employee.full_name);
    return { ok: true, employeeName: employee.full_name, type, time: occurredAt, isLate, lateMinutes, weeklyLateCount, isEarlyExit, earlyExitMinutes };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo registrar el movimiento." };
  }
}

/** Botón "Ya lo hice" dentro de la app (respaldo del botón que trae la notificación push). */
export async function confirmTaskForSession(taskKey: string, checkDate: string): Promise<ConfirmTaskResult> {
  const session = await requireSession();
  if (isActivityKey(taskKey)) return confirmActivity(taskKey, checkDate, session.uid);
  if (isDeepCleanKey(taskKey)) return confirmDeepClean(taskKey, checkDate, session.uid);
  return confirmOperationalTask(taskKey, checkDate, session.uid);
}

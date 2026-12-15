"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/admin-auth";
import { createVacationRecord, deleteVacationRecord, PRIMA_VACACIONAL_PCT } from "@/lib/vacaciones";
import { logAction } from "@/lib/history";
import {
  getProfileById,
  updateEmployeeAguinaldoDays,
  updateEmployeePrimaVacacionalPct,
  updateEmployeePrimaVacacionalDiasOverride,
  resetVacacionesOverrides,
} from "@/lib/profiles";

export interface VacationActionResult {
  ok: boolean;
  error?: string;
}

export async function createVacationRecordAction(input: {
  employeeId: string;
  startDate: string;
  endDate: string;
  days: number;
  dailyRate: number;
  primaPct: number;
}): Promise<VacationActionResult> {
  const session = await requireAdminSession();
  if (!input.employeeId || !input.startDate || !input.endDate) return { ok: false, error: "Faltan datos." };
  if (!(input.days > 0)) return { ok: false, error: "Los días deben ser mayor a 0." };
  if (!(input.dailyRate >= 0)) return { ok: false, error: "El salario diario no puede ser negativo." };

  try {
    await createVacationRecord({
      employeeId: input.employeeId,
      startDate: input.startDate,
      endDate: input.endDate,
      days: input.days,
      dailyRate: input.dailyRate,
      primaPct: input.primaPct || PRIMA_VACACIONAL_PCT,
      createdBy: session.uid,
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo registrar." };
  }

  const employee = await getProfileById(input.employeeId);
  await logAction(session.uid, "Registró vacaciones", `${employee?.full_name ?? input.employeeId} · ${input.startDate} a ${input.endDate} · ${input.days} días`);
  revalidatePath("/admin/vacaciones");
  return { ok: true };
}

export async function updateAguinaldoDaysAction(employeeId: string, days: number): Promise<VacationActionResult> {
  const session = await requireAdminSession();
  if (!(days > 0)) return { ok: false, error: "Los días deben ser mayor a 0." };

  try {
    await updateEmployeeAguinaldoDays(employeeId, days);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo actualizar." };
  }

  const employee = await getProfileById(employeeId);
  await logAction(session.uid, "Cambió días de aguinaldo", `${employee?.full_name ?? employeeId} · ${days} días`);
  revalidatePath("/admin/vacaciones");
  return { ok: true };
}

export async function updatePrimaVacacionalPctAction(employeeId: string, pct: number): Promise<VacationActionResult> {
  const session = await requireAdminSession();
  if (!(pct >= 0)) return { ok: false, error: "El % no puede ser negativo." };

  try {
    await updateEmployeePrimaVacacionalPct(employeeId, pct);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo actualizar." };
  }

  const employee = await getProfileById(employeeId);
  await logAction(session.uid, "Cambió % de prima vacacional", `${employee?.full_name ?? employeeId} · ${pct}%`);
  revalidatePath("/admin/vacaciones");
  return { ok: true };
}

export async function updatePrimaVacacionalDiasAction(employeeId: string, days: number): Promise<VacationActionResult> {
  const session = await requireAdminSession();
  if (!(days >= 0)) return { ok: false, error: "Los días no pueden ser negativos." };

  try {
    await updateEmployeePrimaVacacionalDiasOverride(employeeId, days);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo actualizar." };
  }

  const employee = await getProfileById(employeeId);
  await logAction(session.uid, "Cambió días de prima vacacional", `${employee?.full_name ?? employeeId} · ${days} días`);
  revalidatePath("/admin/vacaciones");
  return { ok: true };
}

export async function resetVacacionesOverridesAction(): Promise<VacationActionResult> {
  const session = await requireAdminSession();

  try {
    await resetVacacionesOverrides();
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo restablecer." };
  }

  await logAction(session.uid, "Regresó aguinaldo y prima vacacional a los mínimos de ley", "Todas las empleadas");
  revalidatePath("/admin/vacaciones");
  return { ok: true };
}

export async function deleteVacationRecordAction(id: string): Promise<VacationActionResult> {
  const session = await requireAdminSession();
  try {
    await deleteVacationRecord(id);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo borrar." };
  }
  await logAction(session.uid, "Borró un registro de vacaciones", id);
  revalidatePath("/admin/vacaciones");
  return { ok: true };
}

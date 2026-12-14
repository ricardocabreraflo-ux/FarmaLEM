"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/admin-auth";
import { getProfileById, updateEmployeePrimaDominicalPct } from "@/lib/profiles";
import { logAction } from "@/lib/history";

export interface PrimaDominicalActionResult {
  ok: boolean;
  error?: string;
}

export async function updatePrimaDominicalPctAction(employeeId: string, pct: number): Promise<PrimaDominicalActionResult> {
  const session = await requireAdminSession();
  if (!(pct >= 0)) return { ok: false, error: "El % no puede ser negativo." };

  try {
    await updateEmployeePrimaDominicalPct(employeeId, pct);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo actualizar." };
  }

  const employee = await getProfileById(employeeId);
  await logAction(session.uid, "Cambió % de prima dominical", `${employee?.full_name ?? employeeId} · ${pct}%`);
  revalidatePath("/admin/prima-dominical");
  return { ok: true };
}

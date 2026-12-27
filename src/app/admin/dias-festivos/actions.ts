"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/admin-auth";
import { setHoliday } from "@/lib/attendance";
import { listProfiles } from "@/lib/profiles";
import { logAction } from "@/lib/history";

export async function toggleHolidayAction(date: string, currentlyHoliday: boolean): Promise<{ ok: boolean; error?: string }> {
  try {
    const session = await requireAdminSession();
    const employees = await listProfiles();
    await setHoliday(date, !currentlyHoliday, employees, session.uid);
    await logAction(session.uid, "Cambió día festivo", `${date} · ${currentlyHoliday ? "ya no es festivo" : "marcado como festivo"}`);
    revalidatePath("/admin/dias-festivos");
    revalidatePath("/admin/asistencia");
    revalidatePath("/admin/sueldos");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo cambiar el día festivo." };
  }
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession, requireAdminSession } from "@/lib/admin-auth";
import { mexicoCityToday } from "@/lib/dates";
import {
  createCut,
  replaceCut,
  getCut,
  getCutByShift,
  approveCut,
  updateCut,
  updateCutNotes,
  setCutCashCollected,
  bulkSetCutCashCollected,
  uploadCutPhoto,
  type CutStatus,
} from "@/lib/cuts";
import { recalculateBonusWeekCovering } from "@/lib/bonuses";
import { createWithdrawal, findNominaWithdrawal, updateWithdrawalAmount } from "@/lib/withdrawals";
import { getProfileById, createCoveringEmployee } from "@/lib/profiles";
import { hasCapability } from "@/lib/panel-modules";
import { logAction } from "@/lib/history";
import { sendCutWhatsAppNotification } from "@/lib/whatsapp";
import { sendPushToAdmins } from "@/lib/push";

export interface CutFormState {
  error?: string;
}

/** Igual que requireAdminSession, pero también deja pasar a quien tenga la capacidad "cortes:revisar" (Configuración → Permisos → Capacidades extra). */
async function requireCutReviewSession() {
  const session = await requireSession();
  if (session.role === "admin") return session;
  const profile = await getProfileById(session.uid);
  if (!(await hasCapability("cortes:revisar", false, profile?.role_id ?? null))) redirect("/admin/cortes");
  return session;
}

/** El campo oculto "cashBreakdown" trae el JSON armado por DenominationsModal, o vacío si se escribió el total a mano. */
function parseCashBreakdown(raw: FormDataEntryValue | null): Record<string, number> | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, number>;
    return null;
  } catch {
    return null;
  }
}

export async function createCutForm(_prevState: CutFormState | undefined, formData: FormData): Promise<CutFormState> {
  const session = await requireSession();

  const cutDate = String(formData.get("cutDate") ?? "");
  const shift = String(formData.get("shift") ?? "");
  const requestedEmployeeId = String(formData.get("employeeId") ?? "");
  const coveringName = String(formData.get("coveringName") ?? "").trim();
  const total = Number(formData.get("total") ?? 0);
  const cash = Number(formData.get("cash") ?? 0);
  const card = Number(formData.get("card") ?? 0);
  const cashDelivered = Number(formData.get("cashDelivered") ?? 0);
  const nomina = Number(formData.get("nomina") ?? 0);
  const markPending = formData.get("markPending") === "1";
  const photo = formData.get("photo");
  const cashBreakdown = parseCashBreakdown(formData.get("cashBreakdown"));

  if (!cutDate || !shift) return { error: "Fecha y turno son obligatorios." };
  if (session.role !== "admin" && cutDate < mexicoCityToday().slice(0, 7) + "-01") {
    return { error: "Ya no puedes capturar un corte de un mes anterior — pídele a administración que lo agregue." };
  }
  if (Math.abs(cash + card - total) >= 0.01) return { error: "Efectivo + tarjeta debe ser igual a la venta total." };
  if (session.role === "admin" && requestedEmployeeId === "__other__" && !coveringName) {
    return { error: "Escribe el nombre de quién cubrió el turno." };
  }

  // Una empleada solo puede capturar su propio corte; solo administración
  // puede elegir a nombre de quién se está capturando (incluida una persona
  // que cubrió el turno sin estar dada de alta, creándole un perfil mínimo).
  let employeeId: string;
  if (session.role === "admin" && requestedEmployeeId === "__other__") {
    employeeId = await createCoveringEmployee(coveringName, shift);
  } else {
    employeeId = session.role === "admin" && requestedEmployeeId ? requestedEmployeeId : session.uid;
  }

  // Ya existe un corte de esa fecha/turno/empleado (choca con el índice único cuts_one_shift).
  // Si todavía no se aprueba, se deja corregir en el momento en vez de tronar con un error
  // sin salida — es justo el caso de quien se equivocó al capturar y lo vuelve a intentar.
  const existing = await getCutByShift(cutDate, shift, employeeId);
  if (existing && existing.status === "Aprobado") {
    return { error: "Ya existe un corte aprobado para esa fecha y turno — pídele a administración que lo corrija desde Cortes." };
  }

  let photoPath: string | null = existing?.photo_path ?? null;
  if (photo instanceof File && photo.size > 0) {
    try {
      photoPath = await uploadCutPhoto(employeeId, photo);
    } catch (err) {
      return { error: err instanceof Error ? err.message : "No se pudo subir la foto." };
    }
  }

  const status: CutStatus = session.role === "admin" && !markPending ? "Aprobado" : "Por revisar";

  try {
    if (existing) {
      await replaceCut(existing.id, { total, cash, card, cashDelivered, status, photoPath, cashBreakdown });
    } else {
      await createCut({ cutDate, shift, employeeId, total, cash, card, cashDelivered, createdBy: session.uid, status, photoPath, cashBreakdown });
    }
  } catch (err) {
    return { error: err instanceof Error ? err.message : "No se pudo guardar el corte." };
  }

  // Solo al capturar por primera vez — si es una corrección, la nómina de esa semana
  // ya se registró como salida de efectivo la vez anterior y no hay que duplicarla.
  if (nomina > 0 && !existing) {
    await createWithdrawal({
      withdrawalDate: cutDate,
      shift,
      type: "Nómina",
      amount: nomina,
      concept: "Pago de nómina desde corte",
      invoice: null,
      recipient: null,
      supplierId: null,
      employeeId,
      createdBy: session.uid,
      authorizedBy: session.role === "admin" ? session.uid : null,
    });
  }

  await logAction(session.uid, existing ? "Corrigió corte" : "Creó corte", `${cutDate} · ${shift} · $${total.toFixed(2)}`);

  // Si quedó Aprobado (admin capturando directo) y ya hay una semana de bono guardada que cubre
  // esta fecha, que se vea reflejado ahí mismo sin tener que ir a "Recalcular mes" a mano.
  if (status === "Aprobado") await recalculateBonusWeekCovering(employeeId, cutDate, session.uid);

  const employeeProfile = await getProfileById(employeeId);
  await sendCutWhatsAppNotification({
    employeeName: employeeProfile?.full_name ?? "Equipo",
    shift,
    cutDate,
    total,
  });
  await sendPushToAdmins({
    title: `💰 Corte ${shift}`,
    body: `${employeeProfile?.full_name ?? "Equipo"} registró la venta del día: $${total.toFixed(2)}`,
    url: "/admin/cortes",
  });

  revalidatePath("/admin/cortes");
  redirect("/admin/cortes?guardado=1");
}

export async function updateCutForm(_prevState: CutFormState | undefined, formData: FormData): Promise<CutFormState> {
  const session = await requireCutReviewSession();

  const id = String(formData.get("id") ?? "");
  const cutDate = String(formData.get("cutDate") ?? "");
  const shift = String(formData.get("shift") ?? "");
  const employeeId = String(formData.get("employeeId") ?? "");
  const total = Number(formData.get("total") ?? 0);
  const card = Number(formData.get("card") ?? 0);
  const cash = Math.max(total - card, 0);
  const cashDelivered = Number(formData.get("cashDelivered") ?? 0);
  const status = String(formData.get("status") ?? "Aprobado") as CutStatus;
  const nomina = Number(formData.get("nomina") ?? 0);

  if (!id || !cutDate || !shift || !employeeId) return { error: "Fecha, turno y empleado son obligatorios." };

  const previous = await getCut(id);

  try {
    await updateCut(id, { cutDate, shift, employeeId, total, cash, card, cashDelivered, status });
  } catch (err) {
    return { error: err instanceof Error ? err.message : "No se pudo actualizar el corte." };
  }

  // Si ya se había registrado la salida de nómina de este corte, se corrige el monto en vez de
  // duplicarla; si no existía y ahora sí se captura, se registra por primera vez.
  const existingWithdrawal = await findNominaWithdrawal(cutDate, shift, employeeId);
  if (existingWithdrawal) {
    if (nomina > 0 && nomina !== existingWithdrawal.amount) await updateWithdrawalAmount(existingWithdrawal.id, nomina);
  } else if (nomina > 0) {
    await createWithdrawal({
      withdrawalDate: cutDate,
      shift,
      type: "Nómina",
      amount: nomina,
      concept: "Pago de nómina desde corte",
      invoice: null,
      recipient: null,
      supplierId: null,
      employeeId,
      createdBy: session.uid,
      authorizedBy: session.uid,
    });
  }

  await logAction(session.uid, "Editó corte", `${cutDate} · ${shift} · $${total.toFixed(2)}`);

  // Recalcula la semana de bono que cubría la fecha/empleado original (por si el corte se
  // movió de fecha o de empleado) y la que cubre la fecha/empleado nuevo — así Bonos
  // semanales, Sueldos y sus comprobantes quedan al día sin pasar por "Recalcular mes".
  if (previous) await recalculateBonusWeekCovering(previous.employee_id, previous.cut_date, session.uid);
  if (!previous || previous.employee_id !== employeeId || previous.cut_date !== cutDate) {
    await recalculateBonusWeekCovering(employeeId, cutDate, session.uid);
  }

  revalidatePath("/admin/cortes");
  redirect("/admin/cortes");
}

export async function approveCutAction(id: string) {
  const session = await requireCutReviewSession();
  const cut = await getCut(id);
  await approveCut(id, session.uid);
  await logAction(session.uid, "Aprobó corte", `#${id.slice(0, 8).toUpperCase()}`);
  // Si ya hay una semana de bono guardada que cubre esta fecha, que se actualice sola al aprobar.
  if (cut) await recalculateBonusWeekCovering(cut.employee_id, cut.cut_date, session.uid);
  revalidatePath("/admin/cortes");
}

export interface UpdateCutNotesResult {
  ok: boolean;
  error?: string;
}

export async function updateCutNotesAction(id: string, notes: string): Promise<UpdateCutNotesResult> {
  const session = await requireAdminSession();
  try {
    await updateCutNotes(id, notes.trim() || null);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo guardar la nota." };
  }
  await logAction(session.uid, "Agregó nota a corte", `#${id.slice(0, 8).toUpperCase()}`);
  revalidatePath("/admin/cortes");
  return { ok: true };
}

export interface SetCutCashCollectedResult {
  ok: boolean;
  error?: string;
}

export async function setCutCashCollectedAction(id: string, value: boolean): Promise<SetCutCashCollectedResult> {
  await requireAdminSession();
  try {
    await setCutCashCollected(id, value);
    revalidatePath("/admin/cortes");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo actualizar." };
  }
}

export async function bulkSetCutCashCollectedAction(ids: string[], value: boolean): Promise<SetCutCashCollectedResult> {
  const session = await requireAdminSession();
  try {
    await bulkSetCutCashCollected(ids, value);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo actualizar." };
  }
  await logAction(session.uid, value ? "Marcó cortes como recogidos" : "Desmarcó cortes como recogidos", `${ids.length} corte(s)`);
  revalidatePath("/admin/cortes");
  return { ok: true };
}

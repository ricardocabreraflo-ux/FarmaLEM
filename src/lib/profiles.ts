import "server-only";
import { randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase-server";
import type { ProfileRole } from "@/lib/admin-auth";
import { hashPassword } from "@/lib/password";

export interface Profile {
  id: string;
  username: string;
  password_hash: string;
  full_name: string;
  role: ProfileRole;
  shift: string;
  daily_rate: number;
  active: boolean;
  phone: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  hire_date: string | null;
  curp_rfc: string | null;
  address: string | null;
  reference_letter_path: string | null;
  sicad_exam_path: string | null;
  clock_pin_hash: string | null;
  confirm_pin_hash: string | null;
  role_id: string | null;
  aguinaldo_days: number | null;
  prima_vacacional_pct: number | null;
  prima_dominical_pct: number | null;
  prima_vacacional_dias_override: number | null;
}

/** Días de aguinaldo a pagar a esta empleada — null usa el mínimo de ley (ver AGUINALDO_DAYS en src/lib/vacaciones.ts). */
export async function updateEmployeeAguinaldoDays(employeeId: string, days: number | null): Promise<void> {
  const { error } = await supabaseAdmin().from("profiles").update({ aguinaldo_days: days }).eq("id", employeeId);
  if (error) throw new Error(error.message);
}

/** % de prima vacacional de esta empleada — null usa el mínimo de ley (ver PRIMA_VACACIONAL_PCT en src/lib/vacaciones.ts). */
export async function updateEmployeePrimaVacacionalPct(employeeId: string, pct: number | null): Promise<void> {
  const { error } = await supabaseAdmin().from("profiles").update({ prima_vacacional_pct: pct }).eq("id", employeeId);
  if (error) throw new Error(error.message);
}

/** % de prima dominical de esta empleada — null usa el mínimo de ley (ver PRIMA_DOMINICAL_PCT en src/lib/percepciones.ts). */
export async function updateEmployeePrimaDominicalPct(employeeId: string, pct: number | null): Promise<void> {
  const { error } = await supabaseAdmin().from("profiles").update({ prima_dominical_pct: pct }).eq("id", employeeId);
  if (error) throw new Error(error.message);
}

/** Días a usar en la sección de Prima vacacional proporcional a hoy — null usa el cálculo automático (proportionalVacationToDate). */
export async function updateEmployeePrimaVacacionalDiasOverride(employeeId: string, days: number | null): Promise<void> {
  const { error } = await supabaseAdmin().from("profiles").update({ prima_vacacional_dias_override: days }).eq("id", employeeId);
  if (error) throw new Error(error.message);
}

/** Regresa aguinaldo, prima vacacional y días editados a los mínimos de ley (null) para todas las empleadas. */
export async function resetVacacionesOverrides(): Promise<void> {
  const { error } = await supabaseAdmin()
    .from("profiles")
    .update({ aguinaldo_days: null, prima_vacacional_pct: null, prima_vacacional_dias_override: null })
    .eq("role", "employee");
  if (error) throw new Error(error.message);
}

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  const { data, error } = await supabaseAdmin().from("profiles").select().eq("username", username.toLowerCase()).single();
  if (error) return null;
  return data as Profile;
}

export async function getProfileById(id: string): Promise<Profile | null> {
  const { data, error } = await supabaseAdmin().from("profiles").select().eq("id", id).single();
  if (error) return null;
  return data as Profile;
}

export async function listProfiles(): Promise<Profile[]> {
  const { data, error } = await supabaseAdmin().from("profiles").select().order("full_name");
  if (error) throw new Error(`No se pudieron leer los empleados: ${error.message}`);
  return data as Profile[];
}

/** Para /admin/turno: solo funciona si hay exactamente una persona activa en ese turno. */
export async function getActiveEmployeeByShift(shift: string): Promise<Profile | null> {
  const { data, error } = await supabaseAdmin().from("profiles").select().eq("shift", shift).eq("active", true).eq("role", "employee");
  if (error || !data || data.length !== 1) return null;
  return data[0] as Profile;
}

interface ProfileInput {
  username: string;
  fullName: string;
  role: ProfileRole;
  roleId: string | null;
  shift: string;
  dailyRate: number;
  active: boolean;
  phone: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  hireDate: string | null;
  curpRfc: string | null;
  address: string | null;
}

/** Lanza un Error con mensaje claro si el usuario ya existe; cualquier otro código se relanza tal cual. */
function throwFriendly(error: { code?: string; message: string }): never {
  if (error.code === "23505") throw new Error("Ese usuario ya existe.");
  throw new Error(error.message);
}

function baseRow(input: ProfileInput) {
  return {
    username: input.username.toLowerCase(),
    full_name: input.fullName,
    role: input.role,
    role_id: input.roleId,
    shift: input.shift,
    daily_rate: input.dailyRate,
    active: input.active,
    phone: input.phone,
    emergency_contact_name: input.emergencyContactName,
    emergency_contact_phone: input.emergencyContactPhone,
    hire_date: input.hireDate,
    curp_rfc: input.curpRfc,
    address: input.address,
  };
}

export async function createProfile(input: ProfileInput, passwordHash: string): Promise<string> {
  const { data, error } = await supabaseAdmin()
    .from("profiles")
    .insert({ ...baseRow(input), password_hash: passwordHash })
    .select("id")
    .single();
  if (error) throwFriendly(error);
  return data.id as string;
}

export async function updateProfile(id: string, input: ProfileInput, passwordHash: string | null): Promise<void> {
  const patch: Record<string, unknown> = { ...baseRow(input), updated_at: new Date().toISOString() };
  if (passwordHash) patch.password_hash = passwordHash;

  const { error } = await supabaseAdmin().from("profiles").update(patch).eq("id", id);
  if (error) throwFriendly(error);
}

const DOCUMENT_BUCKET = "farmalem-documents";

export async function uploadEmployeeDocument(employeeId: string, kind: "carta" | "sicad", file: File): Promise<string> {
  const ext = file.name.split(".").pop() || "pdf";
  const path = `empleados/${employeeId}/${kind}-${Date.now()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error } = await supabaseAdmin()
    .storage.from(DOCUMENT_BUCKET)
    .upload(path, buffer, { contentType: file.type || "application/octet-stream", upsert: true });
  if (error) throw new Error(`No se pudo subir el documento: ${error.message}`);
  return path;
}

export async function getEmployeeDocumentUrl(path: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin().storage.from(DOCUMENT_BUCKET).createSignedUrl(path, 60 * 10);
  if (error) return null;
  return data.signedUrl;
}

export async function saveEmployeeDocumentPath(id: string, field: "reference_letter_path" | "sicad_exam_path", path: string): Promise<void> {
  const { error } = await supabaseAdmin()
    .from("profiles")
    .update({ [field]: path, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function setClockPin(id: string, hash: string): Promise<void> {
  const { error } = await supabaseAdmin()
    .from("profiles")
    .update({ clock_pin_hash: hash, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/** NIP corto de confirmación para acciones sensibles de administración (aparte de la contraseña de /admin/login). */
export async function setConfirmPin(id: string, hash: string): Promise<void> {
  const { error } = await supabaseAdmin()
    .from("profiles")
    .update({ confirm_pin_hash: hash, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

const HISTORY_TABLES = ["cuts", "attendance", "bonus_weeks", "withdrawals", "payroll", "extra_bonuses"] as const;

/** Antes de borrar un empleado hay que asegurarse de que no tenga historial real ligado (cortes, asistencia, sueldos, etc.). */
export async function profileHasHistory(id: string): Promise<boolean> {
  const db = supabaseAdmin();
  for (const table of HISTORY_TABLES) {
    const { count, error } = await db.from(table).select("id", { count: "exact", head: true }).eq("employee_id", id);
    if (error) throw new Error(`No se pudo verificar el historial (${table}): ${error.message}`);
    if ((count ?? 0) > 0) return true;
  }
  return false;
}

export async function deleteProfile(id: string): Promise<void> {
  const { error } = await supabaseAdmin().from("profiles").delete().eq("id", id);
  if (error) throw new Error(`No se pudo eliminar el empleado: ${error.message}`);
}

function slugUsername(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24) || "cubre"
  );
}

/**
 * Crea un perfil mínimo e inactivo para alguien que cubrió un turno sin ser una
 * empleada regular (p.ej. una suplencia de un solo día). Queda marcado como
 * inactivo para no aparecer en nómina, vacaciones ni bonos automáticos — solo
 * sirve para que el corte tenga a quién ligarse y su nombre quede en el historial.
 */
export async function createCoveringEmployee(fullName: string, shift: string): Promise<string> {
  const username = `cubre-${slugUsername(fullName)}-${Date.now().toString(36).slice(-6)}`;
  const { data, error } = await supabaseAdmin()
    .from("profiles")
    .insert({
      username,
      full_name: fullName,
      role: "employee",
      shift,
      daily_rate: 0,
      active: false,
      password_hash: hashPassword(randomBytes(16).toString("hex")),
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

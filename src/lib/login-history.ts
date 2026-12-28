import "server-only";
import { headers } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase-server";
import { resolveLocation, clientIpFromHeaders, deviceLabelFromUserAgent, type ClientLocation } from "@/lib/geo";

export interface LoginHistoryRow {
  id: string;
  employee_id: string;
  occurred_at: string;
  method: "pin" | "password";
  latitude: number | null;
  longitude: number | null;
  location_accuracy_m: number | null;
  location_source: "gps" | "ip" | null;
  ip_address: string | null;
  ip_city: string | null;
  ip_region: string | null;
  user_agent: string | null;
  device_label: string | null;
}

/** Nunca truena: si falla el guardado, el inicio de sesión sigue — solo se pierde ese registro del historial. */
export async function recordLogin(employeeId: string, method: "pin" | "password", gps: ClientLocation | null | undefined): Promise<void> {
  try {
    const h = await headers();
    const ip = clientIpFromHeaders(h);
    const ua = h.get("user-agent");
    const location = await resolveLocation(gps, ip);
    const { error } = await supabaseAdmin()
      .from("login_history")
      .insert({
        employee_id: employeeId,
        method,
        latitude: location.latitude,
        longitude: location.longitude,
        location_accuracy_m: location.locationAccuracyM,
        location_source: location.locationSource,
        ip_address: location.ipAddress,
        ip_city: location.ipCity,
        ip_region: location.ipRegion,
        user_agent: ua,
        device_label: deviceLabelFromUserAgent(ua),
      });
    if (error) console.error("[login_history]", error.message);
  } catch (err) {
    console.error("[login_history]", err instanceof Error ? err.message : err);
  }
}

export async function listLoginHistory(limit = 300): Promise<LoginHistoryRow[]> {
  const { data, error } = await supabaseAdmin().from("login_history").select().order("occurred_at", { ascending: false }).limit(limit);
  if (error) throw new Error(`No se pudo leer el historial de inicios de sesión: ${error.message}`);
  return data as LoginHistoryRow[];
}

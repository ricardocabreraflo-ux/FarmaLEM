import "server-only";

export interface ClientLocation {
  lat: number;
  lng: number;
  accuracy?: number;
}

export interface LocationInfo {
  latitude: number | null;
  longitude: number | null;
  locationAccuracyM: number | null;
  locationSource: "gps" | "ip" | null;
  ipAddress: string | null;
  ipCity: string | null;
  ipRegion: string | null;
}

/** IP real de quien hizo la petición — Netlify manda la cadena en x-forwarded-for, la primera es la del cliente. */
export function clientIpFromHeaders(h: Headers): string | null {
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return h.get("x-nf-client-connection-ip");
}

/** Resumen corto del equipo a partir del User-Agent — no exhaustivo, solo para reconocerlo a simple vista en el historial. */
export function deviceLabelFromUserAgent(ua: string | null): string | null {
  if (!ua) return null;
  const platform = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Macintosh/.test(ua)
            ? "Mac"
            : /Linux/.test(ua)
              ? "Linux"
              : "Equipo desconocido";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) || /CriOS/.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "navegador";
  return `${platform} · ${browser}`;
}

/**
 * GPS del navegador si lo autorizaron; si no, intenta ubicar aproximadamente
 * por IP (sin pedir permiso, pero solo da la ciudad, no la calle). Nunca
 * truena — si el servicio de IP falla o tarda, se queda sin ubicación en vez
 * de romper el marcaje o el inicio de sesión.
 */
export async function resolveLocation(gps: ClientLocation | null | undefined, ip: string | null): Promise<LocationInfo> {
  if (gps && Number.isFinite(gps.lat) && Number.isFinite(gps.lng)) {
    return { latitude: gps.lat, longitude: gps.lng, locationAccuracyM: gps.accuracy ?? null, locationSource: "gps", ipAddress: ip, ipCity: null, ipRegion: null };
  }
  if (!ip || ip === "::1" || ip === "127.0.0.1") {
    return { latitude: null, longitude: null, locationAccuracyM: null, locationSource: null, ipAddress: ip, ipCity: null, ipRegion: null };
  }
  try {
    const res = await fetch(`http://ip-api.com/json/${ip}`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error("ip lookup failed");
    const data = await res.json();
    if (data.status !== "success") throw new Error(data.message ?? "ip lookup failed");
    return {
      latitude: typeof data.lat === "number" ? data.lat : null,
      longitude: typeof data.lon === "number" ? data.lon : null,
      locationAccuracyM: null,
      locationSource: typeof data.lat === "number" ? "ip" : null,
      ipAddress: ip,
      ipCity: typeof data.city === "string" ? data.city : null,
      ipRegion: typeof data.regionName === "string" ? data.regionName : null,
    };
  } catch {
    return { latitude: null, longitude: null, locationAccuracyM: null, locationSource: null, ipAddress: ip, ipCity: null, ipRegion: null };
  }
}

export function mapsLink(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

import type { ClientLocation } from "@/lib/geo";

/**
 * Pide la ubicación GPS al navegador antes de marcar/iniciar sesión. Nunca
 * truena ni bloquea: si no hay permiso, no hay GPS en el dispositivo, o
 * tarda más de `timeoutMs`, regresa null y se sigue sin ubicación (el
 * servidor intenta por IP como respaldo).
 */
export function getClientLocation(timeoutMs = 4000): Promise<ClientLocation | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    let settled = false;
    const finish = (value: ClientLocation | null) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        finish({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy });
      },
      () => {
        clearTimeout(timer);
        finish(null);
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 5 * 60 * 1000 }
    );
  });
}

/**
 * Estructura fija del menú del panel: qué pantallas existen, cómo se llaman,
 * su ícono y a qué grupo pertenecen. Lo que SÍ se puede cambiar sin tocar
 * código (activo/inactivo, visible para vendedor, orden) vive en la tabla
 * farmalem.panel_modules y se resuelve en src/lib/panel-modules.ts.
 */

export interface NavLeafDef {
  type: "leaf";
  key: string;
  href: string;
  label: string;
  iconKey: string;
  defaultAdminOnly: boolean;
  /** No se puede desactivar ni ocultar al vendedor — evita quedarse sin acceso al panel. */
  locked?: boolean;
}

export interface NavGroupDef {
  type: "group";
  key: string;
  id: string;
  label: string;
  iconKey: string;
  items: NavLeafDef[];
}

export type NavEntryDef = NavLeafDef | NavGroupDef;

function leaf(href: string, label: string, iconKey: string, defaultAdminOnly = false, locked = false, key = href): NavLeafDef {
  return { type: "leaf", key, href, label, iconKey, defaultAdminOnly, locked };
}

function group(id: string, label: string, iconKey: string, items: NavLeafDef[]): NavGroupDef {
  return { type: "group", key: `group:${id}`, id, label, iconKey, items };
}

export const NAV_STRUCTURE: NavEntryDef[] = [
  leaf("/admin/inicio", "Inicio", "IconInicio", false, true),
  // key se queda "/admin" (por compatibilidad con la fila ya guardada en
  // panel_modules: orden, visibilidad) aunque la URL real ahora es
  // /admin/pedidos — /admin es solo un redirect a Inicio.
  leaf("/admin/pedidos", "Pedidos", "IconPedidos", true, false, "/admin"),
  group("caja", "Caja", "IconCaja", [
    leaf("/admin/cortes", "Cortes", "IconCortes"),
    leaf("/admin/diferencias", "Diferencias de inventario", "IconNegados"),
    leaf("/admin/salidas", "Salidas de efectivo", "IconSalidas", true),
  ]),
  group("personal", "Personal", "IconEmpleados", [
    leaf("/admin/asistencia", "Asistencia", "IconAsistencia", true),
    leaf("/admin/asistencia/calendario", "Calendario de turnos", "IconCalendario", true),
    leaf("/admin/dias-festivos", "Días festivos", "IconCalendario", true),
    leaf("/admin/reloj", "Reloj checador", "IconReloj"),
    leaf("/admin/reloj/sesiones", "Inicios de sesión", "IconReloj", true),
    leaf("/admin/anaqueles", "Distribución de anaqueles", "IconInventario"),
    leaf("/admin/actividades", "Calendario de actividades", "IconCalendario"),
    leaf("/admin/bonos-extra", "Bonos extraordinarios", "IconBonoExtra", true),
    leaf("/admin/bonos", "Bonos semanales", "IconBonoSemanal", true),
    leaf("/admin/empleados", "Empleados", "IconEmpleados", true),
    leaf("/admin/sueldos", "Sueldos y salarios", "IconSueldos", true),
    leaf("/admin/vacaciones", "Vacaciones y aguinaldo", "IconCalendario", true),
  ]),
  group("mercancia", "Mercancía", "IconMercancia", [
    leaf("/admin/inventario", "Inventario", "IconInventario", true),
    leaf("/admin/proveedores", "Proveedores", "IconProveedores", true),
    leaf("/admin/compras", "Recepción de mercancía", "IconCompras", true),
    leaf("/admin/catalogo", "Catálogo de productos", "IconVentas", true),
    leaf("/admin/negados", "Negados y faltantes", "IconNegados", false),
    // admin-only por ahora: todavía no se publica a vendedoras (pendiente de que
    // Ricardo lo revise y decida habilitarlo desde Configuración > Permisos).
    leaf("/admin/caducidad-corta", "Caducidad corta", "IconCaducidad", true),
  ]),
  group("finanzas", "Finanzas", "IconFinanzas", [
    leaf("/admin/ventas", "Comparativa de ventas", "IconVentas", true),
    leaf("/admin/finanzas", "Estado de resultados", "IconFinanzas", true),
    leaf("/admin/finanzas/gastos", "Gastos fijos y variables", "IconGastos", true),
    leaf("/admin/punto-equilibrio", "Punto de equilibrio", "IconBalance", true),
    leaf("/admin/punto-equilibrio/simulador", "Simulador de escenarios", "IconSliders", true),
  ]),
  leaf("/admin/ayuda", "Ayuda", "IconAyuda"),
  leaf("/admin/historial", "Historial", "IconHistorial", true),
  leaf("/admin/configuracion", "Configuración", "IconSettings", true, true),
];

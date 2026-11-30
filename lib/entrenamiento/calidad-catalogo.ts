import { nombreProvisional } from "./alternativas-catalogo.ts";

export type EjercicioAuditable = {
  id: number;
  nombre: string;
  descripcion?: string | null;
  tipo: string;
  activo: boolean;
};

export type RutinaAuditable = { id: number; estado: string };

export type ReferenciaAuditable = {
  rutina_id: number;
  ejercicio_id: number;
  series: number | null;
  repeticiones: number | null;
  duracion_min: number | null;
};

export type PendienteCatalogo = {
  ejercicio: EjercicioAuditable;
  nombrePendiente: boolean;
  descripcionPendiente: boolean;
  sinPlantillaUtil: boolean;
  vinculadoARutina: boolean;
};

const entero = (n: number | null, min: number, max: number) =>
  n !== null && Number.isSafeInteger(n) && n >= min && n <= max;

/** Auditoría de plantillas, no una valoración de adecuación para un cliente.
 * Solo las rutinas publicadas con valores utilizables cuentan como referencia.
 */
export function auditarCatalogo(
  ejercicios: EjercicioAuditable[],
  rutinas: RutinaAuditable[],
  relaciones: ReferenciaAuditable[],
): PendienteCatalogo[] {
  const publicadas = new Set(rutinas.filter((r) => r.estado === "publicada").map((r) => r.id));
  const usadas = new Set(relaciones.map((r) => r.ejercicio_id));
  const conDuracion = new Set(relaciones.filter((r) =>
    publicadas.has(r.rutina_id) && entero(r.duracion_min, 1, 240),
  ).map((r) => r.ejercicio_id));
  const conRepeticiones = new Set(relaciones.filter((r) =>
    publicadas.has(r.rutina_id) && entero(r.series, 1, 10) && entero(r.repeticiones, 1, 100),
  ).map((r) => r.ejercicio_id));

  return ejercicios.filter((e) => e.activo).flatMap((ejercicio) => {
    const nombrePendiente = nombreProvisional(ejercicio.nombre);
    const descripcionPendiente = /demostrativ[oa]/i.test(ejercicio.descripcion ?? "");
    const sinPlantillaUtil = ejercicio.tipo === "fuerza"
      ? !conDuracion.has(ejercicio.id) && !conRepeticiones.has(ejercicio.id)
      : !conDuracion.has(ejercicio.id);
    return nombrePendiente || descripcionPendiente || sinPlantillaUtil ? [{
      ejercicio,
      nombrePendiente,
      descripcionPendiente,
      sinPlantillaUtil,
      vinculadoARutina: usadas.has(ejercicio.id),
    }] : [];
  }).sort((a, b) => Number(b.nombrePendiente || b.descripcionPendiente) -
    Number(a.nombrePendiente || a.descripcionPendiente) ||
    Number(b.sinPlantillaUtil) - Number(a.sinPlantillaUtil) || a.ejercicio.nombre.localeCompare(b.ejercicio.nombre, "es"));
}

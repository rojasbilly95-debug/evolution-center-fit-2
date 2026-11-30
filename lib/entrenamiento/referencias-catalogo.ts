import { resumenTiempoSesion, type EjercicioBorrador, type SesionBorrador } from "./borrador-plan.ts";

/** Valores históricos de una plantilla, nunca una prescripción individual. */
export type ReferenciaCatalogo = {
  rutina_id: number;
  rutina: string;
  objetivo: string;
  nivel: string;
  frecuencia_semanal: number;
  minutos_rutina: number;
  series: number | null;
  repeticiones: number | null;
  duracion_min: number | null;
  descanso_seg: number | null;
  avisos: string[];
};

type Rutina = {
  id: number;
  nombre: string;
  objetivo: string;
  nivel: string;
  frecuencia_semanal: number;
  duracion_min: number;
  lugar: string;
  estado: string;
};

type Relacion = {
  rutina_id: number;
  ejercicio_id: number;
  series: number | null;
  repeticiones: number | null;
  duracion_min: number | null;
  descanso_seg: number | null;
};

type Perfil = {
  objetivo: string;
  experiencia: string;
  frecuencia_semanal: number;
  minutos_por_sesion: number;
  lugar: string;
};

function enteroEnRango(valor: unknown, minimo: number, maximo: number): number | null {
  return typeof valor === "number" && Number.isSafeInteger(valor) && valor >= minimo && valor <= maximo
    ? valor : null;
}

/** No convierte datos incompletos ni desbordados del catálogo en valores de un plan. */
export function referenciasDeRutinas(
  rutinas: Rutina[],
  relaciones: Relacion[],
  perfil: Perfil,
  ejerciciosPermitidos: number[],
): Record<string, ReferenciaCatalogo[]> {
  const permitidos = new Set(ejerciciosPermitidos);
  const publicadas = new Map(rutinas.filter((rutina) => rutina.estado === "publicada")
    .map((rutina) => [rutina.id, rutina]));
  const resultado: Record<string, ReferenciaCatalogo[]> = {};

  for (const fila of relaciones) {
    const rutina = publicadas.get(fila.rutina_id);
    if (!rutina || !permitidos.has(fila.ejercicio_id)) continue;

    const series = enteroEnRango(fila.series, 1, 10);
    const repeticiones = enteroEnRango(fila.repeticiones, 1, 100);
    const duracion_min = enteroEnRango(fila.duracion_min, 1, perfil.minutos_por_sesion);
    const descanso_seg = enteroEnRango(fila.descanso_seg, 0, 600);
    if (series === null && repeticiones === null && duracion_min === null) continue;

    const avisos: string[] = [];
    if (rutina.objetivo !== perfil.objetivo) avisos.push("Objetivo de origen diferente");
    if (rutina.nivel !== perfil.experiencia) avisos.push("Nivel de origen diferente");
    if (rutina.frecuencia_semanal !== perfil.frecuencia_semanal) avisos.push("Frecuencia de origen diferente");
    if (rutina.lugar !== perfil.lugar && rutina.lugar !== "mixto") avisos.push("Lugar de origen diferente");
    if (rutina.duracion_min > perfil.minutos_por_sesion) avisos.push("Sesión original más larga");
    if (fila.duracion_min !== null && duracion_min === null) avisos.push("Duración fuera del máximo del cliente");

    const referencia: ReferenciaCatalogo = {
      rutina_id: rutina.id,
      rutina: rutina.nombre,
      objetivo: rutina.objetivo,
      nivel: rutina.nivel,
      frecuencia_semanal: rutina.frecuencia_semanal,
      minutos_rutina: rutina.duracion_min,
      series,
      repeticiones,
      duracion_min,
      descanso_seg,
      avisos,
    };
    const llave = String(fila.ejercicio_id);
    (resultado[llave] ??= []).push(referencia);
  }

  for (const referencias of Object.values(resultado)) {
    referencias.sort((a, b) => a.avisos.length - b.avisos.length || a.rutina_id - b.rutina_id);
    referencias.splice(3); // Máximo tres alternativas identificadas por su rutina.
  }
  return resultado;
}

/** Copia solo campos vacíos, con aceptación explícita y sin cargas ni intensidad. */
export function completarDesdeReferencia(
  ejercicio: EjercicioBorrador,
  referencia: ReferenciaCatalogo,
): EjercicioBorrador {
  if (ejercicio.tipo === "fuerza") {
    if (ejercicio.modo === "repeticiones" && referencia.repeticiones !== null) {
      return {
        ...ejercicio,
        series: ejercicio.series ?? referencia.series,
        repeticiones: ejercicio.repeticiones ?? referencia.repeticiones,
        descanso_segundos: ejercicio.descanso_segundos ?? referencia.descanso_seg,
      };
    }
    if (ejercicio.modo === "tiempo") {
      return {
        ...ejercicio,
        series: ejercicio.series ?? referencia.series,
        minutos: ejercicio.minutos ?? referencia.duracion_min,
        descanso_segundos: ejercicio.descanso_segundos ?? referencia.descanso_seg,
      };
    }
    // En fuerza por repeticiones, la duración de la plantilla no se trata como
    // duración total de la sesión, porque puede excluir pausas/transiciones.
    return ejercicio;
  }
  return {
    ...ejercicio,
    minutos: ejercicio.minutos ?? referencia.duracion_min,
    // El descanso de una plantilla aeróbica no necesariamente corresponde
    // a la pausa entre intervalos del editor: no trasladarlo sin revisión.
    descanso_segundos: ejercicio.descanso_segundos,
  };
}

/** Completa datos del catálogo solo tras la acción expresa del entrenador.
 * Conserva los valores existentes y evita superar el límite de cada sesión.
 * No guarda, valida ni asigna el plan.
 */
export function completarSemanaDesdeReferencias(
  sesiones: SesionBorrador[],
  referencias: Record<string, ReferenciaCatalogo[]>,
  maximoMinutos: number,
): { sesiones: SesionBorrador[]; ejerciciosActualizados: number; omitidosPorTiempo: number } {
  let ejerciciosActualizados = 0;
  let omitidosPorTiempo = 0;
  const nuevasSesiones = sesiones.map((sesion) => {
    const ejercicios = [...sesion.ejercicios];
    for (let indice = 0; indice < ejercicios.length; indice++) {
      const actual = ejercicios[indice];
      let aplicada = false;
      let exceso = false;
      for (const referencia of referencias[String(actual.id)] ?? []) {
        const candidata = completarDesdeReferencia(actual, referencia);
        if (candidata.series === actual.series && candidata.repeticiones === actual.repeticiones &&
            candidata.minutos === actual.minutos && candidata.descanso_segundos === actual.descanso_segundos) {
          continue;
        }
        const siguiente = [...ejercicios];
        siguiente[indice] = candidata;
        if (resumenTiempoSesion({ ...sesion, ejercicios: siguiente }, maximoMinutos).excede) {
          exceso = true;
          continue;
        }
        ejercicios[indice] = candidata;
        ejerciciosActualizados++;
        aplicada = true;
        break;
      }
      if (!aplicada && exceso) omitidosPorTiempo++;
    }
    return { ...sesion, ejercicios };
  });
  return { sesiones: nuevasSesiones, ejerciciosActualizados, omitidosPorTiempo };
}

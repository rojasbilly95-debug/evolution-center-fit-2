import type {
  EjercicioPropuesto,
  PropuestaSemanal,
} from "./propuesta-semanal.ts";

export type EjercicioBorrador = EjercicioPropuesto & {
  /** El entrenador elige cómo documentar cada ejercicio de fuerza. */
  modo: "repeticiones" | "tiempo";
  series: number | null;
  repeticiones: number | null;
  /** Minutos TOTALES del ejercicio, incluidos los descansos, si se declaran. */
  minutos: number | null;
  descanso_segundos: number | null;
  indicaciones: string;
};

export type SesionBorrador = {
  dia: number;
  lugar: "casa" | "gimnasio";
  modalidad: "virtual" | "presencial";
  ejercicios: EjercicioBorrador[];
};

type Validacion =
  | { valido: true; sesiones: SesionBorrador[]; faltantes: string[] }
  | { valido: false; error: string };

const esObjeto = (valor: unknown): valor is Record<string, unknown> =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor);

/**
 * Un tiempo declarado por el entrenador prevalece sobre una aproximación.
 * En fuerza por repeticiones, la estimación usa 3 s/repetición más las pausas
 * ENTRE series, solo si todos esos datos están disponibles. No incluye
 * calentamiento, transiciones ni otras pausas: nunca acredita seguridad.
 */
export function resumenTiempoSesion(
  sesion: SesionBorrador,
  maximoMinutos: number,
): { minutos: number; sinTiempo: number; estimaciones: number; excede: boolean } {
  let segundos = 0;
  let sinTiempo = 0;
  let estimaciones = 0;

  for (const ejercicio of sesion.ejercicios) {
    const fuerzaCalculable = ejercicio.tipo === "fuerza" && ejercicio.modo === "repeticiones" &&
      ejercicio.series !== null && ejercicio.repeticiones !== null &&
      ejercicio.descanso_segundos !== null &&
      ejercicio.series > 0 && ejercicio.repeticiones > 0 && ejercicio.descanso_segundos >= 0;
    const segundosPorSeries = fuerzaCalculable
      ? ejercicio.series! * ejercicio.repeticiones! * 3 +
        (ejercicio.series! - 1) * ejercicio.descanso_segundos!
      : null;

    if (ejercicio.minutos !== null && Number.isFinite(ejercicio.minutos) && ejercicio.minutos >= 0) {
      // No aceptar que una cifra declarada esconda una estimación mayor.
      segundos += Math.max(ejercicio.minutos * 60, segundosPorSeries ?? 0);
      if (segundosPorSeries !== null && segundosPorSeries > ejercicio.minutos * 60) estimaciones++;
    } else if (segundosPorSeries !== null) {
      segundos += segundosPorSeries;
      estimaciones++;
    } else {
      sinTiempo++;
    }
  }

  const minutos = Math.ceil(segundos / 6) / 10;
  return { minutos, sinTiempo, estimaciones, excede: minutos > maximoMinutos };
}

function enteroOpcional(valor: unknown, min: number, max: number): number | null | false {
  if (valor === null || valor === undefined || valor === "") return null;
  if (typeof valor !== "number" || !Number.isSafeInteger(valor) || valor < min || valor > max) {
    return false;
  }
  return valor;
}

/**
 * Reconstruye el borrador usando únicamente ejercicios de la propuesta que
 * el servidor acaba de recalcular. No confía en nombre, lugar o equipamiento
 * enviados por el navegador. Los campos opcionales son revisión humana.
 */
export function validarBorradorPlan(propuesta: PropuestaSemanal, valor: unknown): Validacion {
  if (propuesta.estado === "revision_previa" || propuesta.dias.length === 0) {
    return { valido: false, error: "El perfil requiere revisión antes de preparar ejercicios." };
  }
  if (!Array.isArray(valor) || valor.length !== propuesta.dias.length) {
    return { valido: false, error: "Los días del borrador no coinciden con el perfil." };
  }

  const faltantes: string[] = [];
  const sesiones: SesionBorrador[] = [];
  let totalEjercicios = 0;
  const tiposSemana = new Set<string>();

  for (const dia of propuesta.dias) {
    const enviados = valor.filter((fila) => esObjeto(fila) && fila.dia === dia.dia);
    if (enviados.length !== 1) {
      return { valido: false, error: "Hay días faltantes, desconocidos o repetidos." };
    }
    const entrada = enviados[0] as Record<string, unknown>;
    if (entrada.lugar !== dia.lugar || entrada.modalidad !== dia.modalidad ||
        !Array.isArray(entrada.ejercicios) ||
        entrada.ejercicios.length > propuesta.max_ejercicios_por_dia) {
      return { valido: false, error: "El borrador altera el lugar, la modalidad o la capacidad de una sesión." };
    }
    const ejercicios: EjercicioBorrador[] = [];
    const ids = new Set<number>();
    const tipos = new Set<string>();

    for (const desconocido of entrada.ejercicios) {
      if (!esObjeto(desconocido) || !Number.isSafeInteger(desconocido.id) ||
          typeof desconocido.id !== "number") {
        return { valido: false, error: "Un ejercicio tiene un identificador inválido." };
      }
      const id = desconocido.id;
      const catalogado = dia.alternativas.find((item) => item.id === id);
      if (!catalogado || ids.has(id)) {
        return { valido: false, error: "Hay ejercicios repetidos o incompatibles con el catálogo verificado." };
      }
      ids.add(id);
      if (["aerobico", "movilidad"].includes(catalogado.tipo) && tipos.has(catalogado.tipo)) {
        return { valido: false, error: "Revisa las actividades aeróbicas o de movilidad duplicadas en un mismo día." };
      }
      tipos.add(catalogado.tipo);
      tiposSemana.add(catalogado.tipo);

      const series = enteroOpcional(desconocido.series, 1, 10);
      const repeticiones = enteroOpcional(desconocido.repeticiones, 1, 100);
      const minutos = enteroOpcional(desconocido.minutos, 1, propuesta.minutos_maximos);
      const descanso_segundos = enteroOpcional(desconocido.descanso_segundos, 0, 600);
      const indicaciones = desconocido.indicaciones ?? "";
      // Borradores V3 sin `modo` se siguen leyendo con el modo adecuado por tipo.
      const modo = desconocido.modo ?? (catalogado.tipo === "fuerza" ? "repeticiones" : "tiempo");

      if ([series, repeticiones, minutos, descanso_segundos].includes(false) ||
          typeof indicaciones !== "string" || indicaciones.length > 250 ||
          !["repeticiones", "tiempo"].includes(modo as string) ||
          (catalogado.tipo !== "fuerza" && (modo !== "tiempo" || series !== null || repeticiones !== null)) ||
          (catalogado.tipo === "fuerza" && modo === "tiempo" && repeticiones !== null)) {
        return { valido: false, error: "Revisa series, repeticiones, minutos, descansos e indicaciones." };
      }

      if (catalogado.tipo === "fuerza" && modo === "repeticiones" &&
          (series === null || repeticiones === null)) {
        faltantes.push(`Completar series y repeticiones de ${catalogado.nombre} (${dia.dia}).`);
      }
      if (catalogado.tipo === "fuerza" && modo === "tiempo" &&
          (series === null || minutos === null)) {
        faltantes.push(`Completar series y minutos totales de ${catalogado.nombre} (${dia.dia}).`);
      }
      if (catalogado.tipo !== "fuerza" && minutos === null) {
        faltantes.push(`Completar los minutos de ${catalogado.nombre} (${dia.dia}).`);
      }
      if (catalogado.tipo === "fuerza" && modo === "repeticiones" &&
          descanso_segundos === null && minutos === null) {
        faltantes.push(`Indicar descanso o duración total de ${catalogado.nombre} (${dia.dia}) para estimar el tiempo.`);
      }
      if (/\bvariante\s+\d+\b/i.test(catalogado.nombre)) {
        faltantes.push(`Revisar el nombre provisional de ${catalogado.nombre} (${dia.dia}) en el catálogo.`);
      }

      ejercicios.push({
        ...catalogado,
        modo: modo as "repeticiones" | "tiempo",
        series: series as number | null,
        repeticiones: repeticiones as number | null,
        minutos: minutos as number | null,
        descanso_segundos: descanso_segundos as number | null,
        indicaciones: indicaciones.trim(),
      });
    }
    if (ejercicios.length === 0) {
      faltantes.push(`Faltan ejercicios para el día ${dia.dia}.`);
    }
    totalEjercicios += ejercicios.length;
    const sesion: SesionBorrador = { dia: dia.dia, lugar: dia.lugar, modalidad: dia.modalidad, ejercicios };
    if (resumenTiempoSesion(sesion, propuesta.minutos_maximos).excede) {
      return { valido: false, error: `El tiempo registrado o estimado del día ${dia.dia} supera ${propuesta.minutos_maximos} minutos. Revisa la sesión.` };
    }
    sesiones.push(sesion);
  }

  if (totalEjercicios === 0) {
    return { valido: false, error: "El borrador necesita al menos un ejercicio." };
  }
  const necesarios = propuesta.objetivo === "perder_grasa" ||
      propuesta.objetivo === "mejorar_condicion_fisica"
    ? ["fuerza", "aerobico"]
    : propuesta.objetivo === "ganar_masa_muscular"
      ? ["fuerza"]
      : propuesta.objetivo === "mejorar_resistencia"
        ? ["aerobico"]
        : [];
  for (const tipo of necesarios) {
    if (!tiposSemana.has(tipo)) faltantes.push(`Falta actividad de ${tipo} para el objetivo principal.`);
  }
  return { valido: true, sesiones, faltantes };
}

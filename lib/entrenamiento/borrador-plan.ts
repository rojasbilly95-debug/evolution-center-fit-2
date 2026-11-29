import type {
  EjercicioPropuesto,
  PropuestaSemanal,
} from "./propuesta-semanal.ts";

export type EjercicioBorrador = EjercicioPropuesto & {
  series: number | null;
  repeticiones: number | null;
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
    let duracionDeclarada = 0;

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

      if ([series, repeticiones, minutos, descanso_segundos].includes(false) ||
          typeof indicaciones !== "string" || indicaciones.length > 250) {
        return { valido: false, error: "Revisa series, repeticiones, minutos, descansos e indicaciones." };
      }
      duracionDeclarada += minutos === false ? 0 : minutos ?? 0;

      if (catalogado.tipo === "fuerza" && (series === null || repeticiones === null)) {
        faltantes.push(`Completar series y repeticiones de ${catalogado.nombre} (${dia.dia}).`);
      }
      if (catalogado.tipo !== "fuerza" && minutos === null) {
        faltantes.push(`Completar los minutos de ${catalogado.nombre} (${dia.dia}).`);
      }

      ejercicios.push({
        ...catalogado,
        series: series as number | null,
        repeticiones: repeticiones as number | null,
        minutos: minutos as number | null,
        descanso_segundos: descanso_segundos as number | null,
        indicaciones: indicaciones.trim(),
      });
    }
    if (duracionDeclarada > propuesta.minutos_maximos) {
      return { valido: false, error: "La duración declarada supera el máximo de un día." };
    }
    if (ejercicios.length === 0) {
      faltantes.push(`Faltan ejercicios para el día ${dia.dia}.`);
    }
    totalEjercicios += ejercicios.length;
    sesiones.push({ dia: dia.dia, lugar: dia.lugar, modalidad: dia.modalidad, ejercicios });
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

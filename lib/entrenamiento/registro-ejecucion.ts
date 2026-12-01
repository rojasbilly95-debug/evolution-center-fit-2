/** Validación pura del registro de V15.3. La función SQL repite las reglas. */
export type EjercicioPrescrito = {
  id: number;
  tipo: string;
  modo: "repeticiones" | "tiempo";
};

export type RegistroEjercicioGE = {
  orden: number;
  id: number;
  estado: "pendiente" | "realizado" | "omitido";
  repeticiones_por_serie: number[];
  minutos_realizados: number | null;
  nota: string;
};

type Validacion =
  | { valido: true; registros: RegistroEjercicioGE[] }
  | { valido: false; error: string };

const objeto = (valor: unknown): valor is Record<string, unknown> =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor);

export function validarRegistroEjecucionGE(
  valor: unknown,
  prescritos: EjercicioPrescrito[],
  accion: "guardar" | "enviar",
): Validacion {
  if (!Array.isArray(valor) || valor.length > prescritos.length ||
      (accion === "enviar" && valor.length !== prescritos.length)) {
    return { valido: false, error: "Registra todos los ejercicios del día antes de enviar." };
  }

  const vistos = new Set<number>();
  const registros: RegistroEjercicioGE[] = [];
  for (const fila of valor) {
    if (!objeto(fila) || !Number.isSafeInteger(fila.orden) ||
        typeof fila.orden !== "number" || fila.orden < 1 ||
        fila.orden > prescritos.length || vistos.has(fila.orden) ||
        !Number.isSafeInteger(fila.id) || typeof fila.id !== "number" ||
        prescritos[fila.orden - 1]?.id !== fila.id ||
        typeof fila.estado !== "string" ||
        !["pendiente", "realizado", "omitido"].includes(fila.estado) ||
        !Array.isArray(fila.repeticiones_por_serie) ||
        fila.repeticiones_por_serie.length > 10 ||
        fila.repeticiones_por_serie.some((reps) =>
          !Number.isSafeInteger(reps) || reps < 1 || reps > 200
        ) ||
        (fila.minutos_realizados !== null &&
          (typeof fila.minutos_realizados !== "number" ||
            !Number.isFinite(fila.minutos_realizados) ||
            fila.minutos_realizados < 0 || fila.minutos_realizados > 600 ||
            Math.round(fila.minutos_realizados * 100) / 100 !== fila.minutos_realizados)) ||
        typeof fila.nota !== "string" || fila.nota.length > 250 ||
        Object.keys(fila).some((key) =>
          !["orden", "id", "estado", "repeticiones_por_serie", "minutos_realizados", "nota"].includes(key)
        )) {
      return { valido: false, error: "Hay un ejercicio con datos inválidos o ajenos al plan aprobado." };
    }
    if (accion === "enviar" && fila.estado === "pendiente") {
      return { valido: false, error: "Indica si realizaste u omitiste cada ejercicio." };
    }
    vistos.add(fila.orden);
    const repeticiones = fila.repeticiones_por_serie as number[];
    const minutos = fila.minutos_realizados as number | null;
    if (fila.estado === "realizado") {
      const ejercicio = prescritos[fila.orden - 1];
      if (ejercicio.tipo === "fuerza" && ejercicio.modo === "repeticiones") {
        if (repeticiones.length === 0 || minutos !== null) {
          return { valido: false, error: "Registra las repeticiones realmente hechas en cada serie." };
        }
      } else if (minutos === null || minutos <= 0 || repeticiones.length !== 0) {
        return { valido: false, error: "Registra los minutos realmente dedicados al ejercicio." };
      }
    } else if (repeticiones.length !== 0 || minutos !== null) {
      return { valido: false, error: "Un ejercicio pendiente u omitido no puede contener actividad realizada." };
    }
    registros.push({
      orden: fila.orden,
      id: fila.id,
      estado: fila.estado as RegistroEjercicioGE["estado"],
      repeticiones_por_serie: [...repeticiones],
      minutos_realizados: minutos,
      nota: fila.nota.trim(),
    });
  }
  registros.sort((a, b) => a.orden - b.orden);
  return { valido: true, registros };
}

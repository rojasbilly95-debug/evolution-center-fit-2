// Respuestas declaradas por el cliente, no diagnósticos médicos.
// Las opciones son apoyo para la conversación con el entrenador.
export const ZONAS_CONSIDERACIONES = [
  { valor: "rodillas", etiqueta: "Rodillas" },
  { valor: "espalda", etiqueta: "Espalda" },
  { valor: "hombros", etiqueta: "Hombros" },
  { valor: "munecas", etiqueta: "Muñecas" },
  { valor: "tobillos", etiqueta: "Tobillos" },
  { valor: "otra", etiqueta: "Otra zona" },
] as const;

export const MOVIMIENTOS_A_EVITAR = [
  { valor: "saltos", etiqueta: "Saltos o impactos" },
  { valor: "correr", etiqueta: "Correr" },
  { valor: "cargas_altas", etiqueta: "Cargas elevadas" },
  { valor: "flexion_profunda", etiqueta: "Flexiones profundas" },
] as const;

export type ZonaConsideracion = (typeof ZONAS_CONSIDERACIONES)[number]["valor"];
export type MovimientoEvitar = (typeof MOVIMIENTOS_A_EVITAR)[number]["valor"];
export type EstadoConsideraciones = "ninguna" | "limitaciones" | "conversar";

export type ConsideracionesEntrenamiento = {
  version: 1;
  estado: EstadoConsideraciones;
  zonas: ZonaConsideracion[];
  evitar: MovimientoEvitar[];
};

function listaValida<T extends string>(
  valor: unknown,
  permitidos: readonly T[]
): valor is T[] {
  return (
    Array.isArray(valor) &&
    valor.length <= permitidos.length &&
    valor.every((item) => typeof item === "string" && permitidos.includes(item as T)) &&
    new Set(valor).size === valor.length
  );
}

export function normalizarConsideraciones(
  valor: unknown
): ConsideracionesEntrenamiento | null {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    return null;
  }

  const datos = valor as Record<string, unknown>;
  if (
    datos.version !== 1 ||
    !["ninguna", "limitaciones", "conversar"].includes(String(datos.estado)) ||
    !listaValida(datos.zonas, ZONAS_CONSIDERACIONES.map((item) => item.valor)) ||
    !listaValida(datos.evitar, MOVIMIENTOS_A_EVITAR.map((item) => item.valor))
  ) {
    return null;
  }

  const estado = datos.estado as EstadoConsideraciones;
  if (estado !== "limitaciones" && (datos.zonas.length || datos.evitar.length)) {
    return null;
  }

  return {
    version: 1,
    estado,
    // Orden canónico para que seleccionar las mismas casillas en otro orden
    // no invalide una revisión profesional ya realizada.
    zonas: [...(datos.zonas as ZonaConsideracion[])].sort(),
    evitar: [...(datos.evitar as MovimientoEvitar[])].sort(),
  };
}

export function resumenConsideraciones(
  valor: ConsideracionesEntrenamiento | null | undefined
): string[] {
  if (!valor) return [];
  if (valor.estado === "ninguna") return ["No declara limitaciones conocidas."];
  if (valor.estado === "conversar") {
    return ["Solicita conversar con el entrenador antes de validar el plan."];
  }

  const zonas = ZONAS_CONSIDERACIONES.filter((item) =>
    valor.zonas.includes(item.valor)
  ).map((item) => item.etiqueta);
  const movimientos = MOVIMIENTOS_A_EVITAR.filter((item) =>
    valor.evitar.includes(item.valor)
  ).map((item) => item.etiqueta);

  return [
    zonas.length ? `Zonas señaladas: ${zonas.join(", ")}.` : "",
    movimientos.length ? `Movimientos que solicita evitar: ${movimientos.join(", ")}.` : "",
  ].filter(Boolean);
}

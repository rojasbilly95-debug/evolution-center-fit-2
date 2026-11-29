/**
 * Borrador orientativo para revisión profesional. No prescribe cargas, series
 * ni intensidades, no publica rutinas y nunca autoriza una asignación.
 */
export type LugarPlan = "casa" | "gimnasio";
export type ModalidadPlan = "presencial" | "virtual";
export type TipoActividad = "fuerza" | "aerobico" | "movilidad";

export type DiaPreferido = {
  dia: number;
  lugar: LugarPlan;
  modalidad: ModalidadPlan;
};

export type EjercicioCatalogo = {
  id: number;
  nombre: string;
  nivel: string;
  lugar: string;
  equipamiento: string;
  tipo: string | null;
  grupo_muscular: string | null;
  activo: boolean;
};

export type EjercicioPropuesto = {
  id: number;
  nombre: string;
  tipo: TipoActividad;
  grupo: string;
  equipamiento: string;
};

export type DiaPropuesto = DiaPreferido & {
  ejercicios: EjercicioPropuesto[];
  alternativas: EjercicioPropuesto[];
};

export type PropuestaSemanal = {
  estado: "borrador_para_revision" | "catalogo_insuficiente" | "revision_previa";
  objetivo: string;
  minutos_maximos: number;
  max_ejercicios_por_dia: number;
  dias: DiaPropuesto[];
  advertencias: string[];
  requiere_aprobacion: true;
};

export type PerfilPropuesta = {
  objetivo: string;
  objetivo_secundario?: string | null;
  experiencia: string;
  minutos_por_sesion: number;
  frecuencia_semanal: number;
  lugar: string;
  equipamiento?: string[] | null;
  equipamiento_casa?: string[] | null;
  equipamiento_gimnasio?: string[] | null;
  restricciones?: string | null;
  consideraciones_entrenamiento?: unknown;
};

const NIVELES: Record<string, number> = {
  principiante: 1,
  intermedio: 2,
  avanzado: 3,
};

function normalizar(texto: string): string {
  return texto.toLocaleLowerCase("es").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").trim();
}

/** No inferir el tipo de ejercicio a partir de su nombre. */
export function tipoActividad(tipo: string | null): TipoActividad | null {
  const valor = normalizar(tipo ?? "");
  if (/cardio|aerob|resistencia cardiovascular|resistencia aerobica/.test(valor)) {
    return "aerobico";
  }
  if (/fuerza|muscul|hipertrofia|resistencia muscular/.test(valor)) {
    return "fuerza";
  }
  if (/movilidad|flexibilidad|estiramiento/.test(valor)) {
    return "movilidad";
  }
  return null;
}

function equipoEnLugar(perfil: PerfilPropuesta, lugar: LugarPlan): Set<string> {
  const declarado = lugar === "casa"
    ? perfil.equipamiento_casa
    : perfil.equipamiento_gimnasio;
  const equipos = declarado ?? (perfil.lugar === lugar ? perfil.equipamiento : []);
  return new Set([...(Array.isArray(equipos) ? equipos : []), "peso_corporal"]);
}

function requiereRevisionPrevia(perfil: PerfilPropuesta): boolean {
  if (perfil.restricciones?.trim()) return true;
  const valor = perfil.consideraciones_entrenamiento;
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return false;
  const estado = (valor as { estado?: unknown }).estado;
  return estado === "limitaciones" || estado === "conversar";
}

function tiposNecesarios(objetivo: string): TipoActividad[] {
  switch (objetivo) {
    case "perder_grasa":
    case "mejorar_condicion_fisica":
      return ["fuerza", "aerobico"];
    case "ganar_masa_muscular":
      return ["fuerza"];
    case "mejorar_resistencia":
      return ["aerobico"];
    default:
      return [];
  }
}

export function proponerSemana(
  perfil: PerfilPropuesta,
  dias: DiaPreferido[] | null,
  catalogo: EjercicioCatalogo[],
): PropuestaSemanal {
  const advertencias: string[] = [];
  const base: PropuestaSemanal = {
    estado: "catalogo_insuficiente",
    objetivo: perfil.objetivo,
    minutos_maximos: perfil.minutos_por_sesion,
    max_ejercicios_por_dia: 0,
    dias: [],
    advertencias,
    requiere_aprobacion: true,
  };

  if (!dias || dias.length !== perfil.frecuencia_semanal ||
      new Set(dias.map((item) => item.dia)).size !== dias.length ||
      dias.some((item) => !Number.isInteger(item.dia) || item.dia < 1 || item.dia > 7 ||
        !["casa", "gimnasio"].includes(item.lugar) ||
        !["presencial", "virtual"].includes(item.modalidad) ||
        (perfil.lugar !== "mixto" && item.lugar !== perfil.lugar))) {
    advertencias.push("El cliente debe declarar y verificar sus días de entrenamiento antes de elaborar una propuesta.");
    return base;
  }
  if (requiereRevisionPrevia(perfil)) {
    advertencias.push("Las consideraciones declaradas requieren valoración del entrenador antes de seleccionar ejercicios.");
    return { ...base, estado: "revision_previa" };
  }

  const niveles = NIVELES[perfil.experiencia] ?? 0;
  const tiposObjetivo = tiposNecesarios(perfil.objetivo);
  if (!niveles || tiposObjetivo.length === 0) {
    advertencias.push("Objetivo o nivel no reconocido: se requiere revisión del perfil.");
    return base;
  }

  if (!Number.isFinite(perfil.minutos_por_sesion) || perfil.minutos_por_sesion < 15) {
    advertencias.push("El tiempo por sesión es insuficiente o no válido para elaborar un borrador.");
    return base;
  }
  const cantidadPorDia = Math.min(4, Math.max(1, Math.floor(perfil.minutos_por_sesion / 15)));
  base.max_ejercicios_por_dia = cantidadPorDia;
  const seleccionadosEnSemana = new Map<number, number>();
  const tiposCubiertos = new Set<TipoActividad>();
  const catalogoValido = catalogo.filter((ejercicio) =>
    ejercicio.activo &&
    Number.isSafeInteger(ejercicio.id) && ejercicio.id > 0 &&
    (NIVELES[ejercicio.nivel] ?? 99) <= niveles &&
    tipoActividad(ejercicio.tipo) !== null
  );

  base.dias = [...dias].sort((a, b) => a.dia - b.dia).map((dia, indice) => {
    const disponibles = equipoEnLugar(perfil, dia.lugar);
    const opciones = catalogoValido
      .filter((ejercicio) =>
        (ejercicio.lugar === dia.lugar || ejercicio.lugar === "mixto") &&
        disponibles.has(ejercicio.equipamiento)
      )
      .map((ejercicio): EjercicioPropuesto => ({
        id: ejercicio.id,
        nombre: ejercicio.nombre,
        tipo: tipoActividad(ejercicio.tipo)!,
        grupo: ejercicio.grupo_muscular?.trim() || "Sin grupo clasificado",
        equipamiento: ejercicio.equipamiento,
      }));

    const preferido = tiposObjetivo[indice % tiposObjetivo.length];
    const prioridad = [preferido, ...tiposObjetivo.filter((tipo) => tipo !== preferido)];
    const ordenadas = [...opciones].sort((a, b) => {
      const prioridadA = prioridad.indexOf(a.tipo);
      const prioridadB = prioridad.indexOf(b.tipo);
      const comparacion = (prioridadA < 0 ? 10 : prioridadA) - (prioridadB < 0 ? 10 : prioridadB);
      return comparacion || (seleccionadosEnSemana.get(a.id) ?? 0) -
        (seleccionadosEnSemana.get(b.id) ?? 0) || a.id - b.id;
    });

    const elegidos: EjercicioPropuesto[] = [];
    const grupos = new Set<string>();
    function seleccionar(opcion: EjercicioPropuesto) {
      // Dos variantes aeróbicas de un mismo día no representan necesariamente
      // más cobertura; evitar duplicarlas en el borrador inicial.
      if (elegidos.length >= cantidadPorDia || grupos.has(normalizar(opcion.grupo)) ||
          (opcion.tipo === "aerobico" && elegidos.some((e) => e.tipo === "aerobico")) ||
          (opcion.tipo === "movilidad" && elegidos.some((e) => e.tipo === "movilidad"))) {
        return;
      }
      elegidos.push(opcion);
      grupos.add(normalizar(opcion.grupo));
      tiposCubiertos.add(opcion.tipo);
      seleccionadosEnSemana.set(opcion.id, (seleccionadosEnSemana.get(opcion.id) ?? 0) + 1);
    }

    // Reservar primero una opción por actividad necesaria; una oferta
    // abundante de fuerza no debe desplazar automáticamente todo el cardio.
    for (const tipo of prioridad) {
      const opcion = ordenadas.find((item) => item.tipo === tipo && !grupos.has(normalizar(item.grupo)));
      if (opcion) seleccionar(opcion);
    }
    for (const opcion of ordenadas) {
      if (elegidos.length === cantidadPorDia) break;
      seleccionar(opcion);
    }
    if (elegidos.length < Math.min(2, cantidadPorDia)) {
      advertencias.push(`No hay suficientes ejercicios clasificados y compatibles para el día ${dia.dia} en ${dia.lugar}.`);
    }
    // Garantizar que el editor pueda representar cada ejercicio ya elegido,
    // incluso cuando el catálogo tenga más de 50 alternativas.
    const alternativas = [
      ...elegidos,
      ...opciones.filter((opcion) => !elegidos.some((e) => e.id === opcion.id)),
    ].slice(0, 50);
    return { ...dia, ejercicios: elegidos, alternativas };
  });

  for (const tipo of tiposObjetivo) {
    if (!tiposCubiertos.has(tipo)) {
      advertencias.push(`Faltan ejercicios clasificados como ${tipo} para cubrir el objetivo principal.`);
    }
  }
  base.estado = advertencias.length > 0 ? "catalogo_insuficiente" : "borrador_para_revision";
  return base;
}

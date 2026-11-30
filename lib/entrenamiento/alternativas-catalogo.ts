import type { DiaPropuesto, EjercicioPropuesto } from "./propuesta-semanal.ts";
import type { EjercicioBorrador, SesionBorrador } from "./borrador-plan.ts";
import type { ReferenciaCatalogo } from "./referencias-catalogo.ts";

export const nombreProvisional = (nombre: string): boolean => /\bvariante\s+\d+\b/i.test(nombre);

/** Consulta también alternativas compatibles, repartidas entre días y en lotes
 * aceptados por la API. Nunca incluye ejercicios ajenos a la propuesta.
 */
export function lotesReferencias(
  dias: DiaPropuesto[],
  sesiones: SesionBorrador[],
  limite = 80,
): number[][] {
  const ids: number[] = [];
  const vistos = new Set<number>();
  const agregar = (id: number) => {
    if (!vistos.has(id) && ids.length < limite) {
      vistos.add(id);
      ids.push(id);
    }
  };
  sesiones.forEach((sesion) => sesion.ejercicios.forEach((ejercicio) => agregar(ejercicio.id)));
  const alternativas = dias.map((dia) => dia.alternativas.filter((item) => !nombreProvisional(item.nombre)));
  const largo = Math.max(0, ...alternativas.map((opciones) => opciones.length));
  for (let posicion = 0; posicion < largo && ids.length < limite; posicion++) {
    alternativas.forEach((opciones) => {
      if (opciones[posicion]) agregar(opciones[posicion].id);
    });
  }
  const lotes: number[][] = [];
  for (let inicio = 0; inicio < ids.length; inicio += 40) lotes.push(ids.slice(inicio, inicio + 40));
  return lotes;
}

function tieneDatosAplicables(ejercicio: EjercicioPropuesto, fuentes: ReferenciaCatalogo[]): boolean {
  return fuentes.some((fuente) => ejercicio.tipo === "fuerza"
    ? fuente.series !== null && fuente.repeticiones !== null
    : fuente.duracion_min !== null);
}

function grupoNormalizado(valor: string): string {
  return valor.toLocaleLowerCase("es").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").trim();
}

/** Para rótulos «(variante N)», busca el nombre base exacto dentro de las
 * alternativas ya autorizadas para ese día. No asume equivalencia ni cambia
 * automáticamente el ejercicio; el entrenador elige expresamente.
 */
export function alternativasParaNombreProvisional(
  dia: DiaPropuesto,
  sesion: SesionBorrador,
  posicion: number,
): EjercicioPropuesto[] {
  const actual = sesion.ejercicios[posicion];
  if (!actual || !nombreProvisional(actual.nombre)) return [];
  const nombreBase = actual.nombre.replace(/\s*\(\s*variante\s+\d+\s*\)\s*$/i, "").trim();
  if (nombreBase === actual.nombre || !nombreBase) return [];
  const otros = sesion.ejercicios.filter((_, indice) => indice !== posicion);
  return dia.alternativas.filter((opcion) =>
    opcion.id !== actual.id && !nombreProvisional(opcion.nombre) &&
    grupoNormalizado(opcion.nombre) === grupoNormalizado(nombreBase) &&
    opcion.tipo === actual.tipo && grupoNormalizado(opcion.grupo) === grupoNormalizado(actual.grupo) &&
    !otros.some((ejercicio) => ejercicio.id === opcion.id) &&
    !(opcion.tipo === "aerobico" && otros.some((e) => e.tipo === "aerobico")) &&
    !(opcion.tipo === "movilidad" && otros.some((e) => e.tipo === "movilidad")),
  ).slice(0, 3);
}

/** Ofrece opciones SOLO si el ejercicio no tiene referencias aplicables,
 * y del mismo tipo y grupo muscular. Esto no prueba equivalencia clínica:
 * el entrenador siempre debe revisar el cambio.
 */
export function sugerirAlternativas(
  dia: DiaPropuesto,
  sesion: SesionBorrador,
  posicion: number,
  referencias: Record<string, ReferenciaCatalogo[]>,
): EjercicioPropuesto[] {
  const actual = sesion.ejercicios[posicion];
  if (!actual) return [];
  if (tieneDatosAplicables(actual, referencias[String(actual.id)] ?? [])) return [];
  const grupo = grupoNormalizado(actual.grupo);
  if (!grupo || grupo === "sin grupo clasificado") return [];
  const otros = sesion.ejercicios.filter((_, indice) => indice !== posicion);
  return dia.alternativas.filter((opcion) =>
    opcion.id !== actual.id && opcion.tipo === actual.tipo && !nombreProvisional(opcion.nombre) &&
    grupoNormalizado(opcion.grupo) === grupo &&
    !otros.some((existente) => existente.id === opcion.id) &&
    !(opcion.tipo === "aerobico" && otros.some((existente) => existente.tipo === "aerobico")) &&
    !(opcion.tipo === "movilidad" && otros.some((existente) => existente.tipo === "movilidad")) &&
    tieneDatosAplicables(opcion, referencias[String(opcion.id)] ?? []),
  ).sort((a, b) => {
    const avisosA = referencias[String(a.id)]?.[0]?.avisos.length ?? 99;
    const avisosB = referencias[String(b.id)]?.[0]?.avisos.length ?? 99;
    return avisosA - avisosB || a.id - b.id;
  }).slice(0, 3);
}

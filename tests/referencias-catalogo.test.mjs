import assert from "node:assert/strict";
import test from "node:test";
import {
  completarDesdeReferencia, completarSemanaDesdeReferencias, referenciasDeRutinas,
} from "../lib/entrenamiento/referencias-catalogo.ts";

const perfil = {
  objetivo: "perder_grasa", experiencia: "principiante",
  frecuencia_semanal: 4, minutos_por_sesion: 60, lugar: "gimnasio",
};
const rutina = {
  id: 9, nombre: "Resistencia inicial", objetivo: "mejorar_resistencia",
  nivel: "principiante", frecuencia_semanal: 3, duracion_min: 50,
  lugar: "gimnasio", estado: "publicada",
};
const componente = {
  rutina_id: 9, ejercicio_id: 10, series: 3, repeticiones: 12,
  duracion_min: null, descanso_seg: 45,
};
const ejercicio = {
  id: 10, nombre: "Press", tipo: "fuerza", grupo: "Pecho", equipamiento: "maquinas",
  modo: "repeticiones", series: null, repeticiones: null,
  minutos: null, descanso_segundos: null, indicaciones: "",
};

test("muestra valores de rutinas publicadas sin confundirlos con compatibilidad", () => {
  const resultado = referenciasDeRutinas([rutina], [componente], perfil, [10]);
  assert.equal(resultado[10].length, 1);
  assert.equal(resultado[10][0].series, 3);
  assert.equal(resultado[10][0].repeticiones, 12);
  assert.deepEqual(resultado[10][0].avisos, [
    "Objetivo de origen diferente", "Frecuencia de origen diferente",
  ]);
});

test("descarta rutinas no publicadas y relaciones ajenas a los ejercicios pedidos", () => {
  const borrador = { ...rutina, id: 11, estado: "borrador" };
  const relaciones = [componente, { ...componente, rutina_id: 11 }, { ...componente, ejercicio_id: 99 }];
  const resultado = referenciasDeRutinas([rutina, borrador], relaciones, perfil, [10]);
  assert.equal(resultado[10].length, 1);
  assert.equal(resultado[99], undefined);
});

test("rechaza prescripciones fuera de rango sin inventar valores de duración", () => {
  const resultado = referenciasDeRutinas([rutina], [{
    ...componente, series: 20, repeticiones: 200, duracion_min: 90, descanso_seg: 1000,
  }], perfil, [10]);
  assert.equal(resultado[10], undefined);
});

test("prioriza referencias con menos diferencias y limita a tres alternativas", () => {
  const similares = [
    rutina,
    ...[4, 5, 6, 7].map((id) => ({ ...rutina, id, nombre: `Rutina ${id}`, objetivo: "perder_grasa", frecuencia_semanal: 4 })),
  ];
  const relaciones = similares.map((r) => ({ ...componente, rutina_id: r.id }));
  const resultado = referenciasDeRutinas(similares, relaciones, perfil, [10])[10];
  assert.equal(resultado.length, 3);
  assert.deepEqual(resultado.map((item) => item.rutina_id), [4, 5, 6]);
});

test("fuerza: completa solo campos vacíos, sin alterar valores revisados ni inferir minutos", () => {
  const ref = referenciasDeRutinas([rutina], [componente], perfil, [10])[10][0];
  const editado = { ...ejercicio, repeticiones: 8, indicaciones: "Técnica supervisada" };
  const resultado = completarDesdeReferencia(editado, ref);
  assert.equal(resultado.series, 3);
  assert.equal(resultado.repeticiones, 8);
  assert.equal(resultado.descanso_segundos, 45);
  assert.equal(resultado.minutos, null);
  assert.equal(resultado.indicaciones, "Técnica supervisada");
  assert.equal(editado.series, null);
});

test("aeróbico: duración solo tras aceptación explícita, sin copiar series", () => {
  const ref = referenciasDeRutinas([rutina], [{
    ...componente, ejercicio_id: 11, repeticiones: null, duracion_min: 20,
  }], perfil, [11])[11][0];
  const aerobox = { ...ejercicio, id: 11, tipo: "aerobico", modo: "tiempo" };
  const resultado = completarDesdeReferencia(aerobox, ref);
  assert.equal(resultado.minutos, 20);
  assert.equal(resultado.series, null);
  assert.equal(resultado.repeticiones, null);
  assert.equal(resultado.descanso_segundos, null);
});

test("completar semana rellena las referencias disponibles sin alterar lo escrito a mano", () => {
  const fuerza = { ...ejercicio, repeticiones: 8, indicaciones: "Adaptación supervisada" };
  const aerobico = { ...ejercicio, id: 11, tipo: "aerobico", modo: "tiempo" };
  const sinFuente = { ...ejercicio, id: 12, nombre: "Sin referencia" };
  const sesiones = [{ dia: 1, lugar: "gimnasio", modalidad: "presencial", ejercicios: [fuerza, aerobico, sinFuente] }];
  const datos = referenciasDeRutinas([rutina], [
    componente, { ...componente, ejercicio_id: 11, series: null, repeticiones: null, duracion_min: 20 },
  ], perfil, [10, 11, 12]);

  const resultado = completarSemanaDesdeReferencias(sesiones, datos, 60);
  assert.equal(resultado.ejerciciosActualizados, 2);
  assert.equal(resultado.omitidosPorTiempo, 0);
  assert.equal(resultado.sesiones[0].ejercicios[0].series, 3);
  assert.equal(resultado.sesiones[0].ejercicios[0].repeticiones, 8);
  assert.equal(resultado.sesiones[0].ejercicios[0].indicaciones, "Adaptación supervisada");
  assert.equal(resultado.sesiones[0].ejercicios[1].minutos, 20);
  assert.deepEqual(resultado.sesiones[0].ejercicios[2], sinFuente);
  assert.equal(sesiones[0].ejercicios[0].series, null);
  assert.equal(sesiones[0].ejercicios[1].minutos, null);
});

test("completar semana omite datos que sobrepasarían el tiempo de la sesión", () => {
  const sesiones = [{ dia: 1, lugar: "gimnasio", modalidad: "presencial", ejercicios: [
    { ...ejercicio, id: 11, tipo: "aerobico", modo: "tiempo", minutos: 50 },
    { ...ejercicio, id: 12, tipo: "aerobico", modo: "tiempo" },
  ] }];
  const datos = { 12: [{ ...referenciasDeRutinas([rutina], [componente], perfil, [10])[10][0], duracion_min: 20 }] };
  const resultado = completarSemanaDesdeReferencias(sesiones, datos, 60);
  assert.equal(resultado.ejerciciosActualizados, 0);
  assert.equal(resultado.omitidosPorTiempo, 1);
  assert.equal(resultado.sesiones[0].ejercicios[1].minutos, null);
});

test("si una referencia excede el tiempo, prueba otra referencia disponible", () => {
  const sesiones = [{ dia: 1, lugar: "gimnasio", modalidad: "presencial", ejercicios: [
    { ...ejercicio, id: 11, tipo: "aerobico", modo: "tiempo", minutos: 50 },
    { ...ejercicio, id: 12, tipo: "movilidad", modo: "tiempo" },
  ] }];
  const ref = referenciasDeRutinas([rutina], [componente], perfil, [10])[10][0];
  const resultado = completarSemanaDesdeReferencias(sesiones, {
    12: [{ ...ref, duracion_min: 20 }, { ...ref, rutina_id: 3, duracion_min: 8 }],
  }, 60);
  assert.equal(resultado.ejerciciosActualizados, 1);
  assert.equal(resultado.omitidosPorTiempo, 0);
  assert.equal(resultado.sesiones[0].ejercicios[1].minutos, 8);
});

test("completar semana no modifica campos completos ni importa cargas o intensidades", () => {
  const original = { ...ejercicio, series: 2, repeticiones: 10, descanso_segundos: 60 };
  const sesiones = [{ dia: 1, lugar: "gimnasio", modalidad: "presencial", ejercicios: [original] }];
  const datos = referenciasDeRutinas([rutina], [componente], perfil, [10]);
  const resultado = completarSemanaDesdeReferencias(sesiones, datos, 60);
  assert.equal(resultado.ejerciciosActualizados, 0);
  assert.deepEqual(resultado.sesiones[0].ejercicios[0], original);
});

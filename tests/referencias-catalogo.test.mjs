import assert from "node:assert/strict";
import test from "node:test";
import { completarDesdeReferencia, referenciasDeRutinas } from "../lib/entrenamiento/referencias-catalogo.ts";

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

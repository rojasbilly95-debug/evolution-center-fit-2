import assert from "node:assert/strict";
import test from "node:test";
import { proponerSemana } from "../lib/entrenamiento/propuesta-semanal.ts";
import { validarBorradorPlan } from "../lib/entrenamiento/borrador-plan.ts";
import { esGuardadoBorradorDePruebas } from "../lib/entrenamiento/config-borradores.ts";

const perfil = {
  objetivo: "perder_grasa", experiencia: "principiante", frecuencia_semanal: 2,
  minutos_por_sesion: 60, lugar: "mixto",
  equipamiento_casa: ["bandas"], equipamiento_gimnasio: ["maquinas"],
  consideraciones_entrenamiento: { estado: "ninguna" },
};
const dias = [
  { dia: 1, lugar: "casa", modalidad: "virtual" },
  { dia: 4, lugar: "gimnasio", modalidad: "presencial" },
];
const catalogo = [
  { id: 1, nombre: "Remo banda", nivel: "principiante", lugar: "casa", equipamiento: "bandas", tipo: "fuerza", grupo_muscular: "Espalda", activo: true },
  { id: 2, nombre: "Caminata", nivel: "principiante", lugar: "casa", equipamiento: "peso_corporal", tipo: "cardio", grupo_muscular: "Cardio", activo: true },
  { id: 3, nombre: "Prensa", nivel: "principiante", lugar: "gimnasio", equipamiento: "maquinas", tipo: "fuerza", grupo_muscular: "Piernas", activo: true },
  { id: 4, nombre: "Cinta", nivel: "principiante", lugar: "gimnasio", equipamiento: "maquinas", tipo: "cardio", grupo_muscular: "Cardiovascular", activo: true },
  { id: 5, nombre: "Bicicleta", nivel: "principiante", lugar: "gimnasio", equipamiento: "maquinas", tipo: "cardio", grupo_muscular: "Resistencia", activo: true },
];
const propuesta = proponerSemana(perfil, dias, catalogo);
const borrador = propuesta.dias.map((dia) => ({
  dia: dia.dia, lugar: dia.lugar, modalidad: dia.modalidad,
  ejercicios: dia.ejercicios.map((e) => ({ id: e.id, series: null, repeticiones: null, minutos: null, descanso_segundos: null, indicaciones: "" })),
}));

test("admite un borrador incompleto sin afirmar que está aprobado", () => {
  const resultado = validarBorradorPlan(propuesta, borrador);
  assert.equal(resultado.valido, true);
  assert.ok(resultado.faltantes.length > 0);
  assert.equal("aprobado" in resultado, false);
});

test("no confía en nombres ni material enviados por el navegador", () => {
  const sesion = structuredClone(borrador);
  sesion[0].ejercicios[0].nombre = "Ejercicio manipulado";
  sesion[0].ejercicios[0].equipamiento = "maquinas";
  const resultado = validarBorradorPlan(propuesta, sesion);
  assert.equal(resultado.valido, true);
  assert.notEqual(resultado.sesiones[0].ejercicios[0].nombre, "Ejercicio manipulado");
  assert.equal(resultado.sesiones[0].ejercicios[0].equipamiento, "bandas");
});

test("rechaza una máquina del gimnasio en el día de casa", () => {
  const sesion = structuredClone(borrador);
  sesion[0].ejercicios[0].id = 3;
  const resultado = validarBorradorPlan(propuesta, sesion);
  assert.equal(resultado.valido, false);
});

test("rechaza día o modalidad manipulados", () => {
  const sesion = structuredClone(borrador);
  sesion[0].modalidad = "presencial";
  assert.equal(validarBorradorPlan(propuesta, sesion).valido, false);
  sesion[0].modalidad = "virtual";
  sesion[0].dia = 7;
  assert.equal(validarBorradorPlan(propuesta, sesion).valido, false);
});

test("rechaza duplicar cardio aunque sus grupos estén escritos diferente", () => {
  const sesion = structuredClone(borrador);
  sesion[1].ejercicios.push({ id: 5, series: null, repeticiones: null, minutos: 5, descanso_segundos: null, indicaciones: "" });
  assert.equal(validarBorradorPlan(propuesta, sesion).valido, false);
});

test("rechaza campos fuera de límite y duración total excesiva", () => {
  const sesion = structuredClone(borrador);
  sesion[0].ejercicios[0].series = 99;
  assert.equal(validarBorradorPlan(propuesta, sesion).valido, false);
  sesion[0].ejercicios[0].series = 2;
  sesion[0].ejercicios[0].minutos = 50;
  sesion[0].ejercicios[1].minutos = 30;
  assert.equal(validarBorradorPlan(propuesta, sesion).valido, false);
});

test("recibe indicaciones profesionales y distingue prescripción completa", () => {
  const sesion = structuredClone(borrador);
  for (const dia of sesion) {
    for (const e of dia.ejercicios) {
      const tipo = catalogo.find((item) => item.id === e.id).tipo;
      if (tipo === "fuerza") {
        e.series = 2;
        e.repeticiones = 8;
      } else {
        e.minutos = 12;
      }
      e.descanso_segundos = 60;
      e.indicaciones = "Revisar ejecución con el entrenador";
    }
  }
  const resultado = validarBorradorPlan(propuesta, sesion);
  assert.equal(resultado.valido, true);
  assert.equal(resultado.faltantes.length, 0);
});

test("las limitaciones bloquean la selección y cualquier guardado", () => {
  const bloqueada = proponerSemana({ ...perfil, consideraciones_entrenamiento: { estado: "conversar" } }, dias, catalogo);
  assert.equal(validarBorradorPlan(bloqueada, []).valido, false);
});

test("advierte al entrenador si elimina toda la actividad aeróbica necesaria", () => {
  const soloFuerza = structuredClone(borrador);
  for (const sesion of soloFuerza) {
    sesion.ejercicios = sesion.ejercicios.filter((e) => catalogo.find((c) => c.id === e.id).tipo === "fuerza");
  }
  const resultado = validarBorradorPlan(propuesta, soloFuerza);
  assert.equal(resultado.valido, true);
  assert.ok(resultado.faltantes.some((texto) => texto.includes("aerobico")));
});

test("el guardado no se habilita en Production, ni en proyectos Supabase diferentes", () => {
  const referencia = "abcdefghijklmnopqrst";
  const config = {
    entorno: "preview", modo: "habilitado", referencia,
    url: `https://${referencia}.supabase.co/`,
  };
  assert.equal(esGuardadoBorradorDePruebas(config), true);
  for (const cambio of [
    { entorno: "production" },
    { entorno: "development" },
    { modo: undefined },
    { referencia: "identificador-invalido" },
    { url: "https://otroproyecto.supabase.co/" },
    { url: `http://${referencia}.supabase.co/` },
  ]) {
    assert.equal(esGuardadoBorradorDePruebas({ ...config, ...cambio }), false);
  }
});

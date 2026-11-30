import assert from "node:assert/strict";
import test from "node:test";
import { proponerSemana } from "../lib/entrenamiento/propuesta-semanal.ts";
import { validarBorradorPlan, resumenTiempoSesion } from "../lib/entrenamiento/borrador-plan.ts";
import { esGuardadoBorradorDePruebas, esGuardadoBorradorEnProyectoActual } from "../lib/entrenamiento/config-borradores.ts";
import { puedeGuardarBorradorGEFicticio } from "../lib/entrenamiento/acceso-borradores.ts";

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

test("separa cardio por minutos y fuerza por repeticiones sin inventar datos", () => {
  const resultado = validarBorradorPlan(propuesta, borrador);
  assert.equal(resultado.valido, true);
  const ejercicios = resultado.sesiones.flatMap((dia) => dia.ejercicios);
  assert.ok(ejercicios.some((e) => e.tipo === "fuerza" && e.modo === "repeticiones"));
  assert.ok(ejercicios.some((e) => e.tipo === "aerobico" && e.modo === "tiempo"));
  assert.ok(ejercicios.every((e) => e.series === null && e.minutos === null));
});

test("el entrenador puede registrar fuerza por tiempo sin exigir repeticiones", () => {
  const sesion = structuredClone(borrador);
  const fuerza = sesion[0].ejercicios.find((e) => e.id === 1);
  fuerza.modo = "tiempo";
  fuerza.series = 3;
  fuerza.minutos = 4;
  const resultado = validarBorradorPlan(propuesta, sesion);
  assert.equal(resultado.valido, true);
  assert.equal(resultado.sesiones[0].ejercicios.find((e) => e.id === 1).modo, "tiempo");
  assert.equal(resultado.faltantes.some((f) => f.includes("series y repeticiones de Remo")), false);
  assert.equal(resultado.faltantes.some((f) => f.includes("descanso o duración total de Remo")), false);
});

test("rechaza un modo de ejecución manipulado o cardio prescrito como fuerza", () => {
  const sesion = structuredClone(borrador);
  sesion[0].ejercicios[0].modo = "desconocido";
  assert.equal(validarBorradorPlan(propuesta, sesion).valido, false);
  const cardio = sesion[0].ejercicios.find((e) => e.id === 2);
  sesion[0].ejercicios[0].modo = "repeticiones";
  cardio.modo = "repeticiones";
  assert.equal(validarBorradorPlan(propuesta, sesion).valido, false);
});

test("calcula tiempos declarados y estimados, y señala los ejercicios incompletos", () => {
  const dia = {
    dia: 1, lugar: "casa", modalidad: "virtual", ejercicios: [
      { tipo: "fuerza", modo: "repeticiones", series: 3, repeticiones: 10, minutos: null, descanso_segundos: 60 },
      { tipo: "aerobico", modo: "tiempo", series: null, repeticiones: null, minutos: 12, descanso_segundos: null },
      { tipo: "fuerza", modo: "repeticiones", series: 2, repeticiones: 8, minutos: null, descanso_segundos: null },
    ],
  };
  const resumen = resumenTiempoSesion(dia, 60);
  assert.equal(resumen.minutos, 15.5); // (3*10*3 + 2*60)/60 = 3.5, + 12 min.
  assert.equal(resumen.estimaciones, 1);
  assert.equal(resumen.sinTiempo, 1);
  assert.equal(resumen.excede, false);
});

test("bloquea sesiones de fuerza cuyo tiempo calculado supera el máximo declarado", () => {
  const sesion = structuredClone(borrador);
  const fuerza = sesion[0].ejercicios.find((e) => e.id === 1);
  fuerza.series = 10;
  fuerza.repeticiones = 100;
  fuerza.descanso_segundos = 600;
  const resultado = validarBorradorPlan(propuesta, sesion);
  assert.equal(resultado.valido, false);
  assert.match(resultado.error, /tiempo registrado o estimado/);
  // Declarar artificialmente 1 minuto no puede ocultar series y pausas excesivas.
  fuerza.minutos = 1;
  assert.equal(validarBorradorPlan(propuesta, sesion).valido, false);
});

test("un descanso faltante impide afirmar que la duración de fuerza está completa", () => {
  const sesion = structuredClone(borrador);
  const fuerza = sesion[0].ejercicios.find((e) => e.id === 1);
  fuerza.series = 2;
  fuerza.repeticiones = 10;
  const resultado = validarBorradorPlan(propuesta, sesion);
  assert.equal(resultado.valido, true);
  assert.ok(resultado.faltantes.some((f) => f.includes("descanso o duración total de Remo")));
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

test("el mismo proyecto solo habilita guardado con referencia exacta y bandera explícita", () => {
  const referencia = "abcdefghijklmnopqrst";
  const config = {
    entorno: "production", modo: "habilitado", referencia,
    url: `https://${referencia}.supabase.co`,
  };
  assert.equal(esGuardadoBorradorEnProyectoActual(config), true);
  assert.equal(esGuardadoBorradorEnProyectoActual({ ...config, entorno: "preview" }), true);
  for (const cambio of [
    { entorno: "development" },
    { modo: "deshabilitado" },
    { modo: undefined },
    { referencia: "ref-de-otro-proyecto" },
    { url: "https://otro.supabase.co" },
    { url: `http://${referencia}.supabase.co` },
    { url: `https://${referencia}.supabase.co/?otro=1` },
    { url: `https://${referencia}.supabase.co.ejemplo.net` },
  ]) {
    assert.equal(esGuardadoBorradorEnProyectoActual({ ...config, ...cambio }), false);
  }
});

test("el guardado de borrador excluye GE del estudio, GC, terceros y pruebas antes de la fecha", () => {
  const entrada = {
    esEntrenador: true,
    esEntrenadorAsignado: true,
    inscritoEnEstudio: false,
    grupoPrueba: "GE",
    fechaInicioPrueba: "2026-11-27",
    fechaHoy: "2026-11-30",
  };
  assert.equal(puedeGuardarBorradorGEFicticio(entrada), true);
  for (const cambio of [
    { esEntrenador: false },
    { esEntrenadorAsignado: false },
    { inscritoEnEstudio: true },
    { grupoPrueba: "GC" },
    { grupoPrueba: null },
    { fechaInicioPrueba: "2026-12-01" },
    { fechaInicioPrueba: null },
  ]) {
    assert.equal(puedeGuardarBorradorGEFicticio({ ...entrada, ...cambio }), false);
  }
});

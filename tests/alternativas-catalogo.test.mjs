import assert from "node:assert/strict";
import test from "node:test";
import { alternativasParaNombreProvisional, lotesReferencias, nombreProvisional, sugerirAlternativas } from "../lib/entrenamiento/alternativas-catalogo.ts";

const crear = (id, tipo = "fuerza", grupo = "Piernas", nombre = `Ejercicio ${id}`) => ({
  id, tipo, grupo, nombre, equipamiento: "maquinas",
});
const iniciar = (item) => ({ ...item, modo: item.tipo === "fuerza" ? "repeticiones" : "tiempo",
  series: null, repeticiones: null, minutos: null, descanso_segundos: null, indicaciones: "" });
const referencia = (id) => ({ rutina_id: id, rutina: `Rutina ${id}`, objetivo: "perder_grasa",
  nivel: "principiante", frecuencia_semanal: 4, minutos_rutina: 60,
  series: 3, repeticiones: 12, duracion_min: 12, descanso_seg: 60, avisos: [] });

test("divide consultas en grupos de 40, prioriza elegidos y reparte alternativas entre días", () => {
  const dias = [1, 2, 4, 6].map((dia, i) => ({ dia, lugar: "gimnasio", modalidad: "virtual",
    ejercicios: [crear(i + 1)],
    alternativas: Array.from({ length: 40 }, (_, index) => crear(100 * (i + 1) + index)),
  }));
  const sesiones = dias.map((dia) => ({ dia: dia.dia, lugar: dia.lugar, modalidad: dia.modalidad,
    ejercicios: dia.ejercicios.map(iniciar) }));
  const lotes = lotesReferencias(dias, sesiones);
  assert.equal(lotes.length, 2);
  assert.ok(lotes.every((lote) => lote.length > 0 && lote.length <= 40));
  const todos = lotes.flat();
  assert.equal(todos.length, 80);
  assert.equal(new Set(todos).size, 80);
  assert.deepEqual(todos.slice(0, 4), [1, 2, 3, 4]);
  assert.ok([100, 200, 300, 400].every((id) => todos.includes(id)));
});

test("omite nombres provisionales entre alternativas sin excluirlos si ya estaban elegidos", () => {
  const variante = crear(11, "fuerza", "Piernas", "Sentadilla (variante 11)");
  const dia = { dia: 1, lugar: "gimnasio", modalidad: "presencial",
    ejercicios: [variante], alternativas: [variante, crear(12)] };
  const sesiones = [{ dia: 1, lugar: "gimnasio", modalidad: "presencial", ejercicios: [iniciar(variante)] }];
  assert.equal(nombreProvisional(variante.nombre), true);
  assert.equal(nombreProvisional("Sentadilla normal"), false);
  assert.deepEqual(lotesReferencias([dia], sesiones)[0], [11, 12]);
});

test("sugiere únicamente sustitutos del mismo tipo y grupo con datos y sin duplicados", () => {
  const actual = crear(1);
  const mismoGrupo = crear(2);
  const otroGrupo = crear(3, "fuerza", "Espalda");
  const repetido = crear(4);
  const cardio = crear(5, "aerobico", "Cardiovascular");
  const provisional = crear(6, "fuerza", "Piernas", "Sentadilla (variante 6)");
  const sinDatos = crear(7);
  const dia = { dia: 1, lugar: "gimnasio", modalidad: "presencial", ejercicios: [actual, repetido],
    alternativas: [actual, mismoGrupo, otroGrupo, repetido, cardio, provisional, sinDatos] };
  const sesion = { dia: 1, lugar: "gimnasio", modalidad: "presencial", ejercicios: [iniciar(actual), iniciar(repetido)] };
  const datos = { 2: [referencia(2)], 3: [referencia(3)], 4: [referencia(4)], 5: [referencia(5)],
    6: [referencia(6)], 7: [{ ...referencia(7), series: null, repeticiones: null }] };
  assert.deepEqual(sugerirAlternativas(dia, sesion, 0, datos).map((item) => item.id), [2]);
});

test("si el ejercicio actual tiene referencias, no propone cambiarlo por otro", () => {
  const actual = crear(1);
  const alterno = crear(2);
  const dia = { dia: 1, lugar: "gimnasio", modalidad: "presencial",
    ejercicios: [actual], alternativas: [actual, alterno] };
  const sesion = { dia: 1, lugar: "gimnasio", modalidad: "presencial", ejercicios: [iniciar(actual)] };
  assert.deepEqual(sugerirAlternativas(dia, sesion, 0, { 1: [referencia(1)], 2: [referencia(2)] }), []);
});

test("no sugiere sustituciones entre grupos musculares diferentes", () => {
  const sentadilla = crear(1, "fuerza", "Piernas");
  const biceps = crear(2, "fuerza", "Bíceps");
  const dia = { dia: 1, lugar: "gimnasio", modalidad: "presencial",
    ejercicios: [sentadilla], alternativas: [sentadilla, biceps] };
  const sesion = { dia: 1, lugar: "gimnasio", modalidad: "presencial", ejercicios: [iniciar(sentadilla)] };
  assert.deepEqual(sugerirAlternativas(dia, sesion, 0, { 2: [referencia(2)] }), []);
});

test("sin fuentes consultadas no ofrece sustituciones especulativas", () => {
  const actual = crear(1);
  const otro = crear(2);
  const dia = { dia: 1, lugar: "gimnasio", modalidad: "presencial",
    ejercicios: [actual], alternativas: [actual, otro] };
  const sesion = { dia: 1, lugar: "gimnasio", modalidad: "presencial", ejercicios: [iniciar(actual)] };
  assert.deepEqual(sugerirAlternativas(dia, sesion, 0, {}), []);
});

test("la variante provisional ofrece el nombre base exacto del mismo tipo y grupo", () => {
  const variante = crear(11, "fuerza", "Piernas", "Sentadilla goblet con mancuerna (variante 11)");
  const base = crear(12, "fuerza", "Piernas", "Sentadilla goblet con mancuerna");
  const grupoDistinto = crear(13, "fuerza", "Espalda", "Sentadilla goblet con mancuerna");
  const sesion = { dia: 4, lugar: "gimnasio", modalidad: "presencial", ejercicios: [iniciar(variante)] };
  const dia = { ...sesion, alternativas: [variante, base, grupoDistinto] };
  assert.deepEqual(alternativasParaNombreProvisional(dia, sesion, 0).map((item) => item.id), [12]);
});

test("no ofrece sustituciones cuando la variante no tiene base comprobable o ya está usada", () => {
  const variante = crear(11, "fuerza", "Piernas", "Sentadilla (variante 11)");
  const base = crear(12, "fuerza", "Piernas", "Sentadilla");
  const dia = { dia: 4, lugar: "gimnasio", modalidad: "presencial", alternativas: [variante, base] };
  const sesion = { ...dia, ejercicios: [iniciar(variante), iniciar(base)] };
  assert.deepEqual(alternativasParaNombreProvisional(dia, sesion, 0), []);
  assert.deepEqual(alternativasParaNombreProvisional(dia, { ...sesion, ejercicios: [iniciar(base)] }, 0), []);
});

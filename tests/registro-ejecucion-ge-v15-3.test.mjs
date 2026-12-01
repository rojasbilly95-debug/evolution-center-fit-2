import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { validarRegistroEjecucionGE } from "../lib/entrenamiento/registro-ejecucion.ts";

const prescritos = [
  { id: 11, tipo: "fuerza", modo: "repeticiones" },
  { id: 23, tipo: "aerobico", modo: "tiempo" },
  { id: 44, tipo: "fuerza", modo: "tiempo" },
];
const datos = [
  { orden: 1, id: 11, estado: "realizado", repeticiones_por_serie: [12, 11, 9], minutos_realizados: null, nota: "" },
  { orden: 2, id: 23, estado: "realizado", repeticiones_por_serie: [], minutos_realizados: 11.5, nota: "" },
  { orden: 3, id: 44, estado: "omitido", repeticiones_por_serie: [], minutos_realizados: null, nota: "No pude continuar" },
];

test("V15.3 acepta ejecución declarada real, tiempo y omisión sin inventar actividad", () => {
  const resultado = validarRegistroEjecucionGE(datos, prescritos, "enviar");
  assert.equal(resultado.valido, true);
  if (resultado.valido) {
    assert.deepEqual(resultado.registros[0].repeticiones_por_serie, [12, 11, 9]);
    assert.equal(resultado.registros[1].minutos_realizados, 11.5);
    assert.equal(resultado.registros[2].estado, "omitido");
  }
});

test("V15.3 permite guardar avance incompleto pero prohíbe enviarlo", () => {
  assert.equal(validarRegistroEjecucionGE([], prescritos, "guardar").valido, true);
  assert.equal(validarRegistroEjecucionGE(datos.slice(0, 1), prescritos, "guardar").valido, true);
  assert.equal(validarRegistroEjecucionGE(datos.slice(0, 1), prescritos, "enviar").valido, false);
  const pendientes = datos.map((item, index) =>
    index === 0 ? { ...item, estado: "pendiente", repeticiones_por_serie: [] } : item
  );
  assert.equal(validarRegistroEjecucionGE(pendientes, prescritos, "guardar").valido, true);
  assert.equal(validarRegistroEjecucionGE(pendientes, prescritos, "enviar").valido, false);
});

test("V15.3 rechaza orden duplicado, ejercicio ajeno y campos inesperados", () => {
  for (const mal of [
    [datos[0], datos[0], datos[2]],
    [{ ...datos[0], id: 99 }, datos[1], datos[2]],
    [{ ...datos[0], orden: 0 }, datos[1], datos[2]],
    [{ ...datos[0], modificado_por_cliente: true }, datos[1], datos[2]],
    [{ ...datos[0], estado: null }, datos[1], datos[2]],
  ]) assert.equal(validarRegistroEjecucionGE(mal, prescritos, "enviar").valido, false);
});

test("V15.3 rechaza mediciones irreales o incompatibles con el tipo de ejercicio", () => {
  for (const mal of [
    { ...datos[0], repeticiones_por_serie: [0] },
    { ...datos[0], repeticiones_por_serie: [201] },
    { ...datos[0], repeticiones_por_serie: [1.5] },
    { ...datos[0], repeticiones_por_serie: [], minutos_realizados: 5 },
    { ...datos[0], repeticiones_por_serie: Array(11).fill(12) },
  ]) assert.equal(validarRegistroEjecucionGE([mal, datos[1], datos[2]], prescritos, "enviar").valido, false);
  for (const minutos of [0, -1, 601, 1.123, "12"]) {
    assert.equal(validarRegistroEjecucionGE([
      datos[0], { ...datos[1], minutos_realizados: minutos }, datos[2],
    ], prescritos, "enviar").valido, false);
  }
  assert.equal(validarRegistroEjecucionGE([
    datos[0], datos[1], { ...datos[2], repeticiones_por_serie: [12] },
  ], prescritos, "enviar").valido, false);
});

test("V15.3 mantiene GE ficticio y la validación profesional como etapas distintas", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261201133218_ejecucion_ge_v15_3.sql", import.meta.url), "utf8");
  const api = readFileSync(new URL("../app/api/planes-personalizados/ejecucion/route.ts", import.meta.url), "utf8");
  const vista = readFileSync(new URL("../app/cliente/sesion/[sesionId]/page.tsx", import.meta.url), "utf8");
  const calendario = readFileSync(new URL("../app/cliente/calendario-cliente.tsx", import.meta.url), "utf8");

  assert.match(sql, /sesion_id UUID NOT NULL UNIQUE/);
  assert.match(sql, /FOR UPDATE/);
  assert.match(sql, /participantes_estudio/);
  assert.match(sql, /participantes_prueba_funcional/);
  assert.match(sql, /grupo_prueba = 'GE'/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/g);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.ecf_registrar_ejecucion_ge_v153/);
  assert.match(sql, /TO service_role/);
  assert.match(sql, /GRANT UPDATE \(estado\) ON public\.ecf_sesiones_personalizadas_v15 TO service_role/);
  assert.match(sql, /estado_registro IN \('en_curso', 'enviada'\)/);
  assert.doesNotMatch(sql, /(?:INSERT INTO|UPDATE|DELETE FROM) public\.(?:participantes_estudio|sesiones_entrenamiento|asignaciones_rutinas)/i);
  assert.match(api, /supabase\.auth\.getUser\(\)/);
  assert.match(api, /rol\?\.rol !== "cliente"/);
  assert.match(api, /ecf_registrar_ejecucion_ge_v153/);
  assert.match(vista, /\.eq\("cliente_id", auth\.user\.id\)/);
  assert.match(vista, /participantes_estudio/);
  assert.match(calendario, /Consultar o registrar este entrenamiento/);
  assert.match(calendario, /pendiente_revision/);
});

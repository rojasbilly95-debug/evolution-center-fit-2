import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { calcularIndicadoresGEV155 } from "../lib/entrenamiento/indicadores-ge-v155.ts";

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");
const sql = leer("supabase/migrations/20261201172724_asistencia_ge_v15_5.sql");
const api = leer("app/api/planes-personalizados/ausencia/route.ts");
const consulta = leer("lib/entrenamiento/consulta-indicadores-ge.ts");
const client = leer("app/cliente/page.tsx");
const trainer = leer("app/entrenador/clientes/[clienteId]/seguimiento/page.tsx");

const aprobados = [{
  dia: 1,
  lugar: "gimnasio",
  modalidad: "presencial",
  ejercicios: [
    { id: 11, tipo: "fuerza", modo: "repeticiones", series: 3, repeticiones: 12, minutos: null },
    { id: 12, tipo: "aerobico", modo: "tiempo", series: null, repeticiones: null, minutos: 12 },
  ],
}];

function sesion(id, fecha, estado = "programada", extra = {}) {
  return { id, fecha_programada: fecha, dia_semana: 1, estado,
    verificada: false, ausenciaConfirmada: false, revisionPendiente: false, registros: null, ...extra };
}

function registrosCompletos() {
  return [
    { orden: 1, id: 11, estado: "realizado", repeticiones_por_serie: [12, 10, 12], minutos_realizados: null, nota: "" },
    { orden: 2, id: 12, estado: "realizado", repeticiones_por_serie: [], minutos_realizados: 10, nota: "" },
  ];
}

test("cuatro sesiones futuras no generan porcentajes ni ausencias ficticias", () => {
  const datos = calcularIndicadoresGEV155([
    sesion("1", "2026-12-07"), sesion("2", "2026-12-08"),
    sesion("3", "2026-12-10"), sesion("4", "2026-12-12"),
  ], aprobados, "2026-12-01");
  assert.equal(datos.totalSesiones, 4);
  assert.equal(datos.asistencia.porcentaje, null);
  assert.equal(datos.cumplimiento.porcentaje, null);
  assert.equal(datos.continuidad.ultimaRachaVerificada, 0);
  assert.equal(datos.ausenciasConfirmadas, 0);
  assert.equal(datos.sinResultadoVencidas, 0);
  assert.equal(datos.porResolver, 4);
});

test("envío pendiente y vencimiento sin intervención no acreditan presencia ni ausencia", () => {
  const datos = calcularIndicadoresGEV155([
    sesion("1", "2026-11-30", "en_curso", { revisionPendiente: true }),
    sesion("2", "2026-11-23", "programada"),
    sesion("3", "2026-11-16", "ausente"), // sin confirmación de ausencia
    sesion("4", "2026-11-09", "realizada"), // sin validación V15.4
  ], aprobados, "2026-12-01");
  assert.equal(datos.asistencia.porcentaje, null);
  assert.equal(datos.verificadas, 0);
  assert.equal(datos.ausenciasConfirmadas, 0);
  assert.equal(datos.pendientesRevision, 1);
  assert.equal(datos.sinResultadoVencidas, 3);
});

test("asistencia solo usa cierres verificados y ausencias firmadas, excluye canceladas", () => {
  const datos = calcularIndicadoresGEV155([
    sesion("1", "2026-11-23", "realizada", { verificada: true, registros: registrosCompletos() }),
    sesion("2", "2026-11-24", "ausente", { ausenciaConfirmada: true }),
    sesion("3", "2026-11-25", "cancelada"),
    sesion("4", "2026-11-26", "programada"),
  ], aprobados, "2026-12-01");
  assert.equal(datos.asistencia.porcentaje, 50);
  assert.equal(datos.asistencia.confirmadas, 2);
  assert.equal(datos.asistencia.cobertura, 3);
  assert.equal(datos.canceladas, 1);
  assert.equal(datos.sinResultadoVencidas, 1);
});

test("cumplimiento mide dosis efectivas y no permite que excedentes cubran omisiones", () => {
  const datos = calcularIndicadoresGEV155([
    sesion("1", "2026-11-23", "realizada", { verificada: true, registros: registrosCompletos() }),
  ], aprobados, "2026-12-01");
  // Promedio de (34/36) y (10/12) -> 88.9 %.
  assert.equal(datos.cumplimiento.porcentaje, 88.9);
  assert.equal(datos.cumplimiento.ejerciciosMedibles, 2);
  assert.equal(datos.cumplimiento.ejerciciosRealizados, 2);
  const omitido = registrosCompletos();
  omitido[0] = { ...omitido[0], estado: "omitido", repeticiones_por_serie: [] };
  omitido[1] = { ...omitido[1], minutos_realizados: 30 };
  const extremo = calcularIndicadoresGEV155([
    sesion("2", "2026-11-30", "realizada", { verificada: true, registros: omitido }),
  ], aprobados, "2026-12-01");
  assert.equal(extremo.cumplimiento.porcentaje, 50);
});

test("no mide cumplimiento si falta evidencia completa, sin invalidar la validación de asistencia", () => {
  const datos = calcularIndicadoresGEV155([
    sesion("1", "2026-11-23", "realizada", { verificada: true, registros: [registrosCompletos()[0]] }),
  ], aprobados, "2026-12-01");
  assert.equal(datos.verificadas, 1);
  assert.equal(datos.cumplimiento.porcentaje, null);
  assert.equal(datos.cumplimiento.sesionesSinDatosCompletos, 1);
});

test("los registros válidos enviados en otro orden no cambian el indicador", () => {
  const datos = calcularIndicadoresGEV155([
    sesion("1", "2026-11-23", "realizada", {
      verificada: true, registros: registrosCompletos().reverse(),
    }),
  ], aprobados, "2026-12-01");
  assert.equal(datos.cumplimiento.porcentaje, 88.9);
});

test("continuidad contabiliza semanas distintas y rompe la racha si hay una semana sin verificación", () => {
  const comprobada = { verificada: true, registros: registrosCompletos() };
  const datos = calcularIndicadoresGEV155([
    sesion("1", "2026-11-02", "realizada", comprobada),
    sesion("2", "2026-11-09", "realizada", comprobada),
    sesion("3", "2026-11-16", "programada"),
    sesion("4", "2026-11-23", "realizada", comprobada),
    sesion("5", "2026-11-30", "realizada", comprobada),
  ], aprobados, "2026-12-01");
  assert.equal(datos.continuidad.semanasConSesionVerificada, 4);
  assert.equal(datos.continuidad.ultimaRachaVerificada, 2);
  assert.equal(datos.continuidad.semanas.length, 5);
});

test("migración V15.5 tiene RLS, invoker, auditoría inmutable y bloqueo de sesión", () => {
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /SECURITY INVOKER SET search_path = ''/);
  assert.match(sql, /FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.ecf_confirmar_ausencia_ge_v155\([\s\S]*?TO service_role/);
  assert.doesNotMatch(sql, /GRANT (?:UPDATE|DELETE) ON public\.ecf_ausencias_confirmadas_ge_v155/);
  assert.match(sql, /WHERE id = p_sesion_id FOR UPDATE/);
  assert.match(sql, /FROM public\.participantes_estudio/);
  assert.match(sql, /grupo_prueba = 'GE'/);
  assert.match(sql, /v_plan\.minutos_por_sesion \+ 30/);
  assert.match(sql, /FROM public\.ecf_ejecuciones_personalizadas_v153/);
  assert.doesNotMatch(sql, /\b(?:INSERT|UPDATE|DELETE)\s+(?:INTO\s+)?public\.(?:sesiones_entrenamiento|participantes_estudio)/);
});

test("API autentica identidad, rol y relación; indicadores aparecen solo tras autorización", () => {
  assert.match(api, /supabase\.auth\.getUser\(\)/);
  assert.match(api, /rol\?\.rol !== "entrenador"/);
  assert.match(api, /entrenador_id", entrenadorId/);
  assert.match(api, /activa", true/);
  assert.match(api, /p_entrenador_id: entrenadorId/);
  assert.match(consulta, /participantes_estudio/);
  assert.match(consulta, /grupo_prueba", "GE"/);
  assert.match(consulta, /validaciones\.get\(sesion\.id\) === ejecucion\?\.id/);
  assert.match(consulta, /ausencias\.has\(sesion\.id\)/);
  assert.match(client, /consultarIndicadoresGEV155\(userId/);
  assert.match(trainer, /consultarIndicadoresGEV155\(clienteId/);
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { calcularFechasGE } from "../lib/entrenamiento/fechas-ge.ts";

test("V15.2 genera exactamente cuatro días por semana, sin inventar registros", () => {
  assert.deepEqual(calcularFechasGE("2026-12-07", 2, [6, 1, 4, 2]), [
    { fecha: "2026-12-07", dia: 1 },
    { fecha: "2026-12-08", dia: 2 },
    { fecha: "2026-12-10", dia: 4 },
    { fecha: "2026-12-12", dia: 6 },
    { fecha: "2026-12-14", dia: 1 },
    { fecha: "2026-12-15", dia: 2 },
    { fecha: "2026-12-17", dia: 4 },
    { fecha: "2026-12-19", dia: 6 },
  ]);
});

test("V15.2 maneja cambio de año sin errores de zona horaria", () => {
  assert.deepEqual(calcularFechasGE("2026-12-28", 2, [1, 6]), [
    { fecha: "2026-12-28", dia: 1 },
    { fecha: "2027-01-02", dia: 6 },
    { fecha: "2027-01-04", dia: 1 },
    { fecha: "2027-01-09", dia: 6 },
  ]);
});

test("V15.2 rechaza semanas inválidas, lunes incorrectos y días duplicados", () => {
  for (const [lunes, semanas, dias] of [
    ["2026-12-01", 1, [1, 2]], ["2026-02-30", 1, [1]],
    ["2026-12-07", 0, [1]], ["2026-12-07", 9, [1]],
    ["2026-12-07", 1, [1, 1]], ["2026-12-07", 1, [8]],
  ]) assert.deepEqual(calcularFechasGE(lunes, semanas, dias), []);
});

test("V15.2 aísla GE del estudio y restringe la programación al servidor", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261201003512_calendario_planes_personalizados_ge_v15_2.sql", import.meta.url), "utf8");
  const api = readFileSync(new URL("../app/api/planes-personalizados/programar/route.ts", import.meta.url), "utf8");
  const cliente = readFileSync(new URL("../app/cliente/page.tsx", import.meta.url), "utf8");

  assert.match(sql, /ecf_sesiones_personalizadas_plan_fecha_unique/);
  assert.match(sql, /ON CONFLICT \(plan_asignado_id, fecha_programada\) DO NOTHING/);
  assert.match(sql, /participantes_estudio/);
  assert.match(sql, /participantes_prueba_funcional/);
  assert.match(sql, /grupo_prueba = 'GE'/);
  assert.match(sql, /asignaciones_entrenadores/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON public\.ecf_sesiones_personalizadas_v15/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.ecf_programar_sesiones_personalizadas_v15/);
  assert.match(sql, /TO service_role/);
  assert.match(sql, /SECURITY INVOKER/);
  assert.doesNotMatch(sql, /(?:INSERT INTO|UPDATE|DELETE FROM) public\.(?:sesiones_entrenamiento|asignaciones_rutinas|participantes_estudio)/i);
  assert.match(api, /supabase\.auth\.getUser\(\)/);
  assert.match(api, /rol\?\.rol !== "entrenador"/);
  assert.match(api, /\.eq\("entrenador_id", entrenadorId\)/);
  assert.match(api, /ecf_programar_sesiones_personalizadas_v15/);
  assert.match(cliente, /planPersonalizado && !asignacion/);
  assert.match(cliente, /<CalendarioCliente sesiones=\{sesionesGE\}/);
  assert.match(cliente, /\.in\("estado", \["programada", "activa", "pausada"\]\)/);
});

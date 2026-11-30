import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { evaluarAsignacionPlan } from "../lib/entrenamiento/asignacion-plan.ts";

const solicitud = (cambios = {}) => ({
  estado: "aprobado",
  versionGuardada: 6,
  versionSolicitada: 6,
  coincidePerfil: true,
  revisadoPor: "entrenador-1",
  entrenadorId: "entrenador-1",
  revisadoEn: "2026-11-30T15:00:00Z",
  confirmacionProfesional: true,
  validacion: { valido: true, faltantes: [] },
  ...cambios,
});

test("V14 admite únicamente la versión completa, aprobada y confirmada", () => {
  assert.deepEqual(evaluarAsignacionPlan(solicitud()), { valido: true });
});

test("V14 no asigna borradores pendientes, rechazados ni con cambios solicitados", () => {
  for (const estado of ["borrador", "rechazado", "ajustes_solicitados"]) {
    assert.equal(evaluarAsignacionPlan(solicitud({ estado })).valido, false);
  }
});

test("V14 exige la misma versión guardada y la misma huella del perfil", () => {
  assert.equal(evaluarAsignacionPlan(solicitud({ versionSolicitada: 5 })).valido, false);
  assert.equal(evaluarAsignacionPlan(solicitud({ coincidePerfil: false })).valido, false);
});

test("V14 exige aprobación del entrenador actual y revisión profesional confirmada", () => {
  assert.equal(evaluarAsignacionPlan(solicitud({ revisadoPor: "otro" })).valido, false);
  assert.equal(evaluarAsignacionPlan(solicitud({ revisadoEn: null })).valido, false);
  assert.equal(evaluarAsignacionPlan(solicitud({ confirmacionProfesional: false })).valido, false);
});

test("V14 prohíbe asignar sin catálogo válido o con un dato faltante", () => {
  assert.equal(evaluarAsignacionPlan(solicitud({ validacion: { valido: false, error: "Catálogo desactualizado" } })).valido, false);
  assert.equal(evaluarAsignacionPlan(solicitud({ validacion: { valido: true, faltantes: ["descanso"] } })).valido, false);
});

test("V14 tiene guardas de base para concurrencia, RLS y exclusión del estudio", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261130225851_asignacion_planes_personalizados_v14.sql", import.meta.url), "utf8");
  assert.match(sql, /FOR UPDATE/);
  assert.match(sql, /UNIQUE INDEX ecf_planes_personalizados_un_vigente_por_cliente_idx/);
  assert.match(sql, /REFERENCES public\.ecf_borradores_personalizados/);
  assert.match(sql, /participantes_estudio/);
  assert.match(sql, /participantes_prueba_funcional/);
  assert.match(sql, /asignaciones_rutinas/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.ecf_asignar_plan_personalizado_v14/);
  assert.match(sql, /TO service_role/);
  assert.match(sql, /CREATE TRIGGER ecf_borrador_asignado_inmutable_v14/);
});

test("V14 solo acepta una asignación desde la validación del servidor", () => {
  const ruta = readFileSync(new URL("../app/api/planes-personalizados/asignar/route.ts", import.meta.url), "utf8");
  assert.match(ruta, /autorizacion\(clienteId\)/);
  assert.match(ruta, /TABLA_ACTUAL/);
  assert.match(ruta, /validarBorradorPlan\(propuesta, guardado\.sesiones\)/);
  assert.match(ruta, /evaluarAsignacionPlan/);
  assert.match(ruta, /\.rpc\(/);
  assert.doesNotMatch(ruta, /entrada\.sesiones/);
});

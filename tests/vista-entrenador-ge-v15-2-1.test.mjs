import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const archivo = (ruta) => readFileSync(new URL(ruta, import.meta.url), "utf8");

test("V15.2.1 entrenador: muestra una versión vigente sin editar el plan aprobado", () => {
  const vista = archivo("../components/entrenamiento/plan-personalizado-vigente.tsx");
  assert.match(vista, /"use client"/);
  assert.match(vista, /DIAS_SEMANA\.map/);
  assert.match(vista, /useState\(/);
  assert.match(vista, /disabled=\{!dia\}/);
  assert.match(vista, /aria-selected=\{elegido\}/);
  assert.match(vista, /plan\.version_aprobada/);
  assert.match(vista, /resumenTiempoSesion/);
  assert.match(vista, /ejercicio\.indicaciones\.trim\(\)/);
  assert.match(vista, /no acredita la ejecución ni la asistencia/);
  assert.doesNotMatch(vista, /fetch\(|\.insert\(|\.update\(|\.delete\(/);
});

test("V15.2.1 entrenador: pasa la agenda real y enlaza la programación existente", () => {
  const pagina = archivo("../app/entrenador/clientes/[clienteId]/seguimiento/page.tsx");
  const programacion = archivo("../components/entrenamiento/programar-plan-ge.tsx");
  const vista = archivo("../components/entrenamiento/plan-personalizado-vigente.tsx");
  assert.match(pagina, /sesionesProgramadas=\{calendarioGE\.sesiones\}/);
  assert.match(pagina, /errorCalendario=\{calendarioGE\.error\}/);
  assert.match(programacion, /id="programacion-ge"/);
  assert.match(vista, /href="#programacion-ge"/);
  assert.match(vista, /estado === "programada"/);
  assert.match(vista, /errorCalendario/);
});

test("V15.2.1 entrenador: el aviso GE respeta aprobación y relación autorizada", () => {
  const control = archivo("../app/entrenador/clientes/boton-recomendar-protegido.tsx");
  const posRelacion = control.indexOf("!asignaciones.data?.length");
  const posConsulta = control.indexOf("await consultarPlanPersonalizadoVigente(clienteId)");
  assert.ok(posRelacion !== -1 && posConsulta > posRelacion);
  assert.match(control, /vigente\.plan/);
  assert.match(control, /Versión \{vigente\.plan\.version_aprobada\} aprobada y asignada/);
  assert.doesNotMatch(control, /La revisión y asignación de prueba\s+siguen pendientes/);
});

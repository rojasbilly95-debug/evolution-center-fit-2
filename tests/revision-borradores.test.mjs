import assert from "node:assert/strict";
import test from "node:test";
import { evaluarRevisionBorrador } from "../lib/entrenamiento/revision-borradores.ts";

const solicitud = (decision, overrides = {}) => ({
  decision,
  observaciones: "La técnica y las pausas requieren atención.",
  confirmacionProfesional: true,
  validacion: { valido: true, faltantes: [] },
  ...overrides,
});

test("autoriza aprobación explícita solo con todos los detalles completos", () => {
  const resultado = evaluarRevisionBorrador(solicitud("aprobar"));
  assert.deepEqual(resultado, {
    valido: true, estado: "aprobado",
    observaciones: "La técnica y las pausas requieren atención.",
    confirmacionProfesional: true,
  });
});

test("nunca aprueba sin confirmación profesional", () => {
  const resultado = evaluarRevisionBorrador(solicitud("aprobar", { confirmacionProfesional: false }));
  assert.equal(resultado.valido, false);
  assert.match(resultado.error, /confirma/i);
});

test("no aprueba si faltan series, minutos o nombres provisionales", () => {
  const resultado = evaluarRevisionBorrador(solicitud("aprobar", {
    validacion: { valido: true, faltantes: ["Faltan series", "Revisar nombre provisional"] },
  }));
  assert.equal(resultado.valido, false);
  assert.match(resultado.error, /2 detalles/);
});

test("no aprueba un borrador incompatible con el perfil o catálogo", () => {
  const resultado = evaluarRevisionBorrador(solicitud("aprobar", {
    validacion: { valido: false, error: "Ejercicio incompatible" },
  }));
  assert.equal(resultado.valido, false);
});

test("solicita cambios o rechaza con observaciones, sin afirmar aprobación", () => {
  const incompleto = { valido: true, faltantes: ["Completar descanso"] };
  const cambios = evaluarRevisionBorrador(solicitud("solicitar_cambios", { validacion: incompleto }));
  assert.equal(cambios.valido, true);
  assert.equal(cambios.estado, "ajustes_solicitados");
  assert.equal(cambios.confirmacionProfesional, false);
  const rechazo = evaluarRevisionBorrador(solicitud("rechazar", { validacion: incompleto }));
  assert.equal(rechazo.valido, true);
  assert.equal(rechazo.estado, "rechazado");
});

test("exige explicación suficiente al solicitar cambios o rechazar", () => {
  for (const decision of ["solicitar_cambios", "rechazar"]) {
    const resultado = evaluarRevisionBorrador(solicitud(decision, { observaciones: "  mal  " }));
    assert.equal(resultado.valido, false);
    assert.match(resultado.error, /mínimo 10/);
  }
});

test("rechaza decisión inválida y observaciones demasiado largas", () => {
  assert.equal(evaluarRevisionBorrador(solicitud("asignar")).valido, false);
  assert.equal(evaluarRevisionBorrador(solicitud("aprobar", { observaciones: "a".repeat(1001) })).valido, false);
  assert.equal(evaluarRevisionBorrador(solicitud("aprobar", { observaciones: null })).valido, false);
});

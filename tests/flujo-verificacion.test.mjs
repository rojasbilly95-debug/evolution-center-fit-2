import assert from "node:assert/strict";
import test from "node:test";
import {
  admiteConfirmacion,
  vistaVerificacion,
} from "../lib/perfil/flujo-verificacion.ts";

test("un perfil verificado presenta constancia, no el formulario anterior", () => {
  assert.equal(vistaVerificacion("verificado", false), "constancia");
  assert.equal(vistaVerificacion("verificado", true), "formulario");
});

test("una corrección registrada muestra constancia pendiente", () => {
  assert.equal(vistaVerificacion("requiere_correccion", false), "constancia");
  assert.equal(admiteConfirmacion("requiere_correccion"), false);
});

test("un cambio posterior del cliente exige nueva revisión", () => {
  assert.equal(vistaVerificacion("desactualizado", false), "formulario");
  assert.equal(admiteConfirmacion("desactualizado"), true);
});

test("los estados pendientes e incompletos se distinguen", () => {
  assert.equal(vistaVerificacion(null, false), "cargando");
  assert.equal(vistaVerificacion("pendiente", false), "formulario");
  assert.equal(vistaVerificacion("incompleto", false), "incompleto");
  assert.equal(admiteConfirmacion("incompleto"), false);
});

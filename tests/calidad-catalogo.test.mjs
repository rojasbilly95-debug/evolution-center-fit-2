import assert from "node:assert/strict";
import test from "node:test";
import { auditarCatalogo } from "../lib/entrenamiento/calidad-catalogo.ts";

const e = (id, nombre, tipo = "fuerza", activo = true) => ({ id, nombre, tipo, activo });
const r = (rutina_id, ejercicio_id, valores = {}) => ({
  rutina_id, ejercicio_id, series: null, repeticiones: null, duracion_min: null, ...valores,
});

test("separa nombres provisionales de falta de plantillas publicadas utilizables", () => {
  const pendientes = auditarCatalogo([
    e(1, "Sentadilla (variante 11)"),
    e(2, "Caminata", "cardio"),
    e(3, "Prensa"),
    e(4, "Ejercicio inactivo", "fuerza", false),
  ], [{ id: 10, estado: "publicada" }, { id: 20, estado: "borrador" }], [
    r(10, 1, { series: 3, repeticiones: 12 }),
    r(20, 2, { duracion_min: 20 }),
    r(10, 3, { series: 3, repeticiones: null }),
  ]);
  assert.deepEqual(pendientes.map((p) => [p.ejercicio.id, p.nombrePendiente, p.sinPlantillaUtil]), [
    [1, true, false], [2, false, true], [3, false, true],
  ]);
  assert.ok(pendientes.every((p) => p.vinculadoARutina));
});

test("no considera referencias fuera de rango ni plantillas de fuerza sin dosis aplicable", () => {
  const pendientes = auditarCatalogo([
    e(1, "Fuerza"), e(2, "Cardio", "cardio"), e(3, "Movilidad", "movilidad"),
  ], [{ id: 7, estado: "publicada" }], [
    r(7, 1, { series: 50, repeticiones: 12 }),
    r(7, 2, { duracion_min: 0 }),
    r(7, 3, { duracion_min: 10 }),
  ]);
  assert.deepEqual(pendientes.map((p) => p.ejercicio.id), [2, 1]);
});

test("una plantilla no equivale a prescripción ni requiere que el ejercicio esté libre de uso", () => {
  const pendientes = auditarCatalogo([e(1, "Plancha (variante 2)")],
    [{ id: 7, estado: "publicada" }], [r(7, 1, { duracion_min: 2 })]);
  assert.equal(pendientes.length, 1);
  assert.equal(pendientes[0].sinPlantillaUtil, false);
  assert.equal(pendientes[0].vinculadoARutina, true);
});

test("detecta descripciones demostrativas aunque el nombre parezca correcto", () => {
  const pendiente = auditarCatalogo([
    { ...e(4, "Press de pecho en máquina"), descripcion: "Contenido demostrativo" },
  ], [{ id: 10, estado: "publicada" }], [r(10, 4, { series: 3, repeticiones: 10 })]);
  assert.equal(pendiente.length, 1);
  assert.equal(pendiente[0].nombrePendiente, false);
  assert.equal(pendiente[0].descripcionPendiente, true);
  assert.equal(pendiente[0].sinPlantillaUtil, false);
});

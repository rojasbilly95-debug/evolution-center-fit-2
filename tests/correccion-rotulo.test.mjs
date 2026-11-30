import assert from "node:assert/strict";
import test from "node:test";
import { validarCorreccionRotulo } from "../lib/entrenamiento/correccion-rotulo.ts";
import { esGuardadoBorradorDePruebas } from "../lib/entrenamiento/config-borradores.ts";

const valido = {
  nombreAnterior: "Sentadilla goblet con mancuerna (variante 11)",
  descripcionAnterior: "Contenido demostrativo. Descender con el tronco estable.",
  nombreNuevo: "Sentadilla goblet con mancuerna, variante de agarre",
  descripcionNueva: "Describir la técnica verificada por el administrador.",
  motivo: "Se verificó en el catálogo la variante y su técnica correcta.",
};

test("acepta una revisión editorial razonada sin modificar la clasificación", () => {
  assert.equal(validarCorreccionRotulo(valido), true);
});

test("rechaza etiquetas sin verificar, duplicadas sin cambio o motivos insuficientes", () => {
  for (const cambio of [
    { nombreNuevo: "Sentadilla (variante 14)" },
    { descripcionNueva: "Contenido demostrativo de prueba" },
    { motivo: "sí" },
    { nombreNuevo: "a" },
    { nombreAnterior: "Sentadilla normal", descripcionAnterior: "Técnica normal" },
  ]) assert.equal(validarCorreccionRotulo({ ...valido, ...cambio }), false);
});

test("no se habilita la corrección sin ambiente preview y proyecto separado", () => {
  const referencia = "abcdefghijklmnopqrst";
  const base = { entorno: "preview", modo: "habilitado", referencia,
    url: `https://${referencia}.supabase.co/` };
  assert.equal(esGuardadoBorradorDePruebas(base), true);
  for (const cambio of [
    { entorno: "production" }, { modo: undefined },
    { referencia: "otro-proyecto" }, { url: "https://proyecto-del-estudio.supabase.co/" },
  ]) assert.equal(esGuardadoBorradorDePruebas({ ...base, ...cambio }), false);
});

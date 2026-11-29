import assert from "node:assert/strict";
import test from "node:test";

import {
  normalizarConsideraciones,
  resumenConsideraciones,
} from "../lib/perfil/consideraciones.ts";

test("conserva respuestas guiadas válidas", () => {
  const valor = {
    version: 1,
    estado: "limitaciones",
    zonas: ["rodillas"],
    evitar: ["saltos"],
  };
  assert.deepEqual(normalizarConsideraciones(valor), valor);
  assert.deepEqual(resumenConsideraciones(valor), [
    "Zonas señaladas: Rodillas.",
    "Movimientos que solicita evitar: Saltos o impactos.",
  ]);
});

test("no inventa limitaciones a partir de un objetivo", () => {
  assert.deepEqual(normalizarConsideraciones({
    version: 1,
    estado: "ninguna",
    zonas: [],
    evitar: [],
  }), {
    version: 1,
    estado: "ninguna",
    zonas: [],
    evitar: [],
  });
  assert.equal(normalizarConsideraciones(null), null);
});

test("rechaza respuestas inconsistentes o manipuladas", () => {
  assert.equal(normalizarConsideraciones({
    version: 1,
    estado: "ninguna",
    zonas: ["rodillas"],
    evitar: [],
  }), null);
  assert.equal(normalizarConsideraciones({
    version: 1,
    estado: "limitaciones",
    zonas: ["rodillas", "rodillas"],
    evitar: [],
  }), null);
  assert.equal(normalizarConsideraciones({
    version: 1,
    estado: "limitaciones",
    zonas: ["diagnostico_no_permitido"],
    evitar: [],
  }), null);
});

test("normaliza el orden para una verificación estable", () => {
  assert.deepEqual(normalizarConsideraciones({
    version: 1,
    estado: "limitaciones",
    zonas: ["rodillas", "espalda"],
    evitar: ["saltos", "correr"],
  }), {
    version: 1,
    estado: "limitaciones",
    zonas: ["espalda", "rodillas"],
    evitar: ["correr", "saltos"],
  });
});

test("conversar con el entrenador no equivale a autorizar ejercicios", () => {
  assert.deepEqual(resumenConsideraciones({
    version: 1,
    estado: "conversar",
    zonas: [],
    evitar: [],
  }), ["Solicita conversar con el entrenador antes de validar el plan."]);
});

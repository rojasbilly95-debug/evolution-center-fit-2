import assert from "node:assert/strict";
import test from "node:test";

import { normalizarDisponibilidad } from "../lib/entrenamiento/disponibilidad.ts";

test("conserva y ordena los días elegidos", () => {
  assert.deepEqual(
    normalizarDisponibilidad([
      { dia: 5, lugar: "casa", modalidad: "virtual" },
      { dia: 1, lugar: "gimnasio", modalidad: "presencial" },
    ], "mixto", 2),
    [
      { dia: 1, lugar: "gimnasio", modalidad: "presencial" },
      { dia: 5, lugar: "casa", modalidad: "virtual" },
    ]
  );
});

test("rechaza días duplicados y frecuencias diferentes", () => {
  const duplicados = [
    { dia: 1, lugar: "casa", modalidad: "virtual" },
    { dia: 1, lugar: "gimnasio", modalidad: "presencial" },
  ];
  assert.equal(normalizarDisponibilidad(duplicados, "mixto", 2), null);
  assert.equal(normalizarDisponibilidad(duplicados.slice(0, 1), "mixto", 2), null);
});

test("virtual no se confunde con lugar físico", () => {
  assert.deepEqual(normalizarDisponibilidad([
    { dia: 3, lugar: "gimnasio", modalidad: "virtual" },
  ], "gimnasio", 1), [
    { dia: 3, lugar: "gimnasio", modalidad: "virtual" },
  ]);
});

test("impide programar gimnasio si el perfil indica solo casa", () => {
  assert.equal(normalizarDisponibilidad([
    { dia: 3, lugar: "gimnasio", modalidad: "presencial" },
  ], "casa", 1), null);
});

test("NULL conserva compatibilidad con perfiles históricos", () => {
  assert.equal(normalizarDisponibilidad(null, "casa", 4), null);
});

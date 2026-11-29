import assert from "node:assert/strict";
import test from "node:test";
import { proponerSemana, tipoActividad } from "../lib/entrenamiento/propuesta-semanal.ts";

const perfil = {
  objetivo: "perder_grasa",
  experiencia: "principiante",
  frecuencia_semanal: 4,
  minutos_por_sesion: 60,
  lugar: "gimnasio",
  equipamiento_gimnasio: ["mancuernas", "maquinas"],
  consideraciones_entrenamiento: { version: 1, estado: "ninguna", zonas: [], evitar: [] },
};

const dias = [
  { dia: 1, lugar: "gimnasio", modalidad: "presencial" },
  { dia: 2, lugar: "gimnasio", modalidad: "virtual" },
  { dia: 4, lugar: "gimnasio", modalidad: "presencial" },
  { dia: 6, lugar: "gimnasio", modalidad: "virtual" },
];

const catalogo = [
  { id: 1, nombre: "Sentadilla", grupo_muscular: "Piernas", tipo: "Fuerza", nivel: "principiante", lugar: "gimnasio", equipamiento: "mancuernas", activo: true },
  { id: 2, nombre: "Remo", grupo_muscular: "Espalda", tipo: "Fuerza", nivel: "principiante", lugar: "gimnasio", equipamiento: "maquinas", activo: true },
  { id: 3, nombre: "Press", grupo_muscular: "Pecho", tipo: "Fuerza", nivel: "principiante", lugar: "gimnasio", equipamiento: "mancuernas", activo: true },
  { id: 4, nombre: "Cicloergómetro", grupo_muscular: "Cardiovascular", tipo: "Cardio", nivel: "principiante", lugar: "gimnasio", equipamiento: "maquinas", activo: true },
  { id: 5, nombre: "Estiramiento", grupo_muscular: "Movilidad", tipo: "movilidad", nivel: "principiante", lugar: "mixto", equipamiento: "peso_corporal", activo: true },
];

test("organiza cuatro días y conserva lugar y acompañamiento declarados", () => {
  const propuesta = proponerSemana(perfil, dias, catalogo);
  assert.equal(propuesta.estado, "borrador_para_revision");
  assert.equal(propuesta.requiere_aprobacion, true);
  assert.deepEqual(propuesta.dias.map((d) => [d.dia, d.modalidad]), [
    [1, "presencial"], [2, "virtual"], [4, "presencial"], [6, "virtual"],
  ]);
  assert.ok(propuesta.dias.every((d) => d.ejercicios.length >= 2));
  assert.ok(propuesta.dias.some((d) => d.ejercicios.some((e) => e.tipo === "aerobico")));
  assert.ok(propuesta.dias.some((d) => d.ejercicios.some((e) => e.tipo === "fuerza")));
});

test("virtual en gimnasio usa equipos del gimnasio, no de casa", () => {
  const propuesta = proponerSemana(perfil, dias, catalogo);
  const martes = propuesta.dias.find((d) => d.dia === 2);
  assert.equal(martes.modalidad, "virtual");
  assert.ok(martes.ejercicios.some((e) => e.equipamiento === "maquinas"));
});

test("separa equipamiento de casa y gimnasio en un plan mixto", () => {
  const mixto = {
    ...perfil,
    frecuencia_semanal: 2,
    lugar: "mixto",
    equipamiento_casa: ["bandas"],
    equipamiento_gimnasio: ["maquinas"],
  };
  const diasMixtos = [
    { dia: 1, lugar: "casa", modalidad: "virtual" },
    { dia: 4, lugar: "gimnasio", modalidad: "presencial" },
  ];
  const ejercicios = [
    ...catalogo,
    { id: 6, nombre: "Remo con banda", grupo_muscular: "Espalda", tipo: "fuerza", nivel: "principiante", lugar: "casa", equipamiento: "bandas", activo: true },
    { id: 7, nombre: "Caminar", grupo_muscular: "Cardio", tipo: "cardio", nivel: "principiante", lugar: "casa", equipamiento: "peso_corporal", activo: true },
  ];
  const propuesta = proponerSemana(mixto, diasMixtos, ejercicios);
  const casa = propuesta.dias[0];
  const gimnasio = propuesta.dias[1];
  assert.ok(casa.ejercicios.every((e) => ["bandas", "peso_corporal"].includes(e.equipamiento)));
  assert.ok(gimnasio.ejercicios.every((e) => ["maquinas", "peso_corporal"].includes(e.equipamiento)));
  assert.equal(casa.modalidad, "virtual");
  assert.equal(gimnasio.modalidad, "presencial");
});

test("las limitaciones y solicitud de conversación suspenden selección", () => {
  for (const estado of ["limitaciones", "conversar"]) {
    const resultado = proponerSemana({ ...perfil, consideraciones_entrenamiento: { estado } }, dias, catalogo);
    assert.equal(resultado.estado, "revision_previa");
    assert.deepEqual(resultado.dias, []);
  }
});

test("no inventa cardio si el catálogo solo contiene fuerza", () => {
  const resultado = proponerSemana(perfil, dias, catalogo.filter((item) => item.tipo === "Fuerza"));
  assert.equal(resultado.estado, "catalogo_insuficiente");
  assert.ok(resultado.advertencias.some((aviso) => aviso.includes("aerobico")));
});

test("el cardio no desaparece aunque haya muchos más ejercicios de fuerza", () => {
  const muchasFuerzas = [
    ...catalogo.filter((item) => item.tipo === "Fuerza"),
    ...[6, 7, 8].map((id) => ({
      id, nombre: `Fuerza ${id}`, grupo_muscular: `Grupo ${id}`,
      tipo: "fuerza", nivel: "principiante", lugar: "gimnasio",
      equipamiento: "mancuernas", activo: true,
    })),
    catalogo[3],
  ];
  const resultado = proponerSemana(perfil, dias, muchasFuerzas);
  assert.ok(resultado.dias.every((dia) => dia.ejercicios.some((item) => item.tipo === "aerobico")));
});

test("un objetivo de fuerza no exige ejercicio aeróbico inexistente", () => {
  const resultado = proponerSemana(
    { ...perfil, objetivo: "ganar_masa_muscular" },
    dias,
    catalogo.filter((item) => item.tipo === "Fuerza"),
  );
  assert.equal(resultado.estado, "borrador_para_revision");
});

test("ignora ejercicios inactivos, avanzados o de categoría desconocida", () => {
  const incompleto = [
    { ...catalogo[0], activo: false },
    { ...catalogo[1], nivel: "avanzado" },
    { ...catalogo[2], tipo: "desconocido" },
  ];
  const resultado = proponerSemana(perfil, dias, incompleto);
  assert.equal(resultado.estado, "catalogo_insuficiente");
  assert.ok(resultado.dias.every((dia) => dia.ejercicios.length === 0));
  assert.equal(tipoActividad("desconocido"), null);
});

test("rechaza propuestas con días incompletos o repetidos", () => {
  const incompleto = proponerSemana(perfil, dias.slice(0, 3), catalogo);
  assert.equal(incompleto.estado, "catalogo_insuficiente");
  assert.deepEqual(incompleto.dias, []);
  const duplicados = proponerSemana(perfil, [dias[0], dias[0], dias[1], dias[2]], catalogo);
  assert.equal(duplicados.estado, "catalogo_insuficiente");
});

test("no inventa una prescripción ni elimina la aprobación profesional", () => {
  const resultado = proponerSemana(perfil, dias, catalogo);
  assert.equal(resultado.requiere_aprobacion, true);
  assert.equal("series" in resultado.dias[0].ejercicios[0], false);
  assert.equal("intensidad" in resultado.dias[0].ejercicios[0], false);
});

test("respeta sesiones de 15 minutos al limitar las elecciones editables", () => {
  const resultado = proponerSemana(
    { ...perfil, minutos_por_sesion: 15 }, dias, catalogo,
  );
  assert.equal(resultado.max_ejercicios_por_dia, 1);
  assert.ok(resultado.dias.every((dia) => dia.ejercicios.length <= 1));
});

test("conserva las alternativas preseleccionadas al recortar un catálogo grande", () => {
  const muchos = [
    ...Array.from({ length: 60 }, (_, i) => ({
      id: i + 1, nombre: `Fuerza ${i + 1}`, grupo_muscular: `Grupo ${i + 1}`,
      tipo: "fuerza", nivel: "principiante", lugar: "gimnasio",
      equipamiento: "mancuernas", activo: true,
    })),
    { id: 100, nombre: "Cardio", grupo_muscular: "Cardiovascular", tipo: "cardio", nivel: "principiante", lugar: "gimnasio", equipamiento: "maquinas", activo: true },
  ];
  const resultado = proponerSemana(perfil, dias, muchos);
  assert.ok(resultado.dias.every((dia) => dia.alternativas.length <= 50));
  assert.ok(resultado.dias.every((dia) =>
    dia.ejercicios.every((ejercicio) => dia.alternativas.some((opcion) => opcion.id === ejercicio.id))
  ));
});

test("rechaza días imposibles o lugares que no corresponden al perfil", () => {
  for (const variante of [
    [{ ...dias[0], dia: 8 }, ...dias.slice(1)],
    [{ ...dias[0], lugar: "casa" }, ...dias.slice(1)],
  ]) {
    const resultado = proponerSemana(perfil, variante, catalogo);
    assert.equal(resultado.estado, "catalogo_insuficiente");
    assert.deepEqual(resultado.dias, []);
  }
});

test("evita dos actividades aeróbicas en la misma sesión aunque sus grupos difieran", () => {
  const opciones = [
    ...catalogo,
    { id: 31, nombre: "Caminata rápida", grupo_muscular: "Cardio", tipo: "cardio", nivel: "principiante", lugar: "gimnasio", equipamiento: "peso_corporal", activo: true },
    { id: 32, nombre: "Cinta", grupo_muscular: "Resistencia", tipo: "cardio", nivel: "principiante", lugar: "gimnasio", equipamiento: "maquinas", activo: true },
  ];
  const plan = proponerSemana(perfil, dias, opciones);
  assert.ok(plan.dias.every((dia) => dia.ejercicios.filter((e) => e.tipo === "aerobico").length <= 1));
});

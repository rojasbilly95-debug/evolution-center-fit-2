import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const PUBLICAS = [
  "app/page.tsx",
  "app/programas/page.tsx",
  "app/_components/web-publica.tsx",
];

test("la portada y el catálogo comercial no incluyen estados de investigación ni textos de desarrollo", () => {
  for (const ruta of PUBLICAS) {
    const fuente = readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");
    assert.doesNotMatch(fuente, /\b(?:GE|GC|grupo de estudio|prueba funcional|prototipo acad[eé]mico|supabase|service_role|participantes_estudio)\b/i, ruta);
  }
});

test("la ficha del cliente conserva comprobaciones de rol y asignación activa", () => {
  const fuente = readFileSync(new URL("../app/entrenador/clientes/@modal/(.)[clienteId]/seguimiento/page.tsx", import.meta.url), "utf8");
  assert.match(fuente, /auth\.getUser\(\)/);
  assert.match(fuente, /\.eq\("rol", "entrenador"\)/);
  assert.match(fuente, /\.eq\("cliente_id", clienteId\)/);
  assert.match(fuente, /\.eq\("activa", true\)/);
  assert.match(fuente, /notFound\(\)/);
});

test("la ruta directa de seguimiento también exige identificador válido, rol y asignación", () => {
  const fuente = readFileSync(new URL("../app/entrenador/clientes/[clienteId]/seguimiento/page.tsx", import.meta.url), "utf8");
  assert.match(fuente, /UUID_CLIENTE\.test\(clienteId\)/);
  assert.match(fuente, /auth\.getClaims\(\)/);
  assert.match(fuente, /acceso\?\.rol !== "entrenador"/);
  assert.match(fuente, /\.eq\("entrenador_id", entrenadorId\)/);
  assert.match(fuente, /\.eq\("cliente_id", clienteId\)/);
  assert.match(fuente, /\.eq\("activa", true\)/);
});

test("la consulta de referencias conserva autenticación, asignación y bloqueo del estudio", () => {
  const fuente = readFileSync(new URL("../app/api/planes-personalizados/referencias/route.ts", import.meta.url), "utf8");
  assert.match(fuente, /auth\.getUser\(\)/);
  assert.match(fuente, /rol\.data\?\.rol !== "entrenador"/);
  assert.match(fuente, /\.eq\("entrenador_id", entrenadorId\)/);
  assert.match(fuente, /bloqueoIAEstudio\(clienteId/);
  assert.doesNotMatch(fuente, /\.insert\(|\.update\(|\.upsert\(|\.delete\(/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");
const sql = leer("supabase/migrations/20261201165722_supervision_entrenador_ge_v15_4.sql");
const api = leer("app/api/planes-personalizados/supervision/route.ts");
const panel = leer("components/entrenamiento/supervision-entrenador-ge.tsx");
const pagina = leer("app/entrenador/clientes/[clienteId]/seguimiento/page.tsx");
const calendario = leer("lib/entrenamiento/calendario-personalizado.ts");

test("V15.4 solo usa funciones invoker con permisos reservados al servidor", () => {
  assert.match(sql, /SECURITY INVOKER SET search_path = ''/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.ecf_supervisar_sesion_ge_v154\(/);
  assert.match(sql, /TO service_role;/);
  assert.match(sql, /FROM PUBLIC, anon, authenticated;/);
  assert.match(sql, /ALTER TABLE public\.ecf_auditoria_supervision_ge_v154 ENABLE ROW LEVEL SECURITY;/);
  assert.doesNotMatch(sql, /GRANT (?:UPDATE|DELETE) ON public\.ecf_auditoria_supervision_ge_v154/);
});

test("La función restringe todas las acciones al GE ficticio y entrenador asignado", () => {
  assert.match(sql, /FROM public\.participantes_estudio/);
  assert.match(sql, /grupo_prueba = 'GE'/);
  assert.match(sql, /fecha_inicio_prueba::date <= v_hoy/);
  assert.match(sql, /entrenador_id = p_entrenador_id AND activa = TRUE/);
  assert.match(sql, /usuario_id = p_entrenador_id AND rol = 'entrenador'/);
  assert.match(sql, /WHERE id = p_sesion_id FOR UPDATE/);
});

test("Solo una ejecución enviada puede verificarse y solo una vez", () => {
  assert.match(sql, /v_ejecucion\.estado_registro <> 'enviada'/);
  assert.match(sql, /ecf_validaciones_ejecucion_ge_v154/);
  assert.match(sql, /ejecucion_id UUID PRIMARY KEY/);
  assert.match(sql, /molestias_reportadas AND NOT EXISTS/);
  assert.match(sql, /SET estado = 'realizada'/);
});

test("Cancelar o reprogramar solo afecta sesiones futuras sin ejecución", () => {
  assert.match(sql, /v_sesion\.estado <> 'programada'/);
  assert.match(sql, /v_sesion\.fecha_programada \+ v_sesion\.hora_programada\) <= v_ahora/);
  assert.match(sql, /FROM public\.ecf_ejecuciones_personalizadas_v153/);
  assert.match(sql, /EXTRACT\(ISODOW FROM p_fecha_nueva\)/);
  assert.match(sql, /fecha_programada = p_fecha_nueva AND id <> p_sesion_id/);
  assert.match(sql, /fecha_anterior, hora_anterior/);
  assert.match(sql, /fecha_nueva, hora_nueva/);
});

test("La API no confía en la identidad recibida del cliente", () => {
  assert.match(api, /supabase\.auth\.getUser\(\)/);
  assert.match(api, /rol\?\.rol !== "entrenador"/);
  assert.match(api, /entrenador_id", entrenadorId/);
  assert.match(api, /activa", true/);
  assert.match(api, /p_entrenador_id: entrenadorId/);
  assert.match(api, /origen !== new URL\(request\.url\)\.origin/);
  assert.doesNotMatch(api, /datos\.entrenadorId/);
});

test("La interfaz exige confirmación y no convierte el envío en realización", () => {
  assert.match(pagina, /consultarSupervisionGE/);
  assert.match(panel, /pendientes de revisión/i);
  assert.match(panel, /Revisar y validar/);
  assert.match(panel, /Registrar incidencia/);
  assert.match(panel, /Cancelar sesión/);
  assert.match(panel, /Reprogramar/);
  assert.match(panel, /!confirmado/);
  assert.match(calendario, /sesion\.estado === "en_curso" && estados\.get\(sesion\.id\) === "enviada"/);
});

import "server-only";

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  CAMPOS_PERFIL_VERIFICABLE,
  clientePrivadoSupabase,
  estadoVerificacionPerfil,
  type PerfilVerificable,
} from "@/lib/perfil/verificacion";
import { normalizarDisponibilidad } from "@/lib/entrenamiento/disponibilidad";
import { proponerSemana } from "@/lib/entrenamiento/propuesta-semanal";
import { modoGuardadoBorradores } from "@/lib/entrenamiento/guardado-borradores";
import { puedeGuardarBorradorGEFicticio } from "@/lib/entrenamiento/acceso-borradores";
import { fechaHoyLima } from "@/lib/investigacion/calendario-estudio";

export const TABLA_ACTUAL = "ecf_borradores_personalizados";
export const TABLA_AISLADA = "ecf_borradores_personalizados_prueba";
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function responder(datos: object, status = 200) {
  return NextResponse.json(datos, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/** Misma autorización en guardado, revisión y asignación de planes GE ficticios. */
export async function autorizacion(clienteId: string) {
  const modo = modoGuardadoBorradores();
  if (!modo) {
    return { error: responder({ error: "El guardado todavía no está configurado para este proyecto." }, 403) };
  }
  if (!UUID.test(clienteId)) {
    return { error: responder({ error: "Cliente inválido." }, 400) };
  }

  const sesion = await createClient();
  const autenticacion = await sesion.auth.getUser();
  const entrenadorId = autenticacion.data.user?.id;
  if (autenticacion.error || !entrenadorId) {
    return { error: responder({ error: "Inicia sesión como entrenador." }, 401) };
  }

  const admin = clientePrivadoSupabase();
  const [rol, relacion, estudio, prueba, consultaPerfil] = await Promise.all([
    admin.from("usuario_roles").select("rol")
      .eq("usuario_id", entrenadorId).maybeSingle(),
    admin.from("asignaciones_entrenadores").select("cliente_id")
      .eq("cliente_id", clienteId).eq("entrenador_id", entrenadorId).eq("activa", true)
      .limit(1).maybeSingle(),
    admin.from("participantes_estudio").select("cliente_id")
      .eq("cliente_id", clienteId).maybeSingle(),
    admin.from("participantes_prueba_funcional")
      .select("grupo_prueba,fecha_inicio_prueba").eq("cliente_id", clienteId).maybeSingle(),
    admin.from("perfiles_clientes").select(CAMPOS_PERFIL_VERIFICABLE)
      .eq("usuario_id", clienteId).maybeSingle(),
  ]);

  if (rol.error || relacion.error || estudio.error || prueba.error || consultaPerfil.error) {
    return { error: responder({ error: "No se pudieron verificar los permisos del cliente." }, 503) };
  }
  if (!puedeGuardarBorradorGEFicticio({
    esEntrenador: rol.data?.rol === "entrenador",
    esEntrenadorAsignado: Boolean(relacion.data),
    inscritoEnEstudio: Boolean(estudio.data),
    grupoPrueba: prueba.data?.grupo_prueba,
    fechaInicioPrueba: prueba.data?.fecha_inicio_prueba,
    fechaHoy: fechaHoyLima(),
  })) {
    return { error: responder({ error: "Solo el entrenador asignado a un cliente GE ficticio puede guardar. Los participantes del estudio oficial están protegidos." }, 403) };
  }
  if (!consultaPerfil.data) {
    return { error: responder({ error: "Perfil de prueba no encontrado." }, 404) };
  }
  const perfil = consultaPerfil.data as PerfilVerificable;
  const verificacion = await estadoVerificacionPerfil(clienteId, perfil);
  if (verificacion.estado !== "verificado") {
    return { error: responder({ error: "El perfil requiere verificación profesional vigente." }, 409) };
  }
  return { admin, entrenadorId, perfil, tabla: modo === "actual" ? TABLA_ACTUAL : TABLA_AISLADA };
}

export async function propuestaDesdeCatalogo(
  admin: ReturnType<typeof clientePrivadoSupabase>,
  perfil: PerfilVerificable,
) {
  const dias = normalizarDisponibilidad(
    perfil.disponibilidad_semanal, perfil.lugar, perfil.frecuencia_semanal,
  );
  const { data: catalogo, error } = await admin
    .from("ejercicios")
    .select("id,nombre,nivel,lugar,equipamiento,tipo,grupo_muscular,activo", { count: "exact" })
    .eq("activo", true).order("id", { ascending: true }).limit(200);
  if (error || !catalogo) return null;
  return proponerSemana({
    objetivo: perfil.objetivo ?? "",
    objetivo_secundario: perfil.objetivo_secundario,
    experiencia: perfil.experiencia ?? "",
    frecuencia_semanal: perfil.frecuencia_semanal ?? 0,
    minutos_por_sesion: perfil.minutos_por_sesion ?? 0,
    lugar: perfil.lugar ?? "",
    equipamiento: perfil.equipamiento,
    equipamiento_casa: perfil.equipamiento_casa,
    equipamiento_gimnasio: perfil.equipamiento_gimnasio,
    restricciones: perfil.restricciones,
    consideraciones_entrenamiento: perfil.consideraciones_entrenamiento,
  }, dias, catalogo);
}

import "server-only";

import { connection, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { bloqueoIAEstudio } from "@/lib/investigacion/bloqueo-ia-estudio";
import { CAMPOS_PERFIL_VERIFICABLE, estadoVerificacionPerfil } from "@/lib/perfil/verificacion";
import { referenciasDeRutinas } from "@/lib/entrenamiento/referencias-catalogo";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function responder(contenido: object, status = 200) {
  return NextResponse.json(contenido, { status, headers: { "Cache-Control": "no-store" } });
}

/** Consulta exclusiva del catálogo. Nunca crea ni actualiza prescripciones. */
export async function GET(request: Request) {
  await connection();
  const parametros = new URL(request.url).searchParams;
  const clienteId = parametros.get("clienteId") ?? "";
  const idsTexto = parametros.get("ejercicios") ?? "";
  const partes = idsTexto.split(",");
  const ids = partes.map(Number);
  if (!UUID.test(clienteId) || partes.length === 0 || partes.length > 40 ||
      partes.some((parte) => !/^[1-9]\d*$/.test(parte)) ||
      ids.some((id) => !Number.isSafeInteger(id)) || new Set(ids).size !== ids.length) {
    return responder({ error: "Cliente o ejercicios inválidos." }, 400);
  }

  try {
    const supabase = await createClient();
    const { data: autenticacion, error: errorAuth } = await supabase.auth.getUser();
    const entrenadorId = autenticacion.user?.id;
    if (errorAuth || !entrenadorId) return responder({ error: "Debes iniciar sesión." }, 401);

    const [rol, relacion, consultaPerfil] = await Promise.all([
      supabase.from("usuario_roles").select("rol")
        .eq("usuario_id", entrenadorId).maybeSingle(),
      supabase.from("asignaciones_entrenadores").select("cliente_id")
        .eq("cliente_id", clienteId).eq("entrenador_id", entrenadorId)
        .eq("activa", true).maybeSingle(),
      supabase.from("perfiles_clientes").select(CAMPOS_PERFIL_VERIFICABLE)
        .eq("usuario_id", clienteId).maybeSingle(),
    ]);

    if (rol.error || relacion.error || consultaPerfil.error) {
      return responder({ error: "No se pudieron comprobar los permisos." }, 503);
    }
    if (rol.data?.rol !== "entrenador" || !relacion.data) {
      return responder({ error: "No tienes acceso a este seguimiento." }, 403);
    }
    if (!consultaPerfil.data) return responder({ error: "Perfil no encontrado." }, 404);

    const bloqueo = await bloqueoIAEstudio(clienteId, { permitirPruebaFuncional: true });
    if (bloqueo) return bloqueo;
    const perfil = consultaPerfil.data;
    const verificacion = await estadoVerificacionPerfil(clienteId, perfil);
    if (verificacion.estado !== "verificado") {
      return responder({ error: "El perfil requiere verificación profesional vigente." }, 409);
    }

    // Usar el cliente ligado al entrenador y sus políticas RLS para leer el
    // catálogo, nunca la clave privilegiada del servidor para servir la UI.
    const [ejercicios, rutinas] = await Promise.all([
      supabase.from("ejercicios").select("id")
        .eq("activo", true).in("id", ids).limit(40),
      supabase.from("rutinas")
        .select("id,nombre,objetivo,nivel,frecuencia_semanal,duracion_min,lugar,estado", { count: "exact" })
        .eq("estado", "publicada").limit(200),
    ]);
    if (ejercicios.error || rutinas.error || !rutinas.data ||
        rutinas.count === null || rutinas.count > rutinas.data.length) {
      return responder({ error: "No fue posible leer el catálogo completo de rutinas." }, 503);
    }

    const activos = (ejercicios.data ?? []).map((fila) => fila.id);
    if (activos.length === 0 || rutinas.data.length === 0) return responder({ referencias: {} });
    const relaciones = await supabase.from("rutina_ejercicios")
      .select("rutina_id,ejercicio_id,series,repeticiones,duracion_min,descanso_seg", { count: "exact" })
      .in("rutina_id", rutinas.data.map((rutina) => rutina.id))
      .in("ejercicio_id", activos).limit(500);
    if (relaciones.error || !relaciones.data || relaciones.count === null ||
        relaciones.count > relaciones.data.length) {
      return responder({ error: "No fue posible leer todas las referencias solicitadas." }, 503);
    }

    return responder({
      referencias: referenciasDeRutinas(rutinas.data, relaciones.data, {
        objetivo: perfil.objetivo ?? "",
        experiencia: perfil.experiencia ?? "",
        frecuencia_semanal: perfil.frecuencia_semanal ?? 0,
        minutos_por_sesion: perfil.minutos_por_sesion ?? 0,
        lugar: perfil.lugar ?? "",
      }, activos),
    });
  } catch (error) {
    console.error("Referencias de catálogo:", error instanceof Error ? error.name : "error");
    return responder({ error: "No se pudieron consultar las referencias del catálogo." }, 503);
  }
}

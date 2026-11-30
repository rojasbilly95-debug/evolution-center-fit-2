import "server-only";

import { connection } from "next/server";
import { huellaPerfil } from "@/lib/perfil/verificacion";
import { validarBorradorPlan } from "@/lib/entrenamiento/borrador-plan";
import { evaluarRevisionBorrador } from "@/lib/entrenamiento/revision-borradores";
import {
  TABLA_ACTUAL, UUID, autorizacion, propuestaDesdeCatalogo, responder,
} from "@/lib/entrenamiento/servicio-borradores";

export async function GET(request: Request) {
  await connection();
  const clienteId = new URL(request.url).searchParams.get("clienteId") ?? "";
  try {
    const acceso = await autorizacion(clienteId);
    if (acceso.error) return acceso.error;

    const esActual = acceso.tabla === TABLA_ACTUAL;
    const asignacion = esActual
      ? await acceso.admin!.from("ecf_planes_personalizados_asignados")
        .select("id,version_aprobada,asignado_en")
        .eq("cliente_id", clienteId).eq("estado", "vigente").limit(1).maybeSingle()
      : null;
    if (asignacion?.error) return responder({ error: "No se pudo consultar la asignación. Verifica la migración V14." }, 503);
    const planAsignado = asignacion?.data
      ? { id: asignacion.data.id, versionAprobada: asignacion.data.version_aprobada,
          asignadoEn: asignacion.data.asignado_en }
      : null;
    const consulta = acceso.admin!.from(acceso.tabla!);
    const { data, error } = esActual
      ? await consulta.select("version,huella_perfil,sesiones,actualizado_en,estado,observaciones_revision,revisado_en")
        .eq("cliente_id", clienteId).eq("entrenador_id", acceso.entrenadorId!).maybeSingle()
      : await consulta.select("version,huella_perfil,sesiones,actualizado_en")
        .eq("cliente_id", clienteId).eq("entrenador_id", acceso.entrenadorId!).maybeSingle();

    if (error) return responder({ error: "No se pudo consultar el borrador. Comprueba que la tabla de borradores esté creada." }, 503);
    if (!data) return responder({ plan: null, version: 0, desactualizado: false, revisionHabilitada: esActual, estado: "borrador", asignacion: planAsignado });

    const desactualizado = data.huella_perfil !== huellaPerfil(acceso.perfil!);
    return responder({
      plan: desactualizado ? null : { sesiones: data.sesiones, actualizado_en: data.actualizado_en },
      version: data.version,
      desactualizado,
      revisionHabilitada: esActual,
      estado: desactualizado ? "borrador" : ("estado" in data ? data.estado : "borrador"),
      observacionesRevision: desactualizado ? "" : ("observaciones_revision" in data ? data.observaciones_revision : ""),
      revisadoEn: desactualizado ? null : ("revisado_en" in data ? data.revisado_en : null),
      asignacion: planAsignado,
    });
  } catch {
    return responder({ error: "No se pudo consultar el borrador guardado." }, 503);
  }
}

export async function POST(request: Request) {
  try {
    const texto = await request.text();
    if (texto.length > 50000) return responder({ error: "Borrador demasiado grande." }, 413);
    let cuerpo: unknown;
    try {
      cuerpo = JSON.parse(texto);
    } catch {
      return responder({ error: "La solicitud no contiene JSON válido." }, 400);
    }
    if (typeof cuerpo !== "object" || cuerpo === null || Array.isArray(cuerpo)) {
      return responder({ error: "Datos inválidos." }, 400);
    }
    const entrada = cuerpo as Record<string, unknown>;
    const clienteId = entrada.clienteId;
    const version = entrada.version;
    if (typeof clienteId !== "string" || !UUID.test(clienteId) ||
        !Number.isSafeInteger(version) || typeof version !== "number" || version < 0) {
      return responder({ error: "Cliente o versión inválidos." }, 400);
    }

    const acceso = await autorizacion(clienteId);
    if (acceso.error) return acceso.error;
    const { admin, entrenadorId, perfil, tabla } = acceso;
    if (tabla === TABLA_ACTUAL) {
      const { data: asignado, error: errorAsignado } = await admin!
        .from("ecf_planes_personalizados_asignados").select("id")
        .eq("cliente_id", clienteId).eq("estado", "vigente").limit(1).maybeSingle();
      if (errorAsignado) return responder({ error: "No se pudo verificar si existe un plan asignado." }, 503);
      if (asignado) return responder({ error: "El plan ya fue asignado. Esta versión quedó congelada." }, 409);
    }
    const propuesta = await propuestaDesdeCatalogo(admin!, perfil!);
    if (!propuesta) return responder({ error: "No se pudo verificar el catálogo." }, 503);
    const revision = validarBorradorPlan(propuesta, entrada.sesiones);
    if (!revision.valido) return responder({ error: revision.error }, 422);

    // Doble comprobación del perfil en cada guardado. Un cambio de perfil
    // obliga a crear un borrador nuevo con la nueva huella.
    const huella = huellaPerfil(perfil!);
    const campos = {
      huella_perfil: huella,
      objetivo: perfil!.objetivo,
      frecuencia_semanal: perfil!.frecuencia_semanal,
      minutos_por_sesion: perfil!.minutos_por_sesion,
      sesiones: revision.sesiones,
      actualizado_en: new Date().toISOString(),
    };
    // Toda modificación posterior a una decisión invalida esa revisión.
    // La tabla antigua de pruebas no tiene estas columnas.
    const camposActualizados = tabla === TABLA_ACTUAL
      ? { ...campos, estado: "borrador", observaciones_revision: null,
          revisado_en: null, revisado_por: null, confirmacion_profesional: false }
      : campos;

    if (version === 0) {
      const { data, error } = await admin!.from(tabla!)
        .insert({ ...camposActualizados, cliente_id: clienteId, entrenador_id: entrenadorId, version: 1 })
        .select("version").single();
      if (error?.code === "23505") return responder({ error: "Ya hay un borrador; actualiza para evitar sobrescribir cambios." }, 409);
      if (error || !data) return responder({ error: "No se pudo crear el borrador. Revisa la tabla y sus permisos." }, 503);
      return responder({ guardado: true, version: data.version, faltantes: revision.faltantes });
    }

    const { data, error } = await admin!.from(tabla!)
      .update({ ...camposActualizados, version: version + 1 })
      .eq("cliente_id", clienteId).eq("entrenador_id", entrenadorId)
      .eq("version", version).select("version").maybeSingle();
    if (error) return responder({ error: "No se pudo actualizar el borrador." }, 503);
    if (!data) return responder({ error: "El borrador cambió en otra sesión. Vuelve a cargarlo." }, 409);
    return responder({ guardado: true, version: data.version, faltantes: revision.faltantes });
  } catch (error) {
    console.error("Error al guardar borrador:", error instanceof Error ? error.name : "desconocido");
    return responder({ error: "No se pudo procesar el borrador." }, 503);
  }
}

/** V13: el entrenador revisa la versión YA guardada, no datos editables del navegador. */
export async function PATCH(request: Request) {
  try {
    const texto = await request.text();
    if (texto.length > 3000) return responder({ error: "Solicitud demasiado grande." }, 413);
    let entrada: Record<string, unknown>;
    try {
      const cuerpo: unknown = JSON.parse(texto);
      if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) throw new Error("JSON inválido");
      entrada = cuerpo as Record<string, unknown>;
    } catch {
      return responder({ error: "Solicitud de revisión inválida." }, 400);
    }
    const { clienteId, version } = entrada;
    if (typeof clienteId !== "string" || !UUID.test(clienteId) ||
        typeof version !== "number" || !Number.isSafeInteger(version) || version < 1) {
      return responder({ error: "Cliente o versión inválidos." }, 400);
    }
    const acceso = await autorizacion(clienteId);
    if (acceso.error) return acceso.error;
    if (acceso.tabla !== TABLA_ACTUAL) {
      return responder({ error: "La revisión requiere el guardado V12 en el proyecto actual." }, 403);
    }

    const { admin, entrenadorId, perfil } = acceso;
    const { data: guardado, error: errorBorrador } = await admin!.from(TABLA_ACTUAL)
      .select("version,estado,huella_perfil,sesiones")
      .eq("cliente_id", clienteId).eq("entrenador_id", entrenadorId!).maybeSingle();
    if (errorBorrador) return responder({ error: "No se pudo leer el borrador para revisión." }, 503);
    if (!guardado) return responder({ error: "Guarda primero el borrador." }, 409);
    if (guardado.version !== version || guardado.estado !== "borrador") {
      return responder({ error: "La versión o decisión cambió. Vuelve a cargar el borrador." }, 409);
    }
    if (guardado.huella_perfil !== huellaPerfil(perfil!)) {
      return responder({ error: "El perfil cambió. Guarda de nuevo el plan antes de revisarlo." }, 409);
    }

    const propuesta = await propuestaDesdeCatalogo(admin!, perfil!);
    if (!propuesta) return responder({ error: "No se pudo verificar el catálogo." }, 503);
    const validacion = validarBorradorPlan(propuesta, guardado.sesiones);
    const decision = evaluarRevisionBorrador({
      decision: entrada.decision,
      observaciones: entrada.observaciones,
      confirmacionProfesional: entrada.confirmacionProfesional,
      validacion,
    });
    if (!decision.valido) return responder({ error: decision.error }, 422);

    const revisadoEn = new Date().toISOString();
    const { data, error } = await admin!.from(TABLA_ACTUAL)
      .update({
        version: version + 1,
        estado: decision.estado,
        observaciones_revision: decision.observaciones || null,
        revisado_por: entrenadorId,
        revisado_en: revisadoEn,
        confirmacion_profesional: decision.confirmacionProfesional,
        actualizado_en: revisadoEn,
      })
      .eq("cliente_id", clienteId).eq("entrenador_id", entrenadorId!)
      .eq("version", version).eq("estado", "borrador")
      .eq("huella_perfil", guardado.huella_perfil)
      .select("version,estado,revisado_en").maybeSingle();
    if (error) return responder({ error: "No se pudo registrar la decisión." }, 503);
    if (!data) return responder({ error: "El borrador cambió en otra sesión. Vuelve a cargarlo." }, 409);
    return responder({ revisado: true, version: data.version, estado: data.estado, revisadoEn: data.revisado_en });
  } catch (error) {
    console.error("Error al revisar borrador:", error instanceof Error ? error.name : "desconocido");
    return responder({ error: "No se pudo procesar la revisión." }, 503);
  }
}

import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { clientePrivadoSupabase } from "@/lib/perfil/verificacion";
import { validarRegistroEjecucionGE } from "@/lib/entrenamiento/registro-ejecucion";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Accion = "iniciar" | "guardar" | "enviar";

function fallo(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const cuerpo: unknown = await request.json().catch(() => null);
  if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
    return fallo("Solicitud inválida.", 400);
  }
  const datos = cuerpo as Record<string, unknown>;
  const sesionId = datos.sesionId;
  const accion = datos.accion;
  if (typeof sesionId !== "string" || !uuid.test(sesionId) ||
      !["iniciar", "guardar", "enviar"].includes(String(accion))) {
    return fallo("Sesión o acción inválida.", 400);
  }

  const supabase = await createClient();
  const { data: auth, error: errorAuth } = await supabase.auth.getUser();
  if (errorAuth || !auth.user) return fallo("Inicia sesión como cliente.", 401);

  const { data: rol, error: errorRol } = await supabase.from("usuario_roles")
    .select("rol").eq("usuario_id", auth.user.id).maybeSingle();
  if (errorRol) return fallo("No se pudo comprobar la autorización.", 500);
  if (rol?.rol !== "cliente") return fallo("Solo el cliente puede registrar su entrenamiento.", 403);

  try {
    const admin = clientePrivadoSupabase();
    const { data: sesion, error: errorSesion } = await admin
      .from("ecf_sesiones_personalizadas_v15")
      .select("plan_asignado_id,dia_semana")
      .eq("id", sesionId).maybeSingle();
    if (errorSesion) return fallo("No se pudo consultar la sesión.", 500);
    if (!sesion) return fallo("Sesión no disponible.", 404);

    const { data: plan, error: errorPlan } = await admin
      .from("ecf_planes_personalizados_asignados")
      .select("sesiones")
      .eq("id", sesion.plan_asignado_id)
      .eq("cliente_id", auth.user.id).eq("estado", "vigente").maybeSingle();
    if (errorPlan) return fallo("No se pudo consultar el plan.", 500);
    if (!plan || !Array.isArray(plan.sesiones)) return fallo("Sesión no disponible para este cliente.", 403);

    let registros: ReturnType<typeof validarRegistroEjecucionGE> | null = null;
    const duracion = datos.duracionMin;
    const observaciones = datos.observaciones;
    const molestias = datos.molestias;

    if (accion !== "iniciar") {
      const dia = (plan.sesiones as { dia: number; ejercicios: unknown[] }[])
        .find((item) => item.dia === sesion.dia_semana);
      if (!dia || !Array.isArray(dia.ejercicios)) return fallo("El plan aprobado es inconsistente.", 409);
      registros = validarRegistroEjecucionGE(
        datos.registros,
        dia.ejercicios as { id: number; tipo: string; modo: "repeticiones" | "tiempo" }[],
        accion as "guardar" | "enviar",
      );
      if (!registros.valido) return fallo(registros.error, 400);
      if ((duracion !== null && (!Number.isSafeInteger(duracion) ||
            typeof duracion !== "number" || duracion < 0 || duracion > 600)) ||
          (accion === "enviar" && duracion === null) ||
          typeof observaciones !== "string" || observaciones.length > 500 ||
          typeof molestias !== "boolean") {
        return fallo("Comprueba duración, molestias y comentarios del registro.", 400);
      }
    }

    const { data, error } = await admin.rpc("ecf_registrar_ejecucion_ge_v153", {
      p_sesion_id: sesionId,
      p_cliente_id: auth.user.id,
      p_accion: accion as Accion,
      p_registros: registros?.valido ? registros.registros : [],
      p_duracion_min: accion === "iniciar" ? null : duracion,
      p_molestias: accion === "iniciar" ? false : molestias,
      p_observaciones: accion === "iniciar" ? "" : observaciones,
    });
    if (error) {
      console.error("V15.3 registro GE:", error.code);
      return fallo(error.code === "22023"
        ? "La fecha, el horario o los datos del entrenamiento no son válidos."
        : "No se pudo registrar. Verifica que la sesión GE esté disponible y no haya sido enviada.", 409);
    }
    return NextResponse.json({ resultado: data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fallo("El registro de entrenamiento no está disponible.", 500);
  }
}

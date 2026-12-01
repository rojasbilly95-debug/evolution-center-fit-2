import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { clientePrivadoSupabase } from "@/lib/perfil/verificacion";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fallo(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

/** La identidad y el permiso se comprueban otra vez en el RPC SECURITY INVOKER. */
export async function POST(request: Request) {
  const origen = request.headers.get("origin");
  if (origen && origen !== new URL(request.url).origin) return fallo("Origen no autorizado.", 403);

  const cuerpo: unknown = await request.json().catch(() => null);
  if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) return fallo("Solicitud inválida.", 400);
  const { sesionId, motivo } = cuerpo as Record<string, unknown>;
  if (typeof sesionId !== "string" || !UUID.test(sesionId) ||
      typeof motivo !== "string" || motivo.trim().length < 5 || motivo.trim().length > 500) {
    return fallo("Indica la sesión y una justificación de 5 a 500 caracteres.", 400);
  }

  const supabase = await createClient();
  const { data: auth, error: errorAuth } = await supabase.auth.getUser();
  if (errorAuth || !auth.user) return fallo("Inicia sesión como entrenador.", 401);
  const entrenadorId = auth.user.id;
  const { data: rol, error: errorRol } = await supabase.from("usuario_roles")
    .select("rol").eq("usuario_id", entrenadorId).maybeSingle();
  if (errorRol) return fallo("No fue posible verificar tu rol.", 500);
  if (rol?.rol !== "entrenador") return fallo("Solo un entrenador puede confirmar ausencias.", 403);

  try {
    const admin = clientePrivadoSupabase();
    const { data: sesion, error: errorSesion } = await admin.from("ecf_sesiones_personalizadas_v15")
      .select("plan_asignado_id").eq("id", sesionId).maybeSingle();
    if (errorSesion) return fallo("No se pudo comprobar la sesión.", 500);
    if (!sesion) return fallo("Sesión no disponible.", 404);

    const { data: plan, error: errorPlan } = await admin.from("ecf_planes_personalizados_asignados")
      .select("cliente_id").eq("id", sesion.plan_asignado_id)
      .eq("entrenador_id", entrenadorId).eq("estado", "vigente").maybeSingle();
    if (errorPlan) return fallo("No se pudo comprobar el plan.", 500);
    if (!plan) return fallo("No tienes acceso a esta sesión.", 403);
    const { data: relacion, error: errorRelacion } = await supabase.from("asignaciones_entrenadores")
      .select("cliente_id").eq("entrenador_id", entrenadorId)
      .eq("cliente_id", plan.cliente_id).eq("activa", true).maybeSingle();
    if (errorRelacion) return fallo("No se pudo comprobar la relación activa.", 500);
    if (!relacion) return fallo("No tienes una asignación activa.", 403);

    const { data, error } = await admin.rpc("ecf_confirmar_ausencia_ge_v155", {
      p_sesion_id: sesionId,
      p_entrenador_id: entrenadorId,
      p_motivo: motivo.trim(),
    });
    if (error) {
      console.error("V15.5 confirmación de ausencia:", error.code);
      return fallo(error.code === "22023"
        ? "Comprueba la justificación."
        : "No es posible confirmar esta ausencia. Verifica la fecha, el estado y los permisos.",
      error.code === "22023" ? 400 : 409);
    }
    return NextResponse.json({ resultado: data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fallo("La confirmación no está disponible.", 500);
  }
}

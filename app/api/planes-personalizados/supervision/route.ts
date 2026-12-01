import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { clientePrivadoSupabase } from "@/lib/perfil/verificacion";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const acciones = ["validar", "incidencia", "cancelar", "reprogramar"] as const;
const tipos = ["tecnica", "molestias", "datos_inconsistentes", "otro"] as const;

function fallo(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  // Evita peticiones desde un origen distinto al portal autenticado.
  const origen = request.headers.get("origin");
  if (origen && origen !== new URL(request.url).origin) {
    return fallo("Origen no autorizado.", 403);
  }

  const cuerpo: unknown = await request.json().catch(() => null);
  if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
    return fallo("Solicitud inválida.", 400);
  }
  const datos = cuerpo as Record<string, unknown>;
  const { sesionId, accion, motivo = "", tipoIncidencia, fechaNueva, horaNueva } = datos;
  if (typeof sesionId !== "string" || !UUID.test(sesionId) ||
      typeof accion !== "string" || !acciones.includes(accion as typeof acciones[number]) ||
      typeof motivo !== "string" || motivo.length > 500) {
    return fallo("Sesión, acción o motivo inválido.", 400);
  }
  if ((accion === "incidencia" || accion === "cancelar" || accion === "reprogramar") &&
      motivo.trim().length < 5) {
    return fallo("Indica un motivo de al menos cinco caracteres.", 400);
  }
  if (accion === "incidencia" &&
      (typeof tipoIncidencia !== "string" ||
        !tipos.includes(tipoIncidencia as typeof tipos[number]))) {
    return fallo("Selecciona un tipo de incidencia.", 400);
  }
  if (accion === "reprogramar" &&
      (typeof fechaNueva !== "string" || !FECHA.test(fechaNueva) ||
        Number.isNaN(Date.parse(fechaNueva + "T00:00:00Z")) ||
        new Date(fechaNueva + "T00:00:00Z").toISOString().slice(0, 10) !== fechaNueva ||
        typeof horaNueva !== "string" || !HORA.test(horaNueva))) {
    return fallo("Indica una nueva fecha y hora válidas.", 400);
  }

  const supabase = await createClient();
  const { data: auth, error: errorAuth } = await supabase.auth.getUser();
  if (errorAuth || !auth.user) return fallo("Inicia sesión como entrenador.", 401);
  const entrenadorId = auth.user.id;
  const { data: rol, error: errorRol } = await supabase.from("usuario_roles")
    .select("rol").eq("usuario_id", entrenadorId).maybeSingle();
  if (errorRol) return fallo("No se pudo verificar la autorización.", 500);
  if (rol?.rol !== "entrenador") return fallo("Solo un entrenador puede supervisar.", 403);

  try {
    const admin = clientePrivadoSupabase();
    const { data: sesion, error: errorSesion } = await admin
      .from("ecf_sesiones_personalizadas_v15")
      .select("plan_asignado_id").eq("id", sesionId).maybeSingle();
    if (errorSesion) return fallo("No se pudo comprobar la sesión.", 500);
    if (!sesion) return fallo("Sesión no disponible.", 404);
    const { data: plan, error: errorPlan } = await admin
      .from("ecf_planes_personalizados_asignados")
      .select("cliente_id")
      .eq("id", sesion.plan_asignado_id)
      .eq("entrenador_id", entrenadorId)
      .eq("estado", "vigente").maybeSingle();
    if (errorPlan) return fallo("No se pudo comprobar el plan.", 500);
    if (!plan) return fallo("Sesión no disponible para este entrenador.", 403);
    const { data: relacion, error: errorRelacion } = await supabase
      .from("asignaciones_entrenadores").select("cliente_id")
      .eq("entrenador_id", entrenadorId).eq("cliente_id", plan.cliente_id)
      .eq("activa", true).maybeSingle();
    if (errorRelacion) return fallo("No se pudo comprobar la relación activa.", 500);
    if (!relacion) return fallo("No tienes asignación activa con este cliente.", 403);

    const { data, error } = await admin.rpc("ecf_supervisar_sesion_ge_v154", {
      p_sesion_id: sesionId,
      p_entrenador_id: entrenadorId,
      p_accion: accion,
      p_motivo: motivo.trim(),
      p_tipo_incidencia: accion === "incidencia" ? tipoIncidencia : null,
      p_fecha_nueva: accion === "reprogramar" ? fechaNueva : null,
      p_hora_nueva: accion === "reprogramar" ? horaNueva : null,
    });
    if (error) {
      console.error("V15.4 supervisión GE:", error.code);
      return fallo(error.code === "22023"
        ? "Comprueba la fecha, el horario y el motivo."
        : "No se pudo completar la acción. Comprueba el estado de la sesión y tus permisos.",
      error.code === "22023" ? 400 : 409);
    }
    return NextResponse.json({ resultado: data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fallo("La supervisión no está disponible.", 500);
  }
}

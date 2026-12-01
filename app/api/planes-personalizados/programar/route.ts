import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { clientePrivadoSupabase } from "@/lib/perfil/verificacion";

type Datos = Record<string, unknown>;

function objeto(valor: unknown): valor is Datos {
  return Boolean(valor) && typeof valor === "object" && !Array.isArray(valor);
}

function fallo(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

function fechaHoyLima(): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const campo = (tipo: string) => partes.find((parte) => parte.type === tipo)?.value ?? "";
  return `${campo("year")}-${campo("month")}-${campo("day")}`;
}

export async function POST(request: Request) {
  const cuerpo: unknown = await request.json().catch(() => null);
  if (!objeto(cuerpo)) return fallo("Solicitud inválida.", 400);

  const { planId, lunesInicio, semanas, horarios } = cuerpo;
  if (typeof planId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(planId)) {
    return fallo("Plan inválido.", 400);
  }
  if (typeof lunesInicio !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(lunesInicio)) {
    return fallo("Indica una fecha válida para el lunes de inicio.", 400);
  }
  const fecha = new Date(`${lunesInicio}T00:00:00Z`);
  if (Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== lunesInicio || fecha.getUTCDay() !== 1) {
    return fallo("La fecha de inicio debe ser un lunes válido.", 400);
  }
  const hoy = fechaHoyLima();
  const hasta = new Date(`${hoy}T00:00:00Z`);
  hasta.setUTCDate(hasta.getUTCDate() + 90);
  if (lunesInicio < hoy || fecha.getTime() > hasta.getTime()) {
    return fallo("Programa desde un lunes próximo, dentro de los próximos 90 días.", 400);
  }
  if (!Number.isInteger(semanas) || (semanas as number) < 1 || (semanas as number) > 8) {
    return fallo("Selecciona entre 1 y 8 semanas.", 400);
  }
  if (!objeto(horarios) || Object.values(horarios).some((hora) =>
    typeof hora !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hora)
  )) {
    return fallo("Comprueba las horas de cada día (HH:mm).", 400);
  }

  const supabase = await createClient();
  const { data: auth, error: errorAuth } = await supabase.auth.getUser();
  if (errorAuth || !auth.user) return fallo("Inicia sesión como entrenador.", 401);
  const entrenadorId = auth.user.id;

  const { data: rol, error: errorRol } = await supabase.from("usuario_roles")
    .select("rol").eq("usuario_id", entrenadorId).maybeSingle();
  if (errorRol) return fallo("No se pudo verificar tu rol.", 500);
  if (rol?.rol !== "entrenador") return fallo("Solo un entrenador puede programar sesiones.", 403);

  try {
    const admin = clientePrivadoSupabase();
    const { data: plan, error: errorPlan } = await admin
      .from("ecf_planes_personalizados_asignados")
      .select("cliente_id,entrenador_id,estado,frecuencia_semanal,sesiones")
      .eq("id", planId).eq("entrenador_id", entrenadorId).eq("estado", "vigente")
      .maybeSingle();
    if (errorPlan) return fallo("No se pudo verificar el plan.", 500);
    if (!plan || !Array.isArray(plan.sesiones)) return fallo("Plan vigente no encontrado.", 404);

    const { data: relacion, error: errorRelacion } = await supabase
      .from("asignaciones_entrenadores").select("cliente_id")
      .eq("cliente_id", plan.cliente_id).eq("entrenador_id", entrenadorId)
      .eq("activa", true).maybeSingle();
    if (errorRelacion) return fallo("No se pudo verificar tu relación con el cliente.", 500);
    if (!relacion) return fallo("Ya no estás asignado a este cliente.", 403);

    const dias = (plan.sesiones as { dia?: unknown }[]).map((sesion) => String(sesion.dia));
    if (dias.length !== plan.frecuencia_semanal || new Set(dias).size !== dias.length ||
      Object.keys(horarios).length !== dias.length ||
      dias.some((dia) => !/^[1-7]$/.test(dia) || !(dia in horarios))) {
      return fallo("Debes definir las horas de todos los días de la versión aprobada.", 400);
    }

    const { data, error } = await admin.rpc("ecf_programar_sesiones_personalizadas_v15", {
      p_plan_id: planId,
      p_entrenador_id: entrenadorId,
      p_lunes_inicio: lunesInicio,
      p_semanas: semanas,
      p_horarios: horarios,
    });
    if (error) {
      console.error("No se pudo programar GE V15.2:", error.code);
      return fallo("No se pudo programar. Revisa que sea GE ficticio y que las fechas no entren en conflicto con sesiones existentes.", 409);
    }
    return NextResponse.json({ resultado: data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fallo("El servicio de programación no está disponible.", 500);
  }
}

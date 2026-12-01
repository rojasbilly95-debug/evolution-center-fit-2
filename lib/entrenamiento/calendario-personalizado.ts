import "server-only";

import { clientePrivadoSupabase } from "@/lib/perfil/verificacion";

export type SesionPersonalizadaProgramada = {
  id: string;
  fecha_programada: string;
  hora_programada: string;
  dia_semana: number;
  estado: "programada" | "en_curso" | "realizada" | "ausente" | "cancelada";
};

/** El llamador DEBE autenticar al dueño del plan o al entrenador asignado. */
export async function consultarCalendarioPersonalizado(planAsignadoId: string): Promise<{
  sesiones: SesionPersonalizadaProgramada[];
  error: boolean;
}> {
  try {
    const { data, error } = await clientePrivadoSupabase()
      .from("ecf_sesiones_personalizadas_v15")
      .select("id,fecha_programada,hora_programada,dia_semana,estado")
      .eq("plan_asignado_id", planAsignadoId)
      .order("fecha_programada", { ascending: true })
      .order("hora_programada", { ascending: true });

    if (error) return { sesiones: [], error: true };
    return { sesiones: (data ?? []) as SesionPersonalizadaProgramada[], error: false };
  } catch {
    return { sesiones: [], error: true };
  }
}

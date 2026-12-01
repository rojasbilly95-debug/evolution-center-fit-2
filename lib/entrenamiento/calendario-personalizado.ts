import "server-only";

import { clientePrivadoSupabase } from "@/lib/perfil/verificacion";

export type SesionPersonalizadaProgramada = {
  id: string;
  fecha_programada: string;
  hora_programada: string;
  dia_semana: number;
  estado: "programada" | "en_curso" | "pendiente_revision" | "realizada" | "ausente" | "cancelada";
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
    const sesiones = (data ?? []) as SesionPersonalizadaProgramada[];
    if (!sesiones.length) return { sesiones, error: false };
    // El envío no acredita la ejecución: el estado visible se deriva del
    // registro privado, sin tocar las estadísticas del estudio oficial.
    const { data: ejecuciones, error: errorEjecuciones } = await clientePrivadoSupabase()
      .from("ecf_ejecuciones_personalizadas_v153")
      .select("sesion_id,estado_registro")
      .in("sesion_id", sesiones.map((sesion) => sesion.id));
    if (errorEjecuciones) return { sesiones, error: true };
    const estados = new Map(
      (ejecuciones ?? []).map((fila) => [fila.sesion_id, fila.estado_registro])
    );
    return {
      sesiones: sesiones.map((sesion) =>
        sesion.estado === "en_curso" && estados.get(sesion.id) === "enviada"
          ? { ...sesion, estado: "pendiente_revision" }
          : sesion
      ),
      error: false,
    };
  } catch {
    return { sesiones: [], error: true };
  }
}

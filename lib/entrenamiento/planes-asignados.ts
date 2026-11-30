import "server-only";

import { clientePrivadoSupabase } from "@/lib/perfil/verificacion";
import { modoGuardadoBorradores } from "./guardado-borradores";
import type { SesionBorrador } from "./borrador-plan";

export type PlanPersonalizadoVigente = {
  id: string;
  version_aprobada: number;
  objetivo: string;
  frecuencia_semanal: number;
  minutos_por_sesion: number;
  asignado_en: string;
  sesiones: SesionBorrador[];
};

/** Solo llamar después de autenticar al propio cliente o al entrenador asignado. */
export async function consultarPlanPersonalizadoVigente(clienteId: string): Promise<{
  plan: PlanPersonalizadoVigente | null;
  error: boolean;
}> {
  if (modoGuardadoBorradores() !== "actual") return { plan: null, error: false };
  try {
    const { data, error } = await clientePrivadoSupabase()
      .from("ecf_planes_personalizados_asignados")
      .select("id,version_aprobada,objetivo,frecuencia_semanal,minutos_por_sesion,asignado_en,sesiones")
      .eq("cliente_id", clienteId).eq("estado", "vigente").limit(1).maybeSingle();
    if (error || (data && !Array.isArray(data.sesiones))) return { plan: null, error: true };
    return { plan: data as PlanPersonalizadoVigente | null, error: false };
  } catch {
    return { plan: null, error: true };
  }
}

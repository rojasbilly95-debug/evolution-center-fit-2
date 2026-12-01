import "server-only";

import { clientePrivadoSupabase } from "@/lib/perfil/verificacion";
import type { PlanPersonalizadoVigente } from "./planes-asignados";
import type { SesionPersonalizadaProgramada } from "./calendario-personalizado";
import type { RegistroEjercicioGE } from "./registro-ejecucion";
import { calcularIndicadoresGEV155, type IndicadoresGEV155 } from "./indicadores-ge-v155";

type Resultado = { indicadores: IndicadoresGEV155 | null; error: boolean; excluido: boolean };

function hoyEnLima(): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const dato = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  return `${dato("year")}-${dato("month")}-${dato("day")}`;
}

/**
 * Usar SOLO después de comprobar sesión del usuario, rol y relación activa.
 * No consulta tablas de asistencia/cumplimiento del estudio oficial.
 * Si no se puede confirmar la evidencia, no se generan porcentajes ficticios.
 */
export async function consultarIndicadoresGEV155(
  clienteId: string,
  plan: PlanPersonalizadoVigente,
  sesiones: SesionPersonalizadaProgramada[],
): Promise<Resultado> {
  try {
    const admin = clientePrivadoSupabase();
    const [{ data: prueba, error: errorPrueba }, { data: estudio, error: errorEstudio }] = await Promise.all([
      admin.from("participantes_prueba_funcional").select("cliente_id")
        .eq("cliente_id", clienteId).eq("grupo_prueba", "GE").limit(1).maybeSingle(),
      admin.from("participantes_estudio").select("cliente_id")
        .eq("cliente_id", clienteId).limit(1).maybeSingle(),
    ]);
    if (errorPrueba || errorEstudio) return { indicadores: null, error: true, excluido: false };
    if (!prueba || estudio) return { indicadores: null, error: false, excluido: true };

    if (sesiones.length === 0) {
      return { indicadores: calcularIndicadoresGEV155([], plan.sesiones, hoyEnLima()), error: false, excluido: false };
    }
    const ids = sesiones.map((sesion) => sesion.id);
    const [resultadoEjecuciones, resultadoValidaciones, resultadoAusencias] = await Promise.all([
      admin.from("ecf_ejecuciones_personalizadas_v153")
        .select("id,sesion_id,cliente_id,estado_registro,registros").in("sesion_id", ids),
      admin.from("ecf_validaciones_ejecucion_ge_v154")
        .select("sesion_id,ejecucion_id").in("sesion_id", ids),
      admin.from("ecf_ausencias_confirmadas_ge_v155")
        .select("sesion_id").in("sesion_id", ids),
    ]);
    if (resultadoEjecuciones.error || resultadoValidaciones.error || resultadoAusencias.error) {
      return { indicadores: null, error: true, excluido: false };
    }

    type Ejecucion = {
      id: string; sesion_id: string; cliente_id: string;
      estado_registro: string; registros: RegistroEjercicioGE[];
    };
    const ejecuciones = new Map(
      ((resultadoEjecuciones.data ?? []) as Ejecucion[]).map((ejecucion) => [ejecucion.sesion_id, ejecucion]),
    );
    const validaciones = new Map(
      (resultadoValidaciones.data ?? []).map((validacion) => [validacion.sesion_id, validacion.ejecucion_id]),
    );
    const ausencias = new Set((resultadoAusencias.data ?? []).map((ausencia) => ausencia.sesion_id));
    const evidencias = sesiones.map((sesion) => {
      const ejecucion = ejecuciones.get(sesion.id);
      const verificada = sesion.estado === "realizada" && Boolean(ejecucion) &&
        ejecucion?.cliente_id === clienteId && ejecucion?.estado_registro === "enviada" &&
        validaciones.get(sesion.id) === ejecucion?.id;
      return {
        ...sesion,
        verificada,
        ausenciaConfirmada: sesion.estado === "ausente" && ausencias.has(sesion.id),
        revisionPendiente: !verificada && ejecucion?.estado_registro === "enviada",
        registros: verificada ? ejecucion?.registros ?? null : null,
      };
    });
    return {
      indicadores: calcularIndicadoresGEV155(evidencias, plan.sesiones, hoyEnLima()),
      error: false,
      excluido: false,
    };
  } catch {
    return { indicadores: null, error: true, excluido: false };
  }
}

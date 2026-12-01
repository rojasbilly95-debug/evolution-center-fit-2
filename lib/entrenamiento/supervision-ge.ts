import "server-only";

import { clientePrivadoSupabase } from "@/lib/perfil/verificacion";
import type { RegistroEjercicioGE } from "@/lib/entrenamiento/registro-ejecucion";
import type { SesionPersonalizadaProgramada } from "@/lib/entrenamiento/calendario-personalizado";

export type RevisionEjecucionGE = {
  id: string;
  sesion_id: string;
  estado_registro: "en_curso" | "enviada";
  duracion_declarada_min: number | null;
  molestias_reportadas: boolean;
  observaciones_cliente: string;
  enviado_en: string | null;
  registros: RegistroEjercicioGE[];
};

export type ValidacionGE = {
  ejecucion_id: string;
  entrenador_id: string;
  observacion: string;
  validada_en: string;
};

export type IncidenciaGE = {
  id: number;
  ejecucion_id: string;
  tipo: string;
  descripcion: string;
  registrada_en: string;
};

export type AuditoriaGE = {
  id: number;
  sesion_id: string;
  accion: "validacion" | "incidencia" | "cancelacion" | "reprogramacion";
  fecha_anterior: string;
  hora_anterior: string;
  estado_anterior: string;
  fecha_nueva: string;
  hora_nueva: string;
  estado_nuevo: string;
  motivo: string | null;
  registrado_en: string;
};

export type SesionSupervisionGE = SesionPersonalizadaProgramada & {
  ejecucion: RevisionEjecucionGE | null;
  validacion: ValidacionGE | null;
  incidencias: IncidenciaGE[];
  auditoria: AuditoriaGE[];
};

/** Llamar únicamente después de comprobar rol entrenador, plan y relación activa. */
export async function consultarSupervisionGE(sesiones: SesionPersonalizadaProgramada[]): Promise<{
  sesiones: SesionSupervisionGE[];
  error: boolean;
}> {
  if (!sesiones.length) return { sesiones: [], error: false };
  const admin = clientePrivadoSupabase();
  const ids = sesiones.map(({ id }) => id);
  const { data: ejecuciones, error: errorEjecuciones } = await admin
    .from("ecf_ejecuciones_personalizadas_v153")
    .select("id,sesion_id,estado_registro,duracion_declarada_min,molestias_reportadas,observaciones_cliente,enviado_en,registros")
    .in("sesion_id", ids);
  if (errorEjecuciones) return { sesiones: [], error: true };

  const ejecucionesTipadas = (ejecuciones ?? []) as RevisionEjecucionGE[];
  const ejecucionesIds = ejecucionesTipadas.map(({ id }) => id);
  const [{ data: validaciones, error: errorValidaciones },
    { data: incidencias, error: errorIncidencias },
    { data: auditoria, error: errorAuditoria }] = await Promise.all([
    ejecucionesIds.length
      ? admin.from("ecf_validaciones_ejecucion_ge_v154")
        .select("ejecucion_id,entrenador_id,observacion,validada_en").in("ejecucion_id", ejecucionesIds)
      : Promise.resolve({ data: [], error: null }),
    ejecucionesIds.length
      ? admin.from("ecf_incidencias_supervision_ge_v154")
        .select("id,ejecucion_id,tipo,descripcion,registrada_en")
        .in("ejecucion_id", ejecucionesIds).order("registrada_en", { ascending: false }).limit(100)
      : Promise.resolve({ data: [], error: null }),
    admin.from("ecf_auditoria_supervision_ge_v154")
      .select("id,sesion_id,accion,fecha_anterior,hora_anterior,estado_anterior,fecha_nueva,hora_nueva,estado_nuevo,motivo,registrado_en")
      .in("sesion_id", ids).order("registrado_en", { ascending: false }).limit(100),
  ]);
  if (errorValidaciones || errorIncidencias || errorAuditoria) {
    return { sesiones: [], error: true };
  }

  const ejecucionPorSesion = new Map(ejecucionesTipadas.map((fila) => [fila.sesion_id, fila]));
  const validacionPorEjecucion = new Map(
    ((validaciones ?? []) as ValidacionGE[]).map((fila) => [fila.ejecucion_id, fila])
  );
  const incidenciasTipadas = (incidencias ?? []) as IncidenciaGE[];
  const auditoriaTipada = (auditoria ?? []) as AuditoriaGE[];
  return {
    sesiones: sesiones.map((sesion) => {
      const ejecucion = ejecucionPorSesion.get(sesion.id) ?? null;
      return {
        ...sesion,
        ejecucion,
        validacion: ejecucion ? validacionPorEjecucion.get(ejecucion.id) ?? null : null,
        incidencias: ejecucion
          ? incidenciasTipadas.filter((incidencia) => incidencia.ejecucion_id === ejecucion.id) : [],
        auditoria: auditoriaTipada.filter((evento) => evento.sesion_id === sesion.id),
      };
    }),
    error: false,
  };
}

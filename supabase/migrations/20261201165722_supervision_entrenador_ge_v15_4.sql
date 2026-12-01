-- V15.4: supervisión del entrenador exclusivamente para GE de prueba funcional.
-- Aplicar DESPUÉS de V15.3 y ANTES del despliegue de la interfaz.
-- No toca participantes oficiales ni genera métricas de adherencia.
BEGIN;

CREATE TABLE public.ecf_validaciones_ejecucion_ge_v154 (
  ejecucion_id UUID PRIMARY KEY REFERENCES public.ecf_ejecuciones_personalizadas_v153(id) ON DELETE RESTRICT,
  sesion_id UUID NOT NULL UNIQUE REFERENCES public.ecf_sesiones_personalizadas_v15(id) ON DELETE RESTRICT,
  entrenador_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  observacion TEXT NOT NULL DEFAULT '' CHECK (char_length(observacion) <= 500),
  validada_en TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE public.ecf_incidencias_supervision_ge_v154 (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ejecucion_id UUID NOT NULL REFERENCES public.ecf_ejecuciones_personalizadas_v153(id) ON DELETE RESTRICT,
  entrenador_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  tipo TEXT NOT NULL CHECK (tipo IN ('tecnica', 'molestias', 'datos_inconsistentes', 'otro')),
  descripcion TEXT NOT NULL CHECK (char_length(btrim(descripcion)) BETWEEN 5 AND 500),
  registrada_en TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ecf_incidencias_supervision_v154_ejecucion_idx
  ON public.ecf_incidencias_supervision_ge_v154(ejecucion_id, registrada_en DESC);

-- Auditoría append-only: conserva el antes y el después de cada modificación.
CREATE TABLE public.ecf_auditoria_supervision_ge_v154 (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sesion_id UUID NOT NULL REFERENCES public.ecf_sesiones_personalizadas_v15(id) ON DELETE RESTRICT,
  actor_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  accion TEXT NOT NULL CHECK (accion IN ('validacion', 'incidencia', 'cancelacion', 'reprogramacion')),
  fecha_anterior DATE NOT NULL,
  hora_anterior TIME(0) NOT NULL,
  estado_anterior TEXT NOT NULL,
  fecha_nueva DATE NOT NULL,
  hora_nueva TIME(0) NOT NULL,
  estado_nuevo TEXT NOT NULL,
  motivo TEXT CHECK (motivo IS NULL OR char_length(motivo) <= 500),
  registrado_en TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ecf_auditoria_supervision_v154_sesion_idx
  ON public.ecf_auditoria_supervision_ge_v154(sesion_id, registrado_en DESC);

ALTER TABLE public.ecf_validaciones_ejecucion_ge_v154 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ecf_incidencias_supervision_ge_v154 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ecf_auditoria_supervision_ge_v154 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ecf_validaciones_ejecucion_ge_v154 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.ecf_incidencias_supervision_ge_v154 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.ecf_auditoria_supervision_ge_v154 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.ecf_incidencias_supervision_ge_v154_id_seq FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.ecf_auditoria_supervision_ge_v154_id_seq FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.ecf_validaciones_ejecucion_ge_v154 TO service_role;
GRANT SELECT, INSERT ON public.ecf_incidencias_supervision_ge_v154 TO service_role;
GRANT SELECT, INSERT ON public.ecf_auditoria_supervision_ge_v154 TO service_role;
GRANT USAGE ON SEQUENCE public.ecf_incidencias_supervision_ge_v154_id_seq TO service_role;
GRANT USAGE ON SEQUENCE public.ecf_auditoria_supervision_ge_v154_id_seq TO service_role;
GRANT UPDATE (fecha_programada, hora_programada, estado)
  ON public.ecf_sesiones_personalizadas_v15 TO service_role;

-- La API autentica al entrenador; la función vuelve a comprobar rol, relación,
-- plan vigente y aislamiento de GE. El bloqueo de la sesión serializa acciones.
CREATE FUNCTION public.ecf_supervisar_sesion_ge_v154(
  p_sesion_id UUID,
  p_entrenador_id UUID,
  p_accion TEXT,
  p_motivo TEXT DEFAULT NULL,
  p_tipo_incidencia TEXT DEFAULT NULL,
  p_fecha_nueva DATE DEFAULT NULL,
  p_hora_nueva TIME(0) DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_sesion public.ecf_sesiones_personalizadas_v15%ROWTYPE;
  v_plan public.ecf_planes_personalizados_asignados%ROWTYPE;
  v_ejecucion public.ecf_ejecuciones_personalizadas_v153%ROWTYPE;
  v_hoy DATE := (now() AT TIME ZONE 'America/Lima')::date;
  v_ahora TIMESTAMP := now() AT TIME ZONE 'America/Lima';
  v_motivo TEXT := btrim(COALESCE(p_motivo, ''));
  v_fecha_anterior DATE;
  v_hora_anterior TIME(0);
  v_estado_anterior TEXT;
  v_estado_nuevo TEXT;
BEGIN
  IF p_accion IS NULL OR p_accion NOT IN ('validar', 'incidencia', 'cancelar', 'reprogramar')
     OR char_length(v_motivo) > 500 THEN
    RAISE EXCEPTION 'Acción o motivo inválido' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_sesion FROM public.ecf_sesiones_personalizadas_v15
  WHERE id = p_sesion_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sesión no disponible' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO v_plan FROM public.ecf_planes_personalizados_asignados
  WHERE id = v_sesion.plan_asignado_id;
  IF NOT FOUND OR v_plan.estado <> 'vigente'
     OR v_plan.entrenador_id IS DISTINCT FROM p_entrenador_id
     OR EXISTS (SELECT 1 FROM public.participantes_estudio
                WHERE cliente_id = v_plan.cliente_id)
     OR NOT EXISTS (SELECT 1 FROM public.participantes_prueba_funcional
                    WHERE cliente_id = v_plan.cliente_id AND grupo_prueba = 'GE'
                      AND fecha_inicio_prueba::date <= v_hoy)
     OR NOT EXISTS (SELECT 1 FROM public.asignaciones_entrenadores
                    WHERE cliente_id = v_plan.cliente_id
                      AND entrenador_id = p_entrenador_id AND activa = TRUE)
     OR NOT EXISTS (SELECT 1 FROM public.usuario_roles
                    WHERE usuario_id = p_entrenador_id AND rol = 'entrenador') THEN
    RAISE EXCEPTION 'Entrenador o cliente GE no autorizado' USING ERRCODE = 'P0001';
  END IF;

  v_fecha_anterior := v_sesion.fecha_programada;
  v_hora_anterior := v_sesion.hora_programada;
  v_estado_anterior := v_sesion.estado;

  IF p_accion IN ('validar', 'incidencia') THEN
    SELECT * INTO v_ejecucion FROM public.ecf_ejecuciones_personalizadas_v153
    WHERE sesion_id = p_sesion_id FOR UPDATE;
    IF NOT FOUND OR v_ejecucion.estado_registro <> 'enviada'
       OR v_sesion.estado NOT IN ('en_curso', 'realizada') THEN
      RAISE EXCEPTION 'El cliente aún no ha enviado una ejecución válida'
        USING ERRCODE = 'P0001';
    END IF;
    IF p_accion = 'incidencia' THEN
      IF v_sesion.estado <> 'en_curso' OR char_length(v_motivo) < 5
         OR p_tipo_incidencia NOT IN ('tecnica','molestias','datos_inconsistentes','otro')
         OR p_tipo_incidencia IS NULL THEN
        RAISE EXCEPTION 'Tipo o descripción de incidencia inválidos'
          USING ERRCODE = '22023';
      END IF;
      INSERT INTO public.ecf_incidencias_supervision_ge_v154
        (ejecucion_id, entrenador_id, tipo, descripcion)
      VALUES (v_ejecucion.id, p_entrenador_id, p_tipo_incidencia, v_motivo);
      v_estado_nuevo := v_sesion.estado;
    ELSE
      IF v_sesion.estado = 'realizada' AND EXISTS (
        SELECT 1 FROM public.ecf_validaciones_ejecucion_ge_v154
        WHERE ejecucion_id = v_ejecucion.id AND entrenador_id = p_entrenador_id
      ) THEN
        RETURN jsonb_build_object('estado', 'realizada', 'sin_cambios', true);
      END IF;
      IF v_sesion.estado <> 'en_curso'
         OR EXISTS (SELECT 1 FROM public.ecf_validaciones_ejecucion_ge_v154
                    WHERE ejecucion_id = v_ejecucion.id)
         OR (v_ejecucion.molestias_reportadas AND NOT EXISTS (
           SELECT 1 FROM public.ecf_incidencias_supervision_ge_v154
           WHERE ejecucion_id = v_ejecucion.id AND tipo = 'molestias'
         )) THEN
        RAISE EXCEPTION 'Registro ya validado o molestia sin incidencia documentada'
          USING ERRCODE = 'P0001';
      END IF;
      INSERT INTO public.ecf_validaciones_ejecucion_ge_v154
        (ejecucion_id, sesion_id, entrenador_id, observacion)
      VALUES (v_ejecucion.id, p_sesion_id, p_entrenador_id, v_motivo);
      UPDATE public.ecf_sesiones_personalizadas_v15 SET estado = 'realizada'
      WHERE id = p_sesion_id;
      v_estado_nuevo := 'realizada';
    END IF;
  ELSE
    IF v_sesion.estado <> 'programada'
       OR (v_sesion.fecha_programada + v_sesion.hora_programada) <= v_ahora
       OR EXISTS (SELECT 1 FROM public.ecf_ejecuciones_personalizadas_v153
                  WHERE sesion_id = p_sesion_id)
       OR char_length(v_motivo) < 5 THEN
      RAISE EXCEPTION 'Solo pueden modificarse sesiones futuras sin ejecución'
        USING ERRCODE = 'P0001';
    END IF;
    IF p_accion = 'cancelar' THEN
      UPDATE public.ecf_sesiones_personalizadas_v15 SET estado = 'cancelada'
      WHERE id = p_sesion_id;
      v_estado_nuevo := 'cancelada';
    ELSE
      IF p_fecha_nueva IS NULL OR p_hora_nueva IS NULL
         OR p_fecha_nueva > v_hoy + 90
         OR (p_fecha_nueva + p_hora_nueva) <= v_ahora
         OR EXTRACT(ISODOW FROM p_fecha_nueva)::integer <> v_sesion.dia_semana
         OR (p_fecha_nueva = v_sesion.fecha_programada
             AND p_hora_nueva = v_sesion.hora_programada)
         OR EXISTS (SELECT 1 FROM public.ecf_sesiones_personalizadas_v15
                    WHERE plan_asignado_id = v_sesion.plan_asignado_id
                      AND fecha_programada = p_fecha_nueva AND id <> p_sesion_id) THEN
        RAISE EXCEPTION 'Nueva fecha/hora inválida o en conflicto'
          USING ERRCODE = '22023';
      END IF;
      UPDATE public.ecf_sesiones_personalizadas_v15
      SET fecha_programada = p_fecha_nueva, hora_programada = p_hora_nueva
      WHERE id = p_sesion_id;
      v_estado_nuevo := 'programada';
    END IF;
  END IF;

  INSERT INTO public.ecf_auditoria_supervision_ge_v154
    (sesion_id, actor_id, accion, fecha_anterior, hora_anterior,
     estado_anterior, fecha_nueva, hora_nueva, estado_nuevo, motivo)
  VALUES (
    p_sesion_id, p_entrenador_id,
    CASE p_accion WHEN 'validar' THEN 'validacion'
                  WHEN 'cancelar' THEN 'cancelacion'
                  WHEN 'reprogramar' THEN 'reprogramacion'
                  ELSE 'incidencia' END,
    v_fecha_anterior, v_hora_anterior, v_estado_anterior,
    CASE WHEN p_accion = 'reprogramar' THEN p_fecha_nueva ELSE v_fecha_anterior END,
    CASE WHEN p_accion = 'reprogramar' THEN p_hora_nueva ELSE v_hora_anterior END,
    v_estado_nuevo, NULLIF(v_motivo, '')
  );
  RETURN jsonb_build_object('estado', v_estado_nuevo, 'sin_cambios', false);
END;
$$;

REVOKE ALL ON FUNCTION public.ecf_supervisar_sesion_ge_v154(
  UUID, UUID, TEXT, TEXT, TEXT, DATE, TIME
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ecf_supervisar_sesion_ge_v154(
  UUID, UUID, TEXT, TEXT, TEXT, DATE, TIME
) TO service_role;

COMMIT;

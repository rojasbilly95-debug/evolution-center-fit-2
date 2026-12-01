-- V15.5: resultado de ausencia confirmado por el entrenador, GE funcional.
-- La asistencia NO interpreta automáticamente sesiones vencidas como ausencias.
-- Aplicar después de V15.4. No toca datos ni tablas del estudio oficial GE/GC.
BEGIN;

CREATE TABLE public.ecf_ausencias_confirmadas_ge_v155 (
  sesion_id UUID PRIMARY KEY
    REFERENCES public.ecf_sesiones_personalizadas_v15(id) ON DELETE RESTRICT,
  entrenador_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  motivo TEXT NOT NULL CHECK (char_length(btrim(motivo)) BETWEEN 5 AND 500),
  confirmada_en TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE public.ecf_ausencias_confirmadas_ge_v155 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ecf_ausencias_confirmadas_ge_v155 FROM PUBLIC, anon, authenticated;
-- Evidencia append-only: ni siquiera service_role puede editar o borrar la confirmación.
GRANT SELECT, INSERT ON public.ecf_ausencias_confirmadas_ge_v155 TO service_role;
GRANT UPDATE (estado) ON public.ecf_sesiones_personalizadas_v15 TO service_role;

CREATE FUNCTION public.ecf_confirmar_ausencia_ge_v155(
  p_sesion_id UUID,
  p_entrenador_id UUID,
  p_motivo TEXT
) RETURNS JSONB
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_sesion public.ecf_sesiones_personalizadas_v15%ROWTYPE;
  v_plan public.ecf_planes_personalizados_asignados%ROWTYPE;
  v_motivo TEXT := btrim(COALESCE(p_motivo, ''));
  v_ahora_lima TIMESTAMP := now() AT TIME ZONE 'America/Lima';
  v_hoy_lima DATE := (now() AT TIME ZONE 'America/Lima')::date;
  v_limite TIMESTAMP;
BEGIN
  IF char_length(v_motivo) NOT BETWEEN 5 AND 500 THEN
    RAISE EXCEPTION 'La ausencia requiere justificación de 5 a 500 caracteres'
      USING ERRCODE = '22023';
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
                      AND fecha_inicio_prueba::date <= v_hoy_lima)
     OR NOT EXISTS (SELECT 1 FROM public.asignaciones_entrenadores
                    WHERE cliente_id = v_plan.cliente_id
                      AND entrenador_id = p_entrenador_id AND activa = TRUE)
     OR NOT EXISTS (SELECT 1 FROM public.usuario_roles
                    WHERE usuario_id = p_entrenador_id AND rol = 'entrenador') THEN
    RAISE EXCEPTION 'Acceso al GE funcional no autorizado' USING ERRCODE = 'P0001';
  END IF;

  -- Reintento del mismo resultado, sin insertar eventos duplicados.
  IF v_sesion.estado = 'ausente' AND EXISTS (
    SELECT 1 FROM public.ecf_ausencias_confirmadas_ge_v155
    WHERE sesion_id = p_sesion_id
  ) THEN
    RETURN jsonb_build_object('estado', 'ausente', 'sin_cambios', true);
  END IF;

  -- Evita declarar ausencia con una ejecución iniciada o en una sesión futura.
  v_limite := v_sesion.fecha_programada + v_sesion.hora_programada
    + (v_plan.minutos_por_sesion + 30) * INTERVAL '1 minute';
  IF v_sesion.estado <> 'programada'
     OR v_ahora_lima < v_limite
     OR EXISTS (SELECT 1 FROM public.ecf_ejecuciones_personalizadas_v153
                WHERE sesion_id = p_sesion_id) THEN
    RAISE EXCEPTION 'No es posible confirmar esta ausencia: sesión no vencida o ya ejecutada'
      USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.ecf_ausencias_confirmadas_ge_v155
    (sesion_id, entrenador_id, motivo)
  VALUES (p_sesion_id, p_entrenador_id, v_motivo);
  UPDATE public.ecf_sesiones_personalizadas_v15
  SET estado = 'ausente' WHERE id = p_sesion_id;

  RETURN jsonb_build_object('estado', 'ausente', 'sin_cambios', false);
END;
$$;

REVOKE ALL ON FUNCTION public.ecf_confirmar_ausencia_ge_v155(
  UUID, UUID, TEXT
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ecf_confirmar_ausencia_ge_v155(
  UUID, UUID, TEXT
) TO service_role;

COMMIT;

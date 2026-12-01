-- V15.2: fechas reales para planes personalizados del GE ficticio.
-- No modifica asignaciones_rutinas, sesiones_entrenamiento ni las métricas del estudio.
-- Aplicar después de V14 y antes de publicar las páginas V15.2.
BEGIN;

CREATE TABLE public.ecf_sesiones_personalizadas_v15 (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_asignado_id UUID NOT NULL
    REFERENCES public.ecf_planes_personalizados_asignados(id) ON DELETE RESTRICT,
  fecha_programada DATE NOT NULL,
  dia_semana SMALLINT NOT NULL CHECK (dia_semana BETWEEN 1 AND 7),
  hora_programada TIME(0) WITHOUT TIME ZONE NOT NULL,
  estado TEXT NOT NULL DEFAULT 'programada'
    CHECK (estado IN ('programada', 'en_curso', 'realizada', 'ausente', 'cancelada')),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ecf_sesiones_personalizadas_plan_fecha_unique
    UNIQUE (plan_asignado_id, fecha_programada),
  CONSTRAINT ecf_sesiones_personalizadas_dia_valido CHECK (
    dia_semana = EXTRACT(ISODOW FROM fecha_programada)::integer
  )
);

ALTER TABLE public.ecf_sesiones_personalizadas_v15 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ecf_sesiones_personalizadas_v15 FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.ecf_sesiones_personalizadas_v15 TO service_role;

-- SECURITY INVOKER: solo ejecutable con clave privada de servidor.
-- Valida nuevamente GE, entrenador, plan y días aunque la API ya lo haya hecho.
-- La operación completa es transaccional e idempotente; fechas existentes no se modifican.
CREATE FUNCTION public.ecf_programar_sesiones_personalizadas_v15(
  p_plan_id UUID,
  p_entrenador_id UUID,
  p_lunes_inicio DATE,
  p_semanas INTEGER,
  p_horarios JSONB
) RETURNS JSONB
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_plan public.ecf_planes_personalizados_asignados%ROWTYPE;
  v_hoy DATE := (now() AT TIME ZONE 'America/Lima')::date;
  v_dias INTEGER[];
  v_dia INTEGER;
  v_semana INTEGER;
  v_fecha DATE;
  v_hora TEXT;
  v_existente public.ecf_sesiones_personalizadas_v15%ROWTYPE;
  v_creadas INTEGER := 0;
  v_total INTEGER;
BEGIN
  SELECT * INTO v_plan FROM public.ecf_planes_personalizados_asignados
  WHERE id = p_plan_id;

  IF NOT FOUND OR v_plan.estado <> 'vigente'
     OR v_plan.entrenador_id <> p_entrenador_id
     OR EXISTS (SELECT 1 FROM public.participantes_estudio WHERE cliente_id = v_plan.cliente_id)
     OR NOT EXISTS (
       SELECT 1 FROM public.participantes_prueba_funcional
       WHERE cliente_id = v_plan.cliente_id AND grupo_prueba = 'GE'
         AND fecha_inicio_prueba::date <= v_hoy
     )
     OR NOT EXISTS (
       SELECT 1 FROM public.asignaciones_entrenadores
       WHERE cliente_id = v_plan.cliente_id
         AND entrenador_id = p_entrenador_id AND activa = TRUE
     )
     OR NOT EXISTS (
       SELECT 1 FROM public.usuario_roles
       WHERE usuario_id = p_entrenador_id AND rol = 'entrenador'
     ) THEN
    RAISE EXCEPTION 'Plan o entrenador fuera de la prueba GE autorizada'
      USING ERRCODE = 'P0001';
  END IF;

  IF p_lunes_inicio IS NULL OR EXTRACT(ISODOW FROM p_lunes_inicio) <> 1
     OR p_lunes_inicio < v_hoy OR p_lunes_inicio > v_hoy + 90
     OR p_semanas IS NULL OR p_semanas NOT BETWEEN 1 AND 8
     OR jsonb_typeof(p_horarios) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Elige un lunes futuro, entre 1 y 8 semanas y horas válidas'
      USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(v_plan.sesiones) IS DISTINCT FROM 'array'
     OR jsonb_array_length(v_plan.sesiones) <> v_plan.frecuencia_semanal THEN
    RAISE EXCEPTION 'La versión aprobada tiene días inconsistentes'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT array_agg((item->>'dia')::integer ORDER BY (item->>'dia')::integer)
    INTO v_dias
  FROM jsonb_array_elements(v_plan.sesiones) item
  WHERE (item->>'dia') ~ '^[1-7]$';

  IF COALESCE(array_length(v_dias, 1), 0) <> v_plan.frecuencia_semanal
     OR (SELECT COUNT(DISTINCT dia) FROM unnest(v_dias) AS dias(dia)) <> v_plan.frecuencia_semanal
     OR (SELECT COUNT(*) FROM jsonb_object_keys(p_horarios)) <> v_plan.frecuencia_semanal THEN
    RAISE EXCEPTION 'Los días u horarios no coinciden con el plan aprobado'
      USING ERRCODE = '22023';
  END IF;

  FOREACH v_dia IN ARRAY v_dias LOOP
    v_hora := p_horarios ->> v_dia::text;
    IF v_hora IS NULL OR v_hora !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
      RAISE EXCEPTION 'Falta un horario válido para el día %', v_dia
        USING ERRCODE = '22023';
    END IF;
  END LOOP;

  v_total := v_plan.frecuencia_semanal * p_semanas;
  FOR v_semana IN 0..(p_semanas - 1) LOOP
    FOREACH v_dia IN ARRAY v_dias LOOP
      v_fecha := p_lunes_inicio + (7 * v_semana + v_dia - 1);
      v_hora := p_horarios ->> v_dia::text;
      IF v_fecha = v_hoy AND v_hora::time <= (now() AT TIME ZONE 'America/Lima')::time THEN
        RAISE EXCEPTION 'No se puede programar una hora que ya pasó en Lima'
          USING ERRCODE = '22023';
      END IF;
      SELECT * INTO v_existente FROM public.ecf_sesiones_personalizadas_v15
      WHERE plan_asignado_id = p_plan_id AND fecha_programada = v_fecha;

      IF FOUND THEN
        IF v_existente.dia_semana <> v_dia
           OR left(v_existente.hora_programada::text, 5) <> v_hora
           OR v_existente.estado <> 'programada' THEN
          RAISE EXCEPTION 'Ya existe una sesión diferente para %, no se sobrescribe', v_fecha
            USING ERRCODE = 'P0001';
        END IF;
      ELSE
        INSERT INTO public.ecf_sesiones_personalizadas_v15
          (plan_asignado_id, fecha_programada, dia_semana, hora_programada)
        VALUES (p_plan_id, v_fecha, v_dia, v_hora::time)
        ON CONFLICT (plan_asignado_id, fecha_programada) DO NOTHING;
        IF FOUND THEN v_creadas := v_creadas + 1; END IF;
        -- Si otra solicitud insertó concurrentemente, verificar el mismo horario.
        SELECT * INTO v_existente FROM public.ecf_sesiones_personalizadas_v15
        WHERE plan_asignado_id = p_plan_id AND fecha_programada = v_fecha;
        IF NOT FOUND OR v_existente.dia_semana <> v_dia
           OR left(v_existente.hora_programada::text, 5) <> v_hora
           OR v_existente.estado <> 'programada' THEN
          RAISE EXCEPTION 'Conflicto al programar %, reintenta sin duplicar', v_fecha
            USING ERRCODE = 'P0001';
        END IF;
      END IF;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object('creadas', v_creadas, 'total', v_total);
END;
$$;

REVOKE ALL ON FUNCTION public.ecf_programar_sesiones_personalizadas_v15(
  UUID, UUID, DATE, INTEGER, JSONB
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ecf_programar_sesiones_personalizadas_v15(
  UUID, UUID, DATE, INTEGER, JSONB
) TO service_role;

COMMIT;

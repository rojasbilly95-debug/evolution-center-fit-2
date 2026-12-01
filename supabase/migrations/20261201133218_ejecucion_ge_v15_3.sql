-- V15.3: ejecución declarada de sesiones del GE ficticio.
-- No modifica datos del estudio oficial ni convierte un reporte en asistencia.
-- Requiere V14 y V15.2. Aplicar antes de desplegar la interfaz V15.3.
BEGIN;

CREATE TABLE public.ecf_ejecuciones_personalizadas_v153 (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sesion_id UUID NOT NULL UNIQUE
    REFERENCES public.ecf_sesiones_personalizadas_v15(id) ON DELETE RESTRICT,
  cliente_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  estado_registro TEXT NOT NULL DEFAULT 'en_curso'
    CHECK (estado_registro IN ('en_curso', 'enviada')),
  iniciado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  enviado_en TIMESTAMPTZ,
  duracion_declarada_min INTEGER CHECK (duracion_declarada_min BETWEEN 0 AND 600),
  registros JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(registros) = 'array'),
  molestias_reportadas BOOLEAN NOT NULL DEFAULT FALSE,
  observaciones_cliente TEXT NOT NULL DEFAULT ''
    CHECK (char_length(observaciones_cliente) <= 500),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ecf_ejecucion_envio_coherente CHECK (
    (estado_registro = 'en_curso' AND enviado_en IS NULL)
    OR (estado_registro = 'enviada' AND enviado_en IS NOT NULL
        AND duracion_declarada_min IS NOT NULL)
  )
);

CREATE INDEX ecf_ejecuciones_v153_cliente_idx
  ON public.ecf_ejecuciones_personalizadas_v153(cliente_id, iniciado_en DESC);

-- Auditoría solo por adición: no contiene los comentarios de salud del cliente.
CREATE TABLE public.ecf_eventos_ejecucion_v153 (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ejecucion_id UUID NOT NULL
    REFERENCES public.ecf_ejecuciones_personalizadas_v153(id) ON DELETE RESTRICT,
  actor_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  accion TEXT NOT NULL CHECK (accion IN ('inicio', 'guardado', 'envio')),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ecf_eventos_ejecucion_v153_idx
  ON public.ecf_eventos_ejecucion_v153(ejecucion_id, creado_en);

ALTER TABLE public.ecf_ejecuciones_personalizadas_v153 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ecf_eventos_ejecucion_v153 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ecf_ejecuciones_personalizadas_v153 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.ecf_eventos_ejecucion_v153 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.ecf_eventos_ejecucion_v153_id_seq FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.ecf_ejecuciones_personalizadas_v153 TO service_role;
GRANT SELECT, INSERT ON public.ecf_eventos_ejecucion_v153 TO service_role;
GRANT USAGE ON SEQUENCE public.ecf_eventos_ejecucion_v153_id_seq TO service_role;
-- V15.2 concedía SELECT/INSERT sobre sesiones. El inicio en V15.3
-- bloquea la fila (FOR UPDATE) y cambia exclusivamente su estado.
GRANT UPDATE (estado) ON public.ecf_sesiones_personalizadas_v15 TO service_role;

-- Solo service_role, con validaciones internas redundantes respecto de la API.
-- La sesión se bloquea antes de leer/crear su ejecución para evitar carreras.
CREATE FUNCTION public.ecf_registrar_ejecucion_ge_v153(
  p_sesion_id UUID,
  p_cliente_id UUID,
  p_accion TEXT,
  p_registros JSONB DEFAULT '[]'::jsonb,
  p_duracion_min INTEGER DEFAULT NULL,
  p_molestias BOOLEAN DEFAULT FALSE,
  p_observaciones TEXT DEFAULT ''
) RETURNS JSONB
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_sesion public.ecf_sesiones_personalizadas_v15%ROWTYPE;
  v_plan public.ecf_planes_personalizados_asignados%ROWTYPE;
  v_ejecucion public.ecf_ejecuciones_personalizadas_v153%ROWTYPE;
  v_hoy DATE := (now() AT TIME ZONE 'America/Lima')::date;
  v_ahora_lima TIMESTAMP := now() AT TIME ZONE 'America/Lima';
  v_aprobados JSONB;
  v_registro JSONB;
  v_objetivo JSONB;
  v_reps JSONB;
  v_estado TEXT;
  v_modo TEXT;
  v_tipo TEXT;
  v_orden INTEGER;
  v_mins NUMERIC;
  v_valor TEXT;
  v_vistos INTEGER[] := ARRAY[]::integer[];
BEGIN
  SELECT * INTO v_sesion FROM public.ecf_sesiones_personalizadas_v15
  WHERE id = p_sesion_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sesión GE no encontrada' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_plan FROM public.ecf_planes_personalizados_asignados
  WHERE id = v_sesion.plan_asignado_id;
  IF NOT FOUND OR v_plan.estado <> 'vigente'
     OR v_plan.cliente_id IS DISTINCT FROM p_cliente_id
     OR EXISTS (SELECT 1 FROM public.participantes_estudio
                WHERE cliente_id = p_cliente_id)
     OR NOT EXISTS (
       SELECT 1 FROM public.participantes_prueba_funcional
       WHERE cliente_id = p_cliente_id AND grupo_prueba = 'GE'
         AND fecha_inicio_prueba::date <= v_hoy
     )
     OR NOT EXISTS (
       SELECT 1 FROM public.asignaciones_entrenadores
       WHERE cliente_id = p_cliente_id
         AND entrenador_id = v_plan.entrenador_id AND activa = TRUE
     )
     OR NOT EXISTS (
       SELECT 1 FROM public.usuario_roles
       WHERE usuario_id = p_cliente_id AND rol = 'cliente'
     ) THEN
    RAISE EXCEPTION 'Cliente fuera del GE ficticio autorizado' USING ERRCODE = 'P0001';
  END IF;

  SELECT (item->'ejercicios') INTO v_aprobados
  FROM jsonb_array_elements(v_plan.sesiones) AS item
  WHERE (item->>'dia')::integer = v_sesion.dia_semana;
  IF jsonb_typeof(v_aprobados) IS DISTINCT FROM 'array'
     OR jsonb_array_length(v_aprobados) = 0 THEN
    RAISE EXCEPTION 'La versión aprobada no contiene ejercicios para este día'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_ejecucion
  FROM public.ecf_ejecuciones_personalizadas_v153
  WHERE sesion_id = p_sesion_id FOR UPDATE;

  IF p_accion = 'iniciar' THEN
    IF FOUND THEN
      IF v_ejecucion.estado_registro <> 'en_curso'
         OR v_sesion.estado <> 'en_curso' THEN
        RAISE EXCEPTION 'La sesión ya fue enviada para revisión' USING ERRCODE = 'P0001';
      END IF;
      RETURN jsonb_build_object('estado', 'en_curso', 'id', v_ejecucion.id);
    END IF;
    IF v_sesion.estado <> 'programada'
       OR v_sesion.fecha_programada <> v_hoy
       OR v_ahora_lima < (v_sesion.fecha_programada + v_sesion.hora_programada
                          - INTERVAL '30 minutes') THEN
      RAISE EXCEPTION 'Solo puedes iniciar una sesión programada en su fecha y horario'
        USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.ecf_ejecuciones_personalizadas_v153(sesion_id, cliente_id)
    VALUES (p_sesion_id, p_cliente_id) RETURNING * INTO v_ejecucion;
    UPDATE public.ecf_sesiones_personalizadas_v15
    SET estado = 'en_curso' WHERE id = p_sesion_id;
    INSERT INTO public.ecf_eventos_ejecucion_v153(ejecucion_id, actor_id, accion)
    VALUES (v_ejecucion.id, p_cliente_id, 'inicio');
    RETURN jsonb_build_object('estado', 'en_curso', 'id', v_ejecucion.id);
  END IF;

  IF p_accion IS NULL OR p_accion NOT IN ('guardar', 'enviar')
     OR v_ejecucion.id IS NULL
     OR v_ejecucion.estado_registro <> 'en_curso'
     OR v_sesion.estado <> 'en_curso'
     OR v_ejecucion.cliente_id <> p_cliente_id THEN
    RAISE EXCEPTION 'Acción o estado de ejecución no permitido'
      USING ERRCODE = 'P0001';
  END IF;

  IF p_registros IS NULL OR jsonb_typeof(p_registros) <> 'array'
     OR jsonb_array_length(p_registros) > jsonb_array_length(v_aprobados)
     OR p_molestias IS NULL OR p_observaciones IS NULL
     OR char_length(p_observaciones) > 500 THEN
    RAISE EXCEPTION 'Registro de ejercicios o comentarios inválidos'
      USING ERRCODE = '22023';
  END IF;
  IF p_accion = 'enviar' AND (
    jsonb_array_length(p_registros) <> jsonb_array_length(v_aprobados)
    OR p_duracion_min IS NULL OR p_duracion_min NOT BETWEEN 0 AND 600
  ) THEN
    RAISE EXCEPTION 'Registra todos los ejercicios y la duración real para enviar'
      USING ERRCODE = '22023';
  END IF;
  IF p_accion = 'guardar' AND p_duracion_min IS NOT NULL
     AND p_duracion_min NOT BETWEEN 0 AND 600 THEN
    RAISE EXCEPTION 'Duración declarada fuera de rango'
      USING ERRCODE = '22023';
  END IF;

  FOR v_registro IN SELECT value FROM jsonb_array_elements(p_registros) LOOP
    IF jsonb_typeof(v_registro) IS DISTINCT FROM 'object'
       OR (v_registro->>'orden') IS NULL
       OR (v_registro->>'orden') !~ '^[1-9][0-9]*$'
       OR char_length(v_registro->>'orden') > 3
       OR (v_registro->>'id') IS NULL
       OR (v_registro->>'id') !~ '^[0-9]+$'
       OR jsonb_typeof(v_registro->'repeticiones_por_serie') IS DISTINCT FROM 'array'
       OR EXISTS (
         SELECT 1 FROM jsonb_object_keys(v_registro) AS clave
         WHERE clave NOT IN ('orden', 'id', 'estado', 'repeticiones_por_serie', 'minutos_realizados', 'nota')
       ) THEN
      RAISE EXCEPTION 'Formato de ejercicio ejecutado inválido' USING ERRCODE = '22023';
    END IF;

    v_orden := (v_registro->>'orden')::integer;
    IF v_orden > jsonb_array_length(v_aprobados) OR v_orden = ANY(v_vistos) THEN
      RAISE EXCEPTION 'Orden de ejercicio duplicado o fuera del plan' USING ERRCODE = '22023';
    END IF;
    v_vistos := array_append(v_vistos, v_orden);
    v_objetivo := v_aprobados->(v_orden - 1);
    IF v_registro->>'id' IS DISTINCT FROM v_objetivo->>'id' THEN
      RAISE EXCEPTION 'El ejercicio no coincide con la versión aprobada'
        USING ERRCODE = '22023';
    END IF;
    v_estado := v_registro->>'estado';
    IF v_estado IS NULL OR v_estado NOT IN ('pendiente', 'realizado', 'omitido')
       OR (p_accion = 'enviar' AND v_estado = 'pendiente')
       OR char_length(COALESCE(v_registro->>'nota', '')) > 250 THEN
      RAISE EXCEPTION 'Estado o comentario de ejercicio inválido'
        USING ERRCODE = '22023';
    END IF;
    v_reps := v_registro->'repeticiones_por_serie';
    IF jsonb_array_length(v_reps) > 10 OR EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_reps) AS rep
      WHERE jsonb_typeof(rep) <> 'number'
         OR (rep#>>'{}') !~ '^[1-9][0-9]*$'
         OR (rep#>>'{}')::numeric > 200
    ) THEN
      RAISE EXCEPTION 'Repeticiones reales fuera de rango'
        USING ERRCODE = '22023';
    END IF;
    v_valor := v_registro->>'minutos_realizados';
    IF v_valor IS NOT NULL AND (
       jsonb_typeof(v_registro->'minutos_realizados') <> 'number'
       OR v_valor !~ '^[0-9]+(\.[0-9]{1,2})?$'
       OR v_valor::numeric > 600
    ) THEN
      RAISE EXCEPTION 'Minutos reales inválidos'
        USING ERRCODE = '22023';
    END IF;
    v_mins := NULLIF(v_valor, '')::numeric;
    v_modo := v_objetivo->>'modo';
    v_tipo := v_objetivo->>'tipo';

    IF v_estado IN ('omitido', 'pendiente') THEN
      IF jsonb_array_length(v_reps) > 0 OR v_mins IS NOT NULL THEN
        RAISE EXCEPTION 'Una actividad no realizada no puede tener volumen ejecutado'
          USING ERRCODE = '22023';
      END IF;
    ELSIF v_tipo = 'fuerza' AND v_modo = 'repeticiones' THEN
      IF jsonb_array_length(v_reps) = 0 OR v_mins IS NOT NULL THEN
        RAISE EXCEPTION 'Indica las repeticiones ejecutadas por serie'
          USING ERRCODE = '22023';
      END IF;
    ELSE
      IF v_mins IS NULL OR v_mins <= 0 OR jsonb_array_length(v_reps) > 0 THEN
        RAISE EXCEPTION 'Indica los minutos reales del ejercicio'
          USING ERRCODE = '22023';
      END IF;
    END IF;
  END LOOP;

  UPDATE public.ecf_ejecuciones_personalizadas_v153
  SET registros = p_registros,
      duracion_declarada_min = p_duracion_min,
      molestias_reportadas = p_molestias,
      observaciones_cliente = btrim(p_observaciones),
      actualizado_en = now(),
      estado_registro = CASE WHEN p_accion = 'enviar' THEN 'enviada' ELSE 'en_curso' END,
      enviado_en = CASE WHEN p_accion = 'enviar' THEN now() ELSE NULL END
  WHERE id = v_ejecucion.id;
  INSERT INTO public.ecf_eventos_ejecucion_v153(ejecucion_id, actor_id, accion)
  VALUES (v_ejecucion.id, p_cliente_id, CASE WHEN p_accion = 'enviar' THEN 'envio' ELSE 'guardado' END);
  RETURN jsonb_build_object('estado', CASE WHEN p_accion = 'enviar' THEN 'enviada' ELSE 'en_curso' END,
                            'id', v_ejecucion.id);
END;
$$;

REVOKE ALL ON FUNCTION public.ecf_registrar_ejecucion_ge_v153(
  UUID, UUID, TEXT, JSONB, INTEGER, BOOLEAN, TEXT
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ecf_registrar_ejecucion_ge_v153(
  UUID, UUID, TEXT, JSONB, INTEGER, BOOLEAN, TEXT
) TO service_role;

COMMIT;

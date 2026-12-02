-- EVOLUTION CENTER FIT 2.0 - V17.0
-- GC FUNCIONAL: asignacion manual, aislada del estudio oficial.
-- MIGRACION DE ESQUEMA: ejecutar una sola vez mediante procedimiento controlado.
-- NO crea participantes, NO asigna rutinas, NO registra asistencia.
-- La aplicacion debe validar compatibilidad del perfil verificado ANTES de invocar.

CREATE OR REPLACE FUNCTION public.asignar_rutina_manual_gc_funcional_v17(
  p_entrenador_id uuid,
  p_cliente_id uuid,
  p_rutina_id integer,
  p_fecha_inicio date,
  p_fecha_fin date,
  p_notas text
)
RETURNS public.asignaciones_rutinas
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $v17$
DECLARE
  v_inicio_prueba date;
  v_grupo_prueba text;
  v_fin date;
  v_hoy date := (pg_catalog.now() AT TIME ZONE 'America/Lima')::date;
  v_asignacion public.asignaciones_rutinas%ROWTYPE;
BEGIN
  -- Las llamadas se hacen con la clave PRIVADA solo desde un endpoint autenticado.
  -- No confiar en un grupo ni un entrenador enviado por el navegador.
  IF p_entrenador_id IS NULL OR p_cliente_id IS NULL OR
     p_rutina_id IS NULL OR p_rutina_id <= 0 OR p_fecha_inicio IS NULL THEN
    RAISE EXCEPTION 'V17: identificadores o fecha obligatoria invalidos'
      USING ERRCODE = '23514';
  END IF;

  IF pg_catalog.char_length(COALESCE(p_notas, '')) > 1000 THEN
    RAISE EXCEPTION 'V17: observaciones exceden 1000 caracteres'
      USING ERRCODE = '23514';
  END IF;

  -- Bloqueo compartido con la funcion principal: evita asignaciones simultaneas.
  PERFORM 1 FROM public.usuarios WHERE id = p_cliente_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'V17: usuario no encontrado' USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.usuario_roles
    WHERE usuario_id = p_entrenador_id AND rol = 'entrenador'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.asignaciones_entrenadores
    WHERE entrenador_id = p_entrenador_id AND cliente_id = p_cliente_id AND activa = true
  ) THEN
    RAISE EXCEPTION 'V17: entrenador sin relacion activa'
      USING ERRCODE = '23514';
  END IF;

  -- La prueba funcional GC es el unico ambito permitido.
  SELECT grupo_prueba, fecha_inicio_prueba
    INTO v_grupo_prueba, v_inicio_prueba
  FROM public.participantes_prueba_funcional
  WHERE cliente_id = p_cliente_id;

  IF v_grupo_prueba IS DISTINCT FROM 'GC' OR v_inicio_prueba IS NULL THEN
    RAISE EXCEPTION 'V17: cliente no inscrito como GC funcional'
      USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.participantes_estudio
    WHERE cliente_id = p_cliente_id
  ) THEN
    RAISE EXCEPTION 'V17: cliente pertenece al estudio oficial'
      USING ERRCODE = '23514';
  END IF;

  -- Calendario de PRUEBA, no calendario oficial de investigacion.
  -- Para las pruebas, no generar registros retroactivos ni periodos indefinidos.
  v_fin := COALESCE(p_fecha_fin, p_fecha_inicio + 27);
  IF p_fecha_inicio < v_hoy OR p_fecha_inicio < v_inicio_prueba OR
     p_fecha_inicio > v_hoy + 90 OR
     v_fin < p_fecha_inicio OR v_fin > p_fecha_inicio + 27 THEN
    RAISE EXCEPTION 'V17: fechas fuera de la ventana de pruebas funcionales'
      USING ERRCODE = '23514';
  END IF;

  -- No duplicar planes convencionales ni uno personalizado aun vigente.
  IF EXISTS (
    SELECT 1 FROM public.asignaciones_rutinas
    WHERE cliente_id = p_cliente_id AND estado IN ('programada','activa','pausada')
  ) OR EXISTS (
    SELECT 1 FROM public.ecf_planes_personalizados_asignados
    WHERE cliente_id = p_cliente_id AND estado = 'vigente'
  ) THEN
    RAISE EXCEPTION 'V17: el cliente ya tiene un plan vigente'
      USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.rutinas
    WHERE id = p_rutina_id AND estado = 'publicada'
  ) THEN
    RAISE EXCEPTION 'V17: rutina no publicada' USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.rutina_ejercicios re
    JOIN public.ejercicios e ON e.id = re.ejercicio_id
    WHERE re.rutina_id = p_rutina_id AND e.activo = true
  ) OR EXISTS (
    SELECT 1 FROM public.rutina_ejercicios re
    LEFT JOIN public.ejercicios e ON e.id = re.ejercicio_id
    WHERE re.rutina_id = p_rutina_id
      AND (e.id IS NULL OR e.activo IS DISTINCT FROM true)
  ) THEN
    RAISE EXCEPTION 'V17: rutina sin ejercicios validos'
      USING ERRCODE = '23514';
  END IF;

  -- Sin IA: una revision manual nueva y una asignacion en la misma transaccion.
  INSERT INTO public.revisiones_rutinas (
    cliente_id, entrenador_id, rutina_id, decision,
    observaciones, puntaje_compatibilidad, metodo_motor
  ) VALUES (
    p_cliente_id, p_entrenador_id, p_rutina_id, 'aprobada',
    'Prueba funcional GC: rutina manual sin IA; perfil verificado y compatibilidad revisada',
    NULL, NULL
  );

  -- Funcion compartida ya existente: valida revision, relacion y duplicados.
  -- Cualquier error revierte tambien la revision insertada arriba.
  v_asignacion := public.asignar_rutina_aprobada(
    p_entrenador_id,
    p_cliente_id,
    p_rutina_id::bigint,
    p_fecha_inicio,
    v_fin,
    COALESCE(NULLIF(pg_catalog.btrim(p_notas), ''), 'Prueba funcional GC - rutina manual sin IA')
  );

  RETURN v_asignacion;
END;
$v17$;

-- Esta RPC solo puede llamarse desde la API de servidor con service_role.
REVOKE ALL ON FUNCTION public.asignar_rutina_manual_gc_funcional_v17(
  uuid,uuid,integer,date,date,text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.asignar_rutina_manual_gc_funcional_v17(
  uuid,uuid,integer,date,date,text
) TO service_role;

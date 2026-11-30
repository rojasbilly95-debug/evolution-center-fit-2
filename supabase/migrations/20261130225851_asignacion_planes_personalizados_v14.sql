-- V14: activación de UNA versión aprobada del plan personalizado GE ficticio.
-- Ejecutar DESPUÉS de V12 y V13, ANTES de publicar el código V14.
-- No se insertan ni alteran rutinas o sesiones oficiales del estudio.
BEGIN;

CREATE TABLE public.ecf_planes_personalizados_asignados (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  borrador_id UUID NOT NULL UNIQUE
    REFERENCES public.ecf_borradores_personalizados(id) ON DELETE CASCADE,
  cliente_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entrenador_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  version_aprobada INTEGER NOT NULL CHECK (version_aprobada >= 1),
  huella_perfil TEXT NOT NULL CHECK (huella_perfil ~ '^[a-f0-9]{64}$'),
  objetivo TEXT NOT NULL,
  frecuencia_semanal SMALLINT NOT NULL CHECK (frecuencia_semanal BETWEEN 1 AND 7),
  minutos_por_sesion SMALLINT NOT NULL CHECK (minutos_por_sesion BETWEEN 15 AND 240),
  sesiones JSONB NOT NULL CHECK (jsonb_typeof(sesiones) = 'array'),
  estado TEXT NOT NULL DEFAULT 'vigente'
    CHECK (estado IN ('vigente', 'finalizado', 'cancelado')),
  asignado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Un solo plan personalizado vigente por cliente; snapshot inmutable al asignar.
CREATE UNIQUE INDEX ecf_planes_personalizados_un_vigente_por_cliente_idx
  ON public.ecf_planes_personalizados_asignados(cliente_id)
  WHERE estado = 'vigente';
CREATE INDEX ecf_planes_personalizados_entrenador_idx
  ON public.ecf_planes_personalizados_asignados(entrenador_id, asignado_en DESC);

ALTER TABLE public.ecf_planes_personalizados_asignados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ecf_planes_personalizados_asignados
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.ecf_planes_personalizados_asignados TO service_role;

-- El navegador no puede ejecutar esta función; la invoca solo el servidor con
-- service_role, DESPUÉS de validar perfil, catálogo, tiempos y aprobación V13.
-- El bloqueo FOR UPDATE impide asignar una versión cambiada concurrentemente.
CREATE FUNCTION public.ecf_asignar_plan_personalizado_v14(
  p_cliente_id UUID, p_entrenador_id UUID, p_version INTEGER, p_huella_perfil TEXT
) RETURNS UUID
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_borrador public.ecf_borradores_personalizados%ROWTYPE;
  v_asignacion_id UUID;
BEGIN
  SELECT * INTO v_borrador
  FROM public.ecf_borradores_personalizados
  WHERE cliente_id = p_cliente_id AND entrenador_id = p_entrenador_id
  FOR UPDATE;

  IF NOT FOUND OR v_borrador.estado <> 'aprobado'
     OR v_borrador.version <> p_version
     OR v_borrador.huella_perfil <> p_huella_perfil
     OR v_borrador.revisado_por IS DISTINCT FROM p_entrenador_id
     OR v_borrador.revisado_en IS NULL
     OR v_borrador.confirmacion_profesional IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Aprobación, perfil o versión de borrador no vigentes'
      USING ERRCODE = 'P0001';
  END IF;

  -- Defensa adicional a la autenticación/verificación de la API: nunca GE/GC
  -- oficial ni otro cliente distinto al GE de prueba activo y su entrenador.
  IF EXISTS (SELECT 1 FROM public.participantes_estudio WHERE cliente_id = p_cliente_id)
     OR NOT EXISTS (
       SELECT 1 FROM public.participantes_prueba_funcional
       WHERE cliente_id = p_cliente_id AND grupo_prueba = 'GE'
         AND fecha_inicio_prueba::date <= (now() AT TIME ZONE 'America/Lima')::date
     )
     OR NOT EXISTS (
       SELECT 1 FROM public.asignaciones_entrenadores
       WHERE cliente_id = p_cliente_id AND entrenador_id = p_entrenador_id AND activa = TRUE
     )
     OR NOT EXISTS (
       SELECT 1 FROM public.usuario_roles
       WHERE usuario_id = p_entrenador_id AND rol = 'entrenador'
     ) THEN
    RAISE EXCEPTION 'Cliente o entrenador fuera de la prueba autorizada'
      USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.asignaciones_rutinas
    WHERE cliente_id = p_cliente_id AND estado IN ('programada', 'activa', 'pausada')
  ) OR EXISTS (
    SELECT 1 FROM public.ecf_planes_personalizados_asignados
    WHERE cliente_id = p_cliente_id AND estado = 'vigente'
  ) THEN
    RAISE EXCEPTION 'El cliente ya tiene un plan vigente'
      USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.ecf_planes_personalizados_asignados (
    borrador_id, cliente_id, entrenador_id, version_aprobada, huella_perfil,
    objetivo, frecuencia_semanal, minutos_por_sesion, sesiones
  ) VALUES (
    v_borrador.id, v_borrador.cliente_id, v_borrador.entrenador_id,
    v_borrador.version, v_borrador.huella_perfil,
    v_borrador.objetivo, v_borrador.frecuencia_semanal,
    v_borrador.minutos_por_sesion, v_borrador.sesiones
  ) RETURNING id INTO v_asignacion_id;

  RETURN v_asignacion_id;
END;
$$;

REVOKE ALL ON FUNCTION public.ecf_asignar_plan_personalizado_v14(UUID, UUID, INTEGER, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ecf_asignar_plan_personalizado_v14(UUID, UUID, INTEGER, TEXT)
  TO service_role;

-- Los borradores que dieron origen a un plan vigente no pueden alterarse,
-- ni siquiera mediante una llamada concurrente al guardado V13.
CREATE FUNCTION public.ecf_bloquear_edicion_borrador_asignado_v14()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.ecf_planes_personalizados_asignados
    WHERE borrador_id = OLD.id AND estado = 'vigente'
  ) THEN
    RAISE EXCEPTION 'El borrador asignado está congelado; no se puede editar'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER ecf_borrador_asignado_inmutable_v14
  BEFORE UPDATE ON public.ecf_borradores_personalizados
  FOR EACH ROW EXECUTE FUNCTION public.ecf_bloquear_edicion_borrador_asignado_v14();

REVOKE ALL ON FUNCTION public.ecf_bloquear_edicion_borrador_asignado_v14()
  FROM PUBLIC, anon, authenticated;

COMMIT;

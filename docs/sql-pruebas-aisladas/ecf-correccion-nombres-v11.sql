-- V11. Instalar y verificar PRIMERO en un proyecto Supabase de pruebas
-- independiente del estudio. Nunca ejecutar para corregir datos del estudio
-- sin validación explícita del responsable y una copia recuperable.
-- Solo modifica el nombre y descripción de ejercicios sin sesiones registradas.
-- No altera identificadores, clasificaciones, rutinas ni registros de asistencia.

CREATE TABLE IF NOT EXISTS public.ecf_auditoria_correcciones_catalogo (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ejercicio_id bigint NOT NULL,
  corregido_por uuid NOT NULL REFERENCES auth.users(id),
  nombre_antes text NOT NULL,
  nombre_despues text NOT NULL,
  descripcion_antes text,
  descripcion_despues text NOT NULL,
  motivo text NOT NULL,
  rutinas_vinculadas integer NOT NULL CHECK (rutinas_vinculadas >= 0),
  corregido_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ecf_correcciones_catalogo_ejercicio_fecha_idx
  ON public.ecf_auditoria_correcciones_catalogo (ejercicio_id, corregido_en DESC);

ALTER TABLE public.ecf_auditoria_correcciones_catalogo ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ecf_auditoria_correcciones_catalogo FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.ecf_auditoria_correcciones_catalogo TO service_role;

CREATE OR REPLACE FUNCTION public.ecf_admin_corregir_rotulo_ejercicio_v1(
  p_actor_id uuid,
  p_ejercicio_id bigint,
  p_nombre_esperado text,
  p_descripcion_esperada text,
  p_nombre_nuevo text,
  p_descripcion_nueva text,
  p_motivo text
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_ejercicio public.ejercicios%ROWTYPE;
  v_sesiones bigint;
  v_rutinas bigint;
BEGIN
  IF p_actor_id IS NULL OR p_ejercicio_id IS NULL OR p_ejercicio_id <= 0
     OR NOT EXISTS (
       SELECT 1 FROM public.usuario_roles
       WHERE usuario_id = p_actor_id AND rol = 'administrador'
     ) THEN
    RAISE EXCEPTION 'Operación no autorizada';
  END IF;

  IF p_nombre_nuevo IS NULL OR length(btrim(p_nombre_nuevo)) NOT BETWEEN 3 AND 120
     OR p_descripcion_nueva IS NULL OR length(btrim(p_descripcion_nueva)) NOT BETWEEN 20 AND 700
     OR p_motivo IS NULL OR length(btrim(p_motivo)) NOT BETWEEN 20 AND 500
     OR p_nombre_nuevo ~* '\mvariante[[:space:]]+[0-9]+\M'
     OR p_nombre_nuevo ~* 'demostrativ[oa]'
     OR p_descripcion_nueva ~* 'demostrativ[oa]' THEN
    RAISE EXCEPTION 'Nombre, descripción o justificación inválidos';
  END IF;

  SELECT * INTO v_ejercicio
    FROM public.ejercicios
    WHERE id = p_ejercicio_id
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ejercicio inexistente'; END IF;

  -- Se rechaza una edición que parta de una ficha desactualizada.
  IF v_ejercicio.nombre IS DISTINCT FROM p_nombre_esperado
     OR v_ejercicio.descripcion IS DISTINCT FROM p_descripcion_esperada THEN
    RAISE EXCEPTION 'La ficha cambió: recarga y revisa la información';
  END IF;

  -- Exclusivamente para etiquetas provisionales o descripciones de demostración.
  IF v_ejercicio.nombre !~* '\mvariante[[:space:]]+[0-9]+\M'
     AND coalesce(v_ejercicio.descripcion, '') !~* 'demostrativ[oa]' THEN
    RAISE EXCEPTION 'No corresponde a una corrección de rótulo provisional';
  END IF;

  IF v_ejercicio.nombre IS NOT DISTINCT FROM btrim(p_nombre_nuevo)
     AND v_ejercicio.descripcion IS NOT DISTINCT FROM btrim(p_descripcion_nueva) THEN
    RAISE EXCEPTION 'No hay cambios que registrar';
  END IF;

  -- Si hubo actividad de clientes, no cambia ni siquiera el rótulo histórico.
  SELECT count(*) INTO v_sesiones FROM public.sesion_ejercicios
    WHERE ejercicio_id = p_ejercicio_id;
  IF v_sesiones > 0 THEN
    RAISE EXCEPTION 'El ejercicio tiene sesiones: requiere una migración histórica aparte';
  END IF;

  -- No fusionar dos ejercicios diferentes por una coincidencia de nombre.
  IF EXISTS (
    SELECT 1 FROM public.ejercicios
    WHERE id <> p_ejercicio_id AND lower(btrim(nombre)) = lower(btrim(p_nombre_nuevo))
  ) THEN
    RAISE EXCEPTION 'Ya existe un ejercicio con ese nombre: revisa la alternativa';
  END IF;

  SELECT count(*) INTO v_rutinas FROM public.rutina_ejercicios
    WHERE ejercicio_id = p_ejercicio_id;

  UPDATE public.ejercicios
    SET nombre = btrim(p_nombre_nuevo), descripcion = btrim(p_descripcion_nueva)
    WHERE id = p_ejercicio_id;

  INSERT INTO public.ecf_auditoria_correcciones_catalogo (
    ejercicio_id, corregido_por, nombre_antes, nombre_despues,
    descripcion_antes, descripcion_despues, motivo, rutinas_vinculadas
  ) VALUES (
    p_ejercicio_id, p_actor_id, v_ejercicio.nombre, btrim(p_nombre_nuevo),
    v_ejercicio.descripcion, btrim(p_descripcion_nueva), btrim(p_motivo), v_rutinas
  );
END;
$$;

-- No se expone a clientes conectados: solamente a la API del servidor.
REVOKE ALL ON FUNCTION public.ecf_admin_corregir_rotulo_ejercicio_v1(
  uuid, bigint, text, text, text, text, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ecf_admin_corregir_rotulo_ejercicio_v1(
  uuid, bigint, text, text, text, text, text
) TO service_role;

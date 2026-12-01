-- Evolution Center Fit 2.0 / V16.0
-- Proteccion cruzada entre inscripciones oficiales y pruebas funcionales.
-- No altera los registros existentes ni crea inscripciones.
-- Revisar en SQL Editor del proyecto CORRECTO antes de ejecutar.
-- Requiere la propiedad de tablas / privilegios de SQL Editor.

-- No instalar restricciones sobre datos ya inconsistentes.
DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.participantes_estudio e
    JOIN public.participantes_prueba_funcional f
      ON f.cliente_id = e.cliente_id
  ) THEN
    RAISE EXCEPTION 'V16: existen clientes inscritos simultaneamente en estudio y prueba; revisar antes de continuar';
  END IF;
END;
$preflight$;

-- Trigger invocador: respeta permisos del actor SQL.
-- El mismo advisory lock por cliente evita carreras entre ambos registros.
CREATE OR REPLACE FUNCTION public.ecf_impedir_doble_ambito_v16()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $body$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(NEW.cliente_id::text, 16016)
  );

  IF TG_TABLE_NAME = 'participantes_estudio' THEN
    IF EXISTS (
      SELECT 1 FROM public.participantes_prueba_funcional f
      WHERE f.cliente_id = NEW.cliente_id
    ) THEN
      RAISE EXCEPTION 'V16: cliente ya inscrito en pruebas funcionales'
        USING ERRCODE = '23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'participantes_prueba_funcional' THEN
    IF EXISTS (
      SELECT 1 FROM public.participantes_estudio e
      WHERE e.cliente_id = NEW.cliente_id
    ) THEN
      RAISE EXCEPTION 'V16: cliente ya inscrito en el estudio oficial'
        USING ERRCODE = '23514';
    END IF;
  ELSE
    RAISE EXCEPTION 'V16: trigger utilizado en tabla inesperada'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$body$;

REVOKE ALL ON FUNCTION public.ecf_impedir_doble_ambito_v16()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ecf_impedir_doble_ambito_v16()
  TO service_role;

-- Eliminar el trigger con este nombre únicamente para permitir reejecución
-- accidental del script, sin afectar otros triggers de las tablas.
DROP TRIGGER IF EXISTS ecf_ambito_exclusivo_v16 ON public.participantes_estudio;
CREATE TRIGGER ecf_ambito_exclusivo_v16
  BEFORE INSERT OR UPDATE OF cliente_id
  ON public.participantes_estudio
  FOR EACH ROW
  EXECUTE FUNCTION public.ecf_impedir_doble_ambito_v16();

DROP TRIGGER IF EXISTS ecf_ambito_exclusivo_v16 ON public.participantes_prueba_funcional;
CREATE TRIGGER ecf_ambito_exclusivo_v16
  BEFORE INSERT OR UPDATE OF cliente_id
  ON public.participantes_prueba_funcional
  FOR EACH ROW
  EXECUTE FUNCTION public.ecf_impedir_doble_ambito_v16();

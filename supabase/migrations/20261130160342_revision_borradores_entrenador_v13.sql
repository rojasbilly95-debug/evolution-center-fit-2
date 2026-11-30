-- V13: revisión profesional de borradores GE ficticios en el proyecto actual.
-- No modifica planes vigentes, sesiones, ni participantes del estudio oficial.
-- Ejecutar DESPUÉS de la migración V12 y ANTES de desplegar el código V13.
BEGIN;

ALTER TABLE public.ecf_borradores_personalizados
  DROP CONSTRAINT ecf_borradores_personalizados_estado_check;

ALTER TABLE public.ecf_borradores_personalizados
  ADD COLUMN observaciones_revision TEXT,
  ADD COLUMN revisado_en TIMESTAMPTZ,
  ADD COLUMN revisado_por UUID REFERENCES auth.users(id),
  ADD COLUMN confirmacion_profesional BOOLEAN NOT NULL DEFAULT FALSE,
  ADD CONSTRAINT ecf_borradores_personalizados_estado_check
    CHECK (estado IN ('borrador', 'ajustes_solicitados', 'rechazado', 'aprobado')),
  ADD CONSTRAINT ecf_borradores_personalizados_observaciones_check
    CHECK (observaciones_revision IS NULL OR char_length(observaciones_revision) <= 1000),
  ADD CONSTRAINT ecf_borradores_personalizados_revision_coherente_check
    CHECK (
      (estado = 'borrador' AND revisado_en IS NULL AND revisado_por IS NULL
       AND observaciones_revision IS NULL AND confirmacion_profesional = FALSE)
      OR
      (estado <> 'borrador' AND revisado_en IS NOT NULL AND revisado_por = entrenador_id
       AND (estado = 'aprobado') = confirmacion_profesional
       AND (estado = 'aprobado' OR length(trim(coalesce(observaciones_revision, ''))) >= 10))
    );

-- Mantener cierre del acceso público y exclusivo del servidor de V12.
ALTER TABLE public.ecf_borradores_personalizados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ecf_borradores_personalizados FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.ecf_borradores_personalizados TO service_role;

COMMIT;

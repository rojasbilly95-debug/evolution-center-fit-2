-- Respuestas guiadas opcionales. No modifica fichas existentes, sesiones
-- programadas, registros de adherencia ni participantes de investigación.
-- Las notas libres continúan en perfiles_clientes.restricciones.
ALTER TABLE public.perfiles_clientes
  ADD COLUMN IF NOT EXISTS consideraciones_entrenamiento jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'perfiles_consideraciones_entrenamiento_ck'
      AND conrelid = 'public.perfiles_clientes'::regclass
  ) THEN
    ALTER TABLE public.perfiles_clientes
      ADD CONSTRAINT perfiles_consideraciones_entrenamiento_ck
      CHECK (
        CASE
          WHEN consideraciones_entrenamiento IS NULL THEN TRUE
          WHEN jsonb_typeof(consideraciones_entrenamiento) <> 'object' THEN FALSE
          WHEN jsonb_typeof(consideraciones_entrenamiento->'zonas') IS DISTINCT FROM 'array'
            OR jsonb_typeof(consideraciones_entrenamiento->'evitar') IS DISTINCT FROM 'array'
            THEN FALSE
          ELSE COALESCE(
            consideraciones_entrenamiento->>'version' = '1'
            AND consideraciones_entrenamiento->>'estado' IN (
              'ninguna', 'limitaciones', 'conversar'
            )
            AND jsonb_array_length(consideraciones_entrenamiento->'zonas') <= 6
            AND jsonb_array_length(consideraciones_entrenamiento->'evitar') <= 4
            AND '["rodillas", "espalda", "hombros", "munecas", "tobillos", "otra"]'::jsonb
              @> consideraciones_entrenamiento->'zonas'
            AND '["saltos", "correr", "cargas_altas", "flexion_profunda"]'::jsonb
              @> consideraciones_entrenamiento->'evitar'
            AND (
              consideraciones_entrenamiento->>'estado' = 'limitaciones'
              OR (
                consideraciones_entrenamiento->'zonas' = '[]'::jsonb
                AND consideraciones_entrenamiento->'evitar' = '[]'::jsonb
              )
            ),
            FALSE
          )
        END
      );
  END IF;
END $$;

COMMENT ON COLUMN public.perfiles_clientes.consideraciones_entrenamiento IS
  'Declaración opcional de zonas y movimientos que requieren revisión profesional; no es un diagnóstico ni un filtro médico automático.';

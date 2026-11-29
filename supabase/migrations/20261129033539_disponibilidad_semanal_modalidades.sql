-- Preferencias semanales del cliente. Migración aditiva: no reprograma
-- sesiones, no modifica el estudio y conserva los perfiles existentes.
-- Cada elemento: {"dia": 1..7, "lugar": "casa"|"gimnasio",
--                 "modalidad": "presencial"|"virtual"}.
-- La validación estricta de elementos y días únicos se realiza además
-- en la aplicación, antes de guardar y antes de programar.

ALTER TABLE public.perfiles_clientes
  ADD COLUMN IF NOT EXISTS disponibilidad_semanal jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'perfiles_disponibilidad_semanal_cantidad_ck'
      AND conrelid = 'public.perfiles_clientes'::regclass
  ) THEN
    ALTER TABLE public.perfiles_clientes
      ADD CONSTRAINT perfiles_disponibilidad_semanal_cantidad_ck
      CHECK (
        CASE
          WHEN disponibilidad_semanal IS NULL THEN TRUE
          WHEN jsonb_typeof(disponibilidad_semanal) <> 'array' THEN FALSE
          ELSE jsonb_array_length(disponibilidad_semanal) BETWEEN 1 AND 7
            AND jsonb_array_length(disponibilidad_semanal) = frecuencia_semanal
        END
      );
  END IF;
END $$;

COMMENT ON COLUMN public.perfiles_clientes.disponibilidad_semanal IS
  'Días ISO elegidos y lugar/modalidad por día; NULL en perfiles históricos. No modifica sesiones programadas.';

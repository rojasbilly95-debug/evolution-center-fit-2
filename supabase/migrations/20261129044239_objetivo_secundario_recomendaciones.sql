-- Objetivo adicional opcional. No altera objetivos principales existentes,
-- asignaciones, participantes de investigación ni sesiones históricas.
ALTER TABLE public.perfiles_clientes
  ADD COLUMN IF NOT EXISTS objetivo_secundario text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'perfiles_objetivo_secundario_ck'
      AND conrelid = 'public.perfiles_clientes'::regclass
  ) THEN
    ALTER TABLE public.perfiles_clientes
      ADD CONSTRAINT perfiles_objetivo_secundario_ck
      CHECK (
        objetivo_secundario IS NULL OR (
          objetivo_secundario IN (
            'perder_grasa',
            'ganar_masa_muscular',
            'mejorar_resistencia',
            'mejorar_condicion_fisica'
          )
          AND objetivo IS NOT NULL
          AND objetivo_secundario IS DISTINCT FROM objetivo
        )
      );
  END IF;
END $$;

COMMENT ON COLUMN public.perfiles_clientes.objetivo_secundario IS
  'Meta complementaria opcional; nunca sustituye al objetivo principal ni equivale a una restricción médica.';

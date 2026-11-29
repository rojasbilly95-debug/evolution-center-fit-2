-- SOLO PARA UN PROYECTO SUPABASE DE PRUEBAS INDEPENDIENTE.
-- No ejecutar en la base de la investigación oficial.
-- Un borrador no es aprobación ni asignación, y nunca registra adherencia.

CREATE TABLE public.ecf_borradores_personalizados_prueba (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cliente_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    entrenador_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    huella_perfil TEXT NOT NULL CHECK (huella_perfil ~ '^[a-f0-9]{64}$'),
    objetivo TEXT NOT NULL,
    frecuencia_semanal SMALLINT NOT NULL CHECK (frecuencia_semanal BETWEEN 1 AND 7),
    minutos_por_sesion SMALLINT NOT NULL CHECK (minutos_por_sesion BETWEEN 15 AND 240),
    sesiones JSONB NOT NULL CHECK (jsonb_typeof(sesiones) = 'array'),
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado = 'borrador'),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (cliente_id, entrenador_id)
);

CREATE INDEX ecf_borradores_personalizados_prueba_entrenador_idx
ON public.ecf_borradores_personalizados_prueba (entrenador_id, actualizado_en DESC);

ALTER TABLE public.ecf_borradores_personalizados_prueba ENABLE ROW LEVEL SECURITY;

-- La API privada autentica y autoriza al entrenador antes de acceder.
-- No se concede ningún acceso directo de Data API a usuarios finales.
REVOKE ALL ON public.ecf_borradores_personalizados_prueba
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE
ON public.ecf_borradores_personalizados_prueba
TO service_role;

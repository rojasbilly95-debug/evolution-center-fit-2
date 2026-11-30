-- Evolution Center Fit: borradores en el proyecto Supabase actual.
-- No cambia tablas, planes vigentes ni sesiones del estudio.
-- La API autoriza EXCLUSIVAMENTE entrenadores de clientes ficticios GE
-- que NO estén registrados en participantes_estudio.
-- Un borrador nunca representa aprobación, asignación ni adherencia.

CREATE TABLE public.ecf_borradores_personalizados (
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

CREATE INDEX ecf_borradores_personalizados_entrenador_idx
    ON public.ecf_borradores_personalizados (entrenador_id, actualizado_en DESC);

ALTER TABLE public.ecf_borradores_personalizados ENABLE ROW LEVEL SECURITY;

-- Defensa doble: sin permisos directos del navegador, aunque una política RLS
-- se agregue más adelante por error. La API utiliza service_role en servidor.
REVOKE ALL ON public.ecf_borradores_personalizados
    FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE
    ON public.ecf_borradores_personalizados TO service_role;

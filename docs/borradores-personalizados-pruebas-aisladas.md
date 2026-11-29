# Fase siguiente: borradores personalizados revisables

## Qué incorpora

1. La selección inicial evita repetir dos ejercicios aeróbicos el mismo día aunque sus etiquetas musculares sean distintas.
2. El entrenador puede editar ejercicio por ejercicio: series, repeticiones, minutos, descanso en segundos e indicaciones opcionales. Todos los campos comienzan vacíos; no se inventan prescripciones.
3. Los borradores pueden copiarse en cualquier entorno. **Solo se pueden guardar en un Supabase independiente**, con configuración de Preview explícita.
4. Al guardar, el servidor verifica sesión, rol de entrenador, asignación activa, cliente ficticio GE sin inscripción en el estudio oficial, perfil verificado, huella vigente y ejercicios activos, compatibles con nivel, día, lugar y equipo.
5. La validación reconstruye los nombres y requisitos desde el catálogo del servidor. Rechaza alteraciones, repetidos del mismo tipo aeróbico por día y cantidades fuera de rango.
6. Se conserva una versión para evitar pisar un borrador modificado en otra sesión. Cambios de perfil invalidan el borrador anterior; el entrenador debe revisar y guardar una nueva versión.

**No incorpora:** aprobación, asignación de rutinas, prescripción médica, generación automática de cargas, programación de sesiones ni escritura de adherencia. Mantiene el aislamiento GE/GC.

## Protección contra escrituras en producción

Los endpoints `GET/POST /api/planes-personalizados/borrador` requieren simultáneamente:

- `VERCEL_ENV=preview` (asignado por Vercel en un despliegue Preview; **no** Production).
- `ECF_PLANES_PRUEBAS_AISLADAS=habilitado`.
- `ECF_SUPABASE_PRUEBAS_REF` con el identificador de 20 caracteres del **nuevo** proyecto Supabase de pruebas.
- `NEXT_PUBLIC_SUPABASE_URL=https://<ECF_SUPABASE_PRUEBAS_REF>.supabase.co/`.
- Clave secreta Supabase para ese proyecto, nunca el oficial, disponible solo en el servidor.

Si una condición falla, el servidor deniega el guardado. El botón de guardado también está oculto en Production. El backend únicamente autoriza a entrenadores de clientes ficticios registrados en `participantes_prueba_funcional` como `GE`, con verificación de perfil vigente y sin inscripción en `participantes_estudio`.

**No habilites estas variables en el proyecto Vercel que está conectado a la base oficial.** Prepara un proyecto Preview separado con variables propias y sin importar datos personales reales. El guardado no está validado hasta que exista ese entorno.

## Migración SQL SOLO para la base aislada

`supabase/migrations/20261129143114_borradores_personalizados_pruebas_aisladas.sql`

- Requiere previamente el esquema de base del software y las tablas `auth.users`, `usuario_roles`, `asignaciones_entrenadores`, `perfiles_clientes`, `ejercicios`, `participantes_prueba_funcional`, `participantes_estudio` y `verificaciones_perfil_entrenador` instaladas en el proyecto de pruebas.
- Crea `ecf_borradores_personalizados_prueba` sin tocar tablas existentes.
- RLS activado, sin acceso directo a `anon` ni `authenticated`; permisos restringidos a `service_role`, siempre en servidor.
- **No ejecutar sobre Supabase de producción ni sobre el estudio**. No aplicar automáticamente desde Vercel.

Antes de ejecutarla: confirma en el Dashboard el ID de proyecto correcto, ten una copia recuperable del esquema, revisa el SQL completo y valida los permisos con Supabase Database Advisors. Verificación de solo lectura en el proyecto aislado:

```sql
SELECT c.relname, c.relrowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = 'ecf_borradores_personalizados_prueba';

SELECT grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name = 'ecf_borradores_personalizados_prueba';
```

## Pruebas por completar en el Preview aislado

| Prueba | Resultado requerido |
| --- | --- |
| Production intenta POST | 403; ninguna escritura. |
| Proyecto Supabase distinto al configurado | 403; ninguna escritura. |
| Entrenador sin asignación activa | 403. |
| Cliente GC, no inscrito o perteneciente a `participantes_estudio` | 403. |
| Perfil modificado después de su verificación | 409. |
| Mixto con equipo de casa/gimnasio | Nunca permite máquinas del gimnasio el día de casa. |
| Repetición de cardio el mismo día | 422 y mensaje explicativo. |
| Guardar con prescripción incompleta | Se guarda **como borrador**, muestra pendientes, no se asigna. |
| Guardar, salir y volver | Recupera las sesiones guardadas y la versión. |
| Dos pestañas editan simultáneamente | La segunda escritura con versión antigua falla con 409. |
| Cliente cambia los días o lugar | La huella invalida el borrador anterior; necesita nueva revisión. |
| Visualización móvil a 320/360/390 px | Los controles deben caber y seguir siendo editables. |

Estas pruebas **todavía no se han ejecutado contra Supabase ni en navegador**. Solo disponemos de pruebas unitarias y compilación en esta entrega.

## Comprobaciones automáticas sin escribir datos

```bash
node --test tests/*.test.mjs
PYTHONPATH=services/ia python3 -m unittest discover -s services/ia/tests -v
npm run build
```

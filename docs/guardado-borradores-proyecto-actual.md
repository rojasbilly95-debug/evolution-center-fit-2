# Guardado de borradores en el Supabase actual — implementación gradual

El usuario no quiere crear otra base de datos. Este cambio prepara el guardado en **una tabla nueva y restringida del proyecto existente**. No modifica `participantes_estudio`, rutinas asignadas, sesiones, asistencia ni indicadores de adherencia.

## 1. Alcance seguro inicial

- La ruta `GET/POST /api/planes-personalizados/borrador` puede trabajar con `public.ecf_borradores_personalizados` del proyecto actual.
- Solo se autoriza al entrenador asignado de un cliente inscrito como `GE` en `participantes_prueba_funcional`, **nunca** inscrito en `participantes_estudio`, y con fecha de inicio alcanzada.
- El perfil debe tener verificación profesional vigente. Se conserva la huella, la versión para detectar cambios concurrentes y las validaciones de catálogo, lugar, equipo y duración.
- Guarda únicamente un **borrador**. No aprueba, asigna, programa ni registra cumplimiento.
- Los clientes del estudio oficial, incluidos GE y GC, permanecen bloqueados. El siguiente paso para habilitarlos requerirá validar aprobación y asignación, preservando el protocolo de investigación.

## 2. Migración (solo después de confirmar el proyecto correcto)

`supabase/migrations/20261130151329_borradores_personalizados_proyecto_actual.sql`

Esta migración crea únicamente `ecf_borradores_personalizados`; activa RLS y revoca el acceso del navegador (`anon`, `authenticated`). Solo la API autenticada del servidor usa `service_role`.

Antes de aplicarla, confirmar el identificador del Supabase actual, revisar el SQL completo y verificar las copias de seguridad. **Todavía no se ejecutó en una base remota**, porque la cuenta de Supabase actualmente conectada a las herramientas no contiene el proyecto Evolution Center Fit.

## 3. Activar en Vercel

Una vez creada y verificada la tabla, configurar en el proyecto Vercel correcto:

```text
ECF_BORRADORES_PROYECTO_ACTUAL=habilitado
ECF_BORRADORES_PROYECTO_REF=<ref exacto de NEXT_PUBLIC_SUPABASE_URL>
```

No cambiar `NEXT_PUBLIC_SUPABASE_URL` ni la clave privada actual. No crear variables `NEXT_PUBLIC_` con datos secretos. La API comprueba que el `ref` tenga 20 caracteres y coincida con la URL real, y exige `VERCEL_ENV=preview` o `production`. Si falta una condición, se mantiene desactivado.

## 4. Verificación funcional con Billy (GE ficticio)

1. Entrar como su entrenador y evaluar compatibilidad.
2. Completar datos de lunes a sábado, corregir nombres provisionales y pulsar **Guardar borrador**. Comprobar el mensaje con la versión.
3. Cerrar el modal, recargar y abrir de nuevo el plan: todos los días y valores deben reaparecer.
4. Editar un dato y guardar de nuevo: la versión aumenta.
5. En dos pestañas del mismo borrador, guardar primero en una y luego en la otra: la segunda debe recibir `409` y no sobrescribir.
6. Comprobar que un GC, un entrenador no asignado o cualquier participante del estudio oficial recibe `403`.
7. Consultar en Supabase que las tablas de asignaciones, sesiones y adherencia no fueron modificadas.

La prueba remota de lectura/escritura sigue **pendiente** hasta que se identifique y autorice el proyecto real de Evolution Center Fit. No habilitar la bandera antes de completar la migración y sus verificaciones.

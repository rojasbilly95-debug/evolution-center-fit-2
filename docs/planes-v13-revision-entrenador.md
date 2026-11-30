# V13 — Decisión profesional sobre un borrador guardado (sin asignación)

La V13 amplía la V12 sin cambiar de proyecto Supabase. El entrenador asignado puede **aprobar**, **solicitar cambios** o **rechazar** una versión ya guardada del plan personalizado de un cliente GE ficticio. La autorización sigue excluyendo por completo a `participantes_estudio` y a clientes GC. No se generan asignaciones, calendarios ni asistencias.

## Orden de puesta en producción

1. Confirmar que V12 funciona y que el proyecto Supabase es el proyecto correcto de Evolution Center Fit.
2. Revisar y ejecutar en **SQL Editor del proyecto actual** la migración `supabase/migrations/20261130160342_revision_borradores_entrenador_v13.sql`, después de V12, **antes** de desplegar el código V13. Es aditiva: solo añade metadatos y amplía los estados de `ecf_borradores_personalizados`; no modifica perfiles, estudio ni planes vigentes.
3. Comprobar que SQL Editor informa éxito y ejecutar las consultas de verificación de abajo.
4. Aplicar el parche V13 con `git am`, crear PR, integrar en `main` y esperar el despliegue de Vercel. No añadir ni alterar variables de entorno respecto a V12.
5. Probar únicamente con el perfil GE ficticio Billy Rojas. No realizar estas pruebas sobre clientes reales del estudio.

## Verificación de la migración en Supabase

```sql
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'ecf_borradores_personalizados'
  AND column_name IN ('estado', 'observaciones_revision', 'revisado_por',
                      'revisado_en', 'confirmacion_profesional')
ORDER BY column_name;

SELECT c.relrowsecurity AS rls_activo,
       has_table_privilege('anon', c.oid, 'SELECT') AS anon_puede_leer,
       has_table_privilege('authenticated', c.oid, 'UPDATE') AS usuarios_pueden_actualizar,
       has_table_privilege('service_role', c.oid, 'UPDATE') AS servidor_puede_actualizar
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname = 'ecf_borradores_personalizados';
```

Esperado: cinco columnas y, para la segunda consulta, `true`, `false`, `false`, `true`.

## Prueba en pantalla con Billy

1. Abrir la propuesta semanal. Se debe **recuperar** el borrador V12 al volver a entrar.
2. Con datos pendientes, «Aprobar plan» debe estar deshabilitado; comprobar el número de detalles restantes.
3. Escribir al menos diez caracteres de observaciones y pulsar **Solicitar cambios**. El estado debe cambiar a «Cambios solicitados», y quedar recuperado tras cerrar y abrir el modal.
4. Modificar un ejercicio y pulsar **Guardar borrador**; debe aumentar la versión y volver a «Pendiente de revisión». La decisión anterior ya no acredita la nueva versión.
5. Completar todos los detalles, corregir el nombre provisional y guardar. Confirmar manualmente intensidad, duración, técnica, seguridad y recuperación; entonces «Aprobar plan» debe habilitarse. Pulsarlo y confirmar «Aprobado · no asignado» incluso tras recargar.
6. Comprobar el rechazo con otra versión del borrador si es necesario, explicando el motivo. Verificar que guardar cambios restablece el estado a borrador.
7. Con dos pestañas abiertas, revisar el mismo borrador en una y tratar de revisarlo en la otra: la segunda debe recibir un conflicto `409`, no sobrescribir el resultado.
8. Verificar que ninguna decisión ha creado un plan vigente ni cambiado los datos del estudio. El estado «Aprobado» de V13 es **aprobación profesional del borrador**, nunca asignación.

## Controles del servidor

- Solo un entrenador autenticado y asignado, vinculado a un GE **ficticio** vigente y profesionalmente verificado, accede a la revisión.
- La API toma las sesiones **de la base de datos**, reconstruye los ejercicios desde el catálogo activo y valida la huella del perfil; ignora el plan enviado desde el navegador.
- Las aprobaciones exigen cero campos pendientes, ningún nombre «variante N» sin resolver y una confirmación profesional explícita. La duración por repeticiones sigue siendo aproximada y exige revisión humana.
- «Solicitar cambios» y «Rechazar» exigen motivos escritos, aunque el plan tenga datos incompletos.
- Los estados y las observaciones se guardan con fecha, entrenador y versión. Una nueva edición guardada restablece el estado a `borrador`, y los cambios simultáneos se detectan por número de versión.
- El acceso directo del navegador a esta tabla permanece revocado (RLS habilitada; únicamente `service_role` del servidor).

## Límites y siguiente versión

La tabla conserva la **última decisión** asociada a la versión actual; no es todavía un libro de auditoría histórico. V13 no habilita la asignación. Para V14 hará falta un flujo de asignación que acepte exclusivamente una versión aprobada vigente y que registre cuándo y a qué cliente se activó, sin tocar la cohorte oficial del estudio sin autorización expresa.

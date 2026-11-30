# V14 · Asignación protegida del plan personalizado aprobado

## Qué incorpora

- El entrenador puede asignar **solo una versión V13 aprobada, completa y verificada** a un cliente ficticio del grupo GE.
- La asignación crea un registro independiente e inmutable (`ecf_planes_personalizados_asignados`) con todas las sesiones y ejercicios aprobados; no utiliza las tablas del estudio oficial.
- «Mi rutina» del cliente y «Seguimiento» del entrenador muestran los días, ejercicios, series, repeticiones, descansos e indicaciones de la asignación vigente.
- La base de datos bloquea dobles asignaciones personalizadas vigentes y la edición del borrador que originó la asignación. La función transaccional comprueba la versión bajo bloqueo de fila.
- No se generan aún fechas de entrenamiento, asistencias ni registros de progreso. Es la siguiente etapa: conectar **programación y seguimiento** de sesiones personalizadas sin afectar el estudio.

## Despliegue sobre el proyecto actual

1. Comprobar que V12 y V13 ya están en `main` y sus migraciones se ejecutaron con éxito.
2. Aplicar el parche V14 en una nueva rama basada en `main` (mediante `git am`).
3. En **Supabase SQL Editor**, proyecto `evolution-center-fit-2`, ejecutar **el archivo completo** `supabase/migrations/20261130225851_asignacion_planes_personalizados_v14.sql`. Confirmar `Success. No rows returned`. No copiar solo la sentencia `CREATE TABLE`.
4. Crear el pull request V14, revisarlo, unirlo a `main`, confirmar que el despliegue de Vercel figure como **Production / Ready**. La migración debe preceder al despliegue del código.
5. No se requieren variables de entorno nuevas si V12/V13 ya funcionan. Mantener las dos banderas `ECF_BORRADORES_PROYECTO_ACTUAL` y `ECF_BORRADORES_PROYECTO_REF` existentes, sin publicar secretos.

## Comprobación funcional segura

1. Entrar como entrenador asignado a un **cliente GE ficticio ajeno a `participantes_estudio`**. No probar sobre un participante del estudio real.
2. En «Preparar entrenamiento», completar el borrador V13 (sin pendientes de series, duración, descansos o nombres provisionales), guardar y aprobar con la confirmación profesional.
3. En «V14 · Asignación del plan personalizado», marcar confirmación y pulsar **«Asignar plan aprobado al cliente»**. Debe mostrarse «Plan vigente» y no ofrecer segunda asignación.
4. Cerrar sesión, entrar como el cliente GE ficticio y verificar «Mi rutina». Confirmar días, ejercicios y datos de la versión aprobada.
5. Volver a entrar como entrenador, verificar «Seguimiento» y recargar «Preparar entrenamiento»; debe recuperar el estado asignado sin permitir sobrescribir el borrador.
6. Confirmar que los datos y sesiones del estudio oficial no cambiaron. No presionar botones antiguos de programación en este plan personalizado: V14 no programa fechas.

## Límites y seguridad

La verificación de relación activa, rol, condición ficticia GE, exclusión de `participantes_estudio`, perfil vigente, catálogo y revisión aprobada se vuelve a realizar en el servidor. Un RPC PostgreSQL asegura que el contenido aprobado sea exactamente el que se asigna, pese a solicitudes concurrentes. La tabla tiene RLS activo y permisos de navegador revocados; solo el servidor con `service_role` puede leer/asignar.

**No probado con conexión a la base de producción** durante el desarrollo. No afirmar que V14 está operativo hasta ejecutar la migración, completar el despliegue y pasar la comprobación funcional.

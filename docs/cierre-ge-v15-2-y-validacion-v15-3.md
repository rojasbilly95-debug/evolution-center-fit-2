# GE ficticio — cierre de V15.2 y activación controlada de V15.3

## Estado de partida

- V14: plan aprobado e inmutable (Billy, versión 10).
- V15.2: 4 sesiones programadas para el 7, 8, 10 y 12 de diciembre de 2026.
- V15.2.1: vistas profesional de entrenador y cliente disponibles.
- Las sesiones futuras no son realizadas, ausencias ni registros de ejercicio.
- **Nunca utilizar GE o GC oficiales para las pruebas funcionales.**

## V15.2 — comprobaciones de SQL de solo lectura

Ejecuta estos bloques **en el proyecto Supabase correcto**, sin modificar datos.
No uses la base de datos de otro proyecto. Las pruebas de interfaz
deben realizarse en producción con cuentas de prueba.

### 1. Estructura, permisos y RLS

~~~sql
SELECT
  to_regclass('public.ecf_sesiones_personalizadas_v15') IS NOT NULL AS tabla_ok,
  to_regprocedure('public.ecf_programar_sesiones_personalizadas_v15(uuid,uuid,date,integer,jsonb)')
    IS NOT NULL AS rpc_ok,
  (SELECT relrowsecurity FROM pg_class
   WHERE oid = 'public.ecf_sesiones_personalizadas_v15'::regclass) AS rls_activo,
  has_table_privilege('anon','public.ecf_sesiones_personalizadas_v15','SELECT') AS anon_lee,
  has_table_privilege('authenticated','public.ecf_sesiones_personalizadas_v15','INSERT') AS cliente_inserta,
  has_function_privilege('authenticated',
    'public.ecf_programar_sesiones_personalizadas_v15(uuid,uuid,date,integer,jsonb)','EXECUTE')
    AS cliente_ejecuta_rpc;
~~~

Esperado: tabla/RPC/RLS = true; anon/cliente/cliente_RPC = false.

### 2. Duplicados y separación del estudio

~~~sql
SELECT plan_asignado_id, fecha_programada, count(*) AS repeticiones
FROM public.ecf_sesiones_personalizadas_v15
GROUP BY plan_asignado_id, fecha_programada
HAVING count(*) > 1;

SELECT count(*) AS sesiones_de_participantes_oficiales
FROM public.ecf_sesiones_personalizadas_v15 AS s
JOIN public.ecf_planes_personalizados_asignados AS p ON p.id = s.plan_asignado_id
JOIN public.participantes_estudio AS e ON e.cliente_id = p.cliente_id;
~~~

Esperado: primera consulta, 0 filas; segunda, 0.

### 3. Estado de las cuatro sesiones de Billy

Reemplaza el UUID de ejemplo por el identificador real de Billy si fuera distinto.

~~~sql
SELECT s.fecha_programada, s.dia_semana,
       to_char(s.hora_programada,'HH24:MI') AS hora_lima, s.estado
FROM public.ecf_sesiones_personalizadas_v15 s
JOIN public.ecf_planes_personalizados_asignados p ON p.id = s.plan_asignado_id
WHERE p.cliente_id = '02c90010-ce59-418a-8568-02ce45d3b9cf'::uuid
  AND p.estado = 'vigente'
  AND s.fecha_programada BETWEEN '2026-12-07' AND '2026-12-13'
ORDER BY s.fecha_programada;
~~~

Esperado: exactamente 4 filas (lunes 18:00, martes 18:00, jueves 18:00,
sábado 09:00), todas con estado \`programada\` antes de su ejecución.

## V15.2 — pruebas de interfaz obligatorias

| Prueba | Cómo comprobar | Resultado esperado |
| --- | --- | --- |
| Repetición sin duplicados | Entrenador vuelve a programar mismas fechas/horas | 0 creadas; count SQL sigue igual |
| Conflicto de horario | Entrenador repite fecha cambiando una hora | Rechazo sin sobrescribir |
| Permisos del cliente | Cliente intenta invocar programación | 403; no se modifica la agenda |
| Permisos de otro entrenador | Cuenta diferente intenta gestionar plan ajeno | 403; sin cambios |
| Persistencia | Cliente cierra sesión, vuelve a ingresar y recarga | Las 4 sesiones continúan |
| Calendario | Vista mes/lista y filtros | 4 programadas, 0 realizadas |
| Ausencia | Llega un día sin registro | No marcar ausencia automáticamente |

No considerar V15.2 cerrada hasta tener evidencias de estos resultados
(capturas y salida SQL), además de las pruebas de Node.

## V15.3 — nuevo registro de ejecución GE ficticio

Se agrega, sin alterar sesiones del estudio:

1. Tabla \`ecf_ejecuciones_personalizadas_v153\`, una por sesión programada.
2. Registro por ejercicio de series/repeticiones, minutos, omisiones y notas.
3. Fechas reales de inicio y envío generadas en el servidor.
4. Auditoría append-only \`ecf_eventos_ejecucion_v153\`.
5. Vista \`/cliente/sesion/[sesionId]\`, enlazada desde el calendario.
6. Estados de ejecución \`en_curso\` y \`enviada\`; la segunda se presenta como
   **Pendiente de revisión**, nunca como realizada.

### Orden de despliegue

1. Comprobar nuevamente las evidencias V15.2.
2. Aplicar \`supabase/migrations/20261201133218_ejecucion_ge_v15_3.sql\` al
   proyecto Supabase correcto **antes de publicar V15.3**.
3. Verificar tablas, RLS, privilegios y RPC sin insertar datos.
4. Desplegar el código de la rama V15.3 solo después de comprobar la migración.
5. Probar ejecución con fechas válidas de un cliente ficticio, no con
   participantes oficiales ni adelantando fraudulentamente las cuatro sesiones
   de Billy. Los casos de fecha/hora deben cubrirse con pruebas automatizadas
   y reloj controlado en un entorno aislado.
6. Verificar inicio idempotente, guardado, envío irreversible para el cliente,
   cierre de sesión y recuperación del registro.

### Consulta de seguridad después de aplicar V15.3

~~~sql
SELECT
  to_regclass('public.ecf_ejecuciones_personalizadas_v153') IS NOT NULL AS ejecuciones_ok,
  to_regclass('public.ecf_eventos_ejecucion_v153') IS NOT NULL AS auditoria_ok,
  to_regprocedure('public.ecf_registrar_ejecucion_ge_v153(uuid,uuid,text,jsonb,integer,boolean,text)')
    IS NOT NULL AS rpc_ok,
  has_table_privilege('anon','public.ecf_ejecuciones_personalizadas_v153','SELECT') AS anon_lee,
  has_table_privilege('authenticated','public.ecf_ejecuciones_personalizadas_v153','UPDATE')
    AS cliente_modifica_directamente,
  has_function_privilege('authenticated',
    'public.ecf_registrar_ejecucion_ge_v153(uuid,uuid,text,jsonb,integer,boolean,text)',
    'EXECUTE') AS cliente_ejecuta_rpc;
~~~

Esperado: tres primeros true, tres últimos false.

## Nota para GC

V15.3 registra el entrenamiento **solo del GE ficticio**. Cuando se pruebe
GC, debe existir un flujo convencional de registro con las **mismas definiciones
de asistencia, cumplimiento y continuidad**, pero sin evaluación/recomendación
IA habilitada para GC. La incorporación de GC oficial a las métricas exige
validar la metodología y las fechas autorizadas del estudio.

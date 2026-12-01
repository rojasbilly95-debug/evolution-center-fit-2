# Evolution Center Fit 2.0 — GE V15.4 · Supervisión del entrenador

## Alcance controlado

- Solo GE **ficticio** en `participantes_prueba_funcional`, nunca GE/GC oficiales de `participantes_estudio`.
- Un registro del cliente en estado `enviada` NO cuenta como realizado hasta que el entrenador autorizado lo valide.
- La validación exige una ejecución enviada; cuando el cliente reporta molestias, exige al menos una incidencia documentada de tipo `molestias`.
- Permite registrar incidencias y cancelar o reprogramar sesiones futuras **sin ninguna ejecución iniciada**.
- La reprogramación conserva el mismo día semanal aprobado; cambia fecha y/o hora, nunca ejercicios ni versión de la rutina.
- Una auditoría append-only conserva el antes/después de validaciones, incidencias y cambios de agenda.
- V15.5 será la única responsable de calcular adherencia exclusivamente a partir de sesiones verificadas.

## Orden de despliegue (obligatorio)

1. Partir de un `main` que ya contenga el merge de V15.3 (#51). Crear una rama nueva para V15.4.
2. Aplicar el parche V15.4 en esa rama, sin tocar otros cambios propios.
3. Ejecutar las pruebas automatizadas de la rama y revisar el diff.
4. En el Supabase correcto, ejecutar `supabase/migrations/20261201165722_supervision_entrenador_ge_v15_4.sql` **una sola vez** mediante SQL Editor (al igual que en V15.3). No pegar credenciales ni contraseñas.
5. Ejecutar la consulta de verificación de solo lectura indicada abajo.
6. Hacer commit y push de la rama. Crear PR, revisar y desplegar en Vercel.
7. Probar con entrenador autorizado y cliente ficticio. No realizar acciones de cancelación/reprogramación sobre las cuatro sesiones ya validadas de Billy.

## SQL de solo lectura tras la migración

```sql
SELECT
  to_regclass('public.ecf_validaciones_ejecucion_ge_v154') IS NOT NULL AS tabla_validaciones,
  to_regclass('public.ecf_incidencias_supervision_ge_v154') IS NOT NULL AS tabla_incidencias,
  to_regclass('public.ecf_auditoria_supervision_ge_v154') IS NOT NULL AS tabla_auditoria,
  to_regprocedure('public.ecf_supervisar_sesion_ge_v154(uuid,uuid,text,text,text,date,time without time zone)') IS NOT NULL AS funcion_supervision,
  has_function_privilege('anon', 'public.ecf_supervisar_sesion_ge_v154(uuid,uuid,text,text,text,date,time without time zone)', 'EXECUTE') AS rpc_anonima,
  has_function_privilege('authenticated', 'public.ecf_supervisar_sesion_ge_v154(uuid,uuid,text,text,text,date,time without time zone)', 'EXECUTE') AS rpc_cliente_directa,
  has_function_privilege('service_role', 'public.ecf_supervisar_sesion_ge_v154(uuid,uuid,text,text,text,date,time without time zone)', 'EXECUTE') AS rpc_servidor;
```

Esperado: `tabla_*` y `funcion_supervision = true`, `rpc_anonima = false`, `rpc_cliente_directa = false`, `rpc_servidor = true`.

## Pruebas funcionales de V15.4

| Escenario | Resultado exigido |
| --- | --- |
| Entrenador3 sin Billy asignado | No puede ver el seguimiento ni operar la API V15.4. |
| Entrenador asignado, antes de la ejecución de V15.3 | Cero registros por revisar; las cuatro sesiones programadas siguen intactas. |
| Cliente inicia y **envía** una sesión válida V15.3 | La sesión aparece «Pendiente de revisión» y no «Realizada». |
| Entrenador registra incidencia | Se conserva la descripción, tipo, fecha y actor, sin modificar el estado de ejecución. |
| Entrenador verifica ejecución enviada | Una validación única; la sesión pasa a `realizada`; en el calendario aparece «Realizada». |
| Cliente intenta editar registro validado | Registro de solo lectura; API V15.3 bloquea nuevos cambios. |
| Entrenador repite validación | No añade una segunda validación ni una segunda auditoría. |
| Cliente reportó molestias sin incidencia | La validación se rechaza hasta documentar el reporte. |
| Entrenador cancela sesión futura SIN ejecución | Estado `cancelada`, motivo e historial preservados. |
| Entrenador reprograma sesión futura SIN ejecución | Fecha/hora nuevas, misma rutina y mismo día semanal, historial antes/después. |
| Sesión iniciada, pasada, fecha en conflicto o día incorrecto | Reprogramación/cancelación rechazadas sin mutación. |
| Participante del estudio oficial GE/GC | API y función bloquean operaciones de supervisión GE ficticia. |

**Limitación temporal:** la prueba completa de validación positiva depende de una sesión V15.3 auténticamente iniciada y enviada. Las cuatro sesiones originales de Billy son el 7, 8, 10 y 12 de diciembre de 2026. No alterar sus fechas ni simular registros de estudio. El despliegue de V15.4 puede hacerse antes, pero no se considera aceptado de extremo a extremo hasta completar estos escenarios.

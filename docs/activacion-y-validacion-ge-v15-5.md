# Evolution Center Fit 2.0 — GE V15.5: adherencia y progreso verificables

## Alcance y estado inicial

- Solo GE de la **prueba funcional**, nunca GE ni GC del estudio oficial.
- Preserva la rutina V14, la programación V15.2, los registros V15.3 y la supervisión V15.4.
- El nuevo cálculo es **de consulta**: no escribe porcentajes, estadísticas ni asistencia en tablas oficiales.
- Incorpora un **registro inmutable de ausencias confirmadas** para que la asistencia no sea 100 % por falta de un denominador válido.
- Los resultados son descriptivos y provisionales; no reemplazan la operacionalización final de la tesis.

## Fórmulas, inclusión y exclusión

1. **Asistencia confirmada (%)** = 100 × `ejecuciones V15.3 enviadas y validadas V15.4` / (`esas ejecuciones` + `ausencias confirmadas V15.5`). Si no hay resultados confirmados: **Sin datos**, nunca 0 % ni 100 %.
2. **Cumplimiento de ejercicios (%)** = 100 × promedio de `min(1, dosis real / dosis prescrita)` de cada ejercicio con objetivo mensurable de una sesión **validada**. Para fuerza/repeticiones se compara la suma real de repeticiones con `series × repeticiones`; para tiempo se comparan los minutos. Omitidos = 0. No se suman minutos y repeticiones entre sí ni se compensa una omisión con excedentes. Sesiones con ejercicios inconsistentes se excluyen de esta dimensión y se notifica su cantidad.
3. **Continuidad**: número de semanas con al menos una ejecución validada y última racha de semanas calendario consecutivas con esa evidencia. No se infiere inasistencia en semanas sin datos.
4. **Cobertura**: se muestra por separado la cantidad de sesiones con desenlace confirmado frente a las programadas no canceladas. Las pendientes y futuras no se cuentan como resultados.

Nunca se interpreta una sesión `programada`, `en_curso`, `enviada` sin validar, vencida sin resolver o `cancelada` como ausencia ni como realización. Una fila con estado `realizada` solo cuenta si coincide con su ejecución enviada **y** con el registro de validación V15.4. Una fila con estado `ausente` exige su prueba append-only V15.5.

## Instalación (manual, sin tocar sesiones existentes)

1. Partir de `main` **después de fusionar V15.4** y abrir una nueva rama `feat/ge-v15-5-adherencia-progreso`.
2. Aplicar el parche de V15.5 con `git apply --check --index` y luego `git apply --index`.
3. Leer en Bloc de notas el archivo `supabase/migrations/20261201172724_asistencia_ge_v15_5.sql`, copiar su contenido completo y pegarlo en Supabase SQL Editor. Evitar sustituir datos o repetir el SQL: `CREATE TABLE` fallará en ejecuciones duplicadas.
4. Antes de publicar el frontend, comprobar las nuevas autorizaciones con la consulta siguiente (solo lectura).

```sql
SELECT
  to_regclass('public.ecf_ausencias_confirmadas_ge_v155') IS NOT NULL AS tabla_ausencias,
  (SELECT relrowsecurity FROM pg_class
   WHERE oid = to_regclass('public.ecf_ausencias_confirmadas_ge_v155')) AS rls_ausencias,
  has_table_privilege('anon', 'public.ecf_ausencias_confirmadas_ge_v155', 'SELECT') AS lectura_anonima,
  has_table_privilege('authenticated', 'public.ecf_ausencias_confirmadas_ge_v155', 'INSERT') AS insercion_directa,
  has_function_privilege('anon',
    'public.ecf_confirmar_ausencia_ge_v155(uuid,uuid,text)', 'EXECUTE') AS rpc_anonimo,
  has_function_privilege('authenticated',
    'public.ecf_confirmar_ausencia_ge_v155(uuid,uuid,text)', 'EXECUTE') AS rpc_cliente,
  has_function_privilege('service_role',
    'public.ecf_confirmar_ausencia_ge_v155(uuid,uuid,text)', 'EXECUTE') AS rpc_servidor;
```

Esperado: las dos primeras columnas `true`; las cuatro siguientes `false`; última `true`.

5. Crear PR, comprobar build/CI, fusionar y esperar Vercel `Ready` en producción.

## Pruebas sin alterar las 4 sesiones de Billy

- Con fecha actual `01/12/2026`, sus cuatro sesiones del 07, 08, 10 y 12 de diciembre deben seguir `programada` y aparecer con horario original en Lima.
- El panel nuevo de GE V15.5 debe mostrar `Sin datos` para asistencia/cumplimiento/continuidad, **0 resultados confirmados**, **0 ausencias** y cuatro resultados por resolver.
- Entrenador3 sin relación activa sigue viendo `Cliente no disponible`; no debe ver las métricas de Billy.
- El cliente únicamente ve su propio panel. No puede llamar al RPC de confirmar ausencias.
- El panel no debe aparecer para usuarios del **estudio oficial** (GE o GC), aun si existiera un plan ajeno a este flujo.
- No ejecutar aún acciones reales de cancelar/reprogramar/confirmar ausencia/validar sobre las cuatro sesiones programadas para diciembre: no hay autorización para adulterar la evidencia.

## Pruebas funcionales pendientes (ambiente aislado o fechas legítimas)

1. Tras el inicio permitido en Lima, registrar ejercicios y enviar la ejecución; antes de validación, indicadores siguen sin contarla como realizada.
2. El entrenador verifica (y registra antes la incidencia de molestias si corresponde); solo entonces aumenta la asistencia y aparece el cumplimiento de dosis.
3. Confirmar una ausencia **solo después** del final previsto de la sesión más treinta minutos, sin ninguna ejecución. Exige motivo de 5–500 caracteres y confirmación explícita. Un reintento no duplica la evidencia. No confundir esto con una ausencia inferida automáticamente.
4. Comprobar las dos operaciones rechazadas: intentar marcar ausencia antes de la hora y marcar ausencia con ejecución existente.
5. Repetir pruebas como entrenador no asignado y como cliente; la API y el RPC deben rechazarlos aunque manipulen identificadores.
6. Verificar reportes semanales, recargas de sesión, persistencia, móvil, errores de red, permisos y separación con los datos oficiales antes del cierre integral.

## Advertencias científicas

- Estas métricas son **operativas/provisionales** hasta que los instrumentos de tesis, ventanas de observación y reglas de ausencia/cancelación estén aprobados. No mezclar con resultados estadísticos oficiales.
- El cumplimiento de ejercicios mide dosis reportadas por el cliente **y validadas por el entrenador**, no intensidad fisiológica ni seguridad clínica.
- La última racha de semanas verificadas no es una inferencia sobre períodos que carezcan de observación.
- Las notas de molestias no se incluyen en la visualización de indicadores ni se exportan a estadísticas.

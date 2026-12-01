# GE ficticio — comprobación V15.2 del calendario personalizado

## Alcance y separación de datos

- Cliente de prueba: Billy Rojas (grupo GE **ficticio**). Entrenador: su entrenador asignado y activo.
- V14: plan personalizado, versión profesional aprobada y asignada.
- V15.1: vista **Mi rutina**. V15.2: programación de fechas y horas de Lima.
- **No usar participantes oficiales, ni del GE ni del GC, para estas pruebas.**
- V15.2 escribe solo en `ecf_sesiones_personalizadas_v15`; no registra ejercicio ejecutado, asistencia, series, sesiones completadas ni resultados de la tesis.

## Instalación y comprobación previa

1. Confirmar que V14 y la vista V15.1 funcionan en **Production**.
2. Abrir SQL Editor **del proyecto Supabase correcto** y ejecutar la migración
   `supabase/migrations/20261201003512_calendario_planes_personalizados_ge_v15_2.sql`.
   Hacerlo **antes** de desplegar el código V15.2.
3. Verificar sin insertar datos:

```sql
SELECT
  to_regclass('public.ecf_sesiones_personalizadas_v15') IS NOT NULL AS tabla_v15_2,
  to_regprocedure('public.ecf_programar_sesiones_personalizadas_v15(uuid,uuid,date,integer,jsonb)') IS NOT NULL AS funcion_v15_2,
  has_table_privilege('anon', 'public.ecf_sesiones_personalizadas_v15', 'SELECT') AS lectura_anon,
  has_table_privilege('authenticated', 'public.ecf_sesiones_personalizadas_v15', 'INSERT') AS escritura_directa_cliente;
```

Esperado: `true`, `true`, `false`, `false`.

## Recorrido positivo

| Paso | Acción | Resultado esperado |
| --- | --- | --- |
| 1 | Entrenador → Billy Rojas → Seguimiento | Muestra el plan aprobado V14 y la sección V15.2. |
| 2 | Elegir el **próximo lunes**, 2 semanas y horas para lunes/martes/jueves/sábado | Vista previa de 8 sesiones, sin guardarlas todavía. |
| 3 | Pulsar **Programar 8 sesiones** | Confirmación: 8 creadas; listado de fechas y horas. |
| 4 | Entrar con Billy Rojas → `/cliente` | Ya no aparece «no tienes plan»; hay calendario y próximo entrenamiento. |
| 5 | En calendario, cambiar mes, filtrar, alternar lista/cuadrícula | Coinciden las 8 fechas, horarios, estados **Programada**. |
| 6 | En `/cliente/mi-rutina` | Ejercicios aprobados intactos, próxima fecha real y enlace al calendario. |
| 7 | Cerrar sesión, volver a entrar y recargar | Se mantienen las fechas: provienen de la base de datos, no del navegador. |
| 8 | Repetir **la misma** programación desde entrenador | Indica que ya existían; **no duplica** sesiones. |

## Casos negativos (sin tocar datos oficiales)

| Comprobación | Resultado esperado |
| --- | --- |
| Poner fecha distinta de lunes | Bloqueo antes de guardar. |
| Dejar una hora vacía | Bloqueo antes de guardar. |
| Seleccionar una fecha pasada | API rechaza; no se crean sesiones. |
| Repetir fechas programadas cambiando una hora | API rechaza conflicto; **no sobrescribe** el horario original. |
| Acceder con cliente a la interfaz de entrenador | Acceso denegado. |
| Intentar programar desde cuenta de otro entrenador | Sin autorización. |
| Cambiar de mes y usar filtros sin registros | La interfaz muestra ausencia de datos; no inventa asistencias. |

## Revisión de coherencia profesional

- Confirmar que días, modalidad (virtual/presencial) y lugar coincidan con el perfil real del cliente.
- Confirmar que el horario por día es posible y que el entrenador puede supervisarlo.
- Revisar cada indicación profesional; el borrador de prueba anterior mostraba una instrucción de *marcha en el sitio* dentro de *puente de glúteos*. **No se corrige automáticamente la versión ya aprobada**: requiere un nuevo ciclo de revisión/versionado.
- El máximo de 60 minutos es una **restricción**, no una obligación de llenarlos. Los minutos estimados no incluyen automáticamente calentamiento, recuperación, desplazamientos ni todos los cambios.
- Los días no programados no cuentan como ausencias y las sesiones programadas no cuentan como realizadas.

## Lo que se probará después (V15.3 y siguientes)

1. Registrar **inicio y cierre real** de sesión GE (con hora, autor y auditoría).
2. Capturar ejercicios ejecutados, series/repeticiones/minutos, esfuerzo y molestias sin alterar la prescripción aprobada.
3. Permitir al entrenador confirmar la ejecución, corregir incidencias y reprogramar/cancelar fechas futuras con trazabilidad.
4. Calcular progreso real **solo con registros confirmados**, separado de las métricas oficiales del estudio.
5. Integrar el calendario general del entrenador, avisos y verificaciones móviles/accesibilidad.

**No declarar el flujo completo probado hasta terminar las etapas siguientes y validar la migración en Supabase real.**

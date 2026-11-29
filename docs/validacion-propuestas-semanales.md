# Validación de propuestas semanales — Evolution Center Fit 2.0

## Alcance de esta entrega

- Los ejercicios declarados en el catálogo deben clasificarse como `fuerza`, `cardio` o `movilidad` por un administrador. Los ejercicios anteriores pueden reclasificarse desde la pantalla de edición si su edición está permitida.
- El catálogo muestra un diagnóstico **parcial** de cobertura de rutinas publicadas por objetivo y frecuencia; no mide elegibilidad individual.
- Si el motor encuentra **0 rutinas elegibles** o no hay rutinas completas, la ficha del entrenador presenta un **borrador de ejercicios por día** según el perfil verificado, los días elegidos, el lugar físico, el equipo declarado y el nivel.
- El borrador puede ajustarse en pantalla y copiarse. **No se guarda, publica ni asigna**; el entrenador aún debe preparar una rutina completa (ejercicios, orden, series, repeticiones, descansos e intensidad cuando corresponda) y validarla.
- La prueba funcional del grupo experimental mantiene **solo lectura**. Ninguna ruta de aprobación, revisión o asignación se habilita por este cambio.

## Casos automáticos comprobables sin base de datos

Ejecutar desde el proyecto:

```bash
node --test tests/*.test.mjs
npx eslint app/administrador/catalogo/page.tsx app/administrador/catalogo/ejercicios/page.tsx app/api/recomendaciones/evaluar/route.ts app/entrenador/clientes/boton-recomendar.tsx app/entrenador/clientes/propuesta-semanal.tsx app/entrenador/clientes/ventana-seguimiento.tsx lib/entrenamiento/propuesta-semanal.ts
npm run build
```

Los tests incluyen: cuatro días no consecutivos, gimnasio con acompañamiento virtual, casa/gimnasio con equipos independientes, suspensión ante limitaciones, objetivo aeróbico y de fuerza, catálogo insuficiente, niveles avanzados no admisibles, días inválidos, duración de 15 minutos, alternativas con más de 50 ejercicios, y ausencia de prescripción/aprobación automática.

## Pruebas integrales pendientes en un entorno independiente

**No ejecutar estas pruebas de escritura en la base del estudio ni con participantes reales.** Requieren un proyecto Supabase de ensayo, usuarios ficticios, migraciones revisadas, una implementación de Next.js de ensayo y, para evaluación real, FastAPI disponible.

| Escenario | Resultado esperado |
| --- | --- |
| Perfil GE de prueba, grasa, principiante, cuatro días L/M/J/S, gimnasio, 60 min | Respeta cuatro días, identifica fuerza + cardio del catálogo si existen, nunca asigna automáticamente. |
| Día marcado virtual pero lugar gimnasio | Usa solo los equipos confirmados para el gimnasio. |
| Mixto: lunes en casa con bandas; jueves gimnasio con máquinas | Separa lugares, equipo y modalidad; no traslada una máquina al domicilio. |
| Perfil con limitaciones o conversación pendiente | No genera ejercicios hasta revisión profesional. |
| Catálogo sin cardio para perder grasa | Advierte explícitamente que faltan opciones y marca catálogo insuficiente. |
| Cero rutinas publicadas, pero ejercicios activos | Devuelve borrador orientativo, muestra cero rutinas evaluadas. |
| Rutina con 82/100, no elegible | Debe seguir siendo no elegible; no permite aprobar ni asignar por puntaje. |
| Cliente GC / GE fuera de intervención / GE de prueba | Mantiene las restricciones de investigación actuales. |
| Entrenador prueba solicitar ajustes y luego aprobar/asignar en ensayo aislado | Debe persistir la decisión, respetar permisos y reflejar el nuevo estado sin duplicados. **Aún no comprobado integralmente.** |
| Pantallas a 320, 360 y 390 px | Sin desplazamiento horizontal del panel y controles accesibles. **Revisión visual pendiente.** |
| Concurrencia: cambio de perfil tras verificación o aprobación | Deben invalidarse revisiones desactualizadas y bloquearse asignaciones incoherentes. **Validación integral pendiente.** |

## Pendiente para cerrar las seis brechas

1. Ampliar y verificar **datos reales** del catálogo por objetivo, nivel, frecuencia, lugar y equipo. El código no fabrica ejercicios inexistentes.
2. Implementar persistencia de un **plan personalizado estructurado**: sesiones, ejercicios, series, repeticiones, pausas, progresión, versionado y estado de validación. Requiere diseño de esquema y migración revisada.
3. Añadir edición por día/ejercicio **persistente**, con autorización, historial, validaciones y detección de cambios en el perfil.
4. Probar la secuencia solicitud de ajustes → corrección → aprobación → asignación, en base aislada; nunca saltar las restricciones GE/GC.
5. Ejecutar pruebas de extremo a extremo con roles reales ficticios y validar errores/red intermitente.
6. Revisar visualmente con un teléfono o emulador; el cambio de overflow es solo un primer ajuste.

**No confundir:** compilación y tests de la lógica determinista no demuestran que los flujos con Supabase, FastAPI y el navegador funcionen integralmente.

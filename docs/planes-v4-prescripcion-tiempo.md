# V4 · Editor de borradores por tipo de ejercicio y tiempo verificable

## Alcance

- El editor semanal del entrenador agrupa las sesiones en días desplegables para reducir el desplazamiento en móviles.
- Para fuerza el entrenador escoge si documenta **series y repeticiones** o **series y minutos totales** (útil cuando decide registrar una actividad isométrica por tiempo). No se infiere el modo a partir del nombre del ejercicio ni se generan cifras de prescripción.
- Para actividad aeróbica se solicitan minutos totales y, si procede, la pausa entre intervalos. Para movilidad se solicitan minutos totales. Las indicaciones siguen siendo libres y opcionales.
- Los números se introducen sin controles de incremento por desplazamiento accidental del ratón.
- Cada día muestra minutos contabilizados, ejercicios aún sin tiempo completo y si hubo estimaciones.
- El texto copiado diferencia las formas de prescripción; no imprime `? series` o `? repeticiones` para ejercicios que se registran por minutos.
- Los nombres provisionales del catálogo (por ejemplo, `variante 11`) se señalan para revisión, sin alterar IDs ni datos del catálogo.

## Tiempo por sesión

1. Si el entrenador ha declarado minutos totales para un ejercicio, se utiliza esa duración, **incluidas las pausas**.
2. Para fuerza por repeticiones, cuando hay series, repeticiones y descanso entre series, el sistema calcula orientativamente `series × repeticiones × 3 segundos + (series − 1) × descanso`.
3. Si ambos datos existen, se contabiliza el **mayor**; un valor declarado no oculta una estimación superior.
4. Si faltan datos, el día muestra cuántos ejercicios siguen sin un tiempo contabilizable y la validación registra pendientes.
5. Se rechaza un borrador cuyo tiempo contabilizado (declarado o estimado) excede el máximo por sesión que el cliente indicó.

**Limitación:** 3 segundos por repetición es una aproximación ilustrativa, no una recomendación de cadencia. El total no contempla calentamiento, transiciones, pausas adicionales ni otras actividades. Un valor inferior al límite **no** demuestra que la sesión sea viable ni segura; exige revisión profesional.

## Compatibilidad y aislamiento

- El servidor recalcula todos los ejercicios desde el catálogo, conserva la comprobación de identidad/rol/asignación y no confía en nombres ni equipos enviados por el cliente.
- Los borradores V3 sin campo `modo` se interpretan según la categoría ya verificada: fuerza por repeticiones y aeróbico/movilidad por tiempo.
- `modo` se conserva en el JSON del borrador, sin cambiar columnas SQL ni requerir una migración nueva.
- Guardado solo en Preview aislado autorizado, **nunca** en Production; aprobación, asignación y programación automática siguen deshabilitadas en prueba funcional.
- No se modifica ningún dato del estudio GE/GC ni las sesiones existentes.
- La clasificación por impacto y contraindicaciones sigue pendiente de metadatos explícitos en el catálogo. **No** se supone que un ejercicio sea seguro por su nombre o por la ausencia de limitaciones declaradas.

## Verificaciones automáticas

```bash
node --test tests/*.test.mjs
PYTHONPATH=services/ia python3 -m unittest discover -s services/ia/tests -v
npx next typegen
npx tsc --noEmit
npm run build
```

## Pruebas manuales por hacer (sin modificar producción)

- En 320, 360 y 390 px abrir el seguimiento, desplegar días, cambiar fuerza a modo tiempo, completar y borrar campos sin desplazamiento horizontal.
- Comprobar que el texto copiado se distingue por fuerza/aeróbico y que aparece el resumen de cada día.
- Confirmar que los intentos de guardar en producción siguen bloqueados y que la revisión/asignación no se activan.
- Cuando exista Preview aislado, validar creación y recuperación de borradores y la compatibilidad de los V3 anteriores.

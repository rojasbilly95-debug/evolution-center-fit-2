# V8: catálogo y revisión de planes — comprobación segura

Esta fase amplía la consulta **solo de lectura** de V7. No actualiza ejercicios,
rutinas, planes, sesiones ni datos del estudio.

## Funciones visibles para el entrenador

1. «Buscar datos del catálogo» consulta los ejercicios seleccionados y otras
   alternativas de la propuesta (80 IDs únicos como máximo), en lotes de 40 IDs,
   reutilizando la API autenticada y los controles existentes de V5.
2. En ejercicios incompletos, «Alternativas del mismo tipo con datos» permite
   elegir un sustituto compatible con el nivel, lugar y equipamiento, sin
   elegirlo automáticamente ni copiar su dosificación hasta la acción expresa.
3. «Revisión del borrador» identifica ejercicios incompletos, nombres
   provisionales y referencias cuyas características de origen difieren del perfil.
4. El texto copiado enumera ejercicios pendientes una vez, de forma compacta,
   sin presentarlos como aprobados o asignados.

## Límites deliberados

- Los nombres «(variante N)» se marcan para corrección por el administrador:
  no se inventa el nombre real de un ejercicio ni se modifica el catálogo.
- No se introducen automáticamente intensidades, cargas, diagnósticos,
  contraindicaciones ni prescripciones nuevas.
- El dato «minutos contabilizados» sigue siendo orientativo y requiere
  revisión de calentamiento, pausas y transiciones.
- **Guardar/recuperar** ya existe en V3–V7, pero exige una instalación Preview
  conectada exclusivamente a un Supabase aislado, según
  `docs/borradores-personalizados-pruebas-aisladas.md`.
- **Aprobar/asignar/programar** no se habilita en la prueba funcional actual.
  Primero se requiere un entorno separado con clientes sintéticos y una
  validación explícita de permisos, RLS y límites de sesión.

## Comprobación tras publicar V8

1. Entra como entrenador con acceso legítimo al cliente de prueba.
2. Abre seguimiento y selecciona «Buscar rutinas».
3. En el plan semanal, usa «Buscar datos del catálogo» y «Completar disponibles».
4. Abre jueves y sábado: donde existan sustitutos con referencias, comprueba
   que sean del mismo tipo y estén disponibles **solo para elección humana**.
5. Confirma que los nombres provisionales aparecen como «Revisar nombre».
6. Usa «Copiar borrador» y revisa que se enumeren los días, ejercicios,
   tiempos estimados y pendientes, sin duplicar listas largas.
7. Confirma que no hay guardado ni asignación en Production.

## Verificación técnica sin escribir datos

```bash
node --test tests/*.test.mjs
npx tsc --noEmit
npm run build
```

**Pendiente de validación real:** guardar, recuperar, aprobar, asignar,
programar y registrar adherencia en una base *de ensayo* independiente.

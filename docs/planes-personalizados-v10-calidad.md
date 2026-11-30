# V10: revisión guiada y calidad del catálogo

## Qué cambia

- En el borrador del entrenador aparece un resumen breve de pendientes, con accesos a los ejercicios que faltan en cada día.
- La revisión del borrador permite abrir cada ejercicio pendiente, incluidos nombres provisionales.
- En **Administración → Catálogo → Revisar pendientes** se detectan ejercicios activos con nombres «variante N» o sin datos útiles en plantillas de rutinas publicadas.
- El informe es **solo lectura**; no modifica ejercicios, rutinas ni participantes.

## Cómo probarlo

1. Con un usuario administrador, abre `/administrador/catalogo/calidad`. Comprueba filtros, recuentos y enlaces a la gestión del ejercicio.
2. Con el entrenador asignado al cliente de pruebas, abre **Plan de la semana**, busca referencias y pulsa **Completar disponibles**.
3. Pulsa **Completar Jueves** y **Completar Sábado**. Debe abrirse el primer ejercicio pendiente y su formulario.
4. Abre **Revisión del borrador** y pulsa el nombre de otro ejercicio pendiente. Debe navegar a ese formulario.
5. Comprueba que no aparecen botones para aprobar o asignar al cliente en la prueba funcional y que el guardado sigue bloqueado fuera de un entorno aislado.

## Límites importantes

- Un ejercicio «sin plantilla útil» no tiene una rutina **publicada** con series y repeticiones completas o duración utilizable, según su tipo. No significa que no exista el ejercicio ni que sea inadecuado.
- Una plantilla existente no es una prescripción personalizada. El entrenador debe revisar objetivo, intensidad, pausas, duración y seguridad.
- Los ejercicios ya vinculados a rutinas o sesiones tienen edición protegida por la administración actual. La pantalla no elude esa protección ni corrige nombres automáticamente.
- Una auditoría de tablas incompleta (más de 5000 filas en alguna o error de consulta) no presenta resultados parciales como definitivos.
- Guardado, aprobación y asignación con datos reales requieren primero un proyecto Supabase de pruebas separado del estudio y sus controles de acceso. Esta versión no abre esas operaciones.

# V11 · Correcciones seguras del catálogo

## Solución inmediata para el borrador (sin escribir en la base)

- Si el borrador contiene «Sentadilla goblet con mancuerna (variante 11)», el editor puede ofrecer **Elegir Sentadilla goblet con mancuerna** cuando ese ejercicio está permitido para el mismo día, tipo y grupo muscular.
- El entrenador decide si el cambio conserva la técnica y el objetivo. No se asume que ambos ejercicios sean idénticos.
- Al cambiarlo, los datos antiguos de series, repeticiones y descanso se limpian. Después se vuelven a buscar y completar referencias, o se consignan datos verificados manualmente.
- Esta alternativa es temporal dentro del borrador y no modifica el catálogo ni las sesiones.

## Para el administrador

1. **Catálogo → Revisar pendientes** identifica nombres «variante N», descripciones demostrativas y ausencia de plantillas utilizables.
2. En **Gestión de ejercicios → Ver usos del ejercicio**, puede consultar las rutinas vinculadas y el número de registros en sesiones (sin revelar datos personales).
3. La edición general sigue bloqueada si está vinculado.
4. **Corregir nombre o descripción provisional** solo muestra un formulario activo cuando está habilitada la prueba aislada. Requiere un nombre específico, descripción técnica verificada y motivo de 20 a 500 caracteres.

## Reglas en la base de datos

- Solo un administrador autenticado en el servidor puede invocar la corrección.
- La RPC solo es ejecutable con la clave secreta del servidor (`service_role`), nunca desde un cliente público.
- Un `SELECT ... FOR UPDATE` compara los textos originales antes de cambiar nada.
- Si hay cualquier registro en `sesion_ejercicios`, se rechaza la corrección.
- Si existe otro ejercicio con el nombre propuesto, se rechaza: **no se fusionan ejercicios**.
- Solo actualiza `ejercicios.nombre` y `ejercicios.descripcion`; conserva el mismo ID y las relaciones con rutinas. La operación y el registro de auditoría son atómicos.
- La auditoría guarda nombre y descripción antes/después, usuario administrador, justificación y número de vínculos con rutinas.

## Activación únicamente en una prueba independiente

La función SQL se entrega como script manual en `docs/sql-pruebas-aisladas/ecf-correccion-nombres-v11.sql`. **No está en `supabase/migrations/`** para evitar que una ejecución automática de migraciones lo aplique al estudio.

1. Crear o seleccionar un proyecto Supabase independiente, con usuarios y ejercicios **ficticios**, sin copiar datos personales del estudio.
2. Verificar en la consola que la URL y referencia corresponden a ese proyecto independiente, no a la base oficial.
3. Ejecutar el script SQL **solo en ese proyecto de pruebas** y revisar las advertencias de seguridad y permisos de funciones.
4. En un despliegue Vercel **Preview**, configurar las credenciales de ese proyecto de pruebas:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY` (secreta; nunca compartirla en chat)
   - `ECF_SUPABASE_PRUEBAS_REF` (referencia de 20 caracteres del proyecto)
   - `ECF_CATALOGO_CORRECCIONES_AISLADAS=habilitado`
5. Probar con un ejercicio ficticio vinculado a una rutina, pero sin sesiones: guardar una corrección y comprobar que existe una fila en `ecf_auditoria_correcciones_catalogo`.
6. Probar que rechaza un nombre repetido, datos desactualizados, actor no administrador y un ejercicio con sesiones. Probar también que las llamadas directas con claves `anon` o `authenticated` carecen de `EXECUTE`.
7. Desactivar la variable de correcciones al terminar la prueba. **No activar en Vercel Production** ni ejecutar el SQL en la base del estudio sin una decisión explícita posterior.

## Estado de verificación

Las pruebas de lógica y la compilación del proyecto se ejecutan sin escribir a Supabase. La ejecución real de la función SQL y sus denegaciones requiere el proyecto de pruebas separado: no se considera verificada ni lista para producción hasta completar esos ensayos.

# Disponibilidad semanal y modalidades — fase incremental

## Alcance implementado

- El cliente elige `frecuencia_semanal` y después marca exactamente qué días ISO (lunes=1, domingo=7) están disponibles.
- Por cada día elige **lugar físico** (`casa` o `gimnasio`) y **modalidad de acompañamiento** (`presencial` o `virtual`). La opción histórica `lugar=mixto` permite combinar ubicaciones; una sesión virtual puede realizarse en un gimnasio.
- Los equipos de casa y gimnasio continúan separados. La nueva información se guarda atómicamente en el perfil mediante `disponibilidad_semanal` JSONB; no se añaden filas al estudio ni se generan sesiones automáticamente.
- El entrenador visualiza los días y la ubicación/modalidad declaradas al programar. Si el perfil declara días concretos, el servidor exige que coincidan con los programados y que la verificación profesional esté vigente.
- FastAPI valida días, lugares y modalidad y, cuando existe la nueva disponibilidad, rechaza como compatible una rutina fija que exija materiales que no existen en alguno de los lugares escogidos.
- Los perfiles existentes con `disponibilidad_semanal IS NULL` conservan el comportamiento anterior, incluida la huella de verificación.

## Orden obligatorio de despliegue

1. **Identificar y respaldar el proyecto correcto de Supabase.** No utilizar otra base de datos por similitud de nombres.
2. Ejecutar en ese proyecto `supabase/migrations/20261129033539_disponibilidad_semanal_modalidades.sql` **antes** de publicar el código, porque los nuevos `SELECT` incluyen la columna adicional. Confirmar que la columna existe y que los perfiles actuales permanecen sin cambios.
3. Desplegar FastAPI y el frontend desde la rama aprobada. Los modelos Pydantic de FastAPI permiten perfiles históricos sin disponibilidad.
4. Probar **solo con clientes de prueba**: tres días específicos; cuatro días de lugares mixtos; gimnasio con acompañamiento virtual; días duplicados; rutina de frecuencia diferente; cambios que invalidan la verificación; y planes históricos con disponibilidad nula.
5. Verificar en producción el flujo perfil → revisión del entrenador → evaluación → programación sin tocar los 40 participantes oficiales ni sus 636 sesiones.

## Límites de esta primera fase

- **No genera una rutina nueva automáticamente.** El motor sigue evaluando rutinas publicadas y el nuevo chequeo impide declarar elegible una rutina completa incompatible con una ubicación concreta. La siguiente fase debe incorporar sesiones con ejercicios específicos por día, sustituciones y equipamiento requerido.
- Los cambios de disponibilidad **no modifican sesiones ya registradas**. Las reprogramaciones excepcionales siguen utilizando el flujo auditado existente.
- No se implementa videollamada. `virtual` significa acompañamiento remoto que podrá incluir instrucciones visuales y revisión asincrónica.
- Las restricciones médicas no están automatizadas. Debe mantenerse la validación del entrenador y los protocolos profesionales.

## Verificaciones de código

```bash
npx eslint app/cliente/perfil/formulario-perfil.tsx app/api/sesiones/programar/route.ts lib/entrenamiento/disponibilidad.ts
node --experimental-strip-types --test tests/disponibilidad-semanal.test.mjs
PYTHONPATH=services/ia python3 -m unittest discover -s services/ia/tests -v
npm run build
```

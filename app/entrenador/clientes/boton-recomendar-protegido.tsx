import "server-only";

import { createClient } from "@/lib/supabase/server";
import { clientePrivadoSupabase } from "@/lib/perfil/verificacion";
import {
  ESTUDIO,
  fechaHoyLima,
} from "@/lib/investigacion/calendario-estudio";

import BotonRecomendar from "./boton-recomendar";
import { modoGuardadoBorradores } from "@/lib/entrenamiento/guardado-borradores";
import { consultarPlanPersonalizadoVigente } from "@/lib/entrenamiento/planes-asignados";

type Props = {
  clienteId: string;
};

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Aviso({ mensaje }: { mensaje: string }) {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200">
      {mensaje}
    </div>
  );
}

export default async function BotonRecomendarProtegido({
  clienteId,
}: Props) {
  if (!UUID.test(clienteId)) {
    return <Aviso mensaje="Cliente inválido." />;
  }

  // 1. Verificar identidad del entrenador.
  const supabase = await createClient();

  const {
    data: { user },
    error: errorAuth,
  } = await supabase.auth.getUser();

  if (errorAuth || !user) {
    return (
      <Aviso mensaje="Inicia sesión como entrenador para evaluar rutinas." />
    );
  }

  // 2. Crear cliente privado del servidor.
  let admin: ReturnType<typeof clientePrivadoSupabase>;

  try {
    admin = clientePrivadoSupabase();
  } catch {
    return (
      <Aviso mensaje="No se pudo configurar la verificación de acceso." />
    );
  }

  // 3. Comprobar rol, relación e inscripciones.
  const [roles, asignaciones, estudio, prueba] =
    await Promise.all([
      admin
        .from("usuario_roles")
        .select("usuario_id")
        .eq("usuario_id", user.id)
        .eq("rol", "entrenador")
        .limit(1),

      admin
        .from("asignaciones_entrenadores")
        .select("cliente_id")
        .eq("entrenador_id", user.id)
        .eq("cliente_id", clienteId)
        .eq("activa", true)
        .limit(1),

      admin
        .from("participantes_estudio")
        .select("grupo_estudio,fecha_inicio_estudio")
        .eq("cliente_id", clienteId)
        .maybeSingle(),

      admin
        .from("participantes_prueba_funcional")
        .select("grupo_prueba,fecha_inicio_prueba")
        .eq("cliente_id", clienteId)
        .maybeSingle(),
    ]);

  if (
    roles.error ||
    asignaciones.error ||
    estudio.error ||
    prueba.error
  ) {
    return (
      <Aviso mensaje="No se pudo verificar la inscripción y autorización del cliente. La IA permanece bloqueada por seguridad." />
    );
  }

  // 4. Solo puede evaluar el entrenador asignado.
  if (
    !roles.data?.length ||
    !asignaciones.data?.length
  ) {
    return (
      <Aviso mensaje="Solo el entrenador asignado puede evaluar este cliente." />
    );
  }

  // 5. Impedir inscripciones simultáneas.
  if (estudio.data && prueba.data) {
    return (
      <Aviso mensaje="El cliente aparece tanto en el estudio como en pruebas funcionales. Contacta al administrador." />
    );
  }

  // ==========================================
  // MODO PRUEBA FUNCIONAL
  // ==========================================

  if (prueba.data) {
    // GC de prueba: sin inteligencia artificial.
    if (prueba.data.grupo_prueba === "GC") {
      return (
        <Aviso mensaje="GC de prueba: la IA está deshabilitada." />
      );
    }

    // Bloquear grupos no reconocidos.
    if (prueba.data.grupo_prueba !== "GE") {
      return (
        <Aviso mensaje="Grupo de prueba no válido. La IA permanece bloqueada." />
      );
    }

    // Verificar inicio de las pruebas.
    if (
      fechaHoyLima() <
      prueba.data.fecha_inicio_prueba
    ) {
      return (
        <Aviso mensaje="La fecha de inicio de la prueba funcional aún no ha llegado." />
      );
    }

    // GE de prueba: el estado real del plan determina qué acción mostrar.
    // Se consulta solo después de validar rol y relación entrenador-cliente.
    const vigente = await consultarPlanPersonalizadoVigente(clienteId);

    if (vigente.plan) {
      return (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.06] p-4">
            <div>
              <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-400" /> GE · Plan profesional vigente
              </span>
              <p className="mt-2 text-base font-extrabold text-white">Versión {vigente.plan.version_aprobada} aprobada y asignada</p>
              <p className="mt-1 text-sm leading-6 text-slate-300">
                El cliente ya puede consultar su rutina. La programación de fechas es un paso independiente; no implica asistencia ni ejecución.
              </p>
            </div>
            <a href="#plan-personalizado" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-emerald-300/30 bg-emerald-300/15 px-4 py-2.5 text-sm font-bold text-emerald-100 transition hover:bg-emerald-300/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300">
              Revisar plan aprobado →
            </a>
          </div>
          <details className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm">
            <summary className="cursor-pointer font-semibold text-slate-300 hover:text-white">Preparar otra propuesta (opcional)</summary>
            <p className="my-3 text-xs leading-5 text-slate-400">Una nueva propuesta requiere revisión profesional; no reemplaza automáticamente el plan vigente.</p>
            <BotonRecomendar
              clienteId={clienteId}
              revisionHabilitada={false}
              guardadoHabilitado={modoGuardadoBorradores() !== null}
            />
          </details>
        </div>
      );
    }

    // Sin plan vigente, sigue disponible la creación de borradores.
    return (
      <div className="space-y-3">
        <span className="inline-flex rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-bold text-emerald-300">
          GE · Prueba funcional
        </span>

        <BotonRecomendar
          clienteId={clienteId}
          revisionHabilitada={false}
          guardadoHabilitado={modoGuardadoBorradores() !== null}
        />

        <p className="text-xs text-slate-400">
          {vigente.error
            ? "No se pudo consultar el estado de la asignación. Revisa el apartado del plan antes de continuar."
            : "La evaluación IA está habilitada. Puedes preparar un borrador para revisión del entrenador; guardar un borrador no lo asigna al cliente."}
        </p>
      </div>
    );
  }

  // ==========================================
  // ESTUDIO OFICIAL DE INVESTIGACIÓN
  // ==========================================

  if (!estudio.data) {
    return (
      <Aviso mensaje="El cliente no tiene una inscripción válida para utilizar IA." />
    );
  }

  const grupo = String(
    estudio.data.grupo_estudio ?? ""
  )
    .trim()
    .toLowerCase();

  // 6. Grupo control oficial: IA bloqueada.
  if (
    ["gc", "control", "grupo_control"].includes(
      grupo
    )
  ) {
    return (
      <Aviso mensaje="Grupo control (GC): las recomendaciones inteligentes permanecen deshabilitadas durante el estudio. Utiliza la asignación manual." />
    );
  }

  // 7. Grupo experimental oficial.
  if (
    ["ge", "experimental", "grupo_experimental"].includes(
      grupo
    )
  ) {
    if (
      estudio.data.fecha_inicio_estudio !==
      ESTUDIO.inicio
    ) {
      return (
        <Aviso mensaje="El calendario del participante no coincide con el estudio oficial." />
      );
    }

    const hoy = fechaHoyLima();

    if (hoy < ESTUDIO.inicioIntervencion) {
      return (
        <Aviso mensaje="Grupo experimental oficial: la IA se habilitará el 07/12/2026." />
      );
    }

    if (hoy > ESTUDIO.finIntervencion) {
      return (
        <Aviso mensaje="La intervención terminó el 03/01/2027. No se generan nuevas recomendaciones durante el postest." />
      );
    }

    return (
      <BotonRecomendar
        clienteId={clienteId}
        revisionHabilitada={true}
      />
    );
  }

  return (
    <Aviso mensaje="Grupo de investigación no reconocido. La IA permanece bloqueada." />
  );
}

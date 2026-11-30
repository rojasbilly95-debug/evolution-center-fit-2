import "server-only";

import { huellaPerfil } from "@/lib/perfil/verificacion";
import { validarBorradorPlan } from "@/lib/entrenamiento/borrador-plan";
import { evaluarAsignacionPlan } from "@/lib/entrenamiento/asignacion-plan";
import {
  TABLA_ACTUAL, UUID, autorizacion, propuestaDesdeCatalogo, responder,
} from "@/lib/entrenamiento/servicio-borradores";

/** V14: una única asignación, atómica, desde la versión V13 aprobada en servidor. */
export async function POST(request: Request) {
  try {
    const texto = await request.text();
    if (texto.length > 500) return responder({ error: "Solicitud demasiado grande." }, 413);
    let entrada: unknown;
    try { entrada = JSON.parse(texto); } catch { return responder({ error: "Solicitud inválida." }, 400); }
    if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) {
      return responder({ error: "Solicitud inválida." }, 400);
    }
    const { clienteId, version } = entrada as Record<string, unknown>;
    if (typeof clienteId !== "string" || !UUID.test(clienteId) ||
        typeof version !== "number" || !Number.isSafeInteger(version) || version < 1) {
      return responder({ error: "Cliente o versión inválidos." }, 400);
    }

    const acceso = await autorizacion(clienteId);
    if (acceso.error) return acceso.error;
    if (acceso.tabla !== TABLA_ACTUAL) {
      return responder({ error: "La asignación V14 requiere el proyecto actual y la aprobación V13." }, 403);
    }
    const { admin, entrenadorId, perfil } = acceso;
    const [{ data: guardado, error: errorBorrador }, { data: yaAsignado, error: errorAsignacion }] = await Promise.all([
      admin!.from(TABLA_ACTUAL)
        .select("version,estado,huella_perfil,sesiones,revisado_por,revisado_en,confirmacion_profesional")
        .eq("cliente_id", clienteId).eq("entrenador_id", entrenadorId!).maybeSingle(),
      admin!.from("ecf_planes_personalizados_asignados")
        .select("id").eq("cliente_id", clienteId).eq("estado", "vigente").limit(1).maybeSingle(),
    ]);
    if (errorBorrador || errorAsignacion) {
      return responder({ error: "No se pudo comprobar el plan. Verifica la migración V14." }, 503);
    }
    if (yaAsignado) return responder({ error: "El cliente ya tiene un plan personalizado vigente." }, 409);
    if (!guardado) return responder({ error: "No se encontró el borrador aprobado." }, 409);

    const propuesta = await propuestaDesdeCatalogo(admin!, perfil!);
    if (!propuesta) return responder({ error: "No se pudo comprobar el catálogo de ejercicios." }, 503);
    const validacion = validarBorradorPlan(propuesta, guardado.sesiones);
    const revision = evaluarAsignacionPlan({
      estado: guardado.estado,
      versionGuardada: guardado.version,
      versionSolicitada: version,
      coincidePerfil: guardado.huella_perfil === huellaPerfil(perfil!),
      revisadoPor: guardado.revisado_por,
      revisadoEn: guardado.revisado_en,
      entrenadorId: entrenadorId!,
      confirmacionProfesional: guardado.confirmacion_profesional,
      validacion,
    });
    if (!revision.valido) return responder({ error: revision.error }, 409);

    // El RPC vuelve a verificar aprobación, versión y exclusión del estudio
    // bajo bloqueo de fila. El snapshot no se construye desde el navegador.
    const { data: asignacionId, error: errorRpc } = await admin!.rpc(
      "ecf_asignar_plan_personalizado_v14", {
        p_cliente_id: clienteId,
        p_entrenador_id: entrenadorId!,
        p_version: version,
        p_huella_perfil: guardado.huella_perfil,
      },
    );
    if (errorRpc) {
      if (["P0001", "23505", "23514"].includes(errorRpc.code ?? "")) {
        return responder({ error: "El plan ya está asignado o sus condiciones cambiaron. Actualiza la página." }, 409);
      }
      console.error("Error al asignar plan personalizado:", errorRpc.code ?? "desconocido");
      return responder({ error: "No se pudo asignar el plan. Comprueba la migración V14." }, 503);
    }
    if (typeof asignacionId !== "string" || !UUID.test(asignacionId)) {
      return responder({ error: "No se pudo verificar la asignación registrada." }, 503);
    }
    return responder({ asignado: true, asignacion: { id: asignacionId, versionAprobada: version } }, 201);
  } catch (error) {
    console.error("Error al procesar asignación:", error instanceof Error ? error.name : "desconocido");
    return responder({ error: "No se pudo procesar la asignación del plan." }, 503);
  }
}

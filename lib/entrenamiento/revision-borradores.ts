/** Decisiones profesionales, diferentes de la asignación de una rutina. */
export type DecisionBorrador = "aprobar" | "solicitar_cambios" | "rechazar";
export type EstadoBorrador = "borrador" | "aprobado" | "ajustes_solicitados" | "rechazado";

type ResultadoValidacion =
  | { valido: true; faltantes: string[] }
  | { valido: false; error: string };

type SolicitudRevision = {
  decision: unknown;
  observaciones: unknown;
  confirmacionProfesional: unknown;
  validacion: ResultadoValidacion;
};

type ResultadoRevision =
  | { valido: true; estado: Exclude<EstadoBorrador, "borrador">; observaciones: string; confirmacionProfesional: boolean }
  | { valido: false; error: string };

/** Se llama de nuevo en el servidor sobre la versión almacenada, nunca sobre el formulario. */
export function evaluarRevisionBorrador(entrada: SolicitudRevision): ResultadoRevision {
  if (!["aprobar", "solicitar_cambios", "rechazar"].includes(entrada.decision as string)) {
    return { valido: false, error: "Decisión de revisión inválida." };
  }
  if (typeof entrada.observaciones !== "string" || entrada.observaciones.length > 1000) {
    return { valido: false, error: "Las observaciones deben tener como máximo 1000 caracteres." };
  }
  const observaciones = entrada.observaciones.trim();
  if (entrada.decision !== "aprobar" && observaciones.length < 10) {
    return { valido: false, error: "Explica los cambios o motivos del rechazo (mínimo 10 caracteres)." };
  }
  if (entrada.decision === "aprobar") {
    if (entrada.confirmacionProfesional !== true) {
      return { valido: false, error: "Confirma la revisión profesional de intensidad, duración, seguridad y recuperación." };
    }
    if (!entrada.validacion.valido) {
      return { valido: false, error: "El borrador ya no coincide con el catálogo o el perfil vigente." };
    }
    if (entrada.validacion.faltantes.length > 0) {
      return { valido: false, error: `Faltan ${entrada.validacion.faltantes.length} detalles. Completa y guarda el plan antes de aprobar.` };
    }
  }
  const estado = entrada.decision === "aprobar" ? "aprobado"
    : entrada.decision === "solicitar_cambios" ? "ajustes_solicitados" : "rechazado";
  return {
    valido: true,
    estado,
    observaciones,
    confirmacionProfesional: entrada.decision === "aprobar",
  };
}

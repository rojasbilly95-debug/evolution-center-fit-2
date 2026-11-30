import type { EstadoBorrador } from "./revision-borradores.ts";

type Entrada = {
  estado: EstadoBorrador;
  versionGuardada: number;
  versionSolicitada: number;
  coincidePerfil: boolean;
  revisadoPor: string | null;
  entrenadorId: string;
  revisadoEn: string | null;
  confirmacionProfesional: boolean;
  validacion: { valido: true; faltantes: string[] } | { valido: false; error: string };
};

/** V14: no basta con mostrar un botón de aprobación; asignamos la versión exacta revisada. */
export function evaluarAsignacionPlan(entrada: Entrada): { valido: true } | { valido: false; error: string } {
  if (entrada.estado !== "aprobado" || !entrada.revisadoEn ||
      entrada.revisadoPor !== entrada.entrenadorId || !entrada.confirmacionProfesional) {
    return { valido: false, error: "Este borrador no cuenta con aprobación profesional vigente." };
  }
  if (entrada.versionGuardada !== entrada.versionSolicitada) {
    return { valido: false, error: "La versión cambió. Vuelve a cargar el plan antes de asignarlo." };
  }
  if (!entrada.coincidePerfil) {
    return { valido: false, error: "El perfil cambió. Se requiere una nueva revisión profesional." };
  }
  if (!entrada.validacion.valido) {
    return { valido: false, error: entrada.validacion.error };
  }
  if (entrada.validacion.faltantes.length) {
    return { valido: false, error: `Faltan ${entrada.validacion.faltantes.length} detalles para asignar el plan.` };
  }
  return { valido: true };
}

// Presentación de estados y transición de verificación.
// No registra sesiones ni modifica los datos del estudio.
export type EstadoVerificacion =
  | "pendiente"
  | "incompleto"
  | "desactualizado"
  | "verificado"
  | "requiere_correccion";

export function vistaVerificacion(
  estado: EstadoVerificacion | null,
  solicitandoCorreccion: boolean
): "cargando" | "incompleto" | "constancia" | "formulario" {
  if (estado === null) return "cargando";
  if (estado === "incompleto") return "incompleto";
  if (
    (estado === "verificado" || estado === "requiere_correccion") &&
    !solicitandoCorreccion
  ) {
    return "constancia";
  }
  return "formulario";
}

// Una corrección pendiente solo puede volver a verificarse después de
// que el cliente cambie su perfil (la huella pasará a "desactualizado").
export function admiteConfirmacion(
  estado: EstadoVerificacion
): boolean {
  return estado !== "incompleto" && estado !== "requiere_correccion";
}

/** Autorización adicional: el guardado inicial NO incluye al estudio oficial. */
export function puedeGuardarBorradorGEFicticio(entrada: {
  esEntrenador: boolean;
  esEntrenadorAsignado: boolean;
  inscritoEnEstudio: boolean;
  grupoPrueba: string | null | undefined;
  fechaInicioPrueba: string | null | undefined;
  fechaHoy: string;
}): boolean {
  return entrada.esEntrenador && entrada.esEntrenadorAsignado &&
    !entrada.inscritoEnEstudio && entrada.grupoPrueba === "GE" &&
    typeof entrada.fechaInicioPrueba === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(entrada.fechaInicioPrueba) &&
    entrada.fechaHoy >= entrada.fechaInicioPrueba;
}

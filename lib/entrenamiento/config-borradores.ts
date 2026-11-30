/** Regla pura y verificable para no escribir en producción. */
export function esGuardadoBorradorDePruebas(config: {
  entorno: string | undefined;
  modo: string | undefined;
  referencia: string | undefined;
  url: string | undefined;
}): boolean {
  const { entorno, modo, referencia = "", url = "" } = config;
  if (entorno !== "preview" || modo !== "habilitado" ||
      !/^[a-z0-9]{20}$/.test(referencia)) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname === `${referencia}.supabase.co` &&
      parsed.pathname === "/" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

/**
 * Segundo modo: la misma base de Evolution Center Fit, pero en una tabla nueva.
 * La API sigue limitando el acceso a entrenadores de clientes ficticios GE,
 * excluyendo de forma explícita cualquier inscripción en el estudio oficial.
 */
export function esGuardadoBorradorEnProyectoActual(config: {
  entorno: string | undefined;
  modo: string | undefined;
  referencia: string | undefined;
  url: string | undefined;
}): boolean {
  const { entorno, modo, referencia = "", url = "" } = config;
  if ((entorno !== "preview" && entorno !== "production") ||
      modo !== "habilitado" || !/^[a-z0-9]{20}$/.test(referencia)) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" &&
      parsed.hostname === `${referencia}.supabase.co` &&
      parsed.pathname === "/" && !parsed.search && !parsed.hash &&
      !parsed.username && !parsed.password && !parsed.port;
  } catch {
    return false;
  }
}

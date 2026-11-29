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

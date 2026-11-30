import "server-only";
import { esGuardadoBorradorDePruebas } from "./config-borradores";

/** Otro interruptor explícito, además de preview y la referencia de Supabase aislada. */
export function correccionesCatalogoAisladasHabilitadas(): boolean {
  return esGuardadoBorradorDePruebas({
    entorno: process.env.VERCEL_ENV,
    modo: process.env.ECF_CATALOGO_CORRECCIONES_AISLADAS,
    referencia: process.env.ECF_SUPABASE_PRUEBAS_REF,
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  });
}

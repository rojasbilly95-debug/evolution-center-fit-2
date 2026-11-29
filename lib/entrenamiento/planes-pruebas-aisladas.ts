import "server-only";
import { esGuardadoBorradorDePruebas } from "./config-borradores";

/**
 * NUNCA permitir guardado de planes en Production ni en la base del estudio.
 * La configuración no se envía al navegador. Un preview de Vercel solo es
 * apto cuando apunta explícitamente a un proyecto Supabase de ensayo.
 */
export function guardadoBorradoresAisladoHabilitado(): boolean {
  return esGuardadoBorradorDePruebas({
    entorno: process.env.VERCEL_ENV,
    modo: process.env.ECF_PLANES_PRUEBAS_AISLADAS,
    referencia: process.env.ECF_SUPABASE_PRUEBAS_REF,
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  });
}

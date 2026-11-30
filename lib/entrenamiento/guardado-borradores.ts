import "server-only";

import { esGuardadoBorradorEnProyectoActual } from "./config-borradores";
import { guardadoBorradoresAisladoHabilitado } from "./planes-pruebas-aisladas";

/** El modo del proyecto actual tiene preferencia si ambas opciones se configuran. */
export function modoGuardadoBorradores(): "actual" | "aislado" | null {
  if (esGuardadoBorradorEnProyectoActual({
    entorno: process.env.VERCEL_ENV,
    modo: process.env.ECF_BORRADORES_PROYECTO_ACTUAL,
    referencia: process.env.ECF_BORRADORES_PROYECTO_REF,
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  })) return "actual";
  if (guardadoBorradoresAisladoHabilitado()) return "aislado";
  return null;
}

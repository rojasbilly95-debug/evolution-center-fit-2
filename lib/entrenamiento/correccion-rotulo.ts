import { nombreProvisional } from "./alternativas-catalogo.ts";

export type CorreccionRotulo = {
  nombreAnterior: string;
  descripcionAnterior: string | null;
  nombreNuevo: string;
  descripcionNueva: string;
  motivo: string;
};

/** La corrección es editorial. Nunca presupone equivalencia con otro ejercicio. */
export function validarCorreccionRotulo(entrada: CorreccionRotulo): boolean {
  const nombre = entrada.nombreNuevo.trim();
  const descripcion = entrada.descripcionNueva.trim();
  const motivo = entrada.motivo.trim();
  const anterior = entrada.descripcionAnterior ?? "";
  return (nombreProvisional(entrada.nombreAnterior) || /demostrativ[oa]/i.test(anterior)) &&
    nombre.length >= 3 && nombre.length <= 120 &&
    descripcion.length >= 20 && descripcion.length <= 700 &&
    motivo.length >= 20 && motivo.length <= 500 &&
    !nombreProvisional(nombre) && !/demostrativ[oa]/i.test(`${nombre} ${descripcion}`) &&
    (nombre !== entrada.nombreAnterior || descripcion !== anterior);
}

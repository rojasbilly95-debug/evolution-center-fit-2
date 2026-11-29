/**
 * Días ISO: lunes = 1, domingo = 7.
 * Lugar físico y modalidad de acompañamiento son conceptos independientes:
 * una sesión virtual también puede realizarse en un gimnasio.
 */
export type LugarSesion = "casa" | "gimnasio";
export type ModalidadSesion = "presencial" | "virtual";

export type DisponibilidadDia = {
  dia: number;
  lugar: LugarSesion;
  modalidad: ModalidadSesion;
};

export const DIAS_SEMANA = [
  { numero: 1, corto: "Lun", nombre: "Lunes" },
  { numero: 2, corto: "Mar", nombre: "Martes" },
  { numero: 3, corto: "Mié", nombre: "Miércoles" },
  { numero: 4, corto: "Jue", nombre: "Jueves" },
  { numero: 5, corto: "Vie", nombre: "Viernes" },
  { numero: 6, corto: "Sáb", nombre: "Sábado" },
  { numero: 7, corto: "Dom", nombre: "Domingo" },
] as const;

export function normalizarDisponibilidad(
  valor: unknown,
  lugarGeneral?: string | null,
  frecuencia?: number | null
): DisponibilidadDia[] | null {
  // NULL identifica perfiles históricos que aún no han elegido sus días.
  if (valor == null) return null;
  if (!Array.isArray(valor) || valor.length < 1 || valor.length > 7) {
    return null;
  }
  if (frecuencia != null && valor.length !== frecuencia) return null;

  const dias = new Set<number>();
  const resultado: DisponibilidadDia[] = [];

  for (const item of valor) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return null;
    }

    const { dia, lugar, modalidad } = item as Record<string, unknown>;
    if (
      !Number.isInteger(dia) ||
      typeof dia !== "number" ||
      dia < 1 ||
      dia > 7 ||
      dias.has(dia) ||
      (lugar !== "casa" && lugar !== "gimnasio") ||
      (modalidad !== "presencial" && modalidad !== "virtual") ||
      (lugarGeneral !== "mixto" &&
        lugarGeneral !== undefined &&
        lugarGeneral !== null &&
        lugarGeneral !== lugar)
    ) {
      return null;
    }

    dias.add(dia);
    resultado.push({ dia, lugar, modalidad });
  }

  return resultado.sort((a, b) => a.dia - b.dia);
}

export function nombreDia(dia: number): string {
  return DIAS_SEMANA.find((item) => item.numero === dia)?.nombre ?? "Día inválido";
}

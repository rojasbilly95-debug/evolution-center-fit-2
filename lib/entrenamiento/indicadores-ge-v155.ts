import type { SesionBorrador } from "./borrador-plan";
import type { RegistroEjercicioGE } from "./registro-ejecucion";

/** Entradas ya contrastadas en el servidor con la ejecución y su validación V15.4. */
export type EvidenciaSesionGE = {
  id: string;
  fecha_programada: string;
  dia_semana: number;
  estado: string;
  verificada: boolean;
  ausenciaConfirmada: boolean;
  revisionPendiente: boolean;
  registros: RegistroEjercicioGE[] | null;
};

export type IndicadoresGEV155 = {
  totalSesiones: number;
  canceladas: number;
  verificadas: number;
  ausenciasConfirmadas: number;
  pendientesRevision: number;
  sinResultadoVencidas: number;
  porResolver: number;
  asistencia: { porcentaje: number | null; confirmadas: number; cobertura: number };
  cumplimiento: {
    porcentaje: number | null;
    ejerciciosMedibles: number;
    ejerciciosRealizados: number;
    sesionesSinDatosCompletos: number;
  };
  continuidad: {
    semanasConSesionVerificada: number;
    ultimaRachaVerificada: number;
    semanas: { lunes: string; verificadas: number; ausencias: number; porResolver: number }[];
  };
};

function lunesDeSemana(fecha: string): string {
  const dia = new Date(`${fecha}T12:00:00Z`);
  const iso = dia.getUTCDay() || 7;
  dia.setUTCDate(dia.getUTCDate() - (iso - 1));
  return dia.toISOString().slice(0, 10);
}

function porcentaje(numerador: number, denominador: number): number | null {
  if (denominador === 0) return null;
  return Math.round((numerador * 1000) / denominador) / 10;
}

function dosisVerificada(
  ejercicio: SesionBorrador["ejercicios"][number],
  registro: RegistroEjercicioGE,
): number | null {
  if (ejercicio.tipo === "fuerza" && ejercicio.modo === "repeticiones") {
    const prescrito = (ejercicio.series ?? 0) * (ejercicio.repeticiones ?? 0);
    if (prescrito <= 0) return null;
    return registro.estado === "realizado"
      ? Math.min(1, registro.repeticiones_por_serie.reduce((sum, reps) => sum + reps, 0) / prescrito)
      : 0;
  }
  if (ejercicio.minutos === null || ejercicio.minutos <= 0) return null;
  return registro.estado === "realizado"
    ? Math.min(1, (registro.minutos_realizados ?? 0) / ejercicio.minutos)
    : 0;
}

/**
 * Indicadores DESCRIPTIVOS exclusivos del GE funcional (no de investigación).
 * - Asistencia: verificadas / (verificadas + ausencias confirmadas por entrenador).
 * - Cumplimiento: media de dosis ejecutada/prescrita por ejercicio verificable,
 *   sin compensar omisiones con excesos (cada ejercicio se limita al 100 %).
 * - Continuidad: semanas con alguna sesión validada y última racha consecutiva.
 * - Programadas, enviadas, en curso y vencidas sin resolución NO son ausencias.
 */
export function calcularIndicadoresGEV155(
  sesiones: EvidenciaSesionGE[],
  diasAprobados: SesionBorrador[],
  hoyLima: string,
): IndicadoresGEV155 {
  const porDia = new Map(diasAprobados.map((dia) => [dia.dia, dia.ejercicios]));
  const semanas = new Map<string, { lunes: string; verificadas: number; ausencias: number; porResolver: number }>();
  let verificadas = 0;
  let ausenciasConfirmadas = 0;
  let canceladas = 0;
  let pendientesRevision = 0;
  let sinResultadoVencidas = 0;
  let porResolver = 0;
  let ejerciciosRealizados = 0;
  let ejerciciosMedibles = 0;
  let dosisAcumulada = 0;
  let sesionesSinDatosCompletos = 0;

  for (const sesion of sesiones) {
    if (sesion.estado === "cancelada") { canceladas++; continue; }
    const lunes = lunesDeSemana(sesion.fecha_programada);
    if (!semanas.has(lunes)) semanas.set(lunes, { lunes, verificadas: 0, ausencias: 0, porResolver: 0 });
    const semana = semanas.get(lunes)!;

    // La simple etiqueta "realizada" o "ausente" no basta sin su evidencia.
    if (sesion.estado === "realizada" && sesion.verificada) {
      verificadas++;
      semana.verificadas++;
      const plan = porDia.get(sesion.dia_semana);
      const registros = sesion.registros;
      const registrosOrdenados = Array.isArray(registros)
        ? [...registros].sort((a, b) => a.orden - b.orden) : null;
      if (!plan || !registrosOrdenados ||
          plan.length !== registrosOrdenados.length ||
          plan.some((ejercicio, indice) => {
            const registro = registrosOrdenados[indice];
            return !registro || registro.id !== ejercicio.id || registro.orden !== indice + 1 ||
              !["realizado", "omitido"].includes(registro.estado);
          })) {
        sesionesSinDatosCompletos++;
        continue;
      }
      for (const [indice, ejercicio] of plan.entries()) {
        const registro = registrosOrdenados[indice];
        const dosis = dosisVerificada(ejercicio, registro);
        if (dosis === null) continue;
        ejerciciosMedibles++;
        dosisAcumulada += dosis;
        if (registro.estado === "realizado") ejerciciosRealizados++;
      }
    } else if (sesion.estado === "ausente" && sesion.ausenciaConfirmada) {
      ausenciasConfirmadas++;
      semana.ausencias++;
    } else {
      porResolver++;
      semana.porResolver++;
      if (sesion.revisionPendiente) pendientesRevision++;
      if (sesion.fecha_programada < hoyLima && !sesion.revisionPendiente) sinResultadoVencidas++;
    }
  }

  const semanasOrdenadas = [...semanas.values()].sort((a, b) => a.lunes.localeCompare(b.lunes));
  const semanasVerificadas = semanasOrdenadas.filter((semana) => semana.verificadas > 0);
  let ultimaRachaVerificada = 0;
  let lunesPrevio = "";
  for (const semana of semanasVerificadas) {
    if (lunesPrevio) {
      const delta = Date.parse(`${semana.lunes}T00:00:00Z`) - Date.parse(`${lunesPrevio}T00:00:00Z`);
      ultimaRachaVerificada = delta === 7 * 86400000 ? ultimaRachaVerificada + 1 : 1;
    } else ultimaRachaVerificada = 1;
    lunesPrevio = semana.lunes;
  }

  return {
    totalSesiones: sesiones.length,
    canceladas,
    verificadas,
    ausenciasConfirmadas,
    pendientesRevision,
    sinResultadoVencidas,
    porResolver,
    asistencia: {
      porcentaje: porcentaje(verificadas, verificadas + ausenciasConfirmadas),
      confirmadas: verificadas + ausenciasConfirmadas,
      cobertura: sesiones.length - canceladas,
    },
    cumplimiento: {
      porcentaje: porcentaje(dosisAcumulada, ejerciciosMedibles),
      ejerciciosMedibles,
      ejerciciosRealizados,
      sesionesSinDatosCompletos,
    },
    continuidad: {
      semanasConSesionVerificada: semanasVerificadas.length,
      ultimaRachaVerificada,
      semanas: semanasOrdenadas,
    },
  };
}

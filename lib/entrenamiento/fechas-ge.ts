/** Cálculo puro para la vista previa del calendario GE; no registra sesiones. */
export function calcularFechasGE(lunes: string, semanas: number, dias: number[]) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lunes) ||
    !Number.isInteger(semanas) || semanas < 1 || semanas > 8 ||
    dias.length < 1 || dias.length > 7 || new Set(dias).size !== dias.length ||
    dias.some((dia) => !Number.isInteger(dia) || dia < 1 || dia > 7)) return [];

  const inicio = new Date(`${lunes}T00:00:00Z`);
  if (Number.isNaN(inicio.getTime()) || inicio.toISOString().slice(0, 10) !== lunes || inicio.getUTCDay() !== 1) return [];

  const fechas: { fecha: string; dia: number }[] = [];
  for (let semana = 0; semana < semanas; semana++) {
    for (const dia of [...dias].sort((a, b) => a - b)) {
      const fecha = new Date(inicio);
      fecha.setUTCDate(fecha.getUTCDate() + semana * 7 + dia - 1);
      fechas.push({ fecha: fecha.toISOString().slice(0, 10), dia });
    }
  }
  return fechas;
}

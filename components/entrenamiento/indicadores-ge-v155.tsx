import type { IndicadoresGEV155 } from "@/lib/entrenamiento/indicadores-ge-v155";

type Props = {
  indicadores: IndicadoresGEV155 | null;
  error: boolean;
  excluido: boolean;
  vista: "cliente" | "entrenador";
};

function valorPorcentaje(valor: number | null): string {
  return valor === null ? "Sin datos" : `${valor.toLocaleString("es-PE", { maximumFractionDigits: 1 })}%`;
}

export default function IndicadoresGEV155({ indicadores, error, excluido, vista }: Props) {
  if (excluido) return null;
  if (error || !indicadores) {
    return (
      <p role="alert" className="mt-6 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-5 text-sm text-amber-800 dark:text-amber-200">
        No se pudieron consultar los indicadores GE V15.5. Comprueba que su migración esté aplicada y vuelve a cargar la página.
      </p>
    );
  }

  const { asistencia, cumplimiento, continuidad } = indicadores;
  const tarjetas = [
    {
      nombre: "Asistencia confirmada",
      valor: valorPorcentaje(asistencia.porcentaje),
      descripcion: `${indicadores.verificadas} sesiones realizadas y ${indicadores.ausenciasConfirmadas} ausencias confirmadas.`,
      detalle: `${asistencia.confirmadas} de ${asistencia.cobertura} sesiones no canceladas tienen resultado verificado.`,
    },
    {
      nombre: "Cumplimiento de ejercicios",
      valor: valorPorcentaje(cumplimiento.porcentaje),
      descripcion: "Dosis real/prescrita por ejercicio en sesiones validadas, con máximo del 100 % por ejercicio.",
      detalle: `${cumplimiento.ejerciciosRealizados} ejercicios realizados · ${cumplimiento.ejerciciosMedibles} objetivos evaluables.`,
    },
    {
      nombre: "Continuidad verificada",
      valor: continuidad.semanasConSesionVerificada > 0
        ? `${continuidad.ultimaRachaVerificada} sem.` : "Sin datos",
      descripcion: "Última racha de semanas consecutivas con al menos una ejecución validada.",
      detalle: `${continuidad.semanasConSesionVerificada} semanas con actividad acreditada.`,
    },
  ];

  return (
    <section id="mi-progreso" aria-label="Indicadores de adherencia GE V15.5"
      className="mt-6 scroll-mt-8 space-y-5 rounded-[28px] border border-cyan-400/20 bg-[#0c1d32] p-5 text-white sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-widest text-cyan-300">GE · V15.5 · Indicadores verificables</p>
          <h3 className="mt-2 text-2xl font-black">{vista === "cliente" ? "Mi adherencia y progreso" : "Adherencia y progreso del cliente"}</h3>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">
            Indicadores descriptivos del GE de prueba funcional. Ninguna sesión programada, pendiente de revisión
            o vencida sin verificar cuenta automáticamente como realizada ni ausente.
          </p>
        </div>
        <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-xs font-bold text-cyan-200">
          {asistencia.confirmadas} resultados confirmados
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {tarjetas.map((tarjeta) => (
          <article key={tarjeta.nombre} className="flex flex-col rounded-2xl border border-white/10 bg-[#10243b] p-5">
            <p className="text-sm font-semibold text-slate-200">{tarjeta.nombre}</p>
            <p className="mt-3 text-3xl font-black tabular-nums text-cyan-200">{tarjeta.valor}</p>
            <p className="mt-3 text-sm leading-6 text-slate-300">{tarjeta.descripcion}</p>
            <p className="mt-auto pt-4 text-xs leading-5 text-slate-400">{tarjeta.detalle}</p>
          </article>
        ))}
      </div>

      <div className="grid gap-3 rounded-2xl border border-white/10 bg-[#0b192b] p-4 text-sm sm:grid-cols-3">
        <p><strong className="block text-xl text-white">{indicadores.pendientesRevision}</strong><span className="text-slate-300">Ejecuciones enviadas sin validar</span></p>
        <p><strong className="block text-xl text-white">{indicadores.sinResultadoVencidas}</strong><span className="text-slate-300">Sesiones vencidas sin resultado confirmado</span></p>
        <p><strong className="block text-xl text-white">{indicadores.canceladas}</strong><span className="text-slate-300">Sesiones canceladas, excluidas del cálculo</span></p>
      </div>

      {cumplimiento.sesionesSinDatosCompletos > 0 && (
        <p role="status" className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-200">
          {cumplimiento.sesionesSinDatosCompletos} sesiones validadas tienen registros de ejercicios incompletos o inconsistentes;
          se excluyeron únicamente del cálculo de cumplimiento.
        </p>
      )}

      <div>
        <h4 className="text-base font-bold">Evolución semanal documentada</h4>
        <p className="mt-1 text-xs text-slate-400">Las semanas sin evidencia siguen pendientes, no representan inasistencia.</p>
        {continuidad.semanas.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-white/15 p-4 text-sm text-slate-300">Aún no hay fechas programadas.</p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {continuidad.semanas.map((semana) => (
              <div key={semana.lunes} className="rounded-xl border border-white/10 bg-[#10243b] p-3 text-sm">
                <p className="font-bold text-white">Semana del {semana.lunes.slice(8, 10)}/{semana.lunes.slice(5, 7)}</p>
                <p className="mt-2 text-emerald-200">{semana.verificadas} verificadas</p>
                <p className="text-amber-200">{semana.ausencias} ausencias confirmadas</p>
                <p className="text-slate-300">{semana.porResolver} por resolver</p>
              </div>
            ))}
          </div>
        )}
      </div>
      <p className="border-t border-white/10 pt-4 text-xs leading-5 text-slate-400">
        Los porcentajes son provisionales mientras existan sesiones por resolver. No sustituyen los instrumentos
        ni la evaluación estadística oficial de la tesis. Los datos GE/GC del estudio permanecen separados.
      </p>
    </section>
  );
}

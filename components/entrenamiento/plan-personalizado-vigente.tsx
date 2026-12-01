import { nombreDia } from "@/lib/entrenamiento/disponibilidad";
import type { EjercicioBorrador } from "@/lib/entrenamiento/borrador-plan";
import type { PlanPersonalizadoVigente as Plan } from "@/lib/entrenamiento/planes-asignados";

function carga(ejercicio: EjercicioBorrador): string {
  if (ejercicio.tipo !== "fuerza") return `${ejercicio.minutos} minutos`; // completo al aprobar
  if (ejercicio.modo === "tiempo") return `${ejercicio.series} series · ${ejercicio.minutos} min totales`;
  return `${ejercicio.series} series × ${ejercicio.repeticiones} repeticiones` +
    (ejercicio.minutos !== null ? ` · ${ejercicio.minutos} min totales` : "");
}

export default function PlanPersonalizadoVigente({ plan }: { plan: Plan }) {
  return (
    <section aria-label="Plan personalizado vigente" className="space-y-5 rounded-3xl border border-emerald-400/30 bg-white p-5 text-slate-900 shadow-lg dark:bg-[#102239] dark:text-white sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">V14 · Plan personalizado asignado</p>
          <h2 className="mt-2 text-xl font-extrabold">Plan semanal vigente</h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {plan.objetivo.replaceAll("_", " ")} · {plan.frecuencia_semanal} días por semana · máximo {plan.minutos_por_sesion} min por sesión
          </p>
        </div>
        <span className="rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:bg-emerald-300/15 dark:text-emerald-200">Vigente</span>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Versión profesional aprobada {plan.version_aprobada} · Asignada el {new Date(plan.asignado_en).toLocaleDateString("es-PE", { timeZone: "America/Lima" })}
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {plan.sesiones.map((sesion) => (
          <article key={sesion.dia} className="rounded-xl border border-slate-200 p-4 dark:border-white/15 dark:bg-slate-900/50">
            <h3 className="font-bold">{nombreDia(sesion.dia)}</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {sesion.lugar === "casa" ? "Casa" : "Gimnasio"} · {sesion.modalidad === "presencial" ? "Presencial" : "Virtual"}
            </p>
            <ol className="mt-3 list-decimal space-y-3 pl-5">
              {sesion.ejercicios.map((ejercicio) => (
                <li key={ejercicio.id} className="text-sm">
                  <p className="font-semibold">{ejercicio.nombre}</p>
                  <p className="text-slate-600 dark:text-slate-300">{carga(ejercicio)}</p>
                  {ejercicio.descanso_segundos !== null && <p className="text-xs text-slate-500 dark:text-slate-400">Descanso: {ejercicio.descanso_segundos} segundos</p>}
                  {ejercicio.indicaciones && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{ejercicio.indicaciones}</p>}
                </li>
              ))}
            </ol>
          </article>
        ))}
      </div>
      <p className="rounded-lg border border-amber-400/30 bg-amber-100/50 p-3 text-xs text-amber-950 dark:bg-amber-400/10 dark:text-amber-200">
        El cliente ya puede consultar su rutina aprobada. En la sección siguiente puedes programar las fechas y horas de sus sesiones GE. La asistencia, la ejecución real y los indicadores de progreso todavía requieren el registro y la validación de la siguiente etapa.
      </p>
    </section>
  );
}

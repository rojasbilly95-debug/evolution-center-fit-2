"use client";

import { useState, type ReactNode } from "react";

import { DIAS_SEMANA, nombreDia } from "@/lib/entrenamiento/disponibilidad";
import { resumenTiempoSesion, type EjercicioBorrador } from "@/lib/entrenamiento/borrador-plan";
import type { PlanPersonalizadoVigente as Plan } from "@/lib/entrenamiento/planes-asignados";
import type { SesionPersonalizadaProgramada } from "@/lib/entrenamiento/calendario-personalizado";

type Props = {
  plan: Plan;
  nombreCliente: string;
  sesionesProgramadas: SesionPersonalizadaProgramada[];
  errorCalendario: boolean;
};

type IconoNombre = "calendario" | "reloj" | "fuerza" | "cardio" | "movilidad" | "verificado";

function Icono({ nombre, className = "h-5 w-5" }: { nombre: IconoNombre; className?: string }) {
  const trazos: Record<IconoNombre, ReactNode> = {
    calendario: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18" /></>,
    reloj: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    fuerza: <><path d="M6 7 4 9m14 8 2-2M7 17l10-10M3 10l4-4 3 3-4 4zm11 5 4-4 3 3-4 4z" /></>,
    cardio: <path d="M3 12h4l2-5 4 10 2-5h6" />,
    movilidad: <><circle cx="12" cy="4" r="2" /><path d="m6 10 6-3 6 3m-6-3v7l-4 6m4-6 5 6" /></>,
    verificado: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
  };
  return <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{trazos[nombre]}</svg>;
}

function tituloObjetivo(objetivo: string) {
  const nombres: Record<string, string> = {
    perder_grasa: "Perder grasa",
    ganar_masa_muscular: "Ganar masa muscular",
    mejorar_condicion_fisica: "Mejorar condición física",
    mejorar_resistencia: "Mejorar resistencia",
  };
  return nombres[objetivo] ?? objetivo.replaceAll("_", " ");
}

function dosis(ejercicio: EjercicioBorrador): string[] {
  if (ejercicio.tipo !== "fuerza") {
    return [
      `${ejercicio.minutos} min totales`,
      ...(ejercicio.descanso_segundos !== null ? [`Pausa: ${ejercicio.descanso_segundos} s`] : []),
    ];
  }

  return [
    ...(ejercicio.series !== null ? [`${ejercicio.series} series`] : []),
    ...(ejercicio.modo === "tiempo"
      ? []
      : ejercicio.repeticiones !== null ? [`${ejercicio.repeticiones} repeticiones`] : []),
    ...(ejercicio.descanso_segundos !== null ? [`Descanso: ${ejercicio.descanso_segundos} s`] : []),
    ...(ejercicio.minutos !== null ? [`${ejercicio.minutos} min totales`] : []),
  ];
}

function clasificacion(ejercicio: EjercicioBorrador) {
  if (ejercicio.tipo === "aerobico") return {
    nombre: "Cardiovascular", icono: "cardio" as const, color: "text-cyan-700 dark:text-cyan-200",
    fondo: "bg-cyan-100 dark:bg-cyan-300/10",
  };
  if (ejercicio.tipo === "movilidad") return {
    nombre: "Movilidad", icono: "movilidad" as const, color: "text-violet-700 dark:text-violet-200",
    fondo: "bg-violet-100 dark:bg-violet-300/10",
  };
  return {
    nombre: "Fuerza", icono: "fuerza" as const, color: "text-emerald-700 dark:text-emerald-200",
    fondo: "bg-emerald-100 dark:bg-emerald-300/10",
  };
}

/** Vista profesional de solo lectura: nunca cambia el plan ni registra asistencia. */
export default function PlanPersonalizadoVigente({
  plan, nombreCliente, sesionesProgramadas, errorCalendario,
}: Props) {
  const sesiones = [...plan.sesiones].sort((a, b) => a.dia - b.dia);
  const [diaElegido, setDiaElegido] = useState(sesiones[0]?.dia ?? 1);
  const actual = sesiones.find(({ dia }) => dia === diaElegido) ?? sesiones[0];
  const cantidadEjercicios = sesiones.reduce((cantidad, item) => cantidad + item.ejercicios.length, 0);
  const programadas = sesionesProgramadas.filter(({ estado }) => estado === "programada");
  const tiempo = actual ? resumenTiempoSesion(actual, plan.minutos_por_sesion) : null;

  if (!actual) return null;

  const citasDelDia = programadas.filter(({ dia_semana }) => dia_semana === actual.dia);

  return (
    <section aria-label="Plan personalizado vigente" className="space-y-5 text-slate-900 dark:text-white">
      <div className="relative isolate overflow-hidden rounded-[28px] border border-cyan-300/40 bg-gradient-to-br from-[#e7f9fb] via-white to-[#eff0ff] px-5 py-7 shadow-[0_20px_60px_rgba(10,38,63,0.10)] dark:border-cyan-300/20 dark:from-[#153146] dark:via-[#10243b] dark:to-[#1a2040] sm:px-7 sm:py-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-28 -z-10 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.15em] text-cyan-800 dark:text-cyan-200"><Icono nombre="verificado" className="h-4 w-4" /> V14 · Plan personalizado asignado</p>
            <h2 className="mt-3 break-words text-2xl font-black tracking-tight text-[#11233a] dark:text-white sm:text-3xl">Plan semanal de {nombreCliente}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-200">
              Objetivo: <strong className="text-slate-950 dark:text-white">{tituloObjetivo(plan.objetivo)}</strong>.
              Revisa la versión aprobada y organiza las sesiones con fechas y horarios.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-900 dark:bg-emerald-300/10 dark:text-emerald-200">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" /> Aprobado y vigente
          </span>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { dato: plan.frecuencia_semanal, nombre: "Días por semana", icono: "calendario" as const },
            { dato: cantidadEjercicios, nombre: "Ejercicios aprobados", icono: "fuerza" as const },
            { dato: `${plan.minutos_por_sesion} min`, nombre: "Límite por sesión", icono: "reloj" as const },
            { dato: errorCalendario ? "—" : programadas.length, nombre: "Sesiones programadas", icono: "calendario" as const },
          ].map(({ dato, nombre, icono }) => (
            <div key={nombre} className="rounded-2xl border border-slate-200/90 bg-white/75 p-4 dark:border-white/10 dark:bg-white/[0.05]">
              <Icono nombre={icono} className="h-5 w-5 text-cyan-700 dark:text-cyan-300" />
              <p className="mt-2 text-2xl font-black tabular-nums text-slate-950 dark:text-white">{dato}</p>
              <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-300">{nombre}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">
            Versión profesional {plan.version_aprobada} · Asignada el {new Date(plan.asignado_en).toLocaleDateString("es-PE", { timeZone: "America/Lima" })}
          </p>
          <a href="#programacion-ge" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-md shadow-cyan-700/15 transition hover:bg-cyan-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 dark:bg-cyan-400 dark:text-[#071b2b] dark:hover:bg-cyan-300">
            Ir a programar sesiones <span className="ml-2" aria-hidden="true">→</span>
          </a>
        </div>
      </div>

      <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-[0_16px_40px_rgba(10,38,63,0.07)] dark:border-white/10 dark:bg-[#102239] sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.15em] text-cyan-800 dark:text-cyan-300">Revisión del entrenador</p>
            <h3 className="mt-2 text-xl font-black text-slate-950 dark:text-white sm:text-2xl">Consulta cada día del plan</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Los ejercicios e indicaciones pertenecen a la versión aprobada.</p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600 dark:bg-white/10 dark:text-slate-200">Solo lectura</span>
        </div>

        <div role="tablist" aria-label="Días de entrenamiento del cliente" className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
          {DIAS_SEMANA.map(({ numero, corto }) => {
            const dia = sesiones.find((sesion) => sesion.dia === numero);
            const elegido = actual.dia === numero;
            return (
              <button key={numero} type="button" role="tab" id={`entrenador-dia-tab-${numero}`}
                aria-selected={elegido} aria-controls="entrenador-dia-contenido" disabled={!dia}
                onClick={() => setDiaElegido(numero)}
                className={`min-h-[76px] rounded-2xl border px-3 py-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 ${elegido
                  ? "border-cyan-600 bg-cyan-600 text-white shadow-lg shadow-cyan-600/15 dark:border-cyan-400 dark:bg-cyan-400/20"
                  : dia
                    ? "border-slate-200 bg-slate-50 text-slate-900 hover:border-cyan-400 hover:bg-cyan-50 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
                    : "cursor-not-allowed border-slate-100 bg-slate-50/50 text-slate-400 dark:border-white/5 dark:bg-white/[0.02] dark:text-slate-500"}`}>
                <span className="block text-sm font-extrabold">{corto}</span>
                <span className={`mt-1 block text-xs ${elegido ? "text-cyan-50" : "text-slate-500 dark:text-slate-400"}`}>
                  {dia ? `${dia.ejercicios.length} ejercicios` : "Descanso"}
                </span>
              </button>
            );
          })}
        </div>

        <div id="entrenador-dia-contenido" role="tabpanel" aria-labelledby={`entrenador-dia-tab-${actual.dia}`} className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-200 bg-cyan-50/80 p-4 dark:border-cyan-300/20 dark:bg-cyan-400/[0.06]">
            <div>
              <h4 className="text-lg font-black text-slate-950 dark:text-white">{nombreDia(actual.dia)}</h4>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                {actual.lugar === "casa" ? "Casa" : "Gimnasio"} · Modalidad {actual.modalidad === "virtual" ? "virtual" : "presencial"}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-sm font-bold">{actual.ejercicios.length} ejercicios</p>
              {tiempo && tiempo.sinTiempo === 0 && (
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">≈ {tiempo.minutos} min orientativos</p>
              )}
            </div>
          </div>

          {!errorCalendario && citasDelDia.length > 0 && (
            <details className="mt-3 rounded-xl border border-emerald-300/50 bg-emerald-50 p-3 text-sm dark:border-emerald-300/20 dark:bg-emerald-400/[0.06]">
              <summary className="cursor-pointer font-bold text-emerald-900 dark:text-emerald-200">{citasDelDia.length} sesión(es) con fecha programada para este día</summary>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {citasDelDia.map((cita) => (
                  <li key={cita.id} className="rounded-lg bg-white/70 px-3 py-2 text-slate-700 dark:bg-white/5 dark:text-slate-200">
                    {cita.fecha_programada.split("-").reverse().join("/")} · {cita.hora_programada.slice(0, 5)} (Lima) · Programada
                  </li>
                ))}
              </ul>
            </details>
          )}

          <ol className="mt-4 grid gap-3 lg:grid-cols-2" aria-label={`Ejercicios del ${nombreDia(actual.dia)}`}>
            {actual.ejercicios.map((ejercicio, indice) => {
              const tipo = clasificacion(ejercicio);
              return (
                <li key={`${actual.dia}-${ejercicio.id}`} className="min-w-0">
                  <article className="h-full rounded-2xl border border-slate-200 bg-slate-50/40 p-4 dark:border-white/10 dark:bg-slate-950/30 sm:p-5">
                    <div className="flex items-start gap-3">
                      <span aria-hidden="true" className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl text-lg font-black ${tipo.fondo} ${tipo.color}`}>
                        <Icono nombre={tipo.icono} className="h-5 w-5" /><span className="text-[10px]">{String(indice + 1).padStart(2, "0")}</span>
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{tipo.nombre} · {ejercicio.grupo}</p>
                        <h5 className="mt-1 text-base font-extrabold leading-snug text-slate-950 dark:text-white">{ejercicio.nombre}</h5>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {dosis(ejercicio).map((dato) => <span key={dato} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-100">{dato}</span>)}
                        </div>
                      </div>
                    </div>
                    {ejercicio.indicaciones.trim() && (
                      <details className="group mt-4 rounded-xl border border-slate-200 bg-white/70 dark:border-white/10 dark:bg-white/[0.04]">
                        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-bold text-cyan-800 focus-visible:outline-2 focus-visible:outline-cyan-500 dark:text-cyan-200 [&::-webkit-details-marker]:hidden">
                          Indicaciones profesionales <span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span>
                        </summary>
                        <p className="border-t border-slate-200 px-3 py-3 text-sm leading-6 text-slate-700 dark:border-white/10 dark:text-slate-200">{ejercicio.indicaciones}</p>
                      </details>
                    )}
                  </article>
                </li>
              );
            })}
          </ol>
        </div>

        <p className="mt-5 rounded-xl bg-slate-100 px-4 py-3 text-xs leading-6 text-slate-600 dark:bg-white/5 dark:text-slate-300">
          Las duraciones son orientativas; no incluyen necesariamente calentamiento, transiciones ni todas las pausas. La aprobación del plan no acredita la ejecución ni la asistencia.
        </p>
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border border-amber-300/60 bg-amber-50 p-5 dark:border-amber-300/20 dark:bg-amber-300/[0.07] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-extrabold text-amber-950 dark:text-amber-100">Siguiente paso · Calendario GE</p>
          <p className="mt-1 text-sm leading-6 text-amber-900 dark:text-amber-100/90">
            {errorCalendario
              ? "No se pudo consultar el calendario. Comprueba la migración y los permisos antes de programar."
              : programadas.length === 0
                ? "El plan está aprobado y disponible para el cliente. Falta definir las fechas y horas de entrenamiento."
                : `Hay ${programadas.length} sesiones programadas. Revisa sus horarios abajo y comprueba su aparición en el calendario del cliente.`}
            {" "}La asistencia y la realización no se registran desde esta vista.
          </p>
        </div>
        {!errorCalendario && <a href="#programacion-ge" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-amber-700/25 bg-white px-4 py-2.5 text-sm font-extrabold text-amber-950 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-amber-700 dark:border-amber-300/20 dark:bg-white/10 dark:text-amber-100 dark:hover:bg-white/15">Ver programación <span aria-hidden="true" className="ml-2">→</span></a>}
      </div>
    </section>
  );
}

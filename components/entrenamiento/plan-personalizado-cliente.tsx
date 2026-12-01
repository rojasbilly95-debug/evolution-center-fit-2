"use client";

import Link from "next/link";
import { useState } from "react";

import { DIAS_SEMANA, nombreDia } from "@/lib/entrenamiento/disponibilidad";
import { resumenTiempoSesion, type EjercicioBorrador } from "@/lib/entrenamiento/borrador-plan";
import type { PlanPersonalizadoVigente } from "@/lib/entrenamiento/planes-asignados";
import type { SesionPersonalizadaProgramada } from "@/lib/entrenamiento/calendario-personalizado";

type IconoNombre = "calendario" | "reloj" | "fuerza" | "cardio" | "movilidad" | "verificado" | "ubicacion" | "flecha";

function Icono({ nombre, className = "h-5 w-5" }: { nombre: IconoNombre; className?: string }) {
  const contenido: Record<IconoNombre, React.ReactNode> = {
    calendario: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18" /></>,
    reloj: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    fuerza: <><path d="M6 7 4 9m14 8 2-2M7 17l10-10M3 10l4-4 3 3-4 4zm11 5 4-4 3 3-4 4z" /></>,
    cardio: <path d="M3 12h4l2-5 4 10 2-5h6" />,
    movilidad: <><circle cx="12" cy="4" r="2" /><path d="m6 10 6-3 6 3m-6-3v7l-4 6m4-6 5 6" /></>,
    verificado: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
    ubicacion: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    flecha: <path d="M4 12h16m-6-6 6 6-6 6" />,
  };

  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {contenido[nombre]}
    </svg>
  );
}

function nombreObjetivo(objetivo: string): string {
  const objetivos: Record<string, string> = {
    perder_grasa: "Perder grasa",
    ganar_masa_muscular: "Ganar masa muscular",
    mejorar_condicion_fisica: "Mejorar condición física",
    mejorar_resistencia: "Mejorar resistencia",
  };
  return objetivos[objetivo] ?? objetivo.replaceAll("_", " ");
}

function detalleCarga(ejercicio: EjercicioBorrador): string[] {
  if (ejercicio.tipo !== "fuerza") {
    return [`${ejercicio.minutos} min totales`, ...(ejercicio.descanso_segundos !== null ? [`Pausa: ${ejercicio.descanso_segundos} s`] : [])];
  }

  if (ejercicio.modo === "tiempo") {
    return [`${ejercicio.series} series`, `${ejercicio.minutos} min totales`, ...(ejercicio.descanso_segundos !== null ? [`Descanso: ${ejercicio.descanso_segundos} s`] : [])];
  }

  return [
    `${ejercicio.series} series`,
    `${ejercicio.repeticiones} repeticiones`,
    ...(ejercicio.descanso_segundos !== null ? [`Descanso: ${ejercicio.descanso_segundos} s`] : []),
    ...(ejercicio.minutos !== null ? [`${ejercicio.minutos} min totales`] : []),
  ];
}

function tipoEjercicio(ejercicio: EjercicioBorrador) {
  if (ejercicio.tipo === "aerobico") return { texto: "Cardiovascular", icono: "cardio" as const, color: "text-cyan-700 dark:text-cyan-300", fondo: "bg-cyan-100 dark:bg-cyan-400/10" };
  if (ejercicio.tipo === "movilidad") return { texto: "Movilidad", icono: "movilidad" as const, color: "text-violet-700 dark:text-violet-300", fondo: "bg-violet-100 dark:bg-violet-400/10" };
  return { texto: "Fuerza", icono: "fuerza" as const, color: "text-emerald-700 dark:text-emerald-300", fondo: "bg-emerald-100 dark:bg-emerald-400/10" };
}

function hoyEnLima() {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const valor = (tipo: string) => partes.find((parte) => parte.type === tipo)?.value ?? "";
  return `${valor("year")}-${valor("month")}-${valor("day")}`;
}

/** Presentación de solo lectura: nunca modifica la versión aprobada ni simula una sesión realizada. */
export default function PlanPersonalizadoCliente({
  plan, sesionesProgramadas, errorCalendario,
}: {
  plan: PlanPersonalizadoVigente;
  sesionesProgramadas: SesionPersonalizadaProgramada[];
  errorCalendario: boolean;
}) {
  const sesiones = [...plan.sesiones].sort((a, b) => a.dia - b.dia);
  const [diaSeleccionado, seleccionarDia] = useState(sesiones[0]?.dia ?? 1);
  const sesion = sesiones.find((item) => item.dia === diaSeleccionado) ?? sesiones[0];
  const totalEjercicios = sesiones.reduce((total, item) => total + item.ejercicios.length, 0);
  const tiempo = sesion ? resumenTiempoSesion(sesion, plan.minutos_por_sesion) : null;
  const hoy = hoyEnLima();
  const futuras = sesionesProgramadas.filter((item) => item.estado === "programada" &&
    item.fecha_programada >= hoy);
  const proxima = [...futuras].sort((a, b) => a.fecha_programada.localeCompare(b.fecha_programada))[0];

  if (!sesion) return null;

  return (
    <section aria-label="Plan personalizado vigente" className="space-y-6">
      <div className="relative isolate overflow-hidden rounded-[28px] border border-cyan-300/40 bg-gradient-to-br from-[#e8f9fb] via-white to-[#eef3ff] px-5 py-7 text-[#102238] shadow-[0_20px_60px_rgba(10,38,63,0.10)] dark:border-cyan-300/20 dark:from-[#153146] dark:via-[#10243b] dark:to-[#1a2040] dark:text-white sm:px-8 sm:py-9">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 -z-10 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl" />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-cyan-800 dark:text-cyan-200">
              <Icono nombre="verificado" className="h-4 w-4" /> Plan validado por tu entrenador
            </span>
            <h2 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">Tu plan semanal</h2>
            <p className="mt-2 text-base leading-relaxed text-slate-700 dark:text-slate-200">
              Diseñado para tu objetivo: <strong className="font-bold text-slate-950 dark:text-white">{nombreObjetivo(plan.objetivo)}</strong>.
              Consulta un día y revisa los ejercicios a tu ritmo.
            </p>
          </div>
          <span className="inline-flex min-h-9 items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-100 px-3 py-1.5 text-sm font-bold text-emerald-900 dark:bg-emerald-400/10 dark:text-emerald-200">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-500" /> Vigente
          </span>
        </div>

        <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/90 bg-white/75 p-4 dark:border-white/10 dark:bg-white/5">
            <Icono nombre="calendario" className="h-5 w-5 text-cyan-700 dark:text-cyan-300" />
            <p className="mt-2 text-2xl font-black tabular-nums">{plan.frecuencia_semanal}</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">Días por semana</p>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white/75 p-4 dark:border-white/10 dark:bg-white/5">
            <Icono nombre="fuerza" className="h-5 w-5 text-cyan-700 dark:text-cyan-300" />
            <p className="mt-2 text-2xl font-black tabular-nums">{totalEjercicios}</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">Ejercicios en el plan</p>
          </div>
          <div className="col-span-2 rounded-2xl border border-slate-200/90 bg-white/75 p-4 dark:border-white/10 dark:bg-white/5 sm:col-span-1">
            <Icono nombre="reloj" className="h-5 w-5 text-cyan-700 dark:text-cyan-300" />
            <p className="mt-2 text-2xl font-black tabular-nums">{plan.minutos_por_sesion} <span className="text-base font-semibold">min</span></p>
            <p className="text-sm text-slate-600 dark:text-slate-300">Máximo por sesión</p>
          </div>
        </div>

        <details className="mt-5 text-sm text-slate-600 dark:text-slate-300">
          <summary className="w-fit cursor-pointer rounded-md py-1 font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-cyan-500">Información de la asignación</summary>
          <p className="mt-2">Versión aprobada {plan.version_aprobada} · Asignada el {new Date(plan.asignado_en).toLocaleDateString("es-PE", { timeZone: "America/Lima" })}</p>
        </details>
        {proxima && (
          <Link href="/cliente#mi-calendario" className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-300/30 bg-cyan-400/10 px-4 py-3 text-sm font-bold text-cyan-900 dark:text-cyan-100">
            <span>Próxima sesión confirmada: {proxima.fecha_programada.split("-").reverse().join("/")} · {proxima.hora_programada.slice(0, 5)} (Lima)</span>
            <span>Ver calendario →</span>
          </Link>
        )}
      </div>

      <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-[0_16px_40px_rgba(10,38,63,0.07)] dark:border-white/10 dark:bg-[#102239] sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-cyan-800 dark:text-cyan-300">Tu semana de entrenamiento</p>
            <h3 className="mt-2 text-xl font-black text-slate-950 dark:text-white sm:text-2xl">Elige el día que quieres consultar</h3>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-200">Solo lectura · Plan aprobado</span>
        </div>

        <div role="tablist" aria-label="Días del plan" className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {DIAS_SEMANA.map(({ numero, corto }) => {
            const programado = sesiones.find((item) => item.dia === numero);
            const activo = numero === sesion.dia;
            return (
              <button
                key={numero}
                type="button"
                role="tab"
                id={`ecf-dia-tab-${numero}`}
                aria-selected={activo}
                aria-controls="ecf-dia-contenido"
                disabled={!programado}
                onClick={() => seleccionarDia(numero)}
                className={`min-h-20 rounded-2xl border px-3 py-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 ${activo ? "border-cyan-600 bg-cyan-600 text-white shadow-lg shadow-cyan-500/15 dark:border-cyan-400 dark:bg-cyan-400/20" : programado ? "border-slate-200 bg-slate-50 text-slate-900 hover:border-cyan-400 hover:bg-cyan-50 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10" : "cursor-not-allowed border-slate-100 bg-slate-50/40 text-slate-400 dark:border-white/5 dark:bg-white/[0.02] dark:text-slate-500"}`}
              >
                <span className="block text-sm font-bold">{corto}</span>
                <span className={`mt-1 block text-xs ${activo ? "text-cyan-50" : "text-slate-500 dark:text-slate-400"}`}>
                  {programado ? `${programado.ejercicios.length} ejercicios` : "Descanso"}
                </span>
              </button>
            );
          })}
        </div>

        <div id="ecf-dia-contenido" role="tabpanel" aria-labelledby={`ecf-dia-tab-${sesion.dia}`} className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-200 bg-cyan-50/70 px-4 py-4 dark:border-cyan-300/20 dark:bg-cyan-400/[0.07] sm:px-5">
            <div>
              <h4 className="text-lg font-extrabold text-slate-950 dark:text-white">{nombreDia(sesion.dia)}</h4>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5"><Icono nombre="ubicacion" className="h-4 w-4" /> Lugar: {sesion.lugar === "casa" ? "Casa" : "Gimnasio"}</span>
                <span>Modalidad: {sesion.modalidad === "presencial" ? "Presencial" : "Virtual"}</span>
              </div>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-sm font-bold text-slate-900 dark:text-white">{sesion.ejercicios.length} ejercicios</p>
              {tiempo && tiempo.sinTiempo === 0 && (
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">≈ {tiempo.minutos} min orientativos</p>
              )}
            </div>
          </div>

          <ol className="mt-4 space-y-3" aria-label={`Ejercicios del ${nombreDia(sesion.dia)}`}>
            {sesion.ejercicios.map((ejercicio, indice) => {
              const tipo = tipoEjercicio(ejercicio);
              return (
                <li key={`${sesion.dia}-${ejercicio.id}`}>
                  <article className="rounded-2xl border border-slate-200 bg-white p-4 transition-colors dark:border-white/10 dark:bg-slate-950/30 sm:p-5">
                    <div className="flex items-start gap-3 sm:gap-4">
                      <div aria-hidden="true" className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl ${tipo.fondo} ${tipo.color}`}>
                        <Icono nombre={tipo.icono} className="h-6 w-6" />
                        <span className="mt-0.5 text-[10px] font-extrabold">{String(indice + 1).padStart(2, "0")}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{tipo.texto} · {ejercicio.grupo}</p>
                        <h5 className="mt-1 text-base font-extrabold leading-snug text-slate-950 dark:text-white sm:text-lg">{ejercicio.nombre}</h5>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {detalleCarga(ejercicio).map((detalle) => (
                            <span key={detalle} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-100">{detalle}</span>
                          ))}
                        </div>
                      </div>
                    </div>
                    {ejercicio.indicaciones.trim() && (
                      <details className="group mt-4 rounded-xl border border-slate-200 bg-slate-50/70 dark:border-white/10 dark:bg-white/[0.04]">
                        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-bold text-cyan-800 focus-visible:outline-2 focus-visible:outline-cyan-500 dark:text-cyan-200 [&::-webkit-details-marker]:hidden">
                          <span>Ver indicaciones del entrenador</span>
                          <svg aria-hidden="true" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
                        </summary>
                        <p className="border-t border-slate-200 px-4 py-4 text-sm leading-7 text-slate-700 dark:border-white/10 dark:text-slate-200">{ejercicio.indicaciones}</p>
                      </details>
                    )}
                  </article>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="mt-5 rounded-xl bg-slate-100 px-4 py-3 text-sm leading-relaxed text-slate-600 dark:bg-white/5 dark:text-slate-300">
          Los tiempos son orientativos, no incluyen todos los cambios, calentamiento ni pausas. Sigue las indicaciones del entrenador y comunícale cualquier molestia.
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border border-amber-300/60 bg-amber-50 p-5 dark:border-amber-300/20 dark:bg-amber-300/[0.07] sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-3xl">
          <p className="text-base font-extrabold text-amber-950 dark:text-amber-100">¿Qué sigue después?</p>
          <p className="mt-1 text-sm leading-relaxed text-amber-900 dark:text-amber-100/90">
            {errorCalendario
              ? "No se pudo consultar la programación; pide a tu entrenador que compruebe el calendario."
              : sesionesProgramadas.length > 0
                ? `Tu entrenador programó ${sesionesProgramadas.length} sesiones. Consulta sus fechas y horas en el calendario. El registro de ejecución y asistencia se habilitará en la siguiente etapa de GE.`
                : "Tu plan ya está aprobado y asignado. El entrenador aún debe fijar las fechas y horas de tus sesiones; luego aparecerán en tu calendario."}
          </p>
        </div>
        <Link href="/cliente#mi-calendario" className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-700/25 bg-white px-4 py-3 text-sm font-bold text-amber-950 transition hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 dark:border-amber-300/20 dark:bg-white/10 dark:text-amber-100 dark:hover:bg-white/15">
          Ver calendario general <Icono nombre="flecha" className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}

"use client";

import { useState } from "react";
import type {
  DiaPropuesto,
  EjercicioPropuesto,
  PropuestaSemanal,
} from "@/lib/entrenamiento/propuesta-semanal";
import { nombreDia } from "@/lib/entrenamiento/disponibilidad";

type Seleccion = { dia: number; ejercicios: EjercicioPropuesto[] };

export default function PropuestaSemanalEditor({
  propuesta,
}: {
  propuesta: PropuestaSemanal;
}) {
  const [selecciones, setSelecciones] = useState<Seleccion[]>(
    () => propuesta.dias.map(({ dia, ejercicios }) => ({ dia, ejercicios }))
  );
  const [mensaje, setMensaje] = useState("");

  function cambiar(dia: DiaPropuesto, posicion: number, id: number) {
    const alternativa = dia.alternativas.find((item) => item.id === id);
    if (!alternativa) return;
    setSelecciones((anteriores) => anteriores.map((item) => {
      if (item.dia !== dia.dia || item.ejercicios.some((e, i) => i !== posicion && e.id === id)) {
        return item;
      }
      return {
        ...item,
        ejercicios: item.ejercicios.map((e, i) => i === posicion ? alternativa : e),
      };
    }));
    setMensaje("");
  }

  function quitar(dia: number, posicion: number) {
    setSelecciones((anteriores) => anteriores.map((item) => item.dia === dia
      ? { ...item, ejercicios: item.ejercicios.filter((_, i) => i !== posicion) }
      : item));
    setMensaje("");
  }

  function agregar(dia: DiaPropuesto) {
    setSelecciones((anteriores) => anteriores.map((item) => {
      if (item.dia !== dia.dia || item.ejercicios.length >= propuesta.max_ejercicios_por_dia) return item;
      const siguiente = dia.alternativas.find((opcion) =>
        !item.ejercicios.some((actual) => actual.id === opcion.id)
      );
      return siguiente ? { ...item, ejercicios: [...item.ejercicios, siguiente] } : item;
    }));
    setMensaje("");
  }

  async function copiar() {
    const lineas = [
      "BORRADOR PARA VALIDACIÓN DEL ENTRENADOR (NO ASIGNADO)",
      `Objetivo: ${propuesta.objetivo.replaceAll("_", " ")}`,
      `Máximo por sesión: ${propuesta.minutos_maximos} minutos`,
    ];
    for (const dia of propuesta.dias) {
      const seleccion = selecciones.find((item) => item.dia === dia.dia);
      lineas.push(
        `${nombreDia(dia.dia)} · ${dia.lugar} · ${dia.modalidad}`,
        ...(seleccion?.ejercicios.map((e) => `- ${e.nombre} (${e.grupo}; ${e.tipo}; ${e.equipamiento})`) ?? []),
      );
    }
    lineas.push(
      "Faltan series, repeticiones, pausas, intensidad, orden y validación profesional.",
      ...propuesta.advertencias.map((aviso) => `Advertencia: ${aviso}`),
    );
    try {
      await navigator.clipboard.writeText(lineas.join("\n"));
      setMensaje("Borrador copiado. Debe completarse y validarse antes de publicarse o asignarse.");
    } catch {
      setMensaje("No se pudo copiar. Puedes revisar la propuesta directamente en esta pantalla.");
    }
  }

  return (
    <section className="min-w-0 space-y-4 overflow-hidden rounded-2xl border border-violet-300/40 bg-violet-50 p-4 text-slate-900 dark:bg-violet-400/5 dark:text-slate-100 sm:p-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300">
          Propuesta semanal · Solo borrador
        </p>
        <h4 className="mt-1 text-lg font-bold">Selección de ejercicios por día</h4>
        <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-300">
          El sistema filtró ejercicios activos según el nivel, lugar y material declarado.
          Puedes reemplazarlos dentro de las alternativas compatibles de cada día.
          Esto no sustituye un programa personalizado elaborado y aprobado por el entrenador.
        </p>
      </div>

      {propuesta.estado === "revision_previa" && (
        <p role="alert" className="rounded-lg border border-amber-500/30 bg-amber-100 p-3 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-200">
          Selección automática suspendida: primero deben revisarse las consideraciones del cliente.
        </p>
      )}

      {propuesta.advertencias.length > 0 && (
        <div role="status" className="rounded-lg border border-amber-500/30 bg-amber-100 p-3 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-200">
          <p className="font-semibold">Cobertura pendiente del catálogo</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {propuesta.advertencias.map((aviso) => <li key={aviso}>{aviso}</li>)}
          </ul>
        </div>
      )}

      <div className="grid min-w-0 gap-3">
        {propuesta.dias.map((dia) => {
          const ejercicios = selecciones.find((item) => item.dia === dia.dia)?.ejercicios ?? [];
          return (
            <article key={dia.dia} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-slate-900/80">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="font-semibold">{nombreDia(dia.dia)}</h5>
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  {dia.lugar === "casa" ? "Casa" : "Gimnasio"} · {dia.modalidad === "virtual" ? "Virtual" : "Presencial"}
                </span>
              </div>
              <div className="mt-3 space-y-2">
                {ejercicios.map((ejercicio, indice) => (
                  <div key={`${dia.dia}-${indice}`} className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
                    <label className="min-w-0 flex-1 text-xs">
                      <span className="sr-only">Ejercicio {indice + 1} del {nombreDia(dia.dia)}</span>
                      <select
                        value={ejercicio.id}
                        onChange={(evento) => cambiar(dia, indice, Number(evento.target.value))}
                        className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/20 dark:bg-slate-800 dark:text-white"
                      >
                        {dia.alternativas.filter((alternativa) =>
                          alternativa.id === ejercicio.id || !ejercicios.some((actual) => actual.id === alternativa.id)
                        ).map((alternativa) => (
                          <option key={alternativa.id} value={alternativa.id}>
                            {alternativa.nombre} · {alternativa.equipamiento}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button type="button" onClick={() => quitar(dia.dia, indice)}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 dark:border-white/20 dark:text-slate-200">
                      Quitar
                    </button>
                  </div>
                ))}
                {ejercicios.length === 0 && (
                  <p className="text-sm text-amber-700 dark:text-amber-300">Sin ejercicios seleccionados.</p>
                )}
              </div>
              <button type="button" onClick={() => agregar(dia)}
                disabled={ejercicios.length >= propuesta.max_ejercicios_por_dia || ejercicios.length >= dia.alternativas.length}
                className="mt-3 rounded-lg border border-cyan-500/40 px-3 py-2 text-xs font-semibold text-cyan-800 disabled:opacity-40 dark:text-cyan-300">
                + Agregar ejercicio compatible
              </button>
            </article>
          );
        })}
      </div>

      <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">
        No se establecen automáticamente series, repeticiones, cargas ni intensidad.
        El entrenador debe completar la prescripción, comprobar la recuperación,
        verificar la disponibilidad del material y publicar una rutina elegible
        antes de asignarla. Ningún cambio de este borrador se guarda en el estudio.
      </p>
      {propuesta.dias.length > 0 && (
        <button type="button" onClick={copiar}
          className="w-full rounded-xl bg-violet-200 px-4 py-3 text-sm font-bold text-violet-950 hover:bg-violet-300 dark:bg-violet-300 sm:w-auto">
          Copiar borrador para el entrenador
        </button>
      )}
      {mensaje && <p role="status" className="text-sm text-violet-800 dark:text-violet-200">{mensaje}</p>}
    </section>
  );
}

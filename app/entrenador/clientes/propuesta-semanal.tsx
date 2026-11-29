"use client";

import { useEffect, useState } from "react";
import type { DiaPropuesto, EjercicioPropuesto, PropuestaSemanal } from "@/lib/entrenamiento/propuesta-semanal";
import {
  validarBorradorPlan,
  type EjercicioBorrador,
  type SesionBorrador,
} from "@/lib/entrenamiento/borrador-plan";
import { nombreDia } from "@/lib/entrenamiento/disponibilidad";

const iniciarEjercicio = (ejercicio: EjercicioPropuesto): EjercicioBorrador => ({
  ...ejercicio,
  series: null,
  repeticiones: null,
  minutos: null,
  descanso_segundos: null,
  indicaciones: "",
});

function posibles(dia: DiaPropuesto, ejercicios: EjercicioBorrador[]) {
  return dia.alternativas.filter((opcion) =>
    !ejercicios.some((actual) => actual.id === opcion.id) &&
    !(opcion.tipo === "aerobico" && ejercicios.some((actual) => actual.tipo === "aerobico")) &&
    !(opcion.tipo === "movilidad" && ejercicios.some((actual) => actual.tipo === "movilidad"))
  );
}

export default function PropuestaSemanalEditor({
  propuesta,
  clienteId,
  guardadoAisladoHabilitado,
}: {
  propuesta: PropuestaSemanal;
  clienteId: string;
  guardadoAisladoHabilitado: boolean;
}) {
  const [sesiones, setSesiones] = useState<SesionBorrador[]>(() => propuesta.dias.map((dia) => ({
    dia: dia.dia,
    lugar: dia.lugar,
    modalidad: dia.modalidad,
    ejercicios: dia.ejercicios.map(iniciarEjercicio),
  })));
  const [version, setVersion] = useState(0);
  const [consultando, setConsultando] = useState(guardadoAisladoHabilitado);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    if (!guardadoAisladoHabilitado) return;
    let activo = true;

    async function consultar() {
      try {
        const respuesta = await fetch(
          `/api/planes-personalizados/borrador?clienteId=${encodeURIComponent(clienteId)}`,
          { cache: "no-store" }
        );
        const datos = await respuesta.json();
        if (!respuesta.ok) throw new Error(datos.error ?? "No se pudo consultar el borrador.");
        if (!activo) return;
        if (Number.isSafeInteger(datos.version)) setVersion(datos.version);
        if (datos.desactualizado) {
          setMensaje("El perfil cambió desde el borrador anterior. Guarda una nueva versión después de revisarlo.");
        } else if (datos.plan?.sesiones) {
          const validacion = validarBorradorPlan(propuesta, datos.plan.sesiones);
          if (validacion.valido) {
            setSesiones(validacion.sesiones);
            setMensaje("Borrador recuperado del entorno de pruebas independiente.");
          } else {
            setMensaje("El borrador guardado ya no coincide con el catálogo. Revísalo antes de guardar otra versión.");
          }
        }
      } catch (error) {
        if (activo) setMensaje(error instanceof Error ? error.message : "Error al cargar el borrador.");
      } finally {
        if (activo) setConsultando(false);
      }
    }
    void consultar();
    return () => { activo = false; };
  }, [clienteId, guardadoAisladoHabilitado, propuesta]);

  function modificar(dia: number, accion: (ejercicios: EjercicioBorrador[]) => EjercicioBorrador[]) {
    setSesiones((anteriores) => anteriores.map((sesion) => sesion.dia === dia
      ? { ...sesion, ejercicios: accion(sesion.ejercicios) }
      : sesion));
    setMensaje("");
  }

  function cambiar(dia: DiaPropuesto, posicion: number, id: number) {
    modificar(dia.dia, (ejercicios) => {
      const candidata = dia.alternativas.find((e) => e.id === id);
      if (!candidata) return ejercicios;
      const restantes = ejercicios.filter((_, i) => i !== posicion);
      if (candidata.id !== ejercicios[posicion]?.id &&
          !posibles(dia, restantes).some((e) => e.id === candidata.id)) return ejercicios;
      return ejercicios.map((e, i) => i === posicion ? iniciarEjercicio(candidata) : e);
    });
  }

  function campo(dia: number, posicion: number, llave: keyof EjercicioBorrador, valor: string) {
    modificar(dia, (anteriores) => anteriores.map((ejercicio, i) => i === posicion
      ? { ...ejercicio, [llave]: llave === "indicaciones" ? valor : valor === "" ? null : Number(valor) }
      : ejercicio));
  }

  function agregar(dia: DiaPropuesto) {
    modificar(dia.dia, (ejercicios) => {
      if (ejercicios.length >= propuesta.max_ejercicios_por_dia) return ejercicios;
      const siguiente = posibles(dia, ejercicios)[0];
      return siguiente ? [...ejercicios, iniciarEjercicio(siguiente)] : ejercicios;
    });
  }

  const validacion = validarBorradorPlan(propuesta, sesiones);

  async function guardar() {
    if (!guardadoAisladoHabilitado || !validacion.valido || guardando) return;
    setGuardando(true);
    setMensaje("");
    try {
      const respuesta = await fetch("/api/planes-personalizados/borrador", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ clienteId, version, sesiones }),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.error ?? "No se pudo guardar.");
      setVersion(datos.version);
      setMensaje(`Borrador guardado (versión ${datos.version}) en el entorno aislado. ${datos.faltantes?.length ? `Faltan ${datos.faltantes.length} detalles para completar la prescripción.` : "Listo para revisión humana; aún no asignable."}`);
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No se pudo guardar el borrador.");
    } finally {
      setGuardando(false);
    }
  }

  async function copiar() {
    const lineas = [
      "BORRADOR PARA VALIDACIÓN DEL ENTRENADOR (NO ASIGNADO)",
      `Objetivo principal: ${propuesta.objetivo.replaceAll("_", " ")}`,
      `Máximo por sesión: ${propuesta.minutos_maximos} minutos`,
    ];
    for (const dia of sesiones) {
      lineas.push(`${nombreDia(dia.dia)} · ${dia.lugar} · ${dia.modalidad}`);
      for (const ejercicio of dia.ejercicios) {
        lineas.push(`- ${ejercicio.nombre}: ${ejercicio.series ?? "?"} series, ${ejercicio.repeticiones ?? "?"} rep., ${ejercicio.minutos ?? "?"} min., ${ejercicio.descanso_segundos ?? "?"} s descanso. ${ejercicio.indicaciones}`);
      }
    }
    lineas.push("Requiere valoración de intensidad, recuperación y aprobación profesional.");
    if (validacion.valido) lineas.push(...validacion.faltantes.map((f) => `Pendiente: ${f}`));
    lineas.push(...propuesta.advertencias.map((a) => `Advertencia: ${a}`));
    try {
      await navigator.clipboard.writeText(lineas.join("\n"));
      setMensaje("Borrador copiado. No es una aprobación ni una asignación.");
    } catch {
      setMensaje("No se pudo copiar. Puedes revisar el contenido aquí.");
    }
  }

  return (
    <section className="min-w-0 space-y-4 overflow-hidden rounded-2xl border border-violet-300/40 bg-violet-50 p-4 text-slate-900 dark:bg-violet-400/5 dark:text-slate-100 sm:p-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300">
          Propuesta semanal · Solo borrador
        </p>
        <h4 className="mt-1 text-lg font-bold">Ejercicios y detalles de cada sesión</h4>
        <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-300">
          Selección compatible según nivel, lugar y equipamiento. El entrenador puede ajustar
          los ejercicios y completar sus indicaciones. Ningún valor de carga o intensidad se genera automáticamente.
        </p>
      </div>

      {propuesta.estado === "revision_previa" && (
        <p role="alert" className="rounded-lg border border-amber-500/30 bg-amber-100 p-3 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-200">
          Selección automática suspendida: primero deben revisarse las consideraciones del cliente.
        </p>
      )}
      {propuesta.advertencias.length > 0 && (
        <div role="status" className="rounded-lg border border-amber-500/30 bg-amber-100 p-3 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-200">
          <p className="font-semibold">Advertencias del borrador</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {propuesta.advertencias.map((aviso) => <li key={aviso}>{aviso}</li>)}
          </ul>
        </div>
      )}

      {sesiones.map((dia) => {
        const opciones = propuesta.dias.find((d) => d.dia === dia.dia)!;
        return (
          <article key={dia.dia} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-slate-900/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h5 className="font-semibold">{nombreDia(dia.dia)}</h5>
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {dia.lugar === "casa" ? "Casa" : "Gimnasio"} · {dia.modalidad === "virtual" ? "Virtual" : "Presencial"}
              </span>
            </div>
            <div className="mt-3 space-y-4">
              {dia.ejercicios.map((ejercicio, indice) => (
                <div key={`${dia.dia}-${indice}`} className="min-w-0 space-y-2 rounded-lg border border-slate-200 p-2 dark:border-white/10">
                  <div className="flex min-w-0 gap-2">
                    <label className="min-w-0 flex-1 text-xs">
                      <span className="sr-only">Ejercicio {indice + 1} del {nombreDia(dia.dia)}</span>
                      <select value={ejercicio.id}
                        onChange={(evento) => cambiar(opciones, indice, Number(evento.target.value))}
                        className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2.5 text-sm text-slate-900 dark:border-white/20 dark:bg-slate-800 dark:text-white">
                        {opciones.alternativas.filter((alternativa) => alternativa.id === ejercicio.id ||
                          posibles(opciones, dia.ejercicios.filter((_, i) => i !== indice))
                            .some((posible) => posible.id === alternativa.id))
                          .map((alternativa) => (
                            <option key={alternativa.id} value={alternativa.id}>
                              {alternativa.nombre} · {alternativa.equipamiento}
                            </option>
                          ))}
                      </select>
                    </label>
                    <button type="button" onClick={() => modificar(dia.dia, (previos) => previos.filter((_, i) => i !== indice))}
                      className="rounded-lg border border-slate-300 px-2 py-2 text-xs font-semibold dark:border-white/20">
                      Quitar
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{ejercicio.tipo} · {ejercicio.grupo}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {([
                      ["series", "Series", 10],
                      ["repeticiones", "Repeticiones", 100],
                      ["minutos", "Minutos", propuesta.minutos_maximos],
                      ["descanso_segundos", "Descanso (s)", 600],
                    ] as const).map(([llave, titulo, maximo]) => (
                      <label key={llave} className="text-xs">
                        {titulo}
                        <input type="number" inputMode="numeric" min={llave === "descanso_segundos" ? 0 : 1} max={maximo}
                          value={ejercicio[llave] ?? ""} placeholder="—"
                          onChange={(evento) => campo(dia.dia, indice, llave, evento.target.value)}
                          className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900 dark:border-white/20 dark:bg-slate-800 dark:text-white" />
                      </label>
                    ))}
                  </div>
                  <label className="block text-xs">
                    Indicaciones del entrenador (opcional)
                    <textarea maxLength={250} rows={2} value={ejercicio.indicaciones}
                      onChange={(evento) => campo(dia.dia, indice, "indicaciones", evento.target.value)}
                      className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900 dark:border-white/20 dark:bg-slate-800 dark:text-white"
                      placeholder="Técnica, adaptación, pausa..." />
                  </label>
                </div>
              ))}
              {dia.ejercicios.length === 0 && <p className="text-sm text-amber-700 dark:text-amber-300">Sin ejercicios seleccionados.</p>}
            </div>
            <button type="button" onClick={() => agregar(opciones)}
              disabled={dia.ejercicios.length >= propuesta.max_ejercicios_por_dia || posibles(opciones, dia.ejercicios).length === 0}
              className="mt-3 rounded-lg border border-cyan-500/40 px-3 py-2 text-xs font-semibold text-cyan-800 disabled:opacity-40 dark:text-cyan-300">
              + Agregar ejercicio compatible
            </button>
          </article>
        );
      })}

      {validacion.valido && validacion.faltantes.length > 0 && (
        <p className="rounded-lg border border-amber-400/30 bg-amber-100 p-3 text-xs text-amber-900 dark:bg-amber-400/10 dark:text-amber-200">
          Faltan {validacion.faltantes.length} detalles de prescripción. Puedes guardar el borrador incompleto para continuarlo después.
        </p>
      )}
      {!validacion.valido && <p role="alert" className="text-xs text-red-700 dark:text-red-300">{validacion.error}</p>}
      <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">
        El entrenador debe revisar la técnica, intensidad, recuperación, duración y seguridad de las sesiones.
        Este borrador no es elegible para asignación ni afecta al estudio.
      </p>
      {guardadoAisladoHabilitado ? (
        <button type="button" onClick={guardar} disabled={consultando || guardando || !validacion.valido}
          className="w-full rounded-xl bg-emerald-300 px-4 py-3 text-sm font-bold text-emerald-950 disabled:opacity-40 sm:w-auto">
          {consultando ? "Consultando borrador..." : guardando ? "Guardando..." : "Guardar borrador en pruebas aisladas"}
        </button>
      ) : (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-white/10 dark:bg-slate-800/70 dark:text-slate-300">
          Guardado deshabilitado en producción y en la prueba funcional actual. Usa Copiar para conservar el borrador fuera del estudio.
        </p>
      )}
      {sesiones.length > 0 && (
        <button type="button" onClick={copiar}
          className="w-full rounded-xl bg-violet-200 px-4 py-3 text-sm font-bold text-violet-950 hover:bg-violet-300 dark:bg-violet-300 sm:ml-2 sm:w-auto">
          Copiar borrador para el entrenador
        </button>
      )}
      {mensaje && <p role="status" className="text-sm text-violet-800 dark:text-violet-200">{mensaje}</p>}
    </section>
  );
}

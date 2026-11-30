
"use client";

import { useState } from "react";
import RevisionRutina from "./revision-rutina";
import PropuestaSemanalEditor from "./propuesta-semanal";
import type { PropuestaSemanal } from "@/lib/entrenamiento/propuesta-semanal";
// ==========================================
// EVOLUTION CENTER FIT 2.0
// INTERFAZ DE RECOMENDACIONES
// Diseño profesional - UI 2.0
// ==========================================

type AjusteDifuso = {
  puntaje_difuso?: number;
  uso_tiempo_pct?: number;
};

type ResultadoRutina = {
  rutina_id: number;
  nombre: string;
  elegible: boolean;
  estado_compatibilidad?: "elegible" | "adaptable" | "no_compatible";
  ajustes_requeridos?: string[];
  revision_consideraciones_requerida?: boolean;
  motivos: string[];
  puntaje_compatibilidad?: number;
  desglose_puntaje?: Record<string, number>;
  similitud_semantica?: number;
  ajuste_difuso?: AjusteDifuso | null;
};

type RespuestaMotor = {
  total_evaluadas: number;
  total_elegibles: number;
  total_adaptables?: number;
  revision_consideraciones_requerida?: boolean;
  advertencias_consideraciones?: string[];
  metodo: string;
  similitud_aplicada?: boolean;
  logica_difusa_aplicada?: boolean;
  resultados: ResultadoRutina[];
  rutinas_omitidas?: string[];
  advertencia?: string;
  error?: string;
  propuesta_semanal?: PropuestaSemanal | null;
};

const CRITERIOS = [
  { id: "estado", nombre: "Publicación", max: 5 },
  { id: "objetivo", nombre: "Objetivo", max: 30 },
  { id: "nivel", nombre: "Experiencia", max: 20 },
  { id: "frecuencia", nombre: "Frecuencia", max: 10 },
  { id: "duracion", nombre: "Duración", max: 15 },
  { id: "lugar", nombre: "Lugar", max: 10 },
  { id: "equipamiento", nombre: "Equipamiento", max: 10 },
];

function numero(valor: number) {
  return valor.toLocaleString("es-PE", {
    maximumFractionDigits: 1,
  });
}

// Icono decorativo sin dependencias externas
function IconoAnalisis() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-6 w-6"
    >
      <path d="M12 3 9.5 9.5 3 12l6.5 2.5L12 21l2.5-6.5L21 12l-6.5-2.5L12 3Z" />
      <path d="M19 2v4M17 4h4" />
    </svg>
  );
}

// ==========================================
// COMPONENTE PRINCIPAL
// ==========================================

export default function BotonRecomendar({
  clienteId,
  revisionHabilitada,
  guardadoHabilitado = false,
}: {
  clienteId: string;
  revisionHabilitada: boolean;
  guardadoHabilitado?: boolean;
}) {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [resultado, setResultado] =
    useState<RespuestaMotor | null>(null);

  // ----------------------------------------
  // Consultar Next.js -> Supabase -> FastAPI
  // ----------------------------------------

  async function evaluarRutinas() {
    setCargando(true);
    setError("");
    setResultado(null);

    try {
      const respuesta = await fetch(
        "/api/recomendaciones/evaluar",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ clienteId }),
          cache: "no-store",
        }
      );

      const datos =
        (await respuesta.json()) as RespuestaMotor;

      if (!respuesta.ok) {
        throw new Error(
          datos.error ??
          "No se pudo completar la evaluación."
        );
      }

      if (
        !Array.isArray(datos.resultados) ||
        typeof datos.total_evaluadas !== "number" ||
        typeof datos.total_elegibles !== "number"
      ) {
        throw new Error(
          "El motor devolvió una respuesta inesperada."
        );
      }

      setResultado(datos);
    } catch (problema) {
      setError(
        problema instanceof Error
          ? problema.message
          : "Ocurrió un error de conexión."
      );
    } finally {
      setCargando(false);
    }
  }

  // ========================================
  // INTERFAZ VISUAL
  // ========================================

  return (
    <section
      className="space-y-6 text-[var(--ecf-text,#102238)] dark:text-slate-100"
      aria-busy={cargando}
    >
      {/* ENCABEZADO */}
      <div className="rounded-2xl border border-[var(--ecf-border,#dce5ee)] dark:border-white/10 bg-[var(--ecf-surface,#ffffff)] dark:bg-slate-900/80 p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-cyan-200 dark:border-cyan-400/15 bg-cyan-400/10 text-cyan-700 dark:text-cyan-300">
            <IconoAnalisis />
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="mt-1 text-xl font-bold tracking-tight text-[var(--ecf-text,#102238)] dark:text-white">
              Preparar rutina
            </h3>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--ecf-muted,#64748b)] dark:text-slate-400">
              Comprueba las opciones para este cliente.
            </p>
          </div>
        </div>

        {/* BOTON */}
        <button
          type="button"
          onClick={evaluarRutinas}
          disabled={cargando}
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-cyan-400 to-teal-400 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-950/20 transition-all duration-300 hover:from-cyan-300 hover:to-teal-300 hover:shadow-cyan-400/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:cursor-wait disabled:opacity-65 motion-reduce:transition-none sm:w-auto"
        >
          {cargando ? (
            <svg
              aria-hidden="true"
              className="h-5 w-5 motion-safe:animate-spin"
              viewBox="0 0 24 24"
              fill="none"
            >
              <circle
                cx="12"
                cy="12"
                r="9"
                stroke="currentColor"
                strokeWidth="3"
                opacity="0.25"
              />
              <path
                d="M12 3a9 9 0 0 1 9 9"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <IconoAnalisis />
          )}

          {cargando
            ? "Analizando rutinas..."
            : "Buscar rutinas"}
        </button>
      </div>

      {/* ESTADO DE CARGA */}
      {cargando && (
        <div
          role="status"
          className="ecf-entrada rounded-xl border border-cyan-200 dark:border-cyan-400/15 bg-cyan-50 dark:bg-cyan-400/5 px-5 py-4 text-sm leading-6 text-cyan-800 dark:text-cyan-200"
        >
          Consultando el catálogo y calculando
          la compatibilidad de las rutinas...
        </div>
      )}

      {/* ERROR */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-400/20 bg-red-50 dark:bg-red-500/10 px-5 py-4 text-sm leading-6 text-red-800 dark:text-red-200"
        >
          {error}
        </div>
      )}

      {/* RESULTADOS */}
      {resultado && (
        <div className="space-y-5">
          {resultado.revision_consideraciones_requerida && (
            <div role="alert" className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-900 dark:text-amber-200">
              <p className="font-semibold">Consideraciones del cliente: revisión profesional necesaria</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {resultado.advertencias_consideraciones?.map((aviso) => (
                  <li key={aviso}>{aviso}</li>
                ))}
              </ul>
              <p className="mt-2 text-xs">
                Para aprobar una rutina elegible, documenta en las observaciones cómo revisaste estas consideraciones.
              </p>
            </div>
          )}
          {/* RESUMEN */}
          <div className="ecf-entrada grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[var(--ecf-border,#dce5ee)] dark:border-white/10 bg-[var(--ecf-surface,#ffffff)] dark:bg-slate-800/70 p-5">
              <p className="text-sm font-medium text-[var(--ecf-muted,#64748b)] dark:text-slate-400">
                Rutinas analizadas
              </p>

              <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--ecf-text,#102238)] dark:text-white">
                {resultado.total_evaluadas}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-400/10 bg-[var(--ecf-surface,#ffffff)] dark:bg-slate-800/70 p-5">
              <p className="text-sm font-medium text-[var(--ecf-muted,#64748b)] dark:text-slate-400">
                Rutinas elegibles
              </p>

              <p className="mt-2 text-3xl font-bold tracking-tight text-emerald-700 dark:text-emerald-300">
                {resultado.total_elegibles}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 dark:border-amber-400/10 bg-[var(--ecf-surface,#ffffff)] dark:bg-slate-800/70 p-5">
              <p className="text-sm font-medium text-[var(--ecf-muted,#64748b)] dark:text-slate-400">
                Opciones adaptables
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-amber-700 dark:text-amber-300">
                {resultado.total_adaptables ?? 0}
              </p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Requieren un plan ajustado y nueva validación.
              </p>
            </div>
          </div>

          {!revisionHabilitada && (
            <div
              role="status"
              className="rounded-xl border border-cyan-300/40 bg-cyan-50 px-4 py-4 text-sm leading-6 text-cyan-900 dark:bg-cyan-400/10 dark:text-cyan-100"
            >
              <p className="font-semibold">
                Prueba funcional: evaluación de solo lectura
              </p>
              <p className="mt-1">Puedes preparar y revisar borradores. {guardadoHabilitado ? "Se pueden guardar, pero no se asignan al cliente." : "El guardado aún no está activado."}</p>
            </div>
          )}

          {resultado.total_elegibles === 0 && resultado.propuesta_semanal && (
            <PropuestaSemanalEditor
              key={clienteId}
              propuesta={resultado.propuesta_semanal}
              clienteId={clienteId}
              guardadoHabilitado={guardadoHabilitado}
            />
          )}

          {resultado.resultados.length > 0 && (
            <details className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
              <summary className="cursor-pointer text-sm font-semibold text-[var(--ecf-text,#102238)] dark:text-white">
                Ver análisis de {resultado.resultados.length} rutinas ▾
              </summary>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                Las puntuaciones son orientativas; no autorizan asignar rutinas.
              </p>

              <ol className="mt-3 space-y-4">
                {resultado.resultados.map(
                  (rutina, indice) => {
                    const valor = rutina.puntaje_compatibilidad;
                    const puntaje = typeof valor === "number" && Number.isFinite(valor)
                      ? Math.max(0, Math.min(100, valor)) : null;
                    return (
                      <li key={rutina.rutina_id} className="ecf-entrada overflow-hidden rounded-2xl border border-[var(--ecf-border,#dce5ee)] dark:border-white/10 bg-[var(--ecf-surface,#ffffff)] dark:bg-slate-800/60 p-5 shadow-lg shadow-black/10 transition-all duration-300 motion-safe:hover:-translate-y-0.5 motion-safe:hover:border-cyan-300 dark:motion-safe:hover:border-white/20 sm:p-6"
                        style={{ animationDelay: `${Math.min(indice, 5) * 90}ms` }}>
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="min-w-0 flex-1">
                            <h5 className="text-base font-bold leading-6 text-[var(--ecf-text,#102238)] dark:text-white sm:text-lg">{rutina.nombre}</h5>
                          </div>
                          <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${rutina.elegible
                            ? "bg-emerald-50 dark:bg-emerald-400/10 text-emerald-700 dark:text-emerald-300"
                            : rutina.estado_compatibilidad === "adaptable"
                              ? "bg-amber-50 dark:bg-amber-400/10 text-amber-800 dark:text-amber-300"
                              : "bg-rose-50 dark:bg-rose-400/10 text-rose-800 dark:text-rose-300"}`}>
                            {rutina.elegible ? "Elegible" : rutina.estado_compatibilidad === "adaptable" ? "Adaptable · Revisar" : "No elegible"}
                          </span>
                        </div>
                        {puntaje !== null && (
                          <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">Coincidencia: <strong>{numero(puntaje)}/100</strong> (orientativo)</p>
                        )}
                        <p className="mt-2 text-xs text-slate-700 dark:text-slate-300">
                          {rutina.elegible ? "Pendiente de revisión profesional." : rutina.estado_compatibilidad === "adaptable"
                            ? "Puede servir de base, pero requiere ajustes validados." : rutina.motivos[0] ?? "No cumple los criterios."}
                        </p>
                        <details className="mt-3 rounded-lg border border-slate-300/50 p-3 text-xs dark:border-white/10">
                          <summary className="cursor-pointer font-semibold">Ver motivos y puntuación</summary>
                          <ul className="mt-2 list-disc space-y-1 pl-4">
                            {rutina.motivos.map((motivo, i) => <li key={i}>{motivo}</li>)}
                            {rutina.ajustes_requeridos?.map((ajuste, i) => <li key={`ajuste-${i}`}>{ajuste}</li>)}
                          </ul>
                          {rutina.desglose_puntaje && (
                            <div className="mt-2 grid grid-cols-2 gap-2">
                              {CRITERIOS.map((criterio) => typeof rutina.desglose_puntaje?.[criterio.id] === "number" && (
                                <p key={criterio.id}>{criterio.nombre}: {numero(rutina.desglose_puntaje![criterio.id])}/{criterio.max}</p>
                              ))}
                            </div>
                          )}
                        </details>
                        {revisionHabilitada && (
                          <RevisionRutina clienteId={clienteId} rutinaId={rutina.rutina_id}
                            rutinaNombre={rutina.nombre} elegible={rutina.elegible}
                            requiereRevisionConsideraciones={rutina.revision_consideraciones_requerida ?? false} />
                        )}
                      </li>
                    );
                  }
                )}
              </ol>
            </details>
          )}

          {/* SIN RESULTADOS */}
          {resultado.resultados.length === 0 && (
            <div className="rounded-2xl border border-[var(--ecf-border,#dce5ee)] dark:border-white/10 bg-slate-50 dark:bg-slate-800/50 p-6 text-sm text-slate-700 dark:text-slate-300">
              No hay rutinas completas disponibles
              para evaluar.
            </div>
          )}


          {/* ADVERTENCIAS */}
          {resultado.advertencia && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-400/20 bg-amber-50 dark:bg-amber-400/5 p-4 text-sm leading-6 text-amber-900 dark:text-amber-200">
              {resultado.advertencia}
            </div>
          )}

          {(resultado.rutinas_omitidas?.length ?? 0) > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-400/20 bg-amber-50 dark:bg-amber-400/5 p-4">
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                Rutinas omitidas
              </p>

              <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-300">
                {resultado.rutinas_omitidas?.join(", ")}
              </p>
            </div>
          )}

          <p className="text-xs text-slate-600 dark:text-slate-400">
            El entrenador debe revisar y validar cualquier propuesta antes de usarla.
          </p>
        </div>
      )}
    </section>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { EjercicioBorrador } from "@/lib/entrenamiento/borrador-plan";
import {
  validarRegistroEjecucionGE,
  type RegistroEjercicioGE,
} from "@/lib/entrenamiento/registro-ejecucion";

type EjecucionExistente = {
  estado: "en_curso" | "enviada";
  registros: RegistroEjercicioGE[];
  duracionMin: number | null;
  molestias: boolean;
  observaciones: string;
  iniciadoEn: string;
  enviadoEn: string | null;
};

type Fila = {
  estado: RegistroEjercicioGE["estado"];
  reps: (number | null)[];
  minutos: string;
  nota: string;
};

function hoyEnLima() {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const campo = (tipo: string) => partes.find((item) => item.type === tipo)?.value ?? "";
  return campo("year") + "-" + campo("month") + "-" + campo("day");
}

function tituloEjercicio(ejercicio: EjercicioBorrador) {
  if (ejercicio.tipo === "fuerza" && ejercicio.modo === "repeticiones") {
    return String(ejercicio.series ?? "—") + " series × " +
      String(ejercicio.repeticiones ?? "—") + " repeticiones";
  }
  return (ejercicio.series ? String(ejercicio.series) + " series · " : "") +
    String(ejercicio.minutos ?? "—") + " minutos";
}

function prepararFilas(ejercicios: EjercicioBorrador[], registros: RegistroEjercicioGE[]): Fila[] {
  return ejercicios.map((ejercicio, indice) => {
    const guardado = registros.find((item) => item.orden === indice + 1 && item.id === ejercicio.id);
    return {
      estado: guardado?.estado ?? "pendiente",
      reps: guardado?.repeticiones_por_serie ?? [],
      minutos: guardado?.minutos_realizados == null ? "" : String(guardado.minutos_realizados),
      nota: guardado?.nota ?? "",
    };
  });
}

export default function FormularioEjecucionGE({
  sesionId,
  fecha,
  estadoSesion,
  ejercicios,
  ejecucion,
}: {
  sesionId: string;
  fecha: string;
  estadoSesion: string;
  ejercicios: EjercicioBorrador[];
  ejecucion: EjecucionExistente | null;
}) {
  const router = useRouter();
  const [estado, setEstado] = useState<"sin_iniciar" | "en_curso" | "enviada">(
    ejecucion?.estado ?? "sin_iniciar"
  );
  const [filas, setFilas] = useState<Fila[]>(() =>
    prepararFilas(ejercicios, ejecucion?.registros ?? [])
  );
  const [duracion, setDuracion] = useState(
    ejecucion?.duracionMin == null ? "" : String(ejecucion.duracionMin)
  );
  const [molestias, setMolestias] = useState(ejecucion?.molestias ?? false);
  const [observaciones, setObservaciones] = useState(ejecucion?.observaciones ?? "");
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState(false);
  const hoy = hoyEnLima();
  const puedeIniciar = fecha === hoy && estadoSesion === "programada";
  const soloLectura = estado === "enviada";

  function cambiarFila(indice: number, cambio: Partial<Fila>) {
    setFilas((actual) => actual.map((fila, i) => i === indice ? { ...fila, ...cambio } : fila));
  }

  function elegirEstado(indice: number, siguiente: Fila["estado"]) {
    const ejercicio = ejercicios[indice];
    cambiarFila(indice, {
      estado: siguiente,
      reps: siguiente === "realizado" && ejercicio.tipo === "fuerza" &&
        ejercicio.modo === "repeticiones" ? [null] : [],
      minutos: "",
    });
  }

  function recopilarRegistros(): RegistroEjercicioGE[] | null {
    if (filas.some((fila) => fila.reps.some((rep) => rep === null))) {
      setError(true);
      setMensaje("Completa las repeticiones de cada serie iniciada o quítala.");
      return null;
    }
    const registros = filas.map((fila, indice) => ({
      orden: indice + 1,
      id: ejercicios[indice].id,
      estado: fila.estado,
      repeticiones_por_serie: fila.reps as number[],
      minutos_realizados: fila.minutos === "" ? null : Number(fila.minutos),
      nota: fila.nota,
    }));
    return registros;
  }

  async function enviarAccion(accion: "iniciar" | "guardar" | "enviar") {
    if (ocupado || soloLectura) return;
    let registros: RegistroEjercicioGE[] = [];
    if (accion !== "iniciar") {
      const recogidos = recopilarRegistros();
      if (!recogidos) return;
      const validacion = validarRegistroEjecucionGE(recogidos, ejercicios, accion);
      if (!validacion.valido) {
        setError(true);
        setMensaje(validacion.error);
        return;
      }
      registros = validacion.registros;
      if (duracion !== "" && (!Number.isSafeInteger(Number(duracion)) ||
          Number(duracion) < 0 || Number(duracion) > 600)) {
        setError(true);
        setMensaje("La duración total debe ser un número de minutos entre 0 y 600.");
        return;
      }
      if (accion === "enviar" && duracion === "") {
        setError(true);
        setMensaje("Indica la duración total real antes de enviar.");
        return;
      }
      if (accion === "enviar" && !window.confirm(
        "Se enviará tu registro al entrenador. Después no podrás modificarlo hasta que exista una revisión. ¿Continuar?"
      )) return;
    }

    setOcupado(true);
    setError(false);
    setMensaje("");
    try {
      const respuesta = await fetch("/api/planes-personalizados/ejecucion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sesionId,
          accion,
          registros,
          duracionMin: duracion === "" ? null : Number(duracion),
          molestias,
          observaciones,
        }),
      });
      const json: { error?: string; resultado?: { estado?: string } } = await respuesta.json();
      if (!respuesta.ok) throw new Error(json.error || "No se pudo registrar la sesión.");
      setEstado(accion === "enviar" ? "enviada" : "en_curso");
      setMensaje(accion === "iniciar"
        ? "Sesión iniciada. Registra los datos reales; puedes guardar avances."
        : accion === "guardar"
          ? "Avance guardado correctamente."
          : "Registro enviado. Queda pendiente de revisión del entrenador; todavía no acredita asistencia ni cumplimiento.");
      router.refresh();
    } catch (fallo) {
      setError(true);
      setMensaje(fallo instanceof Error ? fallo.message : "No se pudo registrar el entrenamiento.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="space-y-5" aria-label="Registro de ejecución de la sesión">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-300 bg-white p-5 dark:border-white/10 dark:bg-[#102139]">
        <div>
          <p className="text-xs font-black uppercase tracking-wide text-cyan-800 dark:text-cyan-300">Estado del registro</p>
          <h2 className="mt-1 text-xl font-black">
            {estadoSesion === "realizada" ? "Ejecución verificada por el entrenador" :
              estado === "sin_iniciar" ? "Aún no has iniciado" :
              estado === "en_curso" ? "Entrenamiento iniciado" : "Enviado al entrenador"}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            {estadoSesion === "realizada"
              ? "El entrenador validó la ejecución. El registro queda disponible en modo de consulta."
              : estado === "sin_iniciar"
              ? "El inicio queda registrado por el servidor. Solo se habilita en la fecha de entrenamiento, desde 30 minutos antes del horario previsto."
              : estado === "en_curso"
                ? "Registra cantidades reales, sin copiar automáticamente las cantidades programadas."
                : "El registro está cerrado para el cliente y pendiente de revisión profesional."}
          </p>
        </div>
        {estado === "sin_iniciar" && (
          <button type="button" disabled={!puedeIniciar || ocupado}
            onClick={() => void enviarAccion("iniciar")}
            className="min-h-11 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-black text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-45">
            {ocupado ? "Iniciando…" : "Iniciar entrenamiento"}
          </button>
        )}
      </div>

      <div className="space-y-3">
        <div>
          <p className="text-xs font-black uppercase tracking-wider text-cyan-800 dark:text-cyan-300">Ejercicios de la versión aprobada</p>
          <h2 className="mt-1 text-xl font-black">¿Qué realizaste realmente?</h2>
        </div>
        {ejercicios.map((ejercicio, indice) => {
          const fila = filas[indice];
          const porRepeticiones = ejercicio.tipo === "fuerza" && ejercicio.modo === "repeticiones";
          return (
            <article key={ejercicio.id} className="rounded-2xl border border-slate-300 bg-white p-5 dark:border-white/10 dark:bg-[#102139]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase text-cyan-800 dark:text-cyan-300">Ejercicio {indice + 1} · {ejercicio.tipo}</p>
                  <h3 className="mt-1 text-lg font-black">{ejercicio.nombre}</h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    Prescrito: {tituloEjercicio(ejercicio)}
                    {ejercicio.descanso_segundos != null ? " · Descanso: " + ejercicio.descanso_segundos + " s" : ""}
                  </p>
                </div>
                <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold dark:bg-white/10">
                  {fila.estado === "realizado" ? "Registrado" : fila.estado === "omitido" ? "No realizado" : "Pendiente"}
                </span>
              </div>
              {ejercicio.indicaciones && (
                <details className="mt-3 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-white/10">
                  <summary className="cursor-pointer font-semibold text-cyan-800 dark:text-cyan-200">Indicaciones del entrenador</summary>
                  <p className="mt-2 leading-6 text-slate-600 dark:text-slate-300">{ejercicio.indicaciones}</p>
                </details>
              )}

              <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={"Estado de " + ejercicio.nombre}>
                {([
                  ["pendiente", "Pendiente"],
                  ["realizado", "Lo realicé"],
                  ["omitido", "No lo realicé"],
                ] as const).map(([valor, titulo]) => (
                  <button key={valor} type="button" disabled={estado !== "en_curso" || ocupado}
                    aria-pressed={fila.estado === valor}
                    onClick={() => elegirEstado(indice, valor)}
                    className={["min-h-11 rounded-xl border px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50",
                      fila.estado === valor
                        ? "border-cyan-400 bg-cyan-400/15 text-cyan-800 dark:text-cyan-200"
                        : "border-slate-300 dark:border-white/15"].join(" ")}>
                    {titulo}
                  </button>
                ))}
              </div>

              {fila.estado === "realizado" && (
                <div className="mt-4 rounded-xl border border-cyan-400/20 bg-cyan-400/[0.04] p-4">
                  {porRepeticiones ? (
                    <>
                      <p className="text-sm font-bold">Repeticiones reales por serie</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {fila.reps.map((rep, indiceSerie) => (
                          <label key={indiceSerie} className="w-24 text-xs font-semibold">
                            Serie {indiceSerie + 1}
                            <input type="number" min={1} max={200} step={1} value={rep ?? ""}
                              disabled={estado !== "en_curso" || ocupado}
                              onChange={(evento) => cambiarFila(indice, {
                                reps: fila.reps.map((valor, i) => i === indiceSerie
                                  ? (evento.target.value === "" ? null : Number(evento.target.value)) : valor)
                              })}
                              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-base dark:border-white/20 dark:bg-[#0b1729]" />
                          </label>
                        ))}
                      </div>
                      <div className="mt-3 flex gap-2">
                        <button type="button" disabled={estado !== "en_curso" || ocupado || fila.reps.length >= 10}
                          onClick={() => cambiarFila(indice, { reps: [...fila.reps, null] })}
                          className="rounded-lg border border-cyan-400/40 px-3 py-2 text-sm font-semibold text-cyan-800 disabled:opacity-50 dark:text-cyan-200">
                          Añadir serie
                        </button>
                        <button type="button" disabled={estado !== "en_curso" || ocupado || fila.reps.length <= 1}
                          onClick={() => cambiarFila(indice, { reps: fila.reps.slice(0, -1) })}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50 dark:border-white/20">
                          Quitar última
                        </button>
                      </div>
                    </>
                  ) : (
                    <label className="block text-sm font-bold">
                      Minutos reales de este ejercicio
                      <input type="number" min={0.01} max={600} step={0.01}
                        value={fila.minutos} disabled={estado !== "en_curso" || ocupado}
                        onChange={(evento) => cambiarFila(indice, { minutos: evento.target.value })}
                        className="mt-2 block min-h-11 w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 text-base dark:border-white/20 dark:bg-[#0b1729]" />
                    </label>
                  )}
                </div>
              )}
              <label className="mt-4 block text-sm font-semibold">
                Nota de este ejercicio (opcional)
                <input type="text" maxLength={250} value={fila.nota}
                  disabled={estado !== "en_curso" || ocupado}
                  onChange={(evento) => cambiarFila(indice, { nota: evento.target.value })}
                  placeholder="Adaptación, dificultad o motivo para omitirlo"
                  className="mt-2 block min-h-11 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-base dark:border-white/20 dark:bg-[#0b1729]" />
              </label>
            </article>
          );
        })}
      </div>

      <div className="rounded-2xl border border-slate-300 bg-white p-5 dark:border-white/10 dark:bg-[#102139]">
        <h2 className="text-lg font-black">Resumen real de tu sesión</h2>
        <label className="mt-4 block text-sm font-semibold">
          Duración que registras en minutos (incluye las pausas)
          <input type="number" min={0} max={600} step={1} value={duracion}
            disabled={estado !== "en_curso" || ocupado}
            onChange={(evento) => setDuracion(evento.target.value)}
            className="mt-2 block min-h-11 w-full max-w-xs rounded-xl border border-slate-300 bg-slate-50 px-3 text-base dark:border-white/20 dark:bg-[#0b1729]" />
        </label>
        <label className="mt-4 flex items-start gap-3 text-sm font-semibold">
          <input type="checkbox" checked={molestias} disabled={estado !== "en_curso" || ocupado}
            onChange={(evento) => setMolestias(evento.target.checked)} className="mt-1 h-5 w-5 accent-cyan-500" />
          Tuve dolor, molestias o una dificultad que requiere revisión del entrenador.
        </label>
        <label className="mt-4 block text-sm font-semibold">
          Observaciones para el entrenador (opcional)
          <textarea rows={3} maxLength={500} value={observaciones}
            disabled={estado !== "en_curso" || ocupado}
            onChange={(evento) => setObservaciones(evento.target.value)}
            placeholder="Explica dificultades o ajustes realizados, sin incluir datos personales innecesarios."
            className="mt-2 block min-h-24 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-base dark:border-white/20 dark:bg-[#0b1729]" />
        </label>
        {molestias && (
          <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-900 dark:text-amber-200">
            Si aparece dolor o una molestia preocupante, detén el ejercicio y comunícalo a tu entrenador.
            Este formulario no sustituye una evaluación profesional.
          </p>
        )}
      </div>

      {estado === "en_curso" && (
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={ocupado} onClick={() => void enviarAccion("guardar")}
            className="min-h-12 rounded-xl border border-cyan-400 px-5 py-3 text-sm font-black text-cyan-800 hover:bg-cyan-400/10 disabled:opacity-50 dark:text-cyan-200">
            {ocupado ? "Guardando…" : "Guardar avance"}
          </button>
          <button type="button" disabled={ocupado} onClick={() => void enviarAccion("enviar")}
            className="min-h-12 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-black text-slate-950 hover:bg-cyan-300 disabled:opacity-50">
            {ocupado ? "Enviando…" : "Finalizar y enviar al entrenador"}
          </button>
        </div>
      )}

      {mensaje && (
        <p role="status" aria-live="polite" className={[
          "rounded-xl border p-4 text-sm font-semibold",
          error
            ? "border-rose-400/35 bg-rose-400/10 text-rose-800 dark:text-rose-200"
            : "border-emerald-400/35 bg-emerald-400/10 text-emerald-800 dark:text-emerald-200",
        ].join(" ")}>
          {mensaje}
        </p>
      )}
      <p className="rounded-xl border border-slate-300 bg-slate-100 p-4 text-sm text-slate-600 dark:border-white/10 dark:bg-[#1d2d44] dark:text-slate-300">
        El entrenador validará o solicitará una corrección en V15.4.
        Esta sesión no se considera realizada ni cuenta para indicadores hasta que exista verificación.
      </p>
    </section>
  );
}

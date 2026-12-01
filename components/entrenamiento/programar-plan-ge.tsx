"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { nombreDia } from "@/lib/entrenamiento/disponibilidad";
import type { PlanPersonalizadoVigente } from "@/lib/entrenamiento/planes-asignados";
import type { SesionPersonalizadaProgramada } from "@/lib/entrenamiento/calendario-personalizado";
import { calcularFechasGE } from "@/lib/entrenamiento/fechas-ge";

export default function ProgramarPlanGE({
  plan,
  sesiones,
}: {
  plan: PlanPersonalizadoVigente;
  sesiones: SesionPersonalizadaProgramada[];
}) {
  const router = useRouter();
  const dias = [...plan.sesiones].sort((a, b) => a.dia - b.dia);
  const [lunesInicio, setLunesInicio] = useState("");
  const [semanas, setSemanas] = useState(1);
  const [horarios, setHorarios] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [esError, setEsError] = useState(false);
  const fechasPrevistas = calcularFechasGE(lunesInicio, semanas, dias.map(({ dia }) => dia));

  async function programar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;

    const diaSeleccionado = new Date(`${lunesInicio}T00:00:00Z`);
    if (!lunesInicio || Number.isNaN(diaSeleccionado.getTime()) || diaSeleccionado.getUTCDay() !== 1) {
      setEsError(true);
      setMensaje("Selecciona un lunes como comienzo de la semana de entrenamiento.");
      return;
    }
    if (dias.some(({ dia }) => !horarios[String(dia)])) {
      setEsError(true);
      setMensaje("Indica la hora de todos los días de la rutina.");
      return;
    }

    setEnviando(true);
    setMensaje("");
    try {
      const respuesta = await fetch("/api/planes-personalizados/programar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: plan.id, lunesInicio, semanas, horarios }),
      });
      const datos: { error?: string; resultado?: { creadas?: number; total?: number } } =
        await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.error || "No se pudo programar el calendario.");
      setEsError(false);
      const nuevas = datos.resultado?.creadas ?? 0;
      setMensaje(nuevas > 0
        ? `${nuevas} sesión(es) programada(s). Consulta abajo las fechas confirmadas.`
        : "Estas sesiones ya estaban programadas con los mismos horarios; no se duplicaron.");
      router.refresh();
    } catch (error) {
      setEsError(true);
      setMensaje(error instanceof Error ? error.message : "No fue posible programar las sesiones.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section id="programacion-ge" aria-label="Programación GE de entrenamiento" className="mt-5 scroll-mt-5 space-y-5 rounded-3xl border border-cyan-400/30 bg-[#10243a] p-5 text-white sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">V15.2 · GE · Programación supervisada</p>
          <h3 className="mt-2 text-xl font-black">Dar fechas al plan aprobado</h3>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
            Elige un lunes de inicio, las semanas y el horario local de Lima para cada día.
            Solo se programan sesiones de la versión aprobada. No se registra asistencia ni se modifica la rutina.
          </p>
        </div>
        <span className="rounded-full border border-cyan-300/25 bg-cyan-400/10 px-3 py-1.5 text-xs font-bold text-cyan-200">
          {sesiones.length} sesiones registradas
        </span>
      </div>

      <form onSubmit={programar} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold">
            Lunes de inicio
            <input type="date" required value={lunesInicio} onChange={(evento) => setLunesInicio(evento.target.value)}
              className="mt-2 block min-h-11 w-full rounded-xl border border-white/20 bg-[#0b1729] px-3 text-white [color-scheme:dark]" />
          </label>
          <label className="block text-sm font-semibold">
            Semanas para programar (máximo 8)
            <select value={semanas} onChange={(evento) => setSemanas(Number(evento.target.value))}
              className="mt-2 block min-h-11 w-full rounded-xl border border-white/20 bg-[#0b1729] px-3 text-white">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((cantidad) => (
                <option key={cantidad} value={cantidad}>{cantidad} {cantidad === 1 ? "semana" : "semanas"}</option>
              ))}
            </select>
          </label>
        </div>

        <fieldset>
          <legend className="text-sm font-bold">Horarios por día · hora de Lima</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {dias.map((dia) => (
              <label key={dia.dia} className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm font-semibold">
                <span className="block">{nombreDia(dia.dia)}</span>
                <span className="mt-1 block text-xs font-normal text-slate-400">
                  {dia.lugar === "casa" ? "Casa" : "Gimnasio"} · {dia.modalidad === "virtual" ? "Virtual" : "Presencial"}
                </span>
                <input type="time" required value={horarios[String(dia.dia)] ?? ""}
                  onChange={(evento) => setHorarios((actual) => ({ ...actual, [dia.dia]: evento.target.value }))}
                  className="mt-3 block min-h-11 w-full rounded-lg border border-white/20 bg-[#0b1729] px-2 text-white [color-scheme:dark]" />
              </label>
            ))}
          </div>
        </fieldset>

        {fechasPrevistas.length > 0 && (
          <p className="rounded-xl border border-cyan-400/20 bg-cyan-400/[0.06] px-4 py-3 text-sm text-cyan-100">
            Vista previa: {fechasPrevistas.length} sesiones, desde {fechasPrevistas[0].fecha.split("-").reverse().join("/")} hasta {fechasPrevistas[fechasPrevistas.length - 1].fecha.split("-").reverse().join("/")}.
            Se guardarán solo cuando pulses Programar.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={enviando}
            className="min-h-11 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-bold text-[#07121e] transition hover:bg-cyan-300 disabled:cursor-wait disabled:opacity-60">
            {enviando ? "Programando…" : `Programar ${semanas * dias.length} sesiones`}
          </button>
          <p className="text-xs text-slate-400">La repetición de una misma solicitud no genera duplicados.</p>
        </div>
        {mensaje && (
          <p role="status" className={`rounded-xl border px-4 py-3 text-sm ${esError ? "border-rose-400/30 bg-rose-400/10 text-rose-200" : "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"}`}>
            {mensaje}
          </p>
        )}
      </form>

      <div className="border-t border-white/10 pt-4">
        <h4 className="font-bold">Sesiones programadas</h4>
        {sesiones.length ? (
          <ol className="mt-3 grid max-h-72 gap-2 overflow-y-auto pr-1 sm:grid-cols-2" aria-label="Agenda del cliente">
            {sesiones.map((sesion) => (
              <li key={sesion.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3 text-sm">
                <span><strong>{sesion.fecha_programada.split("-").reverse().join("/")}</strong> · {nombreDia(sesion.dia_semana)}</span>
                <span className="text-cyan-200">{sesion.hora_programada.slice(0, 5)} · {sesion.estado}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-sm text-slate-300">Aún no hay fechas confirmadas. El cliente verá su rutina semanal, pero no tendrá sesiones en el calendario hasta programarlas.</p>
        )}
      </div>
    </section>
  );
}

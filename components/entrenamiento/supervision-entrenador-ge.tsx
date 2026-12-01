"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { PlanPersonalizadoVigente } from "@/lib/entrenamiento/planes-asignados";
import type { SesionSupervisionGE } from "@/lib/entrenamiento/supervision-ge";

type Accion = "validar" | "incidencia" | "cancelar" | "reprogramar" | "ausencia";
type Props = { plan: PlanPersonalizadoVigente; sesiones: SesionSupervisionGE[] };

const dias = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const tipos = [
  { valor: "tecnica", texto: "Técnica o adaptación" },
  { valor: "molestias", texto: "Molestias declaradas" },
  { valor: "datos_inconsistentes", texto: "Datos inconsistentes" },
  { valor: "otro", texto: "Otra incidencia" },
];

function fechaCorta(fecha: string) {
  const [anio, mes, dia] = fecha.slice(0, 10).split("-");
  return `${dia}/${mes}/${anio}`;
}

function horaCorta(hora: string) {
  return hora.slice(0, 5);
}

function horarioActualLima() {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const valor = (clave: string) => partes.find((parte) => parte.type === clave)?.value ?? "";
  return `${valor("year")}-${valor("month")}-${valor("day")}T${valor("hour")}:${valor("minute")}`;
}

function estadoSesion(sesion: SesionSupervisionGE) {
  if (sesion.validacion || sesion.estado === "realizada") return "Verificada";
  if (sesion.ejecucion?.estado_registro === "enviada") return "Pendiente de revisión";
  if (sesion.estado === "en_curso") return "En curso (cliente)";
  if (sesion.estado === "cancelada") return "Cancelada";
  if (sesion.estado === "ausente") return "Ausencia confirmada";
  return "Programada";
}

function ausenciaHabilitada(sesion: SesionSupervisionGE, minutosPlan: number, ahoraLima: string) {
  // Los textos representan hora local de Lima; usar UTC sintético evita
  // interpretar el huso horario de la computadora del entrenador.
  const inicio = Date.parse(`${sesion.fecha_programada}T${horaCorta(sesion.hora_programada)}:00Z`);
  const ahora = Date.parse(`${ahoraLima}:00Z`);
  return sesion.estado === "programada" && !sesion.ejecucion &&
    ahora >= inicio + (minutosPlan + 30) * 60000;
}

function DetallesEjecutados({ sesion, plan }: { sesion: SesionSupervisionGE; plan: PlanPersonalizadoVigente }) {
  const datos = sesion.ejecucion;
  if (!datos) return null;
  const ejercicios = plan.sesiones.find((dia) => dia.dia === sesion.dia_semana)?.ejercicios ?? [];
  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0c1b2e] p-4 text-sm text-slate-200">
      <div className="grid gap-2 sm:grid-cols-3">
        <p><span className="text-slate-400">Duración declarada:</span> {datos.duracion_declarada_min ?? "Sin registrar"} min</p>
        <p><span className="text-slate-400">Ejercicios:</span> {datos.registros.length}</p>
        <p className={datos.molestias_reportadas ? "font-bold text-amber-300" : "text-slate-300"}>
          {datos.molestias_reportadas ? "Reportó molestias" : "Sin molestias declaradas"}
        </p>
      </div>
      {datos.observaciones_cliente && (
        <p className="rounded-xl border border-white/10 bg-white/5 p-3">
          <span className="font-bold text-cyan-200">Observaciones del cliente:</span> {datos.observaciones_cliente}
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {datos.registros.map((registro) => {
          const ejercicio = ejercicios[registro.orden - 1];
          return (
            <div key={registro.orden} className="rounded-xl border border-white/10 p-3">
              <p className="font-bold text-white">{registro.orden}. {ejercicio?.nombre ?? "Ejercicio aprobado"}</p>
              <p className="mt-1 text-cyan-200">{registro.estado === "realizado" ? "Declarado realizado" : "Omitido"}</p>
              {registro.repeticiones_por_serie.length > 0 && (
                <p>Repeticiones reales por serie: {registro.repeticiones_por_serie.join(" / ")}</p>
              )}
              {registro.minutos_realizados !== null && <p>Tiempo real: {registro.minutos_realizados} min</p>}
              {registro.nota && <p className="mt-1 text-slate-300">Nota: {registro.nota}</p>}
            </div>
          );
        })}
      </div>
      {sesion.incidencias.length > 0 && (
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/5 p-3">
          <p className="font-bold text-amber-200">Incidencias registradas ({sesion.incidencias.length})</p>
          {sesion.incidencias.map((item) => (
            <p key={item.id} className="mt-2 text-sm">{item.tipo.replaceAll("_", " ")}: {item.descripcion}</p>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SupervisionEntrenadorGE({ plan, sesiones }: Props) {
  const router = useRouter();
  const [formulario, setFormulario] = useState<{ id: string; accion: Accion } | null>(null);
  const [motivo, setMotivo] = useState("");
  const [tipo, setTipo] = useState("tecnica");
  const [fechaNueva, setFechaNueva] = useState("");
  const [horaNueva, setHoraNueva] = useState("");
  const [confirmado, setConfirmado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState(false);

  const ahora = horarioActualLima();
  const pendientes = sesiones.filter((sesion) => sesion.ejecucion?.estado_registro === "enviada" && !sesion.validacion);
  const verificadas = sesiones.filter((sesion) => Boolean(sesion.validacion));
  const futuras = sesiones.filter((sesion) =>
    sesion.estado === "programada" && `${sesion.fecha_programada}T${horaCorta(sesion.hora_programada)}` > ahora
  );
  const vencidas = sesiones.filter((sesion) => ausenciaHabilitada(sesion, plan.minutos_por_sesion, ahora));
  const ausentes = sesiones.filter((sesion) => sesion.estado === "ausente");

  function abrir(id: string, accion: Accion) {
    setFormulario({ id, accion });
    setMotivo(""); setTipo("tecnica"); setFechaNueva(""); setHoraNueva("");
    setConfirmado(false); setMensaje(""); setError(false);
  }

  async function ejecutar() {
    if (!formulario || ocupado || (["validar", "ausencia"].includes(formulario.accion) && !confirmado)) return;
    setOcupado(true); setMensaje(""); setError(false);
    try {
      const respuesta = await fetch(formulario.accion === "ausencia"
        ? "/api/planes-personalizados/ausencia" : "/api/planes-personalizados/supervision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sesionId: formulario.id, accion: formulario.accion, motivo,
          ...(formulario.accion === "incidencia" ? { tipoIncidencia: tipo } : {}),
          ...(formulario.accion === "reprogramar" ? { fechaNueva, horaNueva } : {}),
        }),
      });
      const datos = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) throw new Error(datos.error ?? "No se pudo completar la acción.");
      setFormulario(null);
      setMensaje("Acción registrada. La pantalla se actualizará con los cambios.");
      router.refresh();
    } catch (fallo) {
      setError(true);
      setMensaje(fallo instanceof Error ? fallo.message : "Error de conexión.");
    } finally {
      setOcupado(false);
    }
  }

  function tarjeta(sesion: SesionSupervisionGE, revisar: boolean) {
    const seleccionado = formulario?.id === sesion.id;
    const requiereIncidencia = Boolean(sesion.ejecucion?.molestias_reportadas) &&
      !sesion.incidencias.some((incidencia) => incidencia.tipo === "molestias");
    return (
      <article key={sesion.id} className="space-y-4 rounded-2xl border border-white/10 bg-[#101f34] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="font-extrabold text-white">{dias[sesion.dia_semana]} · {fechaCorta(sesion.fecha_programada)}</h4>
            <p className="mt-1 text-sm text-slate-300">{horaCorta(sesion.hora_programada)} · Hora de Lima</p>
          </div>
          <span className="rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1.5 text-xs font-bold text-cyan-200">
            {estadoSesion(sesion)}
          </span>
        </div>

        {revisar && <DetallesEjecutados sesion={sesion} plan={plan} />}
        {revisar && requiereIncidencia && (
          <p role="status" className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm font-bold text-amber-200">
            Antes de validar, documenta la molestia declarada por el cliente como incidencia.
          </p>
        )}

        {sesion.validacion && (
          <p className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-3 text-sm text-emerald-200">
            Validada el {new Date(sesion.validacion.validada_en).toLocaleString("es-PE", { timeZone: "America/Lima" })}.
            {sesion.validacion.observacion ? ` ${sesion.validacion.observacion}` : ""}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {revisar && !sesion.validacion && (
            <>
              <button type="button" disabled={requiereIncidencia} onClick={() => abrir(sesion.id, "validar")}
                className="min-h-11 rounded-xl bg-emerald-400 px-4 py-2 text-sm font-black text-slate-950 hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-40">
                Revisar y validar
              </button>
              <button type="button" onClick={() => abrir(sesion.id, "incidencia")}
                className="min-h-11 rounded-xl border border-amber-400/40 px-4 py-2 text-sm font-bold text-amber-200 hover:bg-amber-400/10">
                Registrar incidencia
              </button>
            </>
          )}
          {!revisar && sesion.estado === "programada" &&
            `${sesion.fecha_programada}T${horaCorta(sesion.hora_programada)}` > ahora && (
            <>
              <button type="button" onClick={() => abrir(sesion.id, "reprogramar")}
                className="min-h-11 rounded-xl border border-cyan-400/40 px-4 py-2 text-sm font-bold text-cyan-200 hover:bg-cyan-400/10">
                Reprogramar
              </button>
              <button type="button" onClick={() => abrir(sesion.id, "cancelar")}
                className="min-h-11 rounded-xl border border-red-400/40 px-4 py-2 text-sm font-bold text-red-200 hover:bg-red-400/10">
                Cancelar sesión
              </button>
            </>
          )}
          {!revisar && ausenciaHabilitada(sesion, plan.minutos_por_sesion, ahora) && (
            <button type="button" onClick={() => abrir(sesion.id, "ausencia")}
              className="min-h-11 rounded-xl border border-amber-400/40 px-4 py-2 text-sm font-bold text-amber-200 hover:bg-amber-400/10">
              Confirmar ausencia
            </button>
          )}
        </div>

        {seleccionado && formulario && (
          <div className="space-y-3 rounded-2xl border border-cyan-400/25 bg-[#09172a] p-4">
            <h5 className="font-extrabold text-white">
              {{ validar: "Confirmar verificación", incidencia: "Documentar incidencia",
                cancelar: "Confirmar cancelación", reprogramar: "Cambiar fecha y horario",
                ausencia: "Confirmar ausencia supervisada" }[formulario.accion]}
            </h5>
            {formulario.accion === "incidencia" && (
              <label className="block text-sm font-semibold text-slate-200">
                Tipo de incidencia
                <select value={tipo} onChange={(evento) => setTipo(evento.target.value)}
                  className="mt-2 block min-h-11 w-full rounded-lg border border-white/20 bg-[#102239] p-2">
                  {tipos.map((item) => <option key={item.valor} value={item.valor}>{item.texto}</option>)}
                </select>
              </label>
            )}
            {formulario.accion === "reprogramar" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold text-slate-200">Nueva fecha (mismo día semanal)
                  <input type="date" value={fechaNueva} onChange={(evento) => setFechaNueva(evento.target.value)}
                    className="mt-2 block min-h-11 w-full rounded-lg border border-white/20 bg-[#102239] p-2" />
                </label>
                <label className="text-sm font-semibold text-slate-200">Nueva hora de Lima
                  <input type="time" value={horaNueva} onChange={(evento) => setHoraNueva(evento.target.value)}
                    className="mt-2 block min-h-11 w-full rounded-lg border border-white/20 bg-[#102239] p-2" />
                </label>
              </div>
            )}
            <label className="block text-sm font-semibold text-slate-200">
              {formulario.accion === "validar" ? "Observación de verificación (opcional)" : "Motivo obligatorio (mínimo 5 caracteres)"}
              <textarea rows={2} maxLength={500} value={motivo} onChange={(evento) => setMotivo(evento.target.value)}
                placeholder="Describe el motivo de manera verificable y respetuosa."
                className="mt-2 block min-h-20 w-full rounded-lg border border-white/20 bg-[#102239] p-3" />
            </label>
            {["validar", "ausencia"].includes(formulario.accion) && (
              <label className="flex items-start gap-3 text-sm text-slate-200">
                <input type="checkbox" checked={confirmado} onChange={(evento) => setConfirmado(evento.target.checked)}
                  className="mt-1 h-4 w-4 accent-emerald-400" />
                {formulario.accion === "ausencia"
                  ? "He comprobado que la sesión terminó sin ejecución y he documentado el motivo. La ausencia quedará registrada permanentemente."
                  : "He revisado los registros y las incidencias. Solo confirmaré una ejecución verificable."}
              </label>
            )}
            <p className="text-xs text-slate-400">
              {formulario.accion === "cancelar" || formulario.accion === "reprogramar"
                ? "Solo sesiones futuras y sin ejecución. Se conservará el historial del cambio."
                : formulario.accion === "ausencia"
                  ? "Únicamente después del final previsto y 30 minutos de margen, sin ejecución iniciada. No se presume ausencia por vencimiento."
                  : "El envío del cliente no acredita ejecución por sí solo."}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={ocupado || (["validar", "ausencia"].includes(formulario.accion) && !confirmado)}
                onClick={() => void ejecutar()}
                className="min-h-11 rounded-xl bg-cyan-400 px-4 py-2 text-sm font-black text-slate-950 disabled:opacity-40">
                {ocupado ? "Guardando…" : "Confirmar acción"}
              </button>
              <button type="button" disabled={ocupado} onClick={() => setFormulario(null)}
                className="min-h-11 rounded-xl border border-white/20 px-4 py-2 text-sm font-bold text-slate-200">
                Volver sin cambios
              </button>
            </div>
          </div>
        )}

        {sesion.auditoria.length > 0 && (
          <details className="rounded-xl border border-white/10 p-3 text-sm">
            <summary className="cursor-pointer font-bold text-cyan-200">
              Historial de supervisión ({sesion.auditoria.length})
            </summary>
            <ol className="mt-3 space-y-2 text-slate-300">
              {sesion.auditoria.map((evento) => (
                <li key={evento.id} className="rounded-lg bg-white/5 p-2">
                  <strong>{evento.accion.replaceAll("_", " ")}</strong> · {new Date(evento.registrado_en).toLocaleString("es-PE", { timeZone: "America/Lima" })}
                  <p>{fechaCorta(evento.fecha_anterior)} {horaCorta(evento.hora_anterior)} ({evento.estado_anterior}) → {fechaCorta(evento.fecha_nueva)} {horaCorta(evento.hora_nueva)} ({evento.estado_nuevo})</p>
                  {evento.motivo && <p>Motivo: {evento.motivo}</p>}
                </li>
              ))}
            </ol>
          </details>
        )}
      </article>
    );
  }

  return (
    <section id="supervision-ge" aria-label="Supervisión del entrenador GE"
      className="mt-6 space-y-6 rounded-[28px] border border-cyan-400/20 bg-[#0c1d32] p-4 text-white sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-black uppercase tracking-wider text-cyan-300">V15.4 · Supervisión profesional GE</p>
          <h3 className="mt-2 text-2xl font-black">Revisión y gestión de sesiones</h3>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">
            Revisa los entrenamientos enviados por el cliente, documenta incidencias y valida su ejecución.
            Los cambios futuros exigen justificación y generan un historial permanente.
          </p>
        </div>
        <div className="flex gap-2 text-sm font-bold">
          <span className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-amber-200">{pendientes.length} por revisar</span>
          <span className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-emerald-200">{verificadas.length} verificadas</span>
        </div>
      </div>

      {mensaje && <p role={error ? "alert" : "status"} className={`rounded-xl border p-3 text-sm ${error
        ? "border-red-400/30 bg-red-400/10 text-red-200"
        : "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"}`}>{mensaje}</p>}

      <div>
        <h4 className="mb-3 text-lg font-black">Ejecuciones pendientes de revisión</h4>
        {pendientes.length ? <div className="grid gap-3">{pendientes.map((sesion) => tarjeta(sesion, true))}</div>
          : <p className="rounded-2xl border border-dashed border-white/15 bg-[#09172a] p-5 text-sm text-slate-300">
              Aún no hay entrenamientos enviados. Ninguna sesión se considera realizada sin la validación profesional.
            </p>}
      </div>

      <div>
        <h4 className="mb-3 text-lg font-black">Sesiones futuras</h4>
        {futuras.length ? <div className="grid gap-3 md:grid-cols-2">{futuras.map((sesion) => tarjeta(sesion, false))}</div>
          : <p className="text-sm text-slate-300">No existen sesiones futuras reprogramables.</p>}
      </div>

      {vencidas.length > 0 && (
        <div>
          <h4 className="mb-3 text-lg font-black">Sesiones vencidas sin ejecución</h4>
          <p className="mb-3 text-sm text-slate-300">Revisa cada caso antes de confirmar una ausencia. No hay marcación automática.</p>
          <div className="grid gap-3 md:grid-cols-2">{vencidas.map((sesion) => tarjeta(sesion, false))}</div>
        </div>
      )}

      {ausentes.length > 0 && (
        <div>
          <h4 className="mb-3 text-lg font-black">Ausencias registradas</h4>
          <div className="grid gap-3 md:grid-cols-2">{ausentes.map((sesion) => tarjeta(sesion, false))}</div>
        </div>
      )}

      {verificadas.length > 0 && (
        <div>
          <h4 className="mb-3 text-lg font-black">Ejecuciones verificadas</h4>
          <div className="grid gap-3">{verificadas.map((sesion) => tarjeta(sesion, true))}</div>
        </div>
      )}
      <p className="border-t border-white/10 pt-3 text-xs text-slate-400">
        Este panel se limita al GE de prueba funcional. V15.5 calcula indicadores solo con ejecuciones validadas
        y ausencias documentadas; la información oficial del estudio permanece separada.
      </p>
    </section>
  );
}

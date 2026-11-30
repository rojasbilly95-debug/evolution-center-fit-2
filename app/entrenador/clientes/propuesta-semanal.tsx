"use client";

import { useEffect, useState } from "react";
import type { DiaPropuesto, EjercicioPropuesto, PropuestaSemanal } from "@/lib/entrenamiento/propuesta-semanal";
import {
  validarBorradorPlan,
  resumenTiempoSesion,
  type EjercicioBorrador,
  type SesionBorrador,
} from "@/lib/entrenamiento/borrador-plan";
import { nombreDia } from "@/lib/entrenamiento/disponibilidad";
import {
  completarDesdeReferencia,
  completarSemanaDesdeReferencias,
  type ReferenciaCatalogo,
} from "@/lib/entrenamiento/referencias-catalogo";
import {
  alternativasParaNombreProvisional,
  lotesReferencias,
  nombreProvisional,
  sugerirAlternativas,
} from "@/lib/entrenamiento/alternativas-catalogo";
import type { DecisionBorrador, EstadoBorrador } from "@/lib/entrenamiento/revision-borradores";

type CampoNumero = "series" | "repeticiones" | "minutos" | "descanso_segundos";

const iniciarEjercicio = (ejercicio: EjercicioPropuesto): EjercicioBorrador => ({
  ...ejercicio,
  modo: ejercicio.tipo === "fuerza" ? "repeticiones" : "tiempo",
  series: null,
  repeticiones: null,
  minutos: null,
  descanso_segundos: null,
  indicaciones: "",
});

function camposDeEjercicio(ejercicio: EjercicioBorrador, maximo: number): {
  llave: CampoNumero; titulo: string; maximo: number;
}[] {
  if (ejercicio.tipo === "aerobico") {
    return [
      { llave: "minutos", titulo: "Duración total (min, incluye pausas)", maximo },
      { llave: "descanso_segundos", titulo: "Pausa entre intervalos (s) · opcional", maximo: 600 },
    ];
  }
  if (ejercicio.tipo === "movilidad") {
    return [{ llave: "minutos", titulo: "Duración total (min)", maximo }];
  }
  if (ejercicio.modo === "tiempo") {
    return [
      { llave: "series", titulo: "Series", maximo: 10 },
      { llave: "minutos", titulo: "Minutos totales (incluye pausas)", maximo },
      { llave: "descanso_segundos", titulo: "Descanso entre series (s) · opcional", maximo: 600 },
    ];
  }
  return [
    { llave: "series", titulo: "Series", maximo: 10 },
    { llave: "repeticiones", titulo: "Repeticiones", maximo: 100 },
    { llave: "descanso_segundos", titulo: "Descanso entre series (s)", maximo: 600 },
    { llave: "minutos", titulo: "Minutos totales (opcional, incluye pausas)", maximo },
  ];
}

function lineaParaCopiar(ejercicio: EjercicioBorrador): string {
  const pendiente = (valor: number | null) => valor === null ? "pendiente" : String(valor);
  if (ejercicio.tipo !== "fuerza") {
    return `${ejercicio.nombre}: ${pendiente(ejercicio.minutos)} min totales de ${ejercicio.tipo}` +
      (ejercicio.tipo === "aerobico" && ejercicio.descanso_segundos !== null
        ? `, pausa entre intervalos ${ejercicio.descanso_segundos} s` : "") +
      `. ${ejercicio.indicaciones}`;
  }
  if (ejercicio.modo === "tiempo") {
    return `${ejercicio.nombre}: por tiempo, ${pendiente(ejercicio.series)} series, ` +
      `${pendiente(ejercicio.minutos)} min totales (incluye pausas). ${ejercicio.indicaciones}`;
  }
  return `${ejercicio.nombre}: ${pendiente(ejercicio.series)} series × ${pendiente(ejercicio.repeticiones)} rep., ` +
    `${pendiente(ejercicio.descanso_segundos)} s descanso entre series` +
    (ejercicio.minutos === null ? "" : `, ${ejercicio.minutos} min totales declarados`) +
    `. ${ejercicio.indicaciones}`;
}

function posibles(dia: DiaPropuesto, ejercicios: EjercicioBorrador[]) {
  return dia.alternativas.filter((opcion) =>
    !ejercicios.some((actual) => actual.id === opcion.id) &&
    !(opcion.tipo === "aerobico" && ejercicios.some((actual) => actual.tipo === "aerobico")) &&
    !(opcion.tipo === "movilidad" && ejercicios.some((actual) => actual.tipo === "movilidad"))
  );
}

function ejercicioListo(ejercicio: EjercicioBorrador): boolean {
  if (ejercicio.tipo !== "fuerza") return ejercicio.minutos !== null;
  if (ejercicio.modo === "tiempo") return ejercicio.series !== null && ejercicio.minutos !== null;
  return ejercicio.series !== null && ejercicio.repeticiones !== null &&
    (ejercicio.descanso_segundos !== null || ejercicio.minutos !== null);
}

export default function PropuestaSemanalEditor({
  propuesta,
  clienteId,
  guardadoHabilitado,
}: {
  propuesta: PropuestaSemanal;
  clienteId: string;
  guardadoHabilitado: boolean;
}) {
  const [sesiones, setSesiones] = useState<SesionBorrador[]>(() => propuesta.dias.map((dia) => ({
    dia: dia.dia,
    lugar: dia.lugar,
    modalidad: dia.modalidad,
    ejercicios: dia.ejercicios.map(iniciarEjercicio),
  })));
  const [version, setVersion] = useState(0);
  const [estadoRevision, setEstadoRevision] = useState<EstadoBorrador>("borrador");
  const [planAsignado, setPlanAsignado] = useState<{
    id: string; versionAprobada: number; asignadoEn?: string;
  } | null>(null);
  const [confirmoAsignacion, setConfirmoAsignacion] = useState(false);
  const [asignando, setAsignando] = useState(false);
  const [revisionHabilitada, setRevisionHabilitada] = useState(false);
  const [observacionesRevision, setObservacionesRevision] = useState("");
  const [revisadoEn, setRevisadoEn] = useState<string | null>(null);
  const [confirmacionProfesional, setConfirmacionProfesional] = useState(false);
  const [revisando, setRevisando] = useState(false);
  const [cambiosSinGuardar, setCambiosSinGuardar] = useState(false);
  const [consultando, setConsultando] = useState(guardadoHabilitado);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [referencias, setReferencias] = useState<Record<string, ReferenciaCatalogo[]>>({});
  const [consultandoReferencias, setConsultandoReferencias] = useState(false);
  const [referenciasConsultadas, setReferenciasConsultadas] = useState(false);
  const [mensajeReferencias, setMensajeReferencias] = useState("");
  const [diaAbierto, setDiaAbierto] = useState<number | null>(propuesta.dias[0]?.dia ?? null);
  const [ejercicioAbierto, setEjercicioAbierto] = useState<string | null>(null);
  const [destino, setDestino] = useState<{ id: string } | null>(null);

  useEffect(() => {
    if (destino) document.getElementById(destino.id)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [destino]);

  function abrirEjercicio(dia: number, indice: number) {
    const llave = `${dia}-${indice}`;
    setDiaAbierto(dia);
    setEjercicioAbierto(llave);
    setDestino({ id: `borrador-ejercicio-${llave}` });
  }

  useEffect(() => {
    if (!guardadoHabilitado) return;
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
        setRevisionHabilitada(datos.revisionHabilitada === true);
        setPlanAsignado(datos.asignacion ?? null);
        if (datos.desactualizado) {
          setMensaje("El perfil cambió desde el borrador anterior. Guarda una nueva versión después de revisarlo.");
        } else if (datos.plan?.sesiones) {
          const validacion = validarBorradorPlan(propuesta, datos.plan.sesiones);
          if (validacion.valido) {
            setSesiones(validacion.sesiones);
            setEstadoRevision(datos.estado ?? "borrador");
            setObservacionesRevision(datos.observacionesRevision ?? "");
            setRevisadoEn(datos.revisadoEn ?? null);
            setCambiosSinGuardar(false);
            setMensaje(datos.asignacion
              ? "Plan personalizado asignado y vigente; el cliente ya puede verlo en «Mi rutina»."
              : datos.estado === "aprobado"
              ? "Plan aprobado por el entrenador; aún no está asignado al cliente."
              : "Borrador recuperado. Puedes continuar donde lo dejaste.");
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
  }, [clienteId, guardadoHabilitado, propuesta]);

  function modificar(dia: number, accion: (ejercicios: EjercicioBorrador[]) => EjercicioBorrador[]) {
    if (planAsignado) return;
    setSesiones((anteriores) => anteriores.map((sesion) => sesion.dia === dia
      ? { ...sesion, ejercicios: accion(sesion.ejercicios) }
      : sesion));
    setMensaje("");
    setCambiosSinGuardar(true);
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

  function campo(dia: number, posicion: number, llave: CampoNumero | "indicaciones", valor: string) {
    modificar(dia, (anteriores) => anteriores.map((ejercicio, i) => i === posicion
      ? { ...ejercicio, [llave]: llave === "indicaciones" ? valor : valor === "" ? null : Number(valor) }
      : ejercicio));
  }

  function cambiarModo(dia: number, posicion: number, modo: "repeticiones" | "tiempo") {
    modificar(dia, (anteriores) => anteriores.map((ejercicio, i) => i === posicion && ejercicio.tipo === "fuerza"
      ? { ...ejercicio, modo, repeticiones: null, minutos: null }
      : ejercicio));
  }

  function agregar(dia: DiaPropuesto) {
    modificar(dia.dia, (ejercicios) => {
      if (ejercicios.length >= propuesta.max_ejercicios_por_dia) return ejercicios;
      const siguiente = posibles(dia, ejercicios)[0];
      return siguiente ? [...ejercicios, iniciarEjercicio(siguiente)] : ejercicios;
    });
  }

  async function buscarReferencias() {
    if (consultandoReferencias) return;
    const lotes = lotesReferencias(propuesta.dias, sesiones);
    if (lotes.length === 0) return;
    setConsultandoReferencias(true);
    setMensajeReferencias("");
    try {
      const resultados = await Promise.all(lotes.map(async (ids) => {
        const parametros = new URLSearchParams({ clienteId, ejercicios: ids.join(",") });
        const respuesta = await fetch(`/api/planes-personalizados/referencias?${parametros}`, { cache: "no-store" });
        const datos = await respuesta.json();
        if (!respuesta.ok) throw new Error(datos.error ?? "No se pudieron consultar las referencias.");
        if (!datos.referencias || typeof datos.referencias !== "object" || Array.isArray(datos.referencias)) {
          throw new Error("El catálogo devolvió un formato inesperado.");
        }
        return datos.referencias as Record<string, ReferenciaCatalogo[]>;
      }));
      const reunidas = Object.assign({}, ...resultados) as Record<string, ReferenciaCatalogo[]>;
      setReferencias(reunidas);
      setReferenciasConsultadas(true);
      setMensajeReferencias("Búsqueda terminada. Revisa las opciones disponibles.");
    } catch (error) {
      setMensajeReferencias(error instanceof Error ? error.message : "No se pudieron consultar las referencias.");
    } finally {
      setConsultandoReferencias(false);
    }
  }

  function tomarReferencia(dia: number, posicion: number, referencia: ReferenciaCatalogo) {
    if (planAsignado) return;
    const sesion = sesiones.find((item) => item.dia === dia);
    if (!sesion) return;
    const candidato = sesion.ejercicios.map((ejercicio, indice) => indice === posicion
      ? completarDesdeReferencia(ejercicio, referencia) : ejercicio);
    if (resumenTiempoSesion({ ...sesion, ejercicios: candidato }, propuesta.minutos_maximos).excede) {
      setMensajeReferencias("Esa referencia supera el tiempo máximo del día. Revisa los minutos.");
      return;
    }
    modificar(dia, (ejercicios) => ejercicios.map((ejercicio, indice) => indice === posicion
      ? completarDesdeReferencia(ejercicio, referencia) : ejercicio));
    setMensajeReferencias("Datos añadidos. Revisa que correspondan al cliente.");
  }

  function completarDisponibles() {
    if (planAsignado) return;
    const resultado = completarSemanaDesdeReferencias(sesiones, referencias, propuesta.minutos_maximos);
    setSesiones(resultado.sesiones);
    setMensaje("");
    if (resultado.ejerciciosActualizados > 0) setCambiosSinGuardar(true);
    setMensajeReferencias(resultado.ejerciciosActualizados > 0
      ? `${resultado.ejerciciosActualizados} ejercicios actualizados; revisa los valores antes de copiar.` +
        (resultado.omitidosPorTiempo > 0 ? ` ${resultado.omitidosPorTiempo} sin completar por límite de tiempo.` : "")
      : "No hay más campos para completar. Revisa los ejercicios pendientes." +
        (resultado.omitidosPorTiempo > 0 ? ` ${resultado.omitidosPorTiempo} supera(n) el tiempo permitido.` : ""));
  }

  function tieneCamposParaCompletar(ejercicio: EjercicioBorrador, referencia: ReferenciaCatalogo) {
    const resultado = completarDesdeReferencia(ejercicio, referencia);
    return resultado.series !== ejercicio.series || resultado.repeticiones !== ejercicio.repeticiones ||
      resultado.minutos !== ejercicio.minutos || resultado.descanso_segundos !== ejercicio.descanso_segundos;
  }

  const validacion = validarBorradorPlan(propuesta, sesiones);
  const totalEjercicios = sesiones.reduce((total, sesion) => total + sesion.ejercicios.length, 0);
  const totalReferenciasActuales = sesiones.reduce((total, sesion) => total +
    sesion.ejercicios.filter((ejercicio) => (referencias[String(ejercicio.id)]?.length ?? 0) > 0).length, 0);
  const pendientes = sesiones.flatMap((sesion) => sesion.ejercicios
    .flatMap((ejercicio, indice) => !ejercicioListo(ejercicio)
      ? [{ dia: sesion.dia, indice, nombre: ejercicio.nombre }] : []));
  const nombresProvisionales = sesiones.flatMap((sesion) => sesion.ejercicios
    .flatMap((ejercicio, indice) => nombreProvisional(ejercicio.nombre)
      ? [{ dia: sesion.dia, indice, nombre: ejercicio.nombre }] : []));
  const revisarOrigen = sesiones.flatMap((sesion) => sesion.ejercicios
    .filter((ejercicio) => ejercicioListo(ejercicio) &&
      (referencias[String(ejercicio.id)]?.[0]?.avisos.length ?? 0) > 0)
    .map((ejercicio) => ({ dia: sesion.dia, nombre: ejercicio.nombre })));
  const ejerciciosConReferencias = sesiones.reduce((total, sesion) => total +
    sesion.ejercicios.filter((ejercicio) => (referencias[String(ejercicio.id)] ?? []).some((referencia) =>
      tieneCamposParaCompletar(ejercicio, referencia))).length, 0);
  const hayDatosRegistrados = sesiones.some((sesion) => sesion.ejercicios.some((ejercicio) =>
    ejercicio.series !== null || ejercicio.repeticiones !== null ||
    ejercicio.minutos !== null || ejercicio.descanso_segundos !== null));
  const diasConPendientes = sesiones.map((sesion) => ({
    dia: sesion.dia,
    total: pendientes.filter((item) => item.dia === sesion.dia).length,
  })).filter((item) => item.total > 0);

  async function guardar() {
    if (!guardadoHabilitado || !validacion.valido || guardando || planAsignado) return;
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
      setEstadoRevision("borrador");
      setObservacionesRevision("");
      setRevisadoEn(null);
      setConfirmacionProfesional(false);
      setCambiosSinGuardar(false);
      setMensaje(`Borrador guardado (versión ${datos.version}). ${datos.faltantes?.length ? `Faltan ${datos.faltantes.length} detalles para completarlo.` : "Listo para revisión del entrenador; aún no asignado."}`);
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No se pudo guardar el borrador.");
    } finally {
      setGuardando(false);
    }
  }

  async function revisar(decision: DecisionBorrador) {
    if (!revisionHabilitada || !guardadoHabilitado || consultando || guardando || revisando ||
        version === 0 || cambiosSinGuardar || estadoRevision !== "borrador" || planAsignado) return;
    setRevisando(true);
    setMensaje("");
    try {
      const respuesta = await fetch("/api/planes-personalizados/borrador", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ clienteId, version, decision, observaciones: observacionesRevision, confirmacionProfesional }),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.error ?? "No se pudo registrar la revisión.");
      setVersion(datos.version);
      setEstadoRevision(datos.estado);
      setRevisadoEn(datos.revisadoEn);
      setConfirmacionProfesional(false);
      setMensaje(datos.estado === "aprobado"
        ? "Aprobación profesional registrada. El plan NO está asignado todavía."
        : datos.estado === "ajustes_solicitados"
          ? "Se solicitaron ajustes. Edita y guarda una nueva versión antes de volver a revisar."
          : "Borrador rechazado. Para reconsiderarlo, edita y guarda una nueva versión.");
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No se pudo registrar la revisión.");
    } finally {
      setRevisando(false);
    }
  }

  async function asignar() {
    if (!guardadoHabilitado || !revisionHabilitada || !confirmoAsignacion || planAsignado ||
        estadoRevision !== "aprobado" || version < 1 || cambiosSinGuardar ||
        !validacion.valido || validacion.faltantes.length || consultando ||
        guardando || revisando || asignando) return;
    setAsignando(true);
    setMensaje("");
    try {
      const respuesta = await fetch("/api/planes-personalizados/asignar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ clienteId, version }),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.error ?? "No se pudo asignar el plan.");
      setPlanAsignado(datos.asignacion);
      setConfirmoAsignacion(false);
      setMensaje("Plan personalizado asignado correctamente. El cliente ya puede consultarlo en «Mi rutina».");
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No se pudo asignar el plan.");
    } finally {
      setAsignando(false);
    }
  }

  async function copiar() {
    if (referenciasConsultadas && !hayDatosRegistrados && ejerciciosConReferencias > 0) {
      setMensaje("Todavía no se completaron los datos. Pulsa «2. Completar disponibles» antes de copiar.");
      return;
    }
    const lineas = [
      planAsignado ? "COPIA DEL PLAN PERSONALIZADO ASIGNADO" : "BORRADOR PARA VALIDACIÓN DEL ENTRENADOR (NO ASIGNADO)",
      `Objetivo principal: ${propuesta.objetivo.replaceAll("_", " ")}`,
      `Máximo por sesión: ${propuesta.minutos_maximos} minutos`,
    ];
    for (const dia of sesiones) {
      const tiempo = resumenTiempoSesion(dia, propuesta.minutos_maximos);
      lineas.push(`${nombreDia(dia.dia)} · ${dia.lugar} · ${dia.modalidad}`);
      lineas.push(`Tiempo contabilizado: ${tiempo.minutos} de ${propuesta.minutos_maximos} min (${tiempo.sinTiempo} ejercicios sin tiempo completo; ${tiempo.estimaciones} estimaciones).`);
      for (const ejercicio of dia.ejercicios) {
        lineas.push(`- ${lineaParaCopiar(ejercicio)}`);
        if (nombreProvisional(ejercicio.nombre)) {
          lineas.push("  Revisar el nombre provisional de este ejercicio en el catálogo.");
        }
      }
    }
    lineas.push("Los tiempos son orientativos y no incluyen calentamiento ni todos los cambios o pausas.");
    if (!planAsignado) lineas.push("Requiere validación del entrenador: intensidad, seguridad y recuperación.");
    lineas.push(`Ejercicios sin datos completos (${pendientes.length}):`);
    lineas.push(...pendientes.map((item) => `- ${nombreDia(item.dia)}: ${item.nombre}`));
    if (revisarOrigen.length > 0) lineas.push(`Referencias con diferencias que requieren revisión: ${revisarOrigen.map((item) => item.nombre).join(", ")}.`);
    if (validacion.valido) lineas.push(...validacion.faltantes
      .filter((falta) => !falta.startsWith("Completar ") && !falta.startsWith("Indicar "))
      .map((falta) => `Revisión: ${falta}`));
    else lineas.push(`NO VALIDADO: ${validacion.error}`);
    lineas.push(...propuesta.advertencias.map((a) => `Advertencia: ${a}`));
    try {
      await navigator.clipboard.writeText(lineas.join("\n"));
      setMensaje(planAsignado ? "Copia del plan asignado obtenida." : "Borrador copiado. No es una aprobación ni una asignación.");
    } catch {
      setMensaje("No se pudo copiar. Puedes revisar el contenido aquí.");
    }
  }

  return (
    <section className="min-w-0 space-y-4 overflow-hidden rounded-2xl border border-violet-300/40 bg-violet-50 p-4 text-slate-900 dark:bg-violet-400/5 dark:text-slate-100 sm:p-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300">
          {planAsignado ? "Plan semanal · Asignado" : "Propuesta semanal · Solo borrador"}
        </p>
        <h4 className="mt-1 text-lg font-bold">Plan de la semana</h4>
        <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
          Busca datos, completa los disponibles y revisa cada día.
        </p>
        <div className="mt-3 space-y-2 rounded-lg border border-violet-300/40 p-3 dark:border-violet-300/20">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={buscarReferencias} disabled={consultandoReferencias}
              className="rounded-lg border border-violet-400 px-3 py-2 text-sm font-semibold text-violet-800 disabled:opacity-50 dark:text-violet-200">
              {consultandoReferencias ? "Buscando…" : "1. Buscar datos del catálogo"}
            </button>
            <button type="button" onClick={completarDisponibles} disabled={Boolean(planAsignado) || ejerciciosConReferencias === 0}
              className="rounded-lg bg-violet-300 px-3 py-2 text-sm font-bold text-violet-950 disabled:cursor-not-allowed disabled:opacity-40">
              2. Completar disponibles ({ejerciciosConReferencias})
            </button>
          </div>
          {referenciasConsultadas && (
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {totalReferenciasActuales} de {totalEjercicios} ejercicios tienen referencias ·
              {` ${ejerciciosConReferencias} `}con campos por completar
            </p>
          )}
          {mensajeReferencias && <p role="status" className="text-xs font-medium text-amber-800 dark:text-amber-200">{mensajeReferencias}</p>}
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Son referencias para revisión del entrenador; no se asignan automáticamente.
          </p>
          {!guardadoHabilitado && (
            <p className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-2 text-xs font-medium text-amber-800 dark:text-amber-200">
              Los cambios son temporales: al salir se perderán. Usa «Copiar borrador» para conservarlos.
            </p>
          )}
        </div>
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

      <section className="rounded-xl border border-cyan-500/30 bg-cyan-400/5 p-3" aria-label="Próximos pasos del plan">
        <h5 className="text-sm font-bold">Para terminar el borrador</h5>
        <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
          {pendientes.length} ejercicios por completar · {nombresProvisionales.length} nombres por revisar
          {referenciasConsultadas ? ` · ${revisarOrigen.length} referencias con diferencias` : ""}
        </p>
        {diasConPendientes.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {diasConPendientes.map((item) => (
              <button type="button" key={item.dia}
                onClick={() => {
                  const primero = pendientes.find((p) => p.dia === item.dia);
                  if (primero) abrirEjercicio(item.dia, primero.indice);
                }}
                className="min-h-10 rounded-lg border border-cyan-500/50 px-3 py-2 text-xs font-semibold text-cyan-800 dark:text-cyan-200">
                Completar {nombreDia(item.dia)} ({item.total})
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            Datos básicos completos. Falta la revisión profesional de duración real, intensidad y seguridad.
          </p>
        )}
      </section>

      {planAsignado && (
        <p role="status" className="rounded-xl border border-emerald-400/40 bg-emerald-400/10 p-3 text-sm font-semibold text-emerald-800 dark:text-emerald-200">
          Plan vigente · versión aprobada {planAsignado.versionAprobada}. Esta copia quedó congelada para proteger lo que recibió el cliente.
        </p>
      )}

      {sesiones.map((dia) => {
        const opciones = propuesta.dias.find((d) => d.dia === dia.dia)!;
        const tiempo = resumenTiempoSesion(dia, propuesta.minutos_maximos);
        return (
          <details key={dia.dia} open={diaAbierto === dia.dia}
            className="group min-w-0 rounded-xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-slate-900/80">
            <summary onClick={(evento) => {
              evento.preventDefault();
              setDiaAbierto((actual) => actual === dia.dia ? null : dia.dia);
            }} className="cursor-pointer list-none rounded-lg focus-visible:outline-2 focus-visible:outline-cyan-400">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="font-semibold">{nombreDia(dia.dia)} <span aria-hidden="true" className="text-cyan-600 dark:text-cyan-300">⌄</span></h5>
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  {dia.lugar === "casa" ? "Casa" : "Gimnasio"} · {dia.modalidad === "virtual" ? "Virtual" : "Presencial"}
                </span>
              </div>
              <p className={`mt-1 text-xs ${tiempo.excede ? "text-red-600 dark:text-red-300" : "text-slate-600 dark:text-slate-400"}`}>
                {dia.ejercicios.length} ejercicios · {tiempo.minutos} / {propuesta.minutos_maximos} min
                {tiempo.sinTiempo > 0 ? ` · ${tiempo.sinTiempo} pendientes` : " · revisar duración"}
              </p>
            </summary>
            <div className="mt-3 space-y-4">
              {dia.ejercicios.map((ejercicio, indice) => (
                <div id={`borrador-ejercicio-${dia.dia}-${indice}`} key={`${dia.dia}-${indice}`}
                  className="min-w-0 scroll-mt-24 space-y-2 rounded-lg border border-slate-200 p-2 dark:border-white/10">
                  <div className="flex min-w-0 gap-2">
                    <label className="min-w-0 flex-1 text-xs">
                      <span className="sr-only">Ejercicio {indice + 1} del {nombreDia(dia.dia)}</span>
                      <select value={ejercicio.id} disabled={Boolean(planAsignado)}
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
                    <button type="button" disabled={Boolean(planAsignado)} onClick={() => modificar(dia.dia, (previos) => previos.filter((_, i) => i !== indice))}
                      className="rounded-lg border border-slate-300 px-2 py-2 text-xs font-semibold dark:border-white/20">
                      Quitar
                    </button>
                  </div>
                  {nombreProvisional(ejercicio.nombre) &&
                    alternativasParaNombreProvisional(opciones, dia, indice).length > 0 && (
                      <div className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-xs">
                        <p className="font-semibold text-amber-900 dark:text-amber-200">
                          Este nombre es provisional. ¿Corresponde al ejercicio registrado sin «variante»?
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {alternativasParaNombreProvisional(opciones, dia, indice).map((alternativa) => (
                            <button type="button" key={alternativa.id}
                              disabled={Boolean(planAsignado)} onClick={() => {
                                cambiar(opciones, indice, alternativa.id);
                                setMensajeReferencias("Ejercicio cambiado. Comprueba la técnica y vuelve a completar sus datos si corresponde.");
                              }}
                              className="rounded-lg border border-amber-500/50 px-3 py-2 font-semibold text-amber-900 dark:text-amber-200">
                              Elegir {alternativa.nombre}
                            </button>
                          ))}
                        </div>
                        <p className="mt-2 text-slate-600 dark:text-slate-400">
                          Verifica la equivalencia antes del cambio. Los datos del nuevo ejercicio no se inventan.
                        </p>
                      </div>
                    )}
                  {referenciasConsultadas && !ejercicioListo(ejercicio) &&
                    sugerirAlternativas(opciones, dia, indice, referencias).length > 0 && (
                      <div className="space-y-2 rounded-lg border border-cyan-400/30 bg-cyan-400/5 p-3 text-xs">
                        <p className="font-semibold text-cyan-800 dark:text-cyan-200">
                          Otras opciones del mismo grupo con datos:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {sugerirAlternativas(opciones, dia, indice, referencias).map((alternativa) => (
                            <button type="button" key={alternativa.id}
                              disabled={Boolean(planAsignado)} onClick={() => {
                                cambiar(opciones, indice, alternativa.id);
                                setMensajeReferencias("Alternativa elegida. Pulsa «Completar disponibles» para usar sus referencias.");
                              }}
                              className="rounded-lg border border-cyan-400/40 px-3 py-2 text-left font-medium text-cyan-800 hover:bg-cyan-400/10 dark:text-cyan-200">
                              Usar {alternativa.nombre}
                            </button>
                          ))}
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">
                          Son opciones para revisar, no sustituciones equivalentes garantizadas.
                        </p>
                      </div>
                    )}
                  <details open={ejercicioAbierto === `${dia.dia}-${indice}`}
                    className="rounded-lg border border-slate-300/60 p-2 dark:border-white/10">
                    <summary onClick={(evento) => {
                      evento.preventDefault();
                      const llave = `${dia.dia}-${indice}`;
                      setEjercicioAbierto((actual) => actual === llave ? null : llave);
                    }} className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-cyan-400">
                      <span>Editar datos <span aria-hidden="true">⌄</span></span>
                      <span className={ejercicioListo(ejercicio) && !nombreProvisional(ejercicio.nombre) ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}>
                        {nombreProvisional(ejercicio.nombre) ? "Revisar nombre" : ejercicioListo(ejercicio) ? "Datos cargados" : "Faltan datos"}
                      </span>
                    </summary>
                    <div className="mt-3 space-y-2">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{ejercicio.tipo} · {ejercicio.grupo}</p>
                      {nombreProvisional(ejercicio.nombre) && (
                        <p className="text-xs text-amber-700 dark:text-amber-300">
                          Nombre provisional. Comprueba la variante del ejercicio.
                        </p>
                      )}
                      {(referencias[String(ejercicio.id)]?.length ?? 0) > 0 && (
                        <details className="rounded-lg border border-violet-300/40 p-2 text-xs dark:border-violet-300/20">
                      <summary className="cursor-pointer font-semibold text-violet-800 dark:text-violet-200">
                        Ver {referencias[String(ejercicio.id)].length} referencia(s) del catálogo
                      </summary>
                      <div className="mt-2 space-y-3">
                        {referencias[String(ejercicio.id)].map((referencia) => (
                          <div key={referencia.rutina_id} className="space-y-1 rounded-lg bg-slate-100 p-2 dark:bg-slate-800">
                            <p className="font-semibold">{referencia.rutina}</p>
                            <p className="text-slate-600 dark:text-slate-300">
                              Origen: {referencia.objetivo.replaceAll("_", " ")} · {referencia.nivel} · {referencia.frecuencia_semanal} días/semana
                            </p>
                            <p>
                              {referencia.series ?? "—"} series · {referencia.repeticiones ?? "—"} rep. ·
                              {` ${referencia.duracion_min ?? "—"} min de plantilla · ${referencia.descanso_seg ?? "—"} s descanso`}
                            </p>
                            {referencia.avisos.length > 0 && (
                              <p className="text-amber-700 dark:text-amber-300">Atención: {referencia.avisos.join("; ")}.</p>
                            )}
                            <button type="button" onClick={() => tomarReferencia(dia.dia, indice, referencia)}
                              disabled={Boolean(planAsignado) || !tieneCamposParaCompletar(ejercicio, referencia)}
                              className="rounded-md border border-violet-400 px-2 py-1.5 font-semibold disabled:opacity-40">
                              Completar solo campos vacíos
                            </button>
                          </div>
                        ))}
                      </div>
                        </details>
                      )}
                      {ejercicio.tipo === "fuerza" && (
                    <label className="block text-xs">
                      ¿Cómo se registra este ejercicio?
                      <select value={ejercicio.modo} disabled={Boolean(planAsignado)} onChange={(evento) => cambiarModo(dia.dia, indice, evento.target.value as "repeticiones" | "tiempo")}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm dark:border-white/20 dark:bg-slate-800 dark:text-white">
                        <option value="repeticiones">Por series y repeticiones</option>
                        <option value="tiempo">Por series y tiempo total (p. ej., isométricos)</option>
                      </select>
                    </label>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                    {camposDeEjercicio(ejercicio, propuesta.minutos_maximos).map(({ llave, titulo, maximo }) => (
                      <label key={llave} className="min-w-0 text-xs">
                        {titulo}
                        <input type="text" inputMode="numeric" pattern="[0-9]*" maxLength={5} disabled={Boolean(planAsignado)}
                          value={ejercicio[llave] ?? ""} placeholder="Pendiente"
                          onChange={(evento) => {
                            if (/^\d*$/.test(evento.target.value)) campo(dia.dia, indice, llave, evento.target.value);
                          }}
                          aria-invalid={ejercicio[llave] !== null && (ejercicio[llave]! > maximo || ejercicio[llave]! < (llave === "descanso_segundos" ? 0 : 1))}
                          className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900 dark:border-white/20 dark:bg-slate-800 dark:text-white" />
                      </label>
                    ))}
                      </div>
                      <label className="block text-xs">
                    Indicaciones del entrenador (opcional)
                    <textarea maxLength={250} rows={2} value={ejercicio.indicaciones} disabled={Boolean(planAsignado)}
                      onChange={(evento) => campo(dia.dia, indice, "indicaciones", evento.target.value)}
                      className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900 dark:border-white/20 dark:bg-slate-800 dark:text-white"
                      placeholder="Técnica, adaptación, pausa..." />
                      </label>
                    </div>
                  </details>
                </div>
              ))}
              {dia.ejercicios.length === 0 && <p className="text-sm text-amber-700 dark:text-amber-300">Sin ejercicios seleccionados.</p>}
            </div>
            <button type="button" onClick={() => agregar(opciones)}
              disabled={Boolean(planAsignado) || dia.ejercicios.length >= propuesta.max_ejercicios_por_dia || posibles(opciones, dia.ejercicios).length === 0}
              className="mt-3 rounded-lg border border-cyan-500/40 px-3 py-2 text-xs font-semibold text-cyan-800 disabled:opacity-40 dark:text-cyan-300">
              + Agregar ejercicio compatible
            </button>
          </details>
        );
      })}

      <details className="rounded-xl border border-amber-400/30 bg-amber-100/60 p-3 text-sm dark:bg-amber-400/5">
        <summary className="cursor-pointer font-semibold text-amber-900 dark:text-amber-200">
          Revisión del borrador · {pendientes.length} ejercicios sin datos completos
          {nombresProvisionales.length > 0 ? ` · ${nombresProvisionales.length} nombre(s) por corregir` : ""}
        </summary>
        <div className="mt-3 space-y-3 text-xs text-slate-700 dark:text-slate-300">
          {pendientes.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5">
              {pendientes.map((item) => <li key={`${item.dia}-${item.nombre}`}>
                <button type="button" onClick={() => abrirEjercicio(item.dia, item.indice)}
                  className="text-left font-semibold text-cyan-700 underline underline-offset-2 dark:text-cyan-300">
                  {nombreDia(item.dia)}: {item.nombre}
                </button>
              </li>)}
            </ul>
          ) : <p>Los ejercicios tienen datos básicos, pero todavía necesitan validación profesional.</p>}
          {nombresProvisionales.length > 0 && (
            <div className="space-y-1 font-semibold text-amber-800 dark:text-amber-200">
              <p>Revisar nombres provisionales antes de aprobar:</p>
              {nombresProvisionales.map((item) => (
                <button type="button" key={`${item.dia}-${item.indice}`}
                  onClick={() => abrirEjercicio(item.dia, item.indice)}
                  className="block text-left underline underline-offset-2">
                  {nombreDia(item.dia)}: {item.nombre}
                </button>
              ))}
              <p className="font-normal">Si ya figura en rutinas, el administrador debe revisar sus usos.
                Puedes elegir otra opción compatible, pero el cambio requiere validación del entrenador.</p>
            </div>
          )}
          {revisarOrigen.length > 0 && (
            <p>
              Hay referencias con diferencias de objetivo, nivel, lugar o frecuencia para {revisarOrigen.length} ejercicios.
              Si se utilizaron, comprueba su adecuación antes de prescribirlos.
            </p>
          )}
        </div>
      </details>

      {validacion.valido && validacion.faltantes.length > 0 && (
        <p className="rounded-lg border border-amber-400/30 bg-amber-100 p-3 text-xs text-amber-900 dark:bg-amber-400/10 dark:text-amber-200">
          Faltan detalles por verificar. Abre «Revisión del borrador» para ver los ejercicios pendientes.
        </p>
      )}
      {!validacion.valido && <p role="alert" className="text-xs text-red-700 dark:text-red-300">{validacion.error}</p>}
      <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">
        {planAsignado ? "Versión profesional asignada. Su programación y seguimiento quedan pendientes de integración." : "Revisa duración, intensidad y seguridad. Esto es un borrador: no se asigna al cliente."}
      </p>
      {guardadoHabilitado ? (
        <button type="button" onClick={guardar} disabled={Boolean(planAsignado) || consultando || guardando || revisando || !validacion.valido ||
          (estadoRevision !== "borrador" && !cambiosSinGuardar)}
          className="w-full rounded-xl bg-emerald-300 px-4 py-3 text-sm font-bold text-emerald-950 disabled:opacity-40 sm:w-auto">
          {consultando ? "Recuperando borrador..." : guardando ? "Guardando..." : "Guardar borrador"}
        </button>
      ) : (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-white/10 dark:bg-slate-800/70 dark:text-slate-300">
          Guardado deshabilitado en esta prueba. Usa «Copiar borrador» para conservarlo.
        </p>
      )}
      {sesiones.length > 0 && (
        <button type="button" onClick={copiar}
          className="w-full rounded-xl bg-violet-200 px-4 py-3 text-sm font-bold text-violet-950 hover:bg-violet-300 dark:bg-violet-300 sm:ml-2 sm:w-auto">
          Copiar borrador para el entrenador
        </button>
      )}
      {mensaje && <p role="status" className="text-sm text-violet-800 dark:text-violet-200">{mensaje}</p>}
      {guardadoHabilitado && revisionHabilitada && (
        <div className="space-y-3 rounded-xl border border-cyan-500/40 bg-cyan-50/70 p-4 dark:bg-cyan-400/5">
          <div className="flex flex-wrap items-center gap-2">
            <h5 className="text-sm font-bold">V13 · Decisión del entrenador</h5>
            <span className="rounded-full border border-cyan-500/40 px-2 py-1 text-xs font-semibold">
              {estadoRevision === "aprobado" ? planAsignado ? "Aprobado · asignado" : "Aprobado · no asignado"
                : estadoRevision === "ajustes_solicitados" ? "Cambios solicitados"
                  : estadoRevision === "rechazado" ? "Rechazado" : "Pendiente de revisión"}
            </span>
          </div>
          {revisadoEn && <p className="text-xs text-slate-600 dark:text-slate-300">
            Última revisión: {new Date(revisadoEn).toLocaleString("es-PE")}
          </p>}
          <p className="text-xs leading-5 text-slate-700 dark:text-slate-300">
            La decisión se aplica exclusivamente a la versión guardada. La revisión por sí sola no programa sesiones ni asigna una rutina.
            {!planAsignado && estadoRevision !== "borrador" && " Si modificas el plan y lo guardas, la revisión anterior deja de ser válida."}
          </p>
          {cambiosSinGuardar && (
            <p role="alert" className="rounded-lg bg-amber-100 p-2 text-xs text-amber-900 dark:bg-amber-300/10 dark:text-amber-200">
              Tienes cambios sin guardar. Guárdalos antes de registrar una decisión.
            </p>
          )}
          {validacion.valido && validacion.faltantes.length > 0 && (
            <p className="text-xs text-amber-800 dark:text-amber-200">
              La aprobación está bloqueada: faltan {validacion.faltantes.length} detalles, incluidos los nombres provisionales.
              Sí puedes solicitar cambios o rechazar el borrador con una explicación.
            </p>
          )}
          <label className="block text-xs font-semibold">
            Observaciones profesionales {estadoRevision === "borrador" ? "(obligatorias para cambios o rechazo)" : "(registradas)"}
            <textarea rows={3} maxLength={1000} value={observacionesRevision}
              onChange={(e) => setObservacionesRevision(e.target.value)}
              disabled={estadoRevision !== "borrador" || revisando}
              placeholder="Indica qué modificar, intensidad recomendada, seguridad, recuperación..."
              className="mt-1 w-full rounded-lg border border-slate-400/40 bg-white p-2 text-sm text-slate-900 disabled:opacity-60 dark:bg-slate-900 dark:text-slate-100" />
          </label>
          {estadoRevision === "borrador" && (
            <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={confirmacionProfesional}
                onChange={(e) => setConfirmacionProfesional(e.target.checked)} className="mt-0.5" />
              Confirmo que revisé individualmente adecuación al perfil, técnica, intensidad, duración real,
              seguridad, pausas y recuperación; las estimaciones no sustituyen mi criterio profesional.
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => revisar("aprobar")}
              disabled={consultando || guardando || revisando || version === 0 || cambiosSinGuardar ||
                estadoRevision !== "borrador" || !confirmacionProfesional || !validacion.valido ||
                validacion.faltantes.length > 0}
              className="rounded-lg bg-emerald-300 px-3 py-2 text-xs font-bold text-emerald-950 disabled:opacity-40">
              {revisando ? "Registrando..." : "Aprobar plan"}
            </button>
            <button type="button" onClick={() => revisar("solicitar_cambios")}
              disabled={consultando || guardando || revisando || version === 0 || cambiosSinGuardar ||
                estadoRevision !== "borrador" || observacionesRevision.trim().length < 10}
              className="rounded-lg border border-amber-500 px-3 py-2 text-xs font-bold text-amber-900 disabled:opacity-40 dark:text-amber-200">
              Solicitar cambios
            </button>
            <button type="button" onClick={() => revisar("rechazar")}
              disabled={consultando || guardando || revisando || version === 0 || cambiosSinGuardar ||
                estadoRevision !== "borrador" || observacionesRevision.trim().length < 10}
              className="rounded-lg border border-red-500 px-3 py-2 text-xs font-bold text-red-800 disabled:opacity-40 dark:text-red-200">
              Rechazar
            </button>
          </div>
          {estadoRevision === "aprobado" && (
            <div className="space-y-3 rounded-lg border border-emerald-500/40 bg-emerald-400/5 p-3">
              <h6 className="text-sm font-bold">V14 · Asignación del plan personalizado</h6>
              {planAsignado ? (
                <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                  Plan vigente para este cliente. La versión aprobada {planAsignado.versionAprobada} es visible en «Mi rutina» y en «Seguimiento».
                </p>
              ) : (
                <>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    Al asignar, el cliente podrá ver inmediatamente el plan aprobado. No se crearán todavía sesiones con fecha ni asistencias.
                  </p>
                  <label className="flex items-start gap-2 text-xs font-semibold">
                    <input type="checkbox" checked={confirmoAsignacion}
                      onChange={(e) => setConfirmoAsignacion(e.target.checked)} className="mt-0.5" />
                    Confirmo que este es el plan completo aprobado y quiero activarlo para el cliente.
                  </label>
                  <button type="button" onClick={asignar}
                    disabled={!confirmoAsignacion || cambiosSinGuardar || consultando || guardando || revisando || asignando ||
                      !validacion.valido || validacion.faltantes.length > 0}
                    className="rounded-lg bg-emerald-300 px-4 py-2.5 text-sm font-bold text-emerald-950 disabled:opacity-40">
                    {asignando ? "Asignando…" : "Asignar plan aprobado al cliente"}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

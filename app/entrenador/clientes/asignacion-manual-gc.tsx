"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Rutina = {
  id: number;
  nombre: string;
  objetivo: string | null;
  nivel: string | null;
  duracion_min: number | null;
};

type Props = {
  clienteId: string;
};

function hoyLima(): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const obtener = (tipo: string) =>
    partes.find((p) => p.type === tipo)?.value ?? "";

  return `${obtener("year")}-${obtener("month")}-${obtener("day")}`;
}

function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export default function AsignacionManualGC({
  clienteId,
}: Props) {
  const router = useRouter();

  const [rutinas, setRutinas] = useState<Rutina[]>([]);
  const [rutinaId, setRutinaId] = useState("");
  const [fechaInicio, setFechaInicio] = useState("");
  const [notas, setNotas] = useState(
    "Prueba funcional GC. Asignación manual sin IA."
  );
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  useEffect(() => {
    const controlador = new AbortController();
    setFechaInicio(hoyLima());

    async function cargarRutinas() {
      try {
        const respuesta = await fetch(
          "/api/investigacion/asignacion-manual",
          {
            cache: "no-store",
            signal: controlador.signal,
          }
        );

        const datos = await respuesta.json();

        if (!respuesta.ok) {
          throw new Error(
            datos.error ?? "No se pudieron obtener rutinas."
          );
        }

        const disponibles: Rutina[] = datos.rutinas ?? [];
        setRutinas(disponibles);

        const existe19 = disponibles.some(
          (rutina) => rutina.id === 19
        );

        setRutinaId(
          existe19 ? "19" : ""
        );
      } catch (err) {
        if (controlador.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Error consultando rutinas."
        );
      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargarRutinas();

    return () => controlador.abort();
  }, []);

  async function asignarRutina() {
    if (guardando || exito || !rutinaId || !fechaInicio) {
      return;
    }

    setGuardando(true);
    setError("");

    try {
      const respuesta = await fetch(
        "/api/investigacion/asignacion-manual",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          cache: "no-store",
          body: JSON.stringify({
            clienteId,
            rutinaId: Number(rutinaId),
            fechaInicio,
            fechaFin: sumarDias(fechaInicio, 27),
            notas: notas.trim(),
          }),
        }
      );

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          datos.error ?? "No se pudo asignar la rutina."
        );
      }

      setExito(
        datos.mensaje ?? "Rutina asignada correctamente."
      );

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Error al registrar la asignación."
      );
    } finally {
      setGuardando(false);
    }
  }

  const fechaMinima = fechaInicio || hoyLima();

  return (
    <section className="mt-6 rounded-2xl border border-cyan-400/30 bg-[#10243b] p-5 text-left text-white">
      <h3 className="text-lg font-bold text-cyan-300">
        Asignación manual de rutina — GC
      </h3>

      <p className="mt-2 text-sm text-slate-300">
        Selecciona una rutina publicada para el grupo
        control funcional. No se utiliza inteligencia artificial.
      </p>

      <div className="mt-5 space-y-4">
        <div>
          <label
            htmlFor="rutina-gc"
            className="mb-2 block text-sm font-semibold"
          >
            Rutina publicada
          </label>

          <select
            id="rutina-gc"
            value={rutinaId}
            disabled={cargando || guardando || Boolean(exito)}
            onChange={(e) => setRutinaId(e.target.value)}
            className="w-full rounded-xl border border-white/20 bg-[#081629] p-3 text-white"
          >
            <option value="">Selecciona una rutina</option>

            {rutinas.map((rutina) => (
              <option key={rutina.id} value={String(rutina.id)}>
                #{rutina.id} — {rutina.nombre}
              </option>
            ))}
          </select>

          {!cargando && rutinas.length === 0 && !error && (
            <p className="mt-2 text-sm text-amber-200">
              No hay rutinas publicadas disponibles.
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="inicio-gc"
            className="mb-2 block text-sm font-semibold"
          >
            Fecha de inicio
          </label>

          <input
            id="inicio-gc"
            type="date"
            value={fechaInicio}
            min={hoyLima()}
            disabled={guardando || Boolean(exito)}
            onChange={(e) => setFechaInicio(e.target.value)}
            className="w-full rounded-xl border border-white/20 bg-[#081629] p-3 text-white"
          />

          <p className="mt-2 text-xs text-slate-400">
            La prueba tendrá un período máximo de 28 días.
            Fin previsto: {fechaInicio ? sumarDias(fechaInicio, 27) : "Sin fecha"}.
          </p>
        </div>

        <div>
          <label
            htmlFor="notas-gc"
            className="mb-2 block text-sm font-semibold"
          >
            Observaciones del entrenador
          </label>

          <textarea
            id="notas-gc"
            value={notas}
            rows={3}
            maxLength={1000}
            disabled={guardando || Boolean(exito)}
            onChange={(e) => setNotas(e.target.value)}
            className="w-full rounded-xl border border-white/20 bg-[#081629] p-3 text-white"
          />
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg bg-red-500/15 p-3 text-sm text-red-200"
          >
            {error}
          </p>
        )}

        {exito && (
          <p
            role="status"
            className="rounded-lg bg-emerald-500/15 p-3 text-sm text-emerald-200"
          >
            {exito}
          </p>
        )}

        <button
          type="button"
          onClick={() => void asignarRutina()}
          disabled={
            cargando ||
            guardando ||
            Boolean(exito) ||
            !fechaInicio ||
            fechaInicio < fechaMinima.slice(0, 10) &&
              fechaInicio < hoyLima() ||
            !rutinas.some(
              (rutina) => String(rutina.id) === rutinaId
            )
          }
          className="w-full rounded-xl bg-cyan-400 px-5 py-3 font-bold text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {guardando
            ? "Asignando rutina..."
            : "Asignar rutina manualmente"}
        </button>
      </div>
    </section>
  );
}
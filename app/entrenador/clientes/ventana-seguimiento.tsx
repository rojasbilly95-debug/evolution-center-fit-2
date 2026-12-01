"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import type { PerfilVerificable } from "@/lib/perfil/verificacion";
import { normalizarDisponibilidad, nombreDia } from "@/lib/entrenamiento/disponibilidad";
import { normalizarConsideraciones, resumenConsideraciones } from "@/lib/perfil/consideraciones";
import FotoCliente from "./foto-cliente";

type Props = {
  nombre: string;
  perfil: PerfilVerificable | null;
  fotoUrl: string | null;
  seguimiento: ReactNode;
  verificacion: ReactNode;
  recomendaciones: ReactNode;
};

function mostrar(valor: string | number | null | undefined) {
  if (valor === null || valor === undefined || valor === "") {
    return "No registrado";
  }

  return String(valor).replaceAll("_", " ");
}

function equipos(
  valor: string[] | null | undefined
): string {
  if (!Array.isArray(valor)) {
    return "Pendiente de clasificar";
  }

  if (valor.length === 0) {
    return "Sin equipos declarados";
  }

  return valor.join(", ").replaceAll("_", " ");
}

function Dato({
  titulo,
  valor,
}: {
  titulo: string;
  valor: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
      <p className="text-xs text-slate-400">
        {titulo}
      </p>

      <p className="mt-1 text-sm font-semibold text-white">
        {valor}
      </p>
    </div>
  );
}

export default function VentanaSeguimiento({
  nombre,
  perfil,
  fotoUrl,
  seguimiento,
  verificacion,
  recomendaciones,
}: Props) {
  const router = useRouter();
  const dialogo = useRef<HTMLDialogElement>(null);
  const [mostrarFicha, setMostrarFicha] = useState(false);

  useEffect(() => {
    const dialog = dialogo.current;

    if (dialog && !dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog?.open) {
        dialog.close();
      }
    };
  }, []);

  const imc =
    perfil?.peso_kg != null &&
    perfil.estatura_cm != null &&
    perfil.estatura_cm > 0
      ? (
          perfil.peso_kg /
          Math.pow(perfil.estatura_cm / 100, 2)
        ).toFixed(1)
      : null;

  const disponibilidad = perfil
    ? normalizarDisponibilidad(
        perfil.disponibilidad_semanal,
        perfil.lugar,
        perfil.frecuencia_semanal
      )
    : null;

  return (
    <dialog
      ref={dialogo}
      aria-label={`Seguimiento de ${nombre}`}
      onCancel={(evento) => {
        evento.preventDefault();
        router.back();
      }}
      className="fixed inset-0 m-auto h-[96dvh] w-[98vw] max-w-[1650px] overflow-hidden rounded-2xl border border-cyan-400/20 bg-[#091322] p-0 text-white shadow-2xl backdrop:bg-black/80"
    >
      <div className="flex h-full min-h-0 flex-col">
        {/* CABECERA */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#112138] px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
<FotoCliente
  nombre={nombre}
  fotoUrl={fotoUrl}
  compacto
/>

            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold">
                {nombre}
              </h2>

              <p className="text-xs text-slate-400">
                Seguimiento del cliente
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-expanded={mostrarFicha}
              aria-controls="ficha-cliente-lateral"
              onClick={() =>
                setMostrarFicha((actual) => !actual)
              }
              className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-sm font-semibold text-cyan-200 hover:bg-cyan-400/20"
            >
              {mostrarFicha ? "− Cerrar datos" : "+ Datos del cliente"}
            </button>

            <button
              type="button"
              aria-label="Cerrar seguimiento"
              onClick={() => router.back()}
              className="rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold text-white hover:bg-white/10"
            >
              ✕
            </button>
          </div>
        </header>

        <div className="relative flex min-h-0 flex-1">
          {/* SEGUIMIENTO ORIGINAL */}
          <div className="min-w-0 flex-1 overflow-y-auto">
            {recomendaciones && (
              <section aria-label="Estado del plan y recomendaciones" className="mx-3 mt-4 rounded-2xl border border-violet-400/20 bg-[#112138] p-3 sm:mx-5 sm:p-5">
                <h3 className="mb-4 text-lg font-bold text-white">Estado del plan y recomendaciones</h3>
                {recomendaciones}
              </section>
            )}
            <div className="[&>main>header]:hidden [&>main]:min-h-0 [&>main>div.relative>section:first-child]:hidden">
              {seguimiento}
            </div>
          </div>

          {/* FICHA LATERAL */}
          {mostrarFicha && (
            <aside
              id="ficha-cliente-lateral"
              aria-label="Ficha del cliente"
              className="absolute inset-0 z-10 w-full min-w-0 overflow-x-hidden overflow-y-auto border-l border-white/10 bg-[#112138] p-4 md:relative md:inset-auto md:w-[390px] md:shrink-0 md:p-5"
            >
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-cyan-300">
                    Información del cliente
                  </p>

                  <h3 className="mt-1 text-lg font-bold">
                    Ficha de entrenamiento
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setMostrarFicha(false)}
                  className="rounded-lg border border-white/15 px-3 py-2 text-sm hover:bg-white/10"
                >
                  Cerrar
                </button>
              </div>

              {!perfil ? (
                <p className="rounded-xl border border-amber-400/20 bg-amber-400/10 p-4 text-sm text-amber-200">
                  Este cliente todavía no tiene un perfil registrado.
                </p>
              ) : (
                <div className="space-y-5">
                  <section>
                    <h4 className="mb-3 font-bold text-cyan-200">
                      Datos físicos
                    </h4>

                    <div className="grid grid-cols-2 gap-2">
                      <Dato
                        titulo="Edad"
                        valor={
                          perfil.edad != null
                            ? `${perfil.edad} años`
                            : "No registrada"
                        }
                      />

                      <Dato
                        titulo="Peso"
                        valor={
                          perfil.peso_kg != null
                            ? `${perfil.peso_kg} kg`
                            : "No registrado"
                        }
                      />

                      <Dato
                        titulo="Estatura"
                        valor={
                          perfil.estatura_cm != null
                            ? `${(
                                perfil.estatura_cm / 100
                              ).toFixed(2)} m`
                            : "No registrada"
                        }
                      />

                      <Dato
                        titulo="IMC orientativo"
                        valor={imc ?? "No disponible"}
                      />
                    </div>
                  </section>

                  <section>
                    <h4 className="mb-3 font-bold text-cyan-200">
                      Objetivo y disponibilidad
                    </h4>

                    <div className="grid gap-2">
                      <Dato
                        titulo="Objetivo"
                        valor={mostrar(perfil.objetivo)}
                      />

                      {perfil.objetivo_secundario && (
                        <Dato
                          titulo="Objetivo secundario"
                          valor={mostrar(perfil.objetivo_secundario)}
                        />
                      )}

                      <Dato
                        titulo="Experiencia"
                        valor={mostrar(perfil.experiencia)}
                      />

                      <Dato
                        titulo="Días de entrenamiento elegidos"
                        valor={
                          perfil.frecuencia_semanal != null
                            ? `${perfil.frecuencia_semanal} días/semana`
                            : "No registrado"
                        }
                      />

                      <Dato
                        titulo="Máximo por sesión"
                        valor={
                          perfil.minutos_por_sesion != null
                            ? `${perfil.minutos_por_sesion} minutos`
                            : "No registrado"
                        }
                      />

                      <Dato
                        titulo="Lugar declarado"
                        valor={mostrar(perfil.lugar)}
                      />
                    </div>
                  </section>

                  <section>
                    <h4 className="mb-3 font-bold text-cyan-200">
                      Días y modalidad de acompañamiento
                    </h4>
                    {disponibilidad ? (
                      <ul className="space-y-2">
                        {disponibilidad.map((item) => (
                          <li key={item.dia} className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm">
                            <span className="font-semibold">{nombreDia(item.dia)}</span>
                            <span className="ml-2 text-slate-300">
                              {item.lugar === "casa" ? "Casa" : "Gimnasio"} · {item.modalidad === "virtual" ? "Virtual" : "Presencial"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm text-slate-300">
                        El cliente todavía no ha especificado los días y modalidades por sesión.
                      </p>
                    )}
                    <p className="mt-2 text-xs text-slate-400">
                      Confirma estas preferencias con el cliente antes de aprobar su perfil o programar.
                    </p>
                  </section>

                  <section>
                    <h4 className="mb-3 font-bold text-cyan-200">
                      Equipamiento
                    </h4>

                    {perfil.lugar !== "gimnasio" && (
                      <Dato
                        titulo="Disponible en casa"
                        valor={equipos(
                          perfil.equipamiento_casa
                        )}
                      />
                    )}

                    {perfil.lugar !== "casa" && (
                      <Dato
                        titulo="Disponible en gimnasio"
                        valor={equipos(
                          perfil.equipamiento_gimnasio
                        )}
                      />
                    )}
                  </section>

                  <section>
                    <h4 className="mb-3 font-bold text-cyan-200">
                      Consideraciones
                    </h4>

                    <p className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm text-slate-300">
                      {perfil.restricciones?.trim() ||
                        "Sin observaciones libres declaradas."}
                    </p>

                    {resumenConsideraciones(
                      normalizarConsideraciones(perfil.consideraciones_entrenamiento)
                    ).map((resumen) => (
                      <p key={resumen} className="mt-2 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-sm text-amber-100">
                        {resumen}
                      </p>
                    ))}

                    <p className="mt-2 text-xs text-slate-400">
                      Las consideraciones declaradas requieren revisión profesional;
                      no son un diagnóstico ni un filtro automático de ejercicios.
                    </p>
                  </section>

                  <section>
                    {verificacion}
                  </section>

                </div>
              )}
            </aside>
          )}
        </div>
      </div>
    </dialog>
  );
}

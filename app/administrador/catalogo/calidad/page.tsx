import "server-only";

import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient as crearAdmin } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import {
  auditarCatalogo,
  type EjercicioAuditable,
  type ReferenciaAuditable,
  type RutinaAuditable,
} from "@/lib/entrenamiento/calidad-catalogo";

type Filtro = "todos" | "nombres" | "sin_plantilla";

type Props = { searchParams: Promise<{ filtro?: string }> };

const BLOQUE = 500;
const LIMITE = 5000;

async function accesoAdministrador() {
  const sesion = await createClient();
  const { data, error } = await sesion.auth.getUser();
  if (error || !data.user) redirect("/login");
  const rol = await sesion.from("usuario_roles").select("rol")
    .eq("usuario_id", data.user.id).maybeSingle();
  if (rol.error || rol.data?.rol !== "administrador") redirect("/administrador");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.SUPABASE_SECRET_KEY;
  return url && clave ? crearAdmin(url, clave, {
    auth: { persistSession: false, autoRefreshToken: false },
  }) : null;
}

/** Una lectura incompleta no sirve para afirmar que faltan referencias. */
async function obtenerCatalogo<T>(
  db: NonNullable<Awaited<ReturnType<typeof accesoAdministrador>>>,
  tabla: "ejercicios" | "rutinas" | "rutina_ejercicios",
  columnas: string,
  ordenar: string,
): Promise<{ datos: T[]; completo: boolean; error: boolean }> {
  const datos: T[] = [];
  for (let inicio = 0; inicio < LIMITE; inicio += BLOQUE) {
    let solicitud = db.from(tabla).select(columnas, { count: "exact" })
      .order(ordenar, { ascending: true });
    if (tabla === "rutina_ejercicios") {
      solicitud = solicitud.order("ejercicio_id", { ascending: true });
    }
    const consulta = await solicitud.range(inicio, inicio + BLOQUE - 1);
    if (consulta.error || consulta.count === null || !consulta.data) {
      return { datos: [], completo: false, error: true };
    }
    datos.push(...consulta.data as T[]);
    if (datos.length >= consulta.count) return { datos, completo: true, error: false };
    if (consulta.data.length < BLOQUE) break;
  }
  return { datos, completo: false, error: false };
}

export default async function CalidadCatalogo({ searchParams }: Props) {
  await connection();
  const parametros = await searchParams;
  const filtro: Filtro = parametros.filtro === "nombres" || parametros.filtro === "sin_plantilla"
    ? parametros.filtro : "todos";
  const db = await accesoAdministrador();

  if (!db) return (
    <main className="mx-auto max-w-3xl p-6">
      <Link href="/administrador/catalogo">← Volver al catálogo</Link>
      <p className="mt-6">Falta configurar la clave privada del servidor.</p>
    </main>
  );

  const [ejercicios, rutinas, referencias] = await Promise.all([
    obtenerCatalogo<EjercicioAuditable>(db, "ejercicios", "id,nombre,descripcion,tipo,activo", "id"),
    obtenerCatalogo<RutinaAuditable>(db, "rutinas", "id,estado", "id"),
    obtenerCatalogo<ReferenciaAuditable>(db, "rutina_ejercicios",
      "rutina_id,ejercicio_id,series,repeticiones,duracion_min", "rutina_id"),
  ]);
  const error = ejercicios.error || rutinas.error || referencias.error;
  const completo = ejercicios.completo && rutinas.completo && referencias.completo;
  const pendientes = !error && completo
    ? auditarCatalogo(ejercicios.datos, rutinas.datos, referencias.datos) : [];
  const nombres = pendientes.filter((p) => p.nombrePendiente || p.descripcionPendiente).length;
  const sinPlantilla = pendientes.filter((p) => p.sinPlantillaUtil).length;
  const visibles = pendientes.filter((p) => filtro === "todos" ||
    (filtro === "nombres" ? (p.nombrePendiente || p.descripcionPendiente) : p.sinPlantillaUtil));

  return (
    <main className="min-h-screen bg-[var(--ecf-bg,#f4f8fc)] p-5 text-[var(--ecf-text,#102238)] dark:bg-[#08101e] dark:text-white sm:p-8">
      <div className="mx-auto max-w-4xl space-y-5">
        <Link href="/administrador/catalogo" className="text-sm font-semibold text-cyan-700 dark:text-cyan-300">
          ← Volver al catálogo
        </Link>
        <header>
          <p className="text-sm font-semibold text-cyan-700 dark:text-cyan-300">Solo administradores · Solo lectura</p>
          <h1 className="mt-2 text-2xl font-black sm:text-3xl">Pendientes del catálogo</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Detecta nombres y descripciones de demostración, y ejercicios activos sin plantillas útiles.
          </p>
        </header>

        {(error || !completo) ? (
          <p role="alert" className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm">
            {error
              ? "No se pudo consultar el catálogo completo. Revisa la conexión y los permisos."
              : `La revisión supera el límite de ${LIMITE} filas por tabla. No se muestran resultados parciales como si fueran definitivos.`}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-4">
                <p className="text-sm">Fichas provisionales</p>
                <p className="mt-1 text-3xl font-black">{nombres}</p>
              </div>
              <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-4">
                <p className="text-sm">Sin plantilla útil</p>
                <p className="mt-1 text-3xl font-black">{sinPlantilla}</p>
              </div>
            </div>
            <nav aria-label="Filtrar pendientes" className="flex flex-wrap gap-2 text-sm">
              {([
                ["todos", "Todos"], ["nombres", "Revisar fichas"],
                ["sin_plantilla", "Sin datos de plantilla"],
              ] as const).map(([valor, etiqueta]) => (
                <Link key={valor} href={`/administrador/catalogo/calidad?filtro=${valor}`}
                  aria-current={filtro === valor ? "page" : undefined}
                  className={`rounded-lg border px-3 py-2 font-semibold ${filtro === valor
                    ? "border-cyan-500 bg-cyan-400/20" : "border-slate-300 dark:border-white/20"}`}>
                  {etiqueta}
                </Link>
              ))}
            </nav>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Una plantilla no garantiza que el ejercicio sea adecuado para un cliente.
              Las correcciones de ejercicios vinculados requieren una revisión administrativa de sus usos.
            </p>
            <section aria-label="Ejercicios pendientes" className="space-y-3">
              {visibles.length === 0 && (
                <p className="rounded-xl border border-slate-300 p-5 text-sm dark:border-white/20">Sin pendientes de esta categoría.</p>
              )}
              {visibles.slice(0, 100).map((item) => (
                <article key={item.ejercicio.id} className="rounded-xl border border-slate-300 bg-white p-4 dark:border-white/15 dark:bg-[#132239]">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-bold">{item.ejercicio.nombre}</h2>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Ejercicio #{item.ejercicio.id} · {item.ejercicio.tipo}</p>
                    </div>
                    <Link href={`/administrador/catalogo/ejercicios?q=${encodeURIComponent(item.ejercicio.nombre)}`}
                      className="rounded-lg border border-cyan-500 px-3 py-2 text-sm font-semibold text-cyan-700 dark:text-cyan-300">
                      Ver ejercicio
                    </Link>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                    {item.nombrePendiente && <span>Nombre provisional</span>}
                    {item.descripcionPendiente && <span>· Descripción demostrativa</span>}
                    {item.sinPlantillaUtil && <span>· Sin datos de plantilla publicada</span>}
                  </div>
                  {item.vinculadoARutina && <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                    Ya figura en una rutina: la edición directa está protegida.
                  </p>}
                </article>
              ))}
              {visibles.length > 100 && <p className="text-sm">Se muestran los primeros 100 de {visibles.length} pendientes.</p>}
            </section>
          </>
        )}
      </div>
    </main>
  );
}

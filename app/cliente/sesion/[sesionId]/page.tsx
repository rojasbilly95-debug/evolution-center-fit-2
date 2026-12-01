import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";
import { clientePrivadoSupabase } from "@/lib/perfil/verificacion";
import type { SesionBorrador } from "@/lib/entrenamiento/borrador-plan";
import type { RegistroEjercicioGE } from "@/lib/entrenamiento/registro-ejecucion";
import FormularioEjecucionGE from "./formulario-ejecucion-ge";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const nombresDias = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

function fechaBonita(fecha: string) {
  return fecha.split("-").reverse().join("/");
}

function horaBonita(hora: string) {
  const [horas, minutos] = hora.slice(0, 5).split(":").map(Number);
  return (horas % 12 || 12) + ":" + String(minutos).padStart(2, "0") +
    (horas >= 12 ? " p. m." : " a. m.");
}

async function ContenidoSesionPersonalizadaGE({
  params,
}: {
  params: Promise<{ sesionId: string }>;
}) {
  await connection();
  const { sesionId } = await params;
  if (!uuid.test(sesionId)) notFound();

  const supabase = await createClient();
  const { data: auth, error: errorAuth } = await supabase.auth.getUser();
  if (errorAuth || !auth.user) redirect("/login");
  const { data: rol } = await supabase.from("usuario_roles").select("rol")
    .eq("usuario_id", auth.user.id).maybeSingle();
  if (rol?.rol !== "cliente") redirect("/cliente");

  const admin = clientePrivadoSupabase();
  const { data: sesion } = await admin.from("ecf_sesiones_personalizadas_v15")
    .select("id,plan_asignado_id,fecha_programada,hora_programada,dia_semana,estado")
    .eq("id", sesionId).maybeSingle();
  if (!sesion) notFound();

  const { data: plan } = await admin.from("ecf_planes_personalizados_asignados")
    .select("id,cliente_id,entrenador_id,estado,version_aprobada,sesiones,objetivo,minutos_por_sesion")
    .eq("id", sesion.plan_asignado_id).eq("cliente_id", auth.user.id)
    .eq("estado", "vigente").maybeSingle();
  if (!plan || !Array.isArray(plan.sesiones)) notFound();

  // Aislamiento explícito: GE ficticio sí; GE y GC oficiales, nunca.
  const [{ data: prueba }, { data: inscrito }, { data: relacion }] = await Promise.all([
    admin.from("participantes_prueba_funcional").select("cliente_id")
      .eq("cliente_id", auth.user.id).eq("grupo_prueba", "GE").maybeSingle(),
    admin.from("participantes_estudio").select("cliente_id")
      .eq("cliente_id", auth.user.id).maybeSingle(),
    admin.from("asignaciones_entrenadores").select("cliente_id")
      .eq("cliente_id", auth.user.id).eq("entrenador_id", plan.entrenador_id)
      .eq("activa", true).maybeSingle(),
  ]);
  if (!prueba || inscrito || !relacion) notFound();

  const dia = (plan.sesiones as SesionBorrador[])
    .find((item) => item.dia === sesion.dia_semana);
  if (!dia) notFound();

  const { data: ejecucion, error: errorEjecucion } = await admin
    .from("ecf_ejecuciones_personalizadas_v153")
    .select("estado_registro,registros,iniciado_en,enviado_en,duracion_declarada_min,molestias_reportadas,observaciones_cliente")
    .eq("sesion_id", sesionId).maybeSingle();

  if (errorEjecucion) {
    return (
      <main className="min-h-screen bg-[#091221] px-5 py-16 text-white">
        <div className="mx-auto max-w-2xl rounded-3xl border border-amber-400/30 bg-[#112039] p-8">
          <h1 className="text-2xl font-black">Registro de sesión no disponible</h1>
          <p className="mt-3 text-slate-300">El calendario sigue accesible. Comprueba que la migración V15.3 esté aplicada antes de registrar entrenamientos.</p>
          <Link href="/cliente#mi-calendario" className="mt-5 inline-block rounded-xl bg-cyan-400 px-5 py-3 font-bold text-slate-950">Volver al calendario</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[var(--ecf-bg,#f4f8fc)] px-4 py-8 text-[var(--ecf-text,#102238)] dark:bg-[#080e1b] dark:text-white sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <nav className="flex flex-wrap gap-2 text-sm font-semibold" aria-label="Navegación del entrenamiento">
          <Link href="/cliente" className="rounded-xl border border-slate-300 px-4 py-3 hover:border-cyan-400 dark:border-white/15">Inicio</Link>
          <Link href="/cliente#mi-calendario" className="rounded-xl border border-slate-300 px-4 py-3 hover:border-cyan-400 dark:border-white/15">Mi calendario</Link>
          <Link href="/cliente/mi-rutina" className="rounded-xl border border-slate-300 px-4 py-3 hover:border-cyan-400 dark:border-white/15">Rutina aprobada</Link>
        </nav>

        <header className="rounded-3xl border border-cyan-400/25 bg-gradient-to-br from-[#103047] to-[#171a35] p-6 text-white sm:p-8">
          <p className="text-xs font-black uppercase tracking-wider text-cyan-300">GE · V15.3 · Registro de ejecución</p>
          <h1 className="mt-3 text-2xl font-black sm:text-3xl">Mi entrenamiento del {nombresDias[sesion.dia_semana]}</h1>
          <p className="mt-2 text-sm text-slate-200">
            {fechaBonita(sesion.fecha_programada)} · {horaBonita(sesion.hora_programada)} (hora de Lima)
            · {dia.lugar === "casa" ? "Casa" : "Gimnasio"} · {dia.modalidad === "virtual" ? "Virtual" : "Presencial"}
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-lg border border-white/15 px-3 py-2">Versión aprobada {plan.version_aprobada}</span>
            <span className="rounded-lg border border-white/15 px-3 py-2">{dia.ejercicios.length} ejercicios</span>
            <span className="rounded-lg border border-white/15 px-3 py-2">Máximo previsto: {plan.minutos_por_sesion} min</span>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-200">
            Registra lo que realmente hagas, aunque sea diferente de lo previsto.
            Este registro no acredita por sí solo asistencia ni ejecución verificada.
          </p>
        </header>

        <FormularioEjecucionGE
          sesionId={sesion.id}
          fecha={sesion.fecha_programada}
          estadoSesion={sesion.estado}
          ejercicios={dia.ejercicios}
          ejecucion={ejecucion ? {
            estado: ejecucion.estado_registro as "en_curso" | "enviada",
            registros: (Array.isArray(ejecucion.registros) ? ejecucion.registros : []) as RegistroEjercicioGE[],
            duracionMin: ejecucion.duracion_declarada_min,
            molestias: ejecucion.molestias_reportadas,
            observaciones: ejecucion.observaciones_cliente,
            iniciadoEn: ejecucion.iniciado_en,
            enviadoEn: ejecucion.enviado_en,
          } : null}
        />
      </div>
    </main>
  );
}

export default function SesionPersonalizadaGE({
  params,
}: {
  params: Promise<{ sesionId: string }>;
}) {
  return (
    <Suspense fallback={
      <main className="min-h-screen bg-[#091221] px-5 py-16 text-white">
        <div className="mx-auto max-w-2xl rounded-3xl border border-white/10 bg-[#102139] p-8">
          <p className="text-xs font-black uppercase text-cyan-300">Evolution Center Fit 2.0</p>
          <h1 className="mt-3 text-2xl font-black">Cargando tu entrenamiento…</h1>
          <p className="mt-2 text-sm text-slate-300">Comprobando la sesión y tu plan aprobado.</p>
        </div>
      </main>
    }>
      <ContenidoSesionPersonalizadaGE params={params} />
    </Suspense>
  );
}

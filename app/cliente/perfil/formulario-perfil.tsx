"use client";

import {
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  DIAS_SEMANA,
  normalizarDisponibilidad,
  type DisponibilidadDia,
  type LugarSesion,
  type ModalidadSesion,
} from "@/lib/entrenamiento/disponibilidad";
import {
  MOVIMIENTOS_A_EVITAR,
  ZONAS_CONSIDERACIONES,
  normalizarConsideraciones,
  type ConsideracionesEntrenamiento,
  type EstadoConsideraciones,
  type MovimientoEvitar,
  type ZonaConsideracion,
} from "@/lib/perfil/consideraciones";

// ======================================================
// EVOLUTION CENTER FIT 2.0
// PERFIL DEL CLIENTE
// EQUIPAMIENTO POR UBICACIÓN
// ======================================================

type Perfil = {
  edad: number;
  peso_kg: number | null;
  estatura_cm: number | null;
  objetivo: string;
  objetivo_secundario?: string | null;
  experiencia: string;
  frecuencia_semanal: number;
  minutos_por_sesion: number;
  lugar: string;
  equipamiento: string[];
  equipamiento_casa?: string[] | null;
  equipamiento_gimnasio?: string[] | null;
  restricciones: string | null;
  consideraciones_entrenamiento?: ConsideracionesEntrenamiento | null;
  disponibilidad_semanal?: DisponibilidadDia[] | null;
};

type DatosFormulario = {
  edad: string;
  objetivo: string;
  objetivo_secundario: string;
  experiencia: string;
  frecuencia_semanal: string;
  minutos_por_sesion: string;
  lugar: string;
  equipamiento: string[];
  equipamiento_casa: string[];
  equipamiento_gimnasio: string[];
  restricciones: string;
};

type CampoEquipamiento =
  | "equipamiento_casa"
  | "equipamiento_gimnasio";

type CampoTexto = Exclude<
  keyof DatosFormulario,
  "equipamiento" | CampoEquipamiento
>;

type PropsCasillas = {
  id: string;
  etiqueta: string;
  digitos: string;
  cantidadEnteros: number;
  cantidadDecimales: number;
  ejemplo: string;
  onChange: (valor: string) => void;
};

type PropsNumero = {
  id: string;
  etiqueta: string;
  valor: string;
  minimo: number;
  maximo: number;
  maxDigitos: number;
  onChange: (valor: string) => void;
};

// ======================================================
// ESTILOS
// ======================================================

const estiloCampo =
  "w-full rounded-xl border border-[var(--ecf-border,#dce5ee)] bg-[var(--ecf-surface-soft,#f8fafc)] px-4 py-3 text-[var(--ecf-text,#102238)] placeholder:text-slate-400 outline-none transition-colors focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/15 dark:border-white/15 dark:bg-[#0b1729] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-cyan-400";

const estiloEtiqueta =
  "mb-2 block text-sm font-semibold text-[var(--ecf-text,#102238)] dark:text-slate-200";

const estiloSeccion =
  "rounded-3xl border border-[var(--ecf-border,#dce5ee)] bg-[var(--ecf-surface,#ffffff)] p-6 shadow-sm dark:border-white/10 dark:bg-[#111d31] dark:shadow-none sm:p-8";

const estiloCasilla =
  "flex h-12 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-lg font-bold tabular-nums text-slate-900 dark:border-white/20 dark:bg-[#101d31] dark:text-white sm:w-9";

const estiloFlecha =
  "flex flex-1 items-center justify-center text-[11px] font-bold text-slate-600 transition hover:bg-cyan-50 hover:text-cyan-800 focus:outline-none disabled:cursor-not-allowed disabled:opacity-30 dark:text-slate-200 dark:hover:bg-cyan-400/10";

// ======================================================
// EQUIPAMIENTO DISPONIBLE
// ======================================================

const equipamientos = [
  {
    valor: "mancuernas",
    nombre: "Mancuernas",
  },
  {
    valor: "maquinas",
    nombre: "Máquinas",
  },
  {
    valor: "bandas",
    nombre: "Bandas elásticas",
  },
  {
    valor: "barra",
    nombre: "Barra",
  },
];

const objetivos = [
  { valor: "perder_grasa", nombre: "Pérdida de grasa" },
  { valor: "ganar_masa_muscular", nombre: "Ganancia muscular" },
  { valor: "mejorar_resistencia", nombre: "Mejorar resistencia" },
  { valor: "mejorar_condicion_fisica", nombre: "Mejorar condición física" },
];

const explicacionesObjetivo: Record<string, string> = {
  perder_grasa: "Para perder grasa pueden combinarse fuerza y actividad aeróbica. Mantén los equipos a los que realmente tienes acceso; el objetivo no los limita.",
  ganar_masa_muscular: "La disponibilidad y el equipamiento permiten al entrenador seleccionar una progresión de fuerza adecuada.",
  mejorar_resistencia: "El motor considera la duración, la experiencia y los días disponibles para buscar opciones de resistencia.",
  mejorar_condicion_fisica: "El entrenador puede combinar diferentes capacidades físicas según tu disponibilidad y nivel.",
};

// Sugerencias informativas: NUNCA marcan equipos sin consentimiento.
const equiposOrientativos: Record<string, string[]> = {
  perder_grasa: ["mancuernas", "maquinas", "bandas"],
  ganar_masa_muscular: ["mancuernas", "maquinas", "barra"],
  mejorar_resistencia: ["bandas", "mancuernas"],
  mejorar_condicion_fisica: ["mancuernas", "bandas", "maquinas"],
};

const ejemplosPorZona: Record<ZonaConsideracion, string> = {
  rodillas: "Rodillas: ¿en qué movimientos notas la molestia (por ejemplo, al agacharte)?",
  espalda: "Espalda: ¿hay posturas o movimientos que te incomoden?",
  hombros: "Hombros: ¿hay movimientos del brazo que necesites revisar?",
  munecas: "Muñecas: ¿al apoyarte o sujetar equipos notas alguna limitación?",
  tobillos: "Tobillos: ¿hay movimientos o superficies que te resulten incómodos?",
  otra: "Otra zona: descríbela brevemente en el campo de explicación.",
};

const ubicacionesEquipamiento = [
  {
    valor: "casa",
    etiqueta: "En casa",
    campo: "equipamiento_casa",
  },
  {
    valor: "gimnasio",
    etiqueta: "En el gimnasio",
    campo: "equipamiento_gimnasio",
  },
] as const;

// ======================================================
// UTILIDADES NUMÉRICAS
// ======================================================

function soloDigitos(
  valor: string,
  maximo: number
): string {
  return valor
    .replace(/[^0-9]/g, "")
    .slice(0, maximo);
}

function bloquearCaracteresNoNumericos(
  evento: KeyboardEvent<HTMLInputElement>
) {
  if (
    evento.ctrlKey ||
    evento.metaKey ||
    evento.altKey
  ) {
    return;
  }

  if (
    evento.key.length === 1 &&
    !/^[0-9]$/.test(evento.key)
  ) {
    evento.preventDefault();
  }
}

function validarPegadoNumerico(
  evento: ClipboardEvent<HTMLInputElement>
) {
  const texto =
    evento.clipboardData.getData("text");

  if (!/^[0-9]+$/.test(texto)) {
    evento.preventDefault();
  }
}

function numeroADigitos(
  valor: number | null | undefined,
  decimales: number
): string {
  if (
    valor == null ||
    !Number.isFinite(valor)
  ) {
    return "";
  }

  return valor
    .toFixed(decimales)
    .replace(".", "")
    .replace(/^0+(?=\d)/, "");
}

function digitosANumero(
  digitos: string,
  decimales: number
): number | null {
  if (digitos === "") {
    return null;
  }

  return (
    Number(digitos) /
    Math.pow(10, decimales)
  );
}

// ======================================================
// CASILLAS DE PESO Y ESTATURA
// ======================================================

function CasillasMedida({
  id,
  etiqueta,
  digitos,
  cantidadEnteros,
  cantidadDecimales,
  ejemplo,
  onChange,
}: PropsCasillas) {
  const maximoDigitos =
    cantidadEnteros + cantidadDecimales;

  const completo = digitos.padStart(
    cantidadDecimales + 1,
    "0"
  );

  const parteEntera = completo
    .slice(0, -cantidadDecimales)
    .replace(/^0+(?=\d)/, "");

  const parteDecimal = completo.slice(
    -cantidadDecimales
  );

  const enterosVisibles =
    digitos === ""
      ? "".padStart(cantidadEnteros, " ")
      : parteEntera.padStart(
          cantidadEnteros,
          " "
        );

  return (
    <div className="space-y-2">
      <label
        htmlFor={`${id}-entrada`}
        className="relative inline-flex max-w-full cursor-text items-center gap-2 rounded-xl p-1 transition hover:bg-cyan-50/60 focus-within:ring-2 focus-within:ring-cyan-400 dark:hover:bg-cyan-400/5"
      >
        <div className="flex gap-1">
          {Array.from(
            { length: cantidadEnteros },
            (_, indice) => {
              const cifra =
                enterosVisibles[indice];

              return (
                <span
                  key={`${id}-entero-${indice}`}
                  aria-hidden="true"
                  className={estiloCasilla}
                >
                  {cifra === " "
                    ? "\u00A0"
                    : cifra}
                </span>
              );
            }
          )}
        </div>

        <span
          aria-hidden="true"
          className="select-none text-2xl font-black text-cyan-700 dark:text-cyan-300"
        >
          .
        </span>

        <div className="flex gap-1">
          {Array.from(
            { length: cantidadDecimales },
            (_, indice) => (
              <span
                key={`${id}-decimal-${indice}`}
                aria-hidden="true"
                className={`${estiloCasilla} ${
                  digitos === ""
                    ? "text-slate-400 dark:text-slate-500"
                    : ""
                }`}
              >
                {digitos === ""
                  ? "0"
                  : parteDecimal[indice]}
              </span>
            )
          )}
        </div>

        <input
          id={`${id}-entrada`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          pattern="[0-9]*"
          maxLength={maximoDigitos}
          value={digitos}
          onChange={(evento) =>
            onChange(
              soloDigitos(
                evento.target.value,
                maximoDigitos
              )
            )
          }
          onFocus={(evento) => {
            evento.currentTarget.select();
          }}
          onClick={(evento) => {
            evento.currentTarget.select();
          }}
          onKeyDown={
            bloquearCaracteresNoNumericos
          }
          onPaste={validarPegadoNumerico}
          onDrop={(evento) =>
            evento.preventDefault()
          }
          aria-label={`${etiqueta}. ${ejemplo}. Solo números, sin escribir el punto.`}
          className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
        />
      </label>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        {ejemplo}. Un clic para escribir;
        el punto permanece fijo.
      </p>
    </div>
  );
}

// ======================================================
// CAMPO NUMÉRICO CON FLECHAS
// ======================================================

function CampoNumeroConFlechas({
  id,
  etiqueta,
  valor,
  minimo,
  maximo,
  maxDigitos,
  onChange,
}: PropsNumero) {
  function moverNumero(incremento: number) {
    if (valor === "") {
      onChange(String(minimo));
      return;
    }

    const numeroActual = Number(valor);

    const nuevoNumero = Number.isFinite(
      numeroActual
    )
      ? Math.min(
          maximo,
          Math.max(
            minimo,
            numeroActual + incremento
          )
        )
      : minimo;

    onChange(String(nuevoNumero));
  }

  const numero = Number(valor);

  const deshabilitarSubir =
    valor !== "" && numero >= maximo;

  const deshabilitarBajar =
    valor !== "" && numero <= minimo;

  return (
    <div>
      <label
        htmlFor={id}
        className={estiloEtiqueta}
      >
        {etiqueta}
      </label>

      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={maxDigitos}
          required
          value={valor}
          onChange={(evento) =>
            onChange(
              soloDigitos(
                evento.target.value,
                maxDigitos
              )
            )
          }
          onKeyDown={
            bloquearCaracteresNoNumericos
          }
          onPaste={validarPegadoNumerico}
          onDrop={(evento) =>
            evento.preventDefault()
          }
          className={`${estiloCampo} pr-12`}
          placeholder={`${minimo} a ${maximo}`}
        />

        <div className="absolute inset-y-1 right-1 flex w-9 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-white/15 dark:bg-[#13243a]">
          <button
            type="button"
            aria-label={`Aumentar ${etiqueta.toLowerCase()}`}
            disabled={deshabilitarSubir}
            onClick={() => moverNumero(1)}
            className={`${estiloFlecha} border-b border-slate-200 dark:border-white/15`}
          >
            ▲
          </button>

          <button
            type="button"
            aria-label={`Disminuir ${etiqueta.toLowerCase()}`}
            disabled={deshabilitarBajar}
            onClick={() => moverNumero(-1)}
            className={estiloFlecha}
          >
            ▼
          </button>
        </div>
      </div>
    </div>
  );
}

// ======================================================
// FORMULARIO PRINCIPAL
// ======================================================

export default function FormularioPerfil({
  perfilInicial,
}: {
  perfilInicial: Perfil | null;
}) {
  const router = useRouter();

  // ==================================================
  // DATOS GENERALES
  // ==================================================

  const [datos, setDatos] =
    useState<DatosFormulario>({
      edad:
        perfilInicial?.edad?.toString() ?? "",

      objetivo:
        perfilInicial?.objetivo ?? "",

      objetivo_secundario:
        perfilInicial?.objetivo_secundario ?? "",

      experiencia:
        perfilInicial?.experiencia ?? "",

      frecuencia_semanal:
        perfilInicial?.frecuencia_semanal?.toString() ??
        "",

      minutos_por_sesion:
        perfilInicial?.minutos_por_sesion?.toString() ??
        "",

      lugar:
        perfilInicial?.lugar ?? "",

      equipamiento:
        perfilInicial?.equipamiento ?? [],

      // Los perfiles mixtos antiguos
      // deben clasificar sus equipos.

      equipamiento_casa:
        perfilInicial?.equipamiento_casa ??
        (
          perfilInicial?.lugar === "casa"
            ? perfilInicial.equipamiento
            : []
        ) ??
        [],

      equipamiento_gimnasio:
        perfilInicial?.equipamiento_gimnasio ??
        (
          perfilInicial?.lugar === "gimnasio"
            ? perfilInicial.equipamiento
            : []
        ) ??
        [],

      restricciones:
        perfilInicial?.restricciones ?? "",
    });

  const [consideraciones, setConsideraciones] = useState<{
    estado: EstadoConsideraciones | "";
    zonas: ZonaConsideracion[];
    evitar: MovimientoEvitar[];
  }>(() => {
    const anterior = normalizarConsideraciones(
      perfilInicial?.consideraciones_entrenamiento
    );

    return anterior
      ? { estado: anterior.estado, zonas: anterior.zonas, evitar: anterior.evitar }
      : {
          // Las notas históricas siguen visibles, sin reinterpretarlas.
          estado: perfilInicial?.restricciones?.trim() ? "limitaciones" : "",
          zonas: [],
          evitar: [],
        };
  });

  const [
    confirmacionMixto,
    setConfirmacionMixto,
  ] = useState(false);

  const [disponibilidad, setDisponibilidad] =
    useState<DisponibilidadDia[]>(() =>
      normalizarDisponibilidad(
        perfilInicial?.disponibilidad_semanal,
        perfilInicial?.lugar,
        perfilInicial?.frecuencia_semanal
      ) ?? []
    );

  // ==================================================
  // MEDIDAS FÍSICAS
  // ==================================================

  const [precisionAltura] = useState(() =>
    perfilInicial?.estatura_cm != null &&
    !Number.isInteger(
      perfilInicial.estatura_cm
    )
      ? 4
      : 2
  );

  const [pesoDigitos, setPesoDigitos] =
    useState(() =>
      numeroADigitos(
        perfilInicial?.peso_kg,
        2
      )
    );

  const [
    alturaDigitos,
    setAlturaDigitos,
  ] = useState(() =>
    numeroADigitos(
      perfilInicial?.estatura_cm == null
        ? null
        : perfilInicial.estatura_cm / 100,
      precisionAltura
    )
  );

  const [
    pesoModificado,
    setPesoModificado,
  ] = useState(false);

  const [
    alturaModificada,
    setAlturaModificada,
  ] = useState(false);

  // ==================================================
  // ESTADOS DEL FORMULARIO
  // ==================================================

  const [guardando, setGuardando] =
    useState(false);

  const [guardado, setGuardado] =
    useState(false);

  const [error, setError] =
    useState("");

  function limpiarMensajes() {
    setGuardado(false);
    setError("");
  }

  function actualizarTexto(
    campo: CampoTexto,
    valor: string
  ) {
    if (campo === "lugar") {
      setConfirmacionMixto(false);
      // Un cambio de lugar no permite conservar un día en un sitio
      // que ya no está disponible para el cliente.
      if (valor === "casa" || valor === "gimnasio") {
        setDisponibilidad((anterior) =>
          anterior.map((item) => ({ ...item, lugar: valor }))
        );
      }
    }

    setDatos((anterior) => ({
      ...anterior,
      [campo]: valor,
      ...(campo === "objetivo" && anterior.objetivo_secundario === valor
        ? { objetivo_secundario: "" }
        : {}),
    }));

    limpiarMensajes();
  }

  function actualizarEstadoConsideraciones(estado: EstadoConsideraciones) {
    setConsideraciones((anterior) => ({
      estado,
      zonas: estado === "limitaciones" ? anterior.zonas : [],
      evitar: estado === "limitaciones" ? anterior.evitar : [],
    }));
    if (estado !== "limitaciones") {
      setDatos((anterior) => ({ ...anterior, restricciones: "" }));
    }
    limpiarMensajes();
  }

  function cambiarZonaConsideracion(zona: ZonaConsideracion, marcado: boolean) {
    setConsideraciones((anterior) => ({
      ...anterior,
      zonas: marcado
        ? [...new Set([...anterior.zonas, zona])]
        : anterior.zonas.filter((item) => item !== zona),
    }));
    limpiarMensajes();
  }

  function cambiarMovimientoEvitar(movimiento: MovimientoEvitar, marcado: boolean) {
    setConsideraciones((anterior) => ({
      ...anterior,
      evitar: marcado
        ? [...new Set([...anterior.evitar, movimiento])]
        : anterior.evitar.filter((item) => item !== movimiento),
    }));
    limpiarMensajes();
  }

  function alternarDiaDisponible(dia: number) {
    const limite = Number(datos.frecuencia_semanal);
    if (!Number.isInteger(limite) || limite < 1 || limite > 7) {
      setError("Primero indica cuántos días puedes entrenar.");
      return;
    }
    if (!datos.lugar) {
      setError("Primero selecciona dónde puedes entrenar.");
      return;
    }

    setDisponibilidad((anterior) => {
      if (anterior.some((item) => item.dia === dia)) {
        return anterior.filter((item) => item.dia !== dia);
      }
      if (anterior.length >= limite) return anterior;

      const lugar: LugarSesion =
        datos.lugar === "gimnasio" ? "gimnasio" : "casa";
      const modalidad: ModalidadSesion =
        lugar === "gimnasio" ? "presencial" : "virtual";

      return [...anterior, {
        dia,
        lugar,
        modalidad,
      }].sort((a, b) => a.dia - b.dia);
    });
    limpiarMensajes();
  }

  function cambiarDiaDisponible(
    dia: number,
    campo: "lugar" | "modalidad",
    valor: LugarSesion | ModalidadSesion
  ) {
    setDisponibilidad((anterior) =>
      anterior.map((item) =>
        item.dia === dia ? { ...item, [campo]: valor } : item
      )
    );
    limpiarMensajes();
  }

  // ==================================================
  // SELECCIÓN DE EQUIPAMIENTO POR UBICACIÓN
  // ==================================================

  function cambiarEquipamiento(
    campo: CampoEquipamiento,
    valor: string,
    seleccionado: boolean
  ) {
    setDatos((anterior) => ({
      ...anterior,

      [campo]: seleccionado
        ? [
            ...new Set([
              ...anterior[campo],
              valor,
            ]),
          ]
        : anterior[campo].filter(
            (item) => item !== valor
          ),
    }));

    limpiarMensajes();
  }

  function actualizarPeso(valor: string) {
    setPesoDigitos(valor);
    setPesoModificado(true);
    limpiarMensajes();
  }

  function actualizarAltura(valor: string) {
    setAlturaDigitos(valor);
    setAlturaModificada(true);
    limpiarMensajes();
  }

  // ==================================================
  // CÁLCULO DE IMC ORIENTATIVO
  // ==================================================

  const pesoCalculado = pesoModificado
    ? digitosANumero(pesoDigitos, 2)
    : (perfilInicial?.peso_kg ?? null);

  const alturaEnMetros = alturaModificada
    ? digitosANumero(
        alturaDigitos,
        precisionAltura
      )
    : perfilInicial?.estatura_cm == null
      ? null
      : perfilInicial.estatura_cm / 100;

  const imcEstimado =
    pesoCalculado !== null &&
    alturaEnMetros !== null &&
    Number.isFinite(pesoCalculado) &&
    Number.isFinite(alturaEnMetros) &&
    pesoCalculado > 0 &&
    alturaEnMetros > 0
      ? (
          pesoCalculado /
          Math.pow(alturaEnMetros, 2)
        ).toFixed(1)
      : null;

  // ==================================================
  // GUARDAR PERFIL
  // ==================================================

  async function guardarPerfil(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();

    if (guardando) {
      return;
    }

    setGuardando(true);
    setGuardado(false);
    setError("");

    try {
      const edad = Number(datos.edad);

      const frecuencia = Number(
        datos.frecuencia_semanal
      );

      const minutos = Number(
        datos.minutos_por_sesion
      );

      // El peso se almacena en kilogramos.

      const pesoValor = pesoModificado
        ? digitosANumero(pesoDigitos, 2)
        : (perfilInicial?.peso_kg ?? null);

      // La estatura se muestra en metros,
      // pero la base de datos utiliza cm.

      const metros = alturaModificada
        ? digitosANumero(
            alturaDigitos,
            precisionAltura
          )
        : perfilInicial?.estatura_cm == null
          ? null
          : perfilInicial.estatura_cm / 100;

      const estaturaValor = alturaModificada
        ? metros === null
          ? null
          : Number(
              (metros * 100).toFixed(2)
            )
        : (perfilInicial?.estatura_cm ?? null);

      // ==================================================
      // VALIDACIONES
      // ==================================================

      if (
        !Number.isInteger(edad) ||
        edad < 18 ||
        edad > 90
      ) {
        throw new Error(
          "La edad debe estar entre 18 y 90 años."
        );
      }

      if (
        pesoValor !== null &&
        (
          !Number.isFinite(pesoValor) ||
          pesoValor < 30 ||
          pesoValor > 300
        )
      ) {
        throw new Error(
          "El peso debe estar entre 30 y 300 kg."
        );
      }

      if (
        estaturaValor !== null &&
        (
          !Number.isFinite(estaturaValor) ||
          estaturaValor < 120 ||
          estaturaValor > 230
        )
      ) {
        throw new Error(
          "La estatura debe estar entre 1.20 y 2.30 metros."
        );
      }

      if (
        !Number.isInteger(frecuencia) ||
        frecuencia < 1 ||
        frecuencia > 7
      ) {
        throw new Error(
          "La frecuencia debe estar entre 1 y 7 días."
        );
      }

      const disponibilidadValida = normalizarDisponibilidad(
        disponibilidad,
        datos.lugar,
        frecuencia
      );

      if (!disponibilidadValida) {
        throw new Error(
          `Selecciona exactamente ${frecuencia} días y revisa el lugar y la modalidad de cada uno.`
        );
      }

      if (
        !Number.isInteger(minutos) ||
        minutos < 15 ||
        minutos > 240
      ) {
        throw new Error(
          "La duración debe estar entre 15 y 240 minutos."
        );
      }

      if (!datos.objetivo) {
        throw new Error(
          "Selecciona un objetivo."
        );
      }

      if (datos.objetivo_secundario === datos.objetivo) {
        throw new Error("El objetivo secundario debe ser diferente del principal.");
      }

      if (!datos.experiencia) {
        throw new Error(
          "Selecciona tu experiencia."
        );
      }

      if (!datos.lugar) {
        throw new Error(
          "Selecciona el lugar de entrenamiento."
        );
      }

      if (
        datos.lugar === "mixto" &&
        !confirmacionMixto
      ) {
        throw new Error(
          "Confirma qué equipamientos tienes disponibles en casa y en el gimnasio."
        );
      }

      if (
        datos.restricciones.length > 500
      ) {
        throw new Error(
          "Las consideraciones no pueden superar los 500 caracteres."
        );
      }

      if (!consideraciones.estado) {
        throw new Error("Indica si tienes alguna limitación o si prefieres consultarla con el entrenador.");
      }

      if (
        consideraciones.estado === "limitaciones" &&
        consideraciones.zonas.length === 0 &&
        consideraciones.evitar.length === 0 &&
        !datos.restricciones.trim()
      ) {
        throw new Error("Selecciona una zona, un movimiento o describe tu consideración.");
      }

      if (
        consideraciones.estado === "limitaciones" &&
        consideraciones.zonas.includes("otra") &&
        !datos.restricciones.trim()
      ) {
        throw new Error("Describe brevemente la otra zona para que el entrenador pueda revisarla.");
      }

      const consideracionesGuardadas: ConsideracionesEntrenamiento = {
        version: 1,
        estado: consideraciones.estado,
        zonas: consideraciones.estado === "limitaciones" ? consideraciones.zonas : [],
        evitar: consideraciones.estado === "limitaciones" ? consideraciones.evitar : [],
      };

      // ==================================================
      // AUTENTICACIÓN
      // ==================================================

      const supabase = createClient();

      const {
        data: { user },
        error: errorAuth,
      } = await supabase.auth.getUser();

      if (errorAuth || !user) {
        throw new Error(
          "Tu sesión no está disponible. Inicia sesión nuevamente."
        );
      }

      // ==================================================
      // EQUIPAMIENTO VÁLIDO SEGÚN LUGAR
      // ==================================================

      const equiposCasa =
        datos.lugar !== "gimnasio"
          ? datos.equipamiento_casa
          : [];

      const equiposGimnasio =
        datos.lugar !== "casa"
          ? datos.equipamiento_gimnasio
          : [];

      // Conservamos el campo anterior
      // para compatibilidad con el proyecto.

      const equipamientoGeneral = [
        ...new Set([
          ...equiposCasa,
          ...equiposGimnasio,
        ]),
      ];

      // ==================================================
      // GUARDAR EN SUPABASE
      // ==================================================

      const { error: errorGuardado } =
        await supabase
          .from("perfiles_clientes")
          .upsert(
            {
              usuario_id: user.id,

              edad,

              peso_kg: pesoValor,

              estatura_cm: estaturaValor,

              objetivo: datos.objetivo,

              objetivo_secundario:
                datos.objetivo_secundario || null,

              experiencia: datos.experiencia,

              frecuencia_semanal:
                frecuencia,

              disponibilidad_semanal:
                disponibilidadValida,

              minutos_por_sesion:
                minutos,

              lugar: datos.lugar,

              equipamiento:
                equipamientoGeneral,

              equipamiento_casa:
                datos.lugar !== "gimnasio"
                  ? datos.equipamiento_casa
                  : null,

              equipamiento_gimnasio:
                datos.lugar !== "casa"
                  ? datos.equipamiento_gimnasio
                  : null,

              restricciones:
                consideraciones.estado === "limitaciones"
                  ? datos.restricciones.trim() || null
                  : null,

              consideraciones_entrenamiento:
                consideracionesGuardadas,
            },
            {
              onConflict: "usuario_id",
            }
          );

      if (errorGuardado) {
        throw new Error(
          errorGuardado.message
        );
      }

      setGuardado(true);
      router.refresh();
    } catch (problema) {
      setError(
        problema instanceof Error
          ? problema.message
          : "No se pudo guardar el perfil."
      );
    } finally {
      setGuardando(false);
    }
  }

  // ==================================================
  // INTERFAZ
  // ==================================================

  const equiposSugeridos = new Set([
    ...(equiposOrientativos[datos.objetivo] ?? []),
    ...(equiposOrientativos[datos.objetivo_secundario] ?? []),
  ]);

  return (
    <form
      onSubmit={guardarPerfil}
      className="space-y-7 text-[var(--ecf-text,#102238)] dark:text-white"
    >

      {/* ===============================================
          1. DATOS FÍSICOS
      =============================================== */}

      <section className={estiloSeccion}>
        <h2 className="mb-2 text-xl font-bold">
          1. Datos físicos
        </h2>

        <p className="mb-6 text-sm text-slate-500 dark:text-slate-400">
          Completa tus datos para que el entrenador
          pueda evaluar tu perfil.
        </p>

        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">

          {/* EDAD */}

          <div>
            <label
              htmlFor="edad"
              className={estiloEtiqueta}
            >
              Edad (años)
            </label>

            <input
              id="edad"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={2}
              required
              value={datos.edad}
              onChange={(evento) =>
                actualizarTexto(
                  "edad",
                  soloDigitos(
                    evento.target.value,
                    2
                  )
                )
              }
              onKeyDown={
                bloquearCaracteresNoNumericos
              }
              onPaste={validarPegadoNumerico}
              className={estiloCampo}
              placeholder="Ejemplo: 25"
            />
          </div>

          {/* PESO */}

          <div>
            <p className={estiloEtiqueta}>
              Peso (kg)
            </p>

            <CasillasMedida
              id="peso"
              etiqueta="Peso en kilogramos"
              digitos={pesoDigitos}
              cantidadEnteros={3}
              cantidadDecimales={2}
              ejemplo="Escribe 7550 para registrar 75.50 kg"
              onChange={actualizarPeso}
            />

            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Campo opcional.
            </p>
          </div>

          {/* ESTATURA */}

          <div>
            <p className={estiloEtiqueta}>
              Estatura (m)
            </p>

            <CasillasMedida
              id="estatura"
              etiqueta="Estatura en metros"
              digitos={alturaDigitos}
              cantidadEnteros={1}
              cantidadDecimales={
                precisionAltura
              }
              ejemplo={
                precisionAltura === 2
                  ? "Escribe 175 para registrar 1.75 m"
                  : "Escribe 17500 para registrar 1.7500 m"
              }
              onChange={actualizarAltura}
            />

            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Campo opcional. La estatura se
              guarda en centímetros.
            </p>
          </div>

        </div>

        {/* IMC */}

        <div className="mt-6 rounded-xl border border-[var(--ecf-border,#dce5ee)] bg-[var(--ecf-surface-soft,#f8fafc)] p-4 dark:border-white/10 dark:bg-[#0b1729]">

          <p className="text-sm text-slate-500 dark:text-slate-400">
            IMC estimado
          </p>

          <p className="mt-1 text-3xl font-black text-cyan-800 dark:text-cyan-300">
            {imcEstimado ??
              "No disponible"}
          </p>

          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Se calcula automáticamente con
            el peso y la estatura.
            Es un indicador orientativo,
            no una evaluación médica.
          </p>

        </div>
      </section>

      {/* ===============================================
          2. OBJETIVO Y EXPERIENCIA
      =============================================== */}

      <section className={estiloSeccion}>
        <h2 className="mb-6 text-xl font-bold">
          2. Objetivo y experiencia
        </h2>

        <div className="grid gap-5 sm:grid-cols-2">

          {/* OBJETIVO */}

          <div>
            <label
              htmlFor="objetivo"
              className={estiloEtiqueta}
            >
              Objetivo principal
            </label>

            <select
              id="objetivo"
              required
              value={datos.objetivo}
              onChange={(evento) =>
                actualizarTexto(
                  "objetivo",
                  evento.target.value
                )
              }
              className={estiloCampo}
            >
              <option value="" disabled>
                Selecciona un objetivo
              </option>

              {objetivos.map((objetivo) => (
                <option key={objetivo.valor} value={objetivo.valor}>
                  {objetivo.nombre}
                </option>
              ))}
            </select>
          </div>

          {/* EXPERIENCIA */}

          <div>
            <label
              htmlFor="experiencia"
              className={estiloEtiqueta}
            >
              Experiencia
            </label>

            <select
              id="experiencia"
              required
              value={datos.experiencia}
              onChange={(evento) =>
                actualizarTexto(
                  "experiencia",
                  evento.target.value
                )
              }
              className={estiloCampo}
            >
              <option value="" disabled>
                Selecciona tu nivel
              </option>

              <option value="principiante">
                Principiante
              </option>

              <option value="intermedio">
                Intermedio
              </option>

              <option value="avanzado">
                Avanzado
              </option>
            </select>
          </div>

        </div>

        {datos.objetivo && (
          <div className="mt-5 rounded-xl border border-cyan-300/25 bg-cyan-500/5 px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
            {explicacionesObjetivo[datos.objetivo]}
          </div>
        )}

        {datos.objetivo && (
          <div className="mt-5">
            <label htmlFor="objetivo_secundario" className={estiloEtiqueta}>
              Objetivo secundario (opcional)
            </label>
            <select
              id="objetivo_secundario"
              value={datos.objetivo_secundario}
              onChange={(evento) => actualizarTexto("objetivo_secundario", evento.target.value)}
              className={estiloCampo}
            >
              <option value="">Ninguno, solo el objetivo principal</option>
              {objetivos.filter((objetivo) => objetivo.valor !== datos.objetivo).map((objetivo) => (
                <option key={objetivo.valor} value={objetivo.valor}>
                  {objetivo.nombre}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Esta meta ayuda a encontrar rutinas complementarias. No sustituye tu objetivo principal ni garantiza elegibilidad.
            </p>
          </div>
        )}
      </section>

      {/* ===============================================
          3. DISPONIBILIDAD
      =============================================== */}

      <section className={estiloSeccion}>
        <h2 className="mb-6 text-xl font-bold">
          3. Disponibilidad
        </h2>

        <div className="grid gap-5 sm:grid-cols-3">

          {/* DÍAS POR SEMANA */}

          <CampoNumeroConFlechas
            id="frecuencia"
            etiqueta="¿Cuántos días quieres entrenar por semana?"
            valor={datos.frecuencia_semanal}
            minimo={1}
            maximo={7}
            maxDigitos={1}
            onChange={(valor) =>
              actualizarTexto(
                "frecuencia_semanal",
                valor
              )
            }
          />

          {/* MINUTOS POR SESIÓN */}

          <CampoNumeroConFlechas
            id="minutos"
            etiqueta="Tiempo máximo disponible por sesión (minutos)"
            valor={datos.minutos_por_sesion}
            minimo={15}
            maximo={240}
            maxDigitos={3}
            onChange={(valor) =>
              actualizarTexto(
                "minutos_por_sesion",
                valor
              )
            }
          />

          {/* LUGAR */}

          <div>
            <label
              htmlFor="lugar"
              className={estiloEtiqueta}
            >
              Lugar donde puedes entrenar
            </label>

            <select
              id="lugar"
              required
              value={datos.lugar}
              onChange={(evento) =>
                actualizarTexto(
                  "lugar",
                  evento.target.value
                )
              }
              className={estiloCampo}
            >
              <option value="" disabled>
                Selecciona el lugar
              </option>

              <option value="gimnasio">
                Gimnasio
              </option>

              <option value="casa">
                Casa
              </option>

              <option value="mixto">
                Mixto (casa y gimnasio)
              </option>
            </select>

            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Este dato indica tu disponibilidad,
              no confirma dónde se realizará cada sesión.
              El entrenador debe verificarlo.
            </p>
          </div>

        </div>

        <div className="mt-7 border-t border-[var(--ecf-border,#dce5ee)] pt-6 dark:border-white/10">
          <h3 className="text-base font-bold">¿Qué días puedes entrenar?</h3>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Elige los días exactos de la semana. Si entrenas solo en casa
            o solo en el gimnasio, ese lugar se aplicará automáticamente
            a todos los días. Con «Mixto» podrás elegir casa o gimnasio
            para cada día. La modalidad virtual indica cómo recibes
            orientación, no dónde entrenas. Tu entrenador verificará
            estas preferencias.
          </p>

          <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2" role="group" aria-label="Días disponibles para entrenar">
            {DIAS_SEMANA.map((dia) => {
              const seleccionado = disponibilidad.some((item) => item.dia === dia.numero);
              return (
                <button
                  key={dia.numero}
                  type="button"
                  aria-label={dia.nombre}
                  aria-pressed={seleccionado}
                  onClick={() => alternarDiaDisponible(dia.numero)}
                  className={`min-h-12 rounded-xl border px-1 text-xs font-bold transition sm:text-sm ${seleccionado
                    ? "border-cyan-400 bg-cyan-400/15 text-cyan-800 dark:text-cyan-200"
                    : "border-slate-300 bg-slate-50 text-slate-600 dark:border-white/15 dark:bg-[#0b1729] dark:text-slate-300"}`}
                >
                  {dia.corto}
                </button>
              );
            })}
          </div>

          <p className={`mt-2 text-xs ${disponibilidad.length === Number(datos.frecuencia_semanal)
            ? "text-emerald-700 dark:text-emerald-300"
            : "text-amber-700 dark:text-amber-300"}`}>
            {disponibilidad.length} de {datos.frecuencia_semanal || "?"} días seleccionados.
          </p>

          {disponibilidad.length > 0 && (
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {disponibilidad.map((item) => (
                <fieldset key={item.dia} className="rounded-xl border border-[var(--ecf-border,#dce5ee)] p-3 dark:border-white/15">
                  <legend className="px-1 text-sm font-semibold">
                    {DIAS_SEMANA.find((dia) => dia.numero === item.dia)?.nombre}
                  </legend>
                  <div className={datos.lugar === "mixto" ? "grid gap-3 sm:grid-cols-2" : "grid gap-3"}>
                    {datos.lugar === "mixto" ? (
                      <div>
                        <label htmlFor={`lugar-dia-${item.dia}`} className="mb-1 block text-xs font-medium">
                          ¿Dónde entrenarás este día?
                        </label>
                        <select
                          id={`lugar-dia-${item.dia}`}
                          className={estiloCampo}
                          value={item.lugar}
                          onChange={(evento) => cambiarDiaDisponible(item.dia, "lugar", evento.target.value as LugarSesion)}
                        >
                          <option value="casa">Casa</option>
                          <option value="gimnasio">Gimnasio</option>
                        </select>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Lugar fijo: {datos.lugar === "gimnasio" ? "Gimnasio" : "Casa"}
                      </p>
                    )}
                    <div>
                      <label htmlFor={`modalidad-dia-${item.dia}`} className="mb-1 block text-xs font-medium">
                        Modalidad de acompañamiento
                      </label>
                      <select
                        id={`modalidad-dia-${item.dia}`}
                        className={estiloCampo}
                        value={item.modalidad}
                        onChange={(evento) => cambiarDiaDisponible(item.dia, "modalidad", evento.target.value as ModalidadSesion)}
                      >
                        <option value="presencial">Presencial</option>
                        <option value="virtual">Virtual</option>
                      </select>
                    </div>
                  </div>
                </fieldset>
              ))}
            </div>
          )}

          <p className="mt-4 rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-3 text-xs leading-5 text-slate-600 dark:text-slate-300">
            Las sesiones virtuales podrán consultarse con instrucciones y seguimiento.
            La atención presencial y los ejercicios propuestos requieren confirmación profesional.
          </p>
        </div>
      </section>

      {/* ===============================================
          4. EQUIPAMIENTO DISPONIBLE
      =============================================== */}

      <section className={estiloSeccion}>
        <h2 className="mb-3 text-xl font-bold">
          4. Equipamiento disponible
        </h2>

        <p className="mb-6 text-sm text-slate-500 dark:text-slate-400">
          Marca solamente los equipos a los que puedes acceder de verdad.
          Un equipo útil para tu objetivo no significa que esté disponible.
        </p>

        {datos.objetivo && (
          <div className="mb-5 rounded-xl border border-cyan-400/30 bg-cyan-400/5 p-4">
            <p className="text-sm font-semibold text-cyan-800 dark:text-cyan-200">
              Orientación para tus objetivos
            </p>
            <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
              {datos.objetivo === "perder_grasa"
                ? "Combinar fuerza y actividad aeróbica puede contribuir al objetivo. Las mancuernas, máquinas, bandas o barra son opciones, no requisitos."
                : "El equipamiento de fuerza puede ofrecer alternativas, pero no es obligatorio disponer de todas ellas."}
              {datos.objetivo_secundario
                ? " Consideramos también tu objetivo secundario para orientar estas sugerencias."
                : ""}
            </p>
            <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              Las recomendaciones nunca marcarán casillas por ti.
            </p>
          </div>
        )}

        {!datos.lugar && (
          <p className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-sm">
            Selecciona primero el lugar
            donde puedes entrenar.
          </p>
        )}

        <div className="space-y-5">

          {ubicacionesEquipamiento
            .filter(
              (ubicacion) =>
                datos.lugar === "mixto" ||
                datos.lugar === ubicacion.valor
            )
            .map((ubicacion) => (
              <fieldset
                key={ubicacion.valor}
                className="rounded-2xl border border-[var(--ecf-border,#dce5ee)] p-4 dark:border-white/10"
              >
                <legend className="px-2 text-sm font-bold text-cyan-800 dark:text-cyan-200">
                  {ubicacion.etiqueta}
                </legend>

                <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                  Marca solo los equipos que puedes
                  utilizar en esta ubicación.
                </p>

                <div className="grid gap-3 sm:grid-cols-2">

                  {equipamientos.map((equipo) => (
                    <label
                      key={`${ubicacion.valor}-${equipo.valor}`}
                      className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--ecf-border,#dce5ee)] bg-[var(--ecf-surface-soft,#f8fafc)] p-4 transition-colors hover:border-cyan-400/40 dark:border-white/10 dark:bg-[#0b1729] dark:hover:bg-[#112238]"
                    >
                      <input
                        type="checkbox"

                        checked={datos[
                          ubicacion.campo
                        ].includes(
                          equipo.valor
                        )}

                        onChange={(evento) =>
                          cambiarEquipamiento(
                            ubicacion.campo,
                            equipo.valor,
                            evento.target.checked
                          )
                        }

                        className="h-5 w-5 accent-cyan-400"
                      />

                      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm">
                        {equipo.nombre}
                        {equiposSugeridos.has(equipo.valor) && (
                          <span className="rounded-full bg-cyan-400/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-800 dark:text-cyan-200">
                            Puede ser útil
                          </span>
                        )}
                      </span>

                    </label>
                  ))}

                </div>

                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  {datos[ubicacion.campo].length === 0
                    ? "Sin material adicional declarado para esta ubicación."
                    : `${datos[ubicacion.campo].length} tipos de equipo declarados.`}
                </p>

              </fieldset>
            ))}

        </div>

        {/* INFORMACIÓN SOBRE PESO CORPORAL */}

        <p className="mt-4 rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-3 text-xs leading-5 text-slate-700 dark:text-slate-200">
          Los ejercicios con peso corporal
          no requieren aparatos adicionales.

          El lugar y los materiales son datos
          declarados por el cliente.

          El entrenador deberá confirmar
          su disponibilidad antes de programar
          el entrenamiento correspondiente.
        </p>

        {/* CONFIRMACIÓN DE MODALIDAD MIXTA */}

        {datos.lugar === "mixto" && (
          <label className="mt-4 flex items-start gap-3 rounded-xl border border-amber-400/25 bg-amber-400/5 p-4 text-sm text-amber-900 dark:text-amber-100">

            <input
              type="checkbox"
              checked={confirmacionMixto}
              onChange={(evento) =>
                setConfirmacionMixto(
                  evento.target.checked
                )
              }
              className="mt-1 h-4 w-4 accent-cyan-400"
            />

            <span>
              Confirmo que he diferenciado
              correctamente los equipos disponibles
              en casa y en el gimnasio.

              Los equipos del gimnasio no
              se copiarán automáticamente a casa.
            </span>

          </label>
        )}
      </section>

      {/* ===============================================
          5. CONSIDERACIONES ADICIONALES
      =============================================== */}

      <section className={estiloSeccion}>
        <h2 className="mb-3 text-xl font-bold">
          5. Consideraciones para tu entrenamiento
        </h2>

        <p className="mb-5 text-sm text-slate-500 dark:text-slate-400">
          Estas respuestas ayudan a tu entrenador a conocerte.
          No escribas aquí tu objetivo secundario: ya se registra arriba.
          No necesitas compartir diagnósticos ni otros datos médicos innecesarios.
        </p>

        <fieldset>
          <legend className={estiloEtiqueta}>
            ¿Tienes molestias o limitaciones que puedan afectar tu entrenamiento?
          </legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {([
              { valor: "ninguna", texto: "No tengo limitaciones conocidas" },
              { valor: "limitaciones", texto: "Sí, quiero indicar algunas" },
              { valor: "conversar", texto: "Prefiero hablar con mi entrenador" },
            ] as const).map((opcion) => (
              <label
                key={opcion.valor}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm transition-colors ${
                  consideraciones.estado === opcion.valor
                    ? "border-cyan-400 bg-cyan-400/10"
                    : "border-[var(--ecf-border,#dce5ee)] bg-[var(--ecf-surface-soft,#f8fafc)] dark:border-white/15 dark:bg-[#0b1729]"
                }`}
              >
                <input
                  type="radio"
                  name="estado-consideraciones"
                  value={opcion.valor}
                  checked={consideraciones.estado === opcion.valor}
                  onChange={() => actualizarEstadoConsideraciones(opcion.valor)}
                  className="mt-0.5 h-4 w-4 accent-cyan-500"
                />
                <span>{opcion.texto}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {consideraciones.estado === "limitaciones" && (
          <div className="mt-5 space-y-5 rounded-2xl border border-cyan-400/20 p-4 dark:bg-[#0b1729]/40">
            <fieldset>
              <legend className={estiloEtiqueta}>
                ¿Qué zonas necesitas comentar con el entrenador?
              </legend>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                Selecciona solo las que realmente te afectan. No son diagnósticos.
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {ZONAS_CONSIDERACIONES.map((zona) => (
                  <label
                    key={zona.valor}
                    className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--ecf-border,#dce5ee)] p-3 text-sm dark:border-white/15"
                  >
                    <input
                      type="checkbox"
                      checked={consideraciones.zonas.includes(zona.valor)}
                      onChange={(evento) => cambiarZonaConsideracion(zona.valor, evento.target.checked)}
                      className="h-4 w-4 accent-cyan-400"
                    />
                    {zona.etiqueta}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className={estiloEtiqueta}>
                ¿Hay movimientos que necesitas evitar o revisar?
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {MOVIMIENTOS_A_EVITAR.map((movimiento) => (
                  <label
                    key={movimiento.valor}
                    className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--ecf-border,#dce5ee)] p-3 text-sm dark:border-white/15"
                  >
                    <input
                      type="checkbox"
                      checked={consideraciones.evitar.includes(movimiento.valor)}
                      onChange={(evento) => cambiarMovimientoEvitar(movimiento.valor, evento.target.checked)}
                      className="h-4 w-4 accent-cyan-400"
                    />
                    {movimiento.etiqueta}
                  </label>
                ))}
              </div>
            </fieldset>

            {consideraciones.zonas.length > 0 && (
              <div className="rounded-xl bg-cyan-400/5 p-3 text-xs leading-5 text-slate-600 dark:text-slate-300">
                <p className="font-semibold">Ayuda según lo que seleccionaste:</p>
                <ul className="mt-1 list-disc pl-4">
                  {consideraciones.zonas.map((zona) => (
                    <li key={zona}>{ejemplosPorZona[zona]}</li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <label htmlFor="restricciones" className={estiloEtiqueta}>
                ¿Quieres añadir alguna explicación? (opcional)
              </label>
              <textarea
                id="restricciones"
                rows={3}
                maxLength={500}
                value={datos.restricciones}
                onChange={(evento) => actualizarTexto("restricciones", evento.target.value)}
                placeholder="Ej.: los saltos me producen molestias. Prefiero revisarlo con el entrenador."
                className={estiloCampo}
              />
              <p className="mt-2 text-right text-xs text-slate-500 dark:text-slate-400">
                {datos.restricciones.length}/500
              </p>
            </div>
          </div>
        )}

        {consideraciones.estado === "ninguna" && (
          <p className="mt-4 rounded-xl border border-emerald-400/25 bg-emerald-400/5 p-3 text-sm text-emerald-800 dark:text-emerald-200">
            No necesitas escribir nada más. Si tenías una nota anterior, se quitará al guardar este cambio.
          </p>
        )}

        {consideraciones.estado === "conversar" && (
          <p className="mt-4 rounded-xl border border-amber-400/25 bg-amber-400/5 p-3 text-sm text-amber-900 dark:text-amber-200">
            Tu entrenador tendrá que conversar contigo y revisar tus necesidades antes de validar el plan.
          </p>
        )}

        <p className="mt-4 text-xs leading-5 text-slate-500 dark:text-slate-400">
          Esta información no determina por sí sola qué ejercicios son seguros.
          La evaluación del motor seguirá requiriendo revisión profesional.
        </p>
      </section>

      {/* ===============================================
          MENSAJES DEL FORMULARIO
      =============================================== */}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </p>
      )}

      {guardado && (
        <p
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300"
        >
          Perfil guardado correctamente.
        </p>
      )}

      {/* ===============================================
          GUARDAR PERFIL
      =============================================== */}

      <button
        type="submit"
        disabled={guardando}
        className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-teal-400 px-6 py-4 font-bold text-slate-950 transition hover:opacity-90 disabled:opacity-50"
      >
        {guardando
          ? "Guardando información..."
          : "Guardar mi perfil"}
      </button>

    </form>
  );
}

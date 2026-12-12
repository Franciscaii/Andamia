import { useId, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Check, ChevronDown, Tag } from "lucide-react";
import { IndicadorCarga } from "./CamposTarea";
import type { FiltrosMatriz } from "../logica/matriz";
import type { Etiqueta, Prioridad } from "../modelos/tipos";

type Periodo = NonNullable<FiltrosMatriz["periodo"]> | null;

interface PropiedadesFiltros {
  etiquetas: Etiqueta[];
  periodo: Periodo;
  setPeriodo: (periodo: Periodo) => void;
  dificultad: Prioridad | null;
  setDificultad: Dispatch<SetStateAction<Prioridad | null>>;
  etiqueta: string | null;
  setEtiqueta: (etiqueta: string | null) => void;
}

const NIVELES_CARGA = [{ id: "alta", nombre: "Alta" }, { id: "media", nombre: "Media" }, { id: "baja", nombre: "Baja" }] as const;

function SelectorEtiqueta({ etiquetas, valor, alElegir }: { etiquetas: Etiqueta[]; valor: string | null; alElegir: (nombre: string | null) => void }) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  const disparador = useRef<HTMLButtonElement>(null);
  const actual = etiquetas.find((e) => e.nombre === valor);
  const elegir = (nombre: string | null) => {
    alElegir(nombre);
    setAbierto(false);
    disparador.current?.focus();
  };
  const opcion = (nombre: string | null, texto: string, color: string | null) => {
    const activa = nombre === valor;
    const c = color ?? "var(--tenue)";
    return (
      <li key={nombre ?? "todas"}>
        <button
          type="button"
          role="option"
          aria-selected={activa}
          onClick={() => elegir(nombre)}
          className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:brightness-95 ${activa ? "font-semibold" : ""}`}
          style={{ backgroundColor: `color-mix(in srgb, ${c} 20%, var(--panel-solido))` }}
        >
          <Tag aria-hidden size={16} fill="currentColor" className="shrink-0 [&_circle]:stroke-[var(--panel-solido)]" style={{ color: c }} />
          <span className="min-w-0 flex-1 truncate">{texto}</span>
          {activa && <Check size={16} className="shrink-0 text-acento" />}
        </button>
      </li>
    );
  };
  return (
    <div className="relative w-56 max-w-[calc(100vw-2rem)] min-w-0"
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAbierto(false); }}
      onKeyDown={(e) => {
        if (!abierto) return;
        if (e.key === "Escape") {
          e.preventDefault();
          setAbierto(false);
          disparador.current?.focus();
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const opciones = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'));
          const actual = opciones.indexOf(e.target as HTMLButtonElement);
          const siguiente = actual < 0 ? (e.key === "ArrowDown" ? 0 : opciones.length - 1) : actual + (e.key === "ArrowDown" ? 1 : -1);
          opciones[(siguiente + opciones.length) % opciones.length]?.focus();
        }
      }}>
      <button
        ref={disparador}
        type="button"
        aria-label="Filtrar por etiqueta"
        aria-haspopup="listbox"
        aria-controls={abierto ? id : undefined}
        aria-expanded={abierto}
        onClick={() => setAbierto((actual) => !actual)}
        className="matriz-etiquetas-filtro flex h-full w-full items-center gap-2 rounded-xl bg-suave px-3 py-2 text-left text-sm font-medium"
      >
        <Tag size={16} className="shrink-0" style={{ color: actual?.color ?? "var(--tenue)" }} />
        <span className="min-w-0 flex-1 truncate">{actual ? actual.nombreVisible : "Todas las etiquetas"}</span>
        <ChevronDown size={16} className={`shrink-0 text-tenue ${abierto ? "rotate-180" : ""}`} />
      </button>
      {abierto && (
          <ul id={id} role="listbox" aria-label="Etiquetas" className="absolute inset-x-0 top-full z-30 mt-1 flex max-h-[min(50vh,22rem)] flex-col gap-2 overflow-y-auto rounded-xl border border-borde bg-[var(--panel-solido)] p-2 shadow-lg">
            {opcion(null, "Todas las etiquetas", null)}
            {etiquetas.map((e) => opcion(e.nombre, e.nombreVisible, e.color))}
          </ul>
      )}
    </div>
  );
}

export function FiltrosTareas({ etiquetas, periodo, setPeriodo, dificultad, setDificultad, etiqueta, setEtiqueta }: PropiedadesFiltros) {
  return (
    <>
        <div role="group" aria-label="Filtrar por fecha" className="agenda-alcance flex w-[clamp(13rem,18vw,17.5rem)] items-stretch gap-0.5 rounded-xl bg-suave p-1">
          {([{ id: "dia", nombre: "Día" }, { id: "semana", nombre: "Semana" }, { id: null, nombre: "Todos" }] as const).map(({ id, nombre }) => (
            <button key={nombre} type="button" aria-pressed={periodo === id}
              className={`flex-1 rounded-lg px-2 py-1 text-xs whitespace-nowrap ${periodo === id ? "bg-acento font-semibold text-sobre-acento" : "text-tenue hover:text-texto"}`}
              onClick={() => setPeriodo(id)}>{nombre}</button>
          ))}
        </div>
        <div role="group" aria-label="Carga mental" className="agenda-alcance matriz-carga flex items-center gap-0.5 rounded-xl bg-suave p-1">
          <span className="self-center px-2 text-xs font-semibold whitespace-nowrap">Carga mental</span>
          {NIVELES_CARGA.map(({ id, nombre }) => (
            <button key={id} type="button" aria-pressed={dificultad === id} aria-label={nombre} title={dificultad === id ? `${nombre} · Quitar filtro` : nombre}
              onClick={() => setDificultad((anterior) => anterior === id ? null : id)}>
              <IndicadorCarga nivel={id} enPunta />
            </button>
          ))}
          <button type="button" aria-pressed={dificultad === null} className="text-xs" onClick={() => setDificultad(null)}>Todos</button>
        </div>
      <SelectorEtiqueta etiquetas={etiquetas} valor={etiqueta} alElegir={setEtiqueta} />
    </>
  );
}

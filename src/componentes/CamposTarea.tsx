import { useState, type CSSProperties, type KeyboardEvent } from "react";
import { Brain, Check, Plus, X, type LucideIcon } from "lucide-react";
import { useTienda } from "../datos/tienda";
import { nuevoId } from "../logica/texto";
import { COLORES_ETIQUETA, PRIORIDADES, type Prioridad, type Subtarea } from "../modelos/tipos";
import { COLOR_NIVEL } from "./FilaTarea";
import { claseCampo } from "./Modal";
import { PanelColor } from "./PanelColor";

/**
 * Campos de una tarea o un evento, en el orden que pidió Francisca:
 * título, fecha, (importancia y dificultad, solo tareas), índole, notas y subtareas.
 * Los usan la ventana de "nueva tarea/evento" y el detalle.
 */

export const claseTituloCampo = "mb-1 text-xs font-semibold tracking-wide text-tenue uppercase";

/** Ícono de cada nivel: bandera para la importancia, cerebro para la dificultad. */
export const ICONO_DIFICULTAD: LucideIcon = Brain;

export function IndicadorCarga({ nivel, enPunta = false }: { nivel: Prioridad; enPunta?: boolean }) {
  return (
    <span className="matriz-dificultad" data-nivel={nivel} data-en-punta={enPunta || undefined} aria-hidden="true">
      <ICONO_DIFICULTAD size={13} />
      <span className="semana-barras-nivel">
        <i data-lleno={nivel !== "ninguna" || undefined} />
        <i data-lleno={nivel === "media" || nivel === "alta" || undefined} />
        <i data-lleno={nivel === "alta" || undefined} />
      </span>
    </span>
  );
}

/** Alta, media, baja o ninguna, con el color de la semana (rojo, amarillo, azul). */
export function SelectorNivel({ titulo, valor, alElegir, etiquetasEnPunta = false }: { titulo: string; valor: Prioridad; alElegir: (v: Prioridad) => void; etiquetasEnPunta?: boolean }) {
  return (
    <section role="group" aria-label={titulo}>
      <h3 className={claseTituloCampo}>
        {titulo}
      </h3>
      <div className="flex gap-1">
        {PRIORIDADES.map((p) => (
          <button
            key={p.valor}
            type="button"
            aria-label={etiquetasEnPunta ? p.nombre : undefined}
            title={etiquetasEnPunta ? p.nombre : undefined}
            aria-pressed={valor === p.valor}
            onClick={() => alElegir(p.valor)}
            className={`flex flex-1 items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-xs ${valor === p.valor ? "border-acento bg-acento-suave font-medium" : "border-borde hover:bg-suave"}`}
          >
            {etiquetasEnPunta ? <IndicadorCarga nivel={p.valor} enPunta /> : (
              <>
                <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="currentColor" style={{ color: COLOR_NIVEL[p.valor] }}>
                  <rect x="1" y="1" width="1.5" height="10" />
                  <rect x="2.5" y="1" width="8.5" height="7" />
                </svg>
                {p.nombre}
              </>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}

export function CampoDuracion({ minutos, alCambiar }: { minutos: number | null; alCambiar: (minutos: number | null) => void }) {
  const [unidad, setUnidad] = useState(minutos === null || (minutos >= 60 && minutos % 15 === 0) ? "horas" : "minutos");
  const [cantidad, setCantidad] = useState(minutos === null ? "" : String(unidad === "horas" ? minutos / 60 : minutos));

  return (
    <fieldset className="min-w-0">
      <legend className={claseTituloCampo}>Tiempo estimado</legend>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(7rem,auto)] gap-2">
        <input type="number" min={unidad === "horas" ? 0.01 : 1} step={unidad === "horas" ? "any" : 1}
          aria-label="Tiempo estimado" placeholder="Sin duración" value={cantidad} className={claseCampo}
          onChange={(evento) => {
            const valor = evento.target.value;
            setCantidad(valor);
            if (!valor) {
              alCambiar(null);
              return;
            }
            const total = Math.round(Number(valor) * (unidad === "horas" ? 60 : 1));
            if (evento.target.validity.valid && Number.isSafeInteger(total) && total > 0) alCambiar(total);
          }} />
        <select aria-label="Unidad de tiempo" value={unidad} className={claseCampo}
          onChange={(evento) => {
            const nuevaUnidad = evento.target.value;
            setUnidad(nuevaUnidad);
            setCantidad(minutos === null ? "" : String(nuevaUnidad === "horas" ? Math.round(minutos / 60 * 10000) / 10000 : minutos));
          }}>
          <option value="minutos">Minutos</option>
          <option value="horas">Horas</option>
        </select>
      </div>
    </fieldset>
  );
}

/** La etiqueta de la índole (el ámbito): se elige una; tocarla otra vez la quita. */
export function SelectorIndole({ valor, alElegir }: { valor: string | null; alElegir: (clave: string | null) => void }) {
  const etiquetas = useTienda((s) => s.etiquetas);
  return (
    <section role="group" aria-label="Índole">
      <h3 className={claseTituloCampo}>Índole</h3>
      {etiquetas.length === 0 ? (
        <p className="text-xs text-tenue">Crea etiquetas desde el menú, en Etiquetas.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {etiquetas.map((e) => {
            const elegida = valor === e.nombre;
            return (
              <button
                key={e.nombre}
                type="button"
                aria-pressed={elegida}
                onClick={() => alElegir(elegida ? null : e.nombre)}
                className="rounded-full border px-2.5 py-1 text-xs font-medium"
                style={{
                  color: e.color,
                  borderColor: elegida ? e.color : `color-mix(in srgb, ${e.color} 35%, transparent)`,
                  background: elegida ? `color-mix(in srgb, ${e.color} 18%, transparent)` : "transparent",
                }}
              >
                {e.nombreVisible}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function CampoNotas({ valor, alCambiar }: { valor: string; alCambiar: (v: string) => void }) {
  return (
    <label className="block text-xs text-tenue">
      <span className={`${claseTituloCampo} block`}>Notas</span>
      <textarea aria-label="Notas" rows={2} className={`${claseCampo} resize-y`} placeholder="Escribe aquí tus notas" value={valor} onChange={(e) => alCambiar(e.target.value)} />
    </label>
  );
}

export function conNuevaSubtarea(subtareas: Subtarea[], texto: string): Subtarea[] {
  const titulo = texto.trim();
  return titulo ? [...subtareas, { id: nuevoId(), titulo, estado: "pendiente", orden: subtareas.length }] : subtareas;
}

export function EditorSubtareas({ subtareas, alCambiar, nueva, setNueva }: {
  subtareas: Subtarea[];
  alCambiar: (s: Subtarea[]) => void;
  nueva: string;
  setNueva: (texto: string) => void;
}) {
  const cambiar = (id: string, cambios: Partial<Subtarea>) => alCambiar(subtareas.map((s) => (s.id === id ? { ...s, ...cambios } : s)));

  const agregar = () => {
    if (!nueva.trim()) return;
    alCambiar(conNuevaSubtarea(subtareas, nueva));
    setNueva("");
  };
  const alPulsar = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    e.stopPropagation();
    agregar();
  };

  return (
    <section>
      <h3 className={claseTituloCampo}>Subtareas</h3>
      <ul className="space-y-1">
        {subtareas.map((s) => {
          const hecha = s.estado === "completada";
          return (
            <li key={s.id} className="group flex items-center gap-2">
              <button
                type="button"
                role="checkbox"
                aria-checked={hecha}
                aria-label={`Completar subtarea: ${s.titulo}`}
                className={`flex size-7 sm:size-4 shrink-0 items-center justify-center rounded border ${hecha ? "border-acento bg-acento" : "border-tenue"}`}
                onClick={() => cambiar(s.id, { estado: hecha ? "pendiente" : "completada" })}
              >
                {hecha && <Check size={11} strokeWidth={3} className="text-sobre-acento" />}
              </button>
              <input
                aria-label="Título de la subtarea"
                className={`min-w-0 flex-1 bg-transparent text-sm outline-none ${hecha ? "text-tenue line-through" : ""}`}
                value={s.titulo}
                onChange={(e) => cambiar(s.id, { titulo: e.target.value })}
              />
              <button type="button" aria-label={`Quitar subtarea: ${s.titulo}`} className="p-3 sm:p-1 text-tenue hover:text-peligro" onClick={() => alCambiar(subtareas.filter((x) => x.id !== s.id))}>
                <X size={14} />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-1.5 flex items-center gap-2">
        <input aria-label="Nueva subtarea" enterKeyHint="done" className={`${claseCampo} min-w-0 flex-1`} placeholder="Nueva subtarea" value={nueva} onChange={(e) => setNueva(e.target.value)} onKeyDown={alPulsar} />
        <button type="button" aria-label="Añadir subtarea" disabled={!nueva.trim()} onClick={agregar} className="rounded-lg bg-acento p-3 sm:p-2 text-sobre-acento disabled:opacity-40"><Plus size={16} /></button>
      </div>
    </section>
  );
}

/** Borde y fondo de un evento: su color elegido o el morado de siempre. */
export function estiloEvento(color?: string | null): CSSProperties {
  return color ? { borderColor: color, background: `color-mix(in srgb, ${color} 18%, transparent)` } : { borderColor: "var(--evento)", background: "var(--evento-suave)" };
}

/** Color del evento: morado (por defecto), uno de la lista o cualquiera con el mismo selector de los hábitos. */
export function SelectorColorEvento({ valor, alElegir }: { valor: string | null; alElegir: (color: string | null) => void }) {
  const opciones: { color: string | null; nombre: string }[] = [{ color: null, nombre: "Morado (por defecto)" }, ...COLORES_ETIQUETA.map((c) => ({ color: c, nombre: c }))];
  const personalizado = valor !== null && !COLORES_ETIQUETA.includes(valor);
  const [abierto, setAbierto] = useState(false);
  return (
    <section role="radiogroup" aria-label="Color del evento">
      <h3 className={claseTituloCampo}>Color</h3>
      <div className="flex flex-wrap items-center gap-1.5">
        {opciones.map((o) => {
          const elegido = valor === o.color;
          return (
            <button
              key={o.color ?? "morado"}
              type="button"
              role="radio"
              aria-checked={elegido}
              aria-label={o.nombre}
              title={o.nombre}
              onClick={() => alElegir(o.color)}
              className={`h-6 w-6 rounded-full ${elegido ? "ring-2 ring-texto ring-offset-2 ring-offset-panel" : ""}`}
              style={{ background: o.color ?? "var(--evento)" }}
            />
          );
        })}
        {/* El color a elección ya elegido se ve como un círculo más; el multicolor queda siempre a la vista. */}
        {personalizado && <span role="radio" aria-checked aria-label={`Color elegido ${valor}`} title="Color elegido" className="h-6 w-6 rounded-full ring-2 ring-texto ring-offset-2 ring-offset-panel" style={{ background: valor }} />}
        <button
          type="button"
          aria-label="Otro color"
          aria-expanded={abierto}
          aria-pressed={personalizado}
          title="Otro color"
          onClick={() => setAbierto((a) => !a)}
          className="h-6 w-6 rounded-full border border-borde"
          style={{ background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }}
        />
      </div>
      {abierto && <PanelColor valor={valor ?? "#9b5cd6"} alCambiar={alElegir} />}
    </section>
  );
}

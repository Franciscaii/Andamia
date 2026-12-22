import { IconoFechaFlexible, tieneFechaFlexible } from "../componentes/FilaTarea";
import { EnlaceAjustesWidget } from "../componentes/EnlaceAjustesWidget";
import { useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type KeyboardEvent as EventoTeclado, type PointerEvent as EventoPuntero } from "react";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CalendarDays, Check, Plus } from "lucide-react";
import { format } from "date-fns";
import { colisionTareasEnZonas } from "../componentes/colision";
import { IndicadorCarga } from "../componentes/CamposTarea";
import { FiltrosTareas } from "../componentes/FiltrosTareas";
import { useTienda } from "../datos/tienda";
import { fechaDeTarea } from "../logica/fechas";
import { dificultadDe } from "../logica/semana";
import { textoSobre } from "../logica/temas";
import { ordenEntre } from "../logica/vistas";
import { CUADRANTES, prioridadDeCuadrante, repartirEnCuadrantes, type Cuadrante, type FiltrosMatriz, type IdCuadrante } from "../logica/matriz";
import { irA } from "../logica/ruta";
import { acotar, guardarDivision, leerDivision, type DivisionMatriz } from "../logica/divisionMatriz";
import type { Prioridad, Tarea } from "../modelos/tipos";
import { WIDGET_ACTUAL } from "../logica/widgetEscritorio";
import { DialogoNuevo } from "./VistaSemana";

/** Widget Matriz del PC: siempre los 4 cuadrantes a la vista (2×2), cada uno con su propio desplazamiento. */
const EN_WIDGET = WIDGET_ACTUAL?.id === "matriz";

const SECCION = { tipo: "matriz" } as const;

const esCuadrante = (id: string) => CUADRANTES.some((c) => c.id === id);
const colision = colisionTareasEnZonas(esCuadrante);
function TarjetaMatriz({ tarea, abierta, cuadrante }: { tarea: Tarea; abierta: boolean; cuadrante: IdCuadrante }) {
  const { attributes, listeners, setNodeRef, isDragging, transform, transition } = useSortable({ id: tarea.id, data: { cuadrante } });
  return (
    <li ref={setNodeRef} onPointerDown={(e) => listeners?.onPointerDown?.(e)} data-testid="fila-tarea" className="min-w-0" style={{ opacity: isDragging ? 0.35 : 1, transform: CSS.Translate.toString(transform), transition }}>
      <FichaMatriz tarea={tarea} abierta={abierta} asa={{ ...attributes, onKeyDown: (e) => listeners?.onKeyDown?.(e) }} />
    </li>
  );
}

function FichaMatriz({ tarea, abierta = false, asa }: { tarea: Tarea; abierta?: boolean; asa?: HTMLAttributes<HTMLButtonElement> }) {
  const completar = useTienda((s) => s.completarTarea);
  const etiquetas = useTienda((s) => s.etiquetas);
  const fecha = fechaDeTarea(tarea);
  const dificultad = dificultadDe(tarea);
  const hecha = tarea.estado === "completada";
  const titulo = tarea.titulo || "Sin título";
  return (
    <article className="matriz-ficha cursor-grab select-none" data-abierta={abierta || undefined}>
      {asa ? <button type="button" {...asa} className="matriz-cinta" aria-label={`Mover ${titulo}`} /> : <span className="matriz-cinta" aria-hidden />}
      <div className="matriz-ficha-meta">
        {fecha && <time className="matriz-fecha" dateTime={format(fecha, "yyyy-MM-dd")} title={format(fecha, "dd/MM/yy")}><CalendarDays size={11} aria-hidden /><span>{format(fecha, "dd/MM/yy")}</span></time>}
        {dificultad !== "ninguna" && (
          <span className="ml-auto inline-flex shrink-0" title={`Dificultad ${dificultad}`}>
            <span className="sr-only">Dificultad {dificultad}</span>
            <IndicadorCarga nivel={dificultad} enPunta />
          </span>
        )}
      </div>
      <div className="matriz-ficha-titulo">
        <button type="button" className="matriz-casilla" onPointerDown={(e) => e.stopPropagation()} role="checkbox" aria-checked={hecha} aria-label={`Completar: ${titulo}`} onClick={() => void completar(tarea.id, !hecha)}>{hecha && <Check size={12} />}</button>
        <button type="button" title={EN_WIDGET ? titulo : undefined} className={`min-w-0 text-left ${EN_WIDGET ? "line-clamp-2" : ""} ${asa ? "cursor-grab touch-none" : ""}`} onClick={() => irA(SECCION, tarea.id)}>{titulo}</button>
      </div>
      {(tarea.etiquetas.length > 0 || tieneFechaFlexible(tarea)) && <div className="matriz-ficha-etiquetas">
        {tieneFechaFlexible(tarea) && <IconoFechaFlexible />}
        {tarea.etiquetas.map((id) => {
          const etiqueta = etiquetas.find((item) => item.nombre === id);
          const color = etiqueta?.color ?? "#636979";
          return <span key={id} title={etiqueta?.nombreVisible ?? id} className="truncate" style={{ backgroundColor: color, color: textoSobre(color) }}>{etiqueta?.nombreVisible ?? id}</span>;
        })}
      </div>}
    </article>
  );
}

/** Selector de etiqueta del celular: en vez de la ventana del sistema, una lista propia debajo del botón. */
function ZonaCuadrante({ numero, cuadrante, tareas, tareaAbierta, alAnadir, clase = "" }: { clase?: string; numero: number; cuadrante: Cuadrante; tareas: Tarea[]; tareaAbierta: string | null; alAnadir: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: cuadrante.id });

  return (
    <section ref={setNodeRef} aria-label={cuadrante.nombre} data-testid="cuadrante" data-cuadrante={cuadrante.id} data-arrastre={isOver || undefined} className={`matriz-cuadrante flex min-w-0 flex-col ${EN_WIDGET ? "min-h-0" : "min-h-64 lg:min-h-0"} ${clase}`}>
      <header className="matriz-cuadrante-cabecera">
        <span aria-hidden className="matriz-numero">
          {numero}
        </span>
        <h2 className="min-w-0 text-base font-extrabold lg:text-xl">{cuadrante.nombre}</h2>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
          <SortableContext id={cuadrante.id} items={tareas.map((t) => t.id)} strategy={rectSortingStrategy}>
            <ul className="matriz-fichas">
              {tareas.map((t) => (
                <TarjetaMatriz key={t.id} tarea={t} abierta={t.id === tareaAbierta} cuadrante={cuadrante.id} />
              ))}
              <li className="min-w-0">
                  <button type="button" className="matriz-anadir" aria-haspopup="dialog" aria-label={`Añadir tarea en ${cuadrante.nombre}`} onClick={alAnadir}>
                    <span><Plus size={16} aria-hidden /></span>Añadir tarea
                  </button>
              </li>
            </ul>
          </SortableContext>
      </div>
    </section>
  );
}

/** Lugar de cada cuadrante en la grilla del computador (columnas y filas 1 y 3; la 2 es el borde). */
const LUGAR = EN_WIDGET
  ? ["col-start-1 row-start-1", "col-start-3 row-start-1", "col-start-1 row-start-3", "col-start-3 row-start-3"]
  : ["lg:col-start-1 lg:row-start-1", "lg:col-start-3 lg:row-start-1", "lg:col-start-1 lg:row-start-3", "lg:col-start-3 lg:row-start-3"];

/** Borde entre cuadrantes: se arrastra para cambiar el tamaño; doble clic vuelve a mitad y mitad. */
function BordeMatriz({ eje, valor, alCambiar, alSoltar }: { eje: "columna" | "fila"; valor: number; alCambiar: (x: number) => void; alSoltar: () => void }) {
  const tomado = useRef(false);
  const vertical = eje === "columna";
  const posicion = (e: EventoPuntero) => {
    const grilla = (e.currentTarget as HTMLElement).parentElement!;
    const r = grilla.getBoundingClientRect();
    const st = getComputedStyle(grilla);
    if (vertical) {
      const ini = r.left + parseFloat(st.paddingLeft);
      return (e.clientX - ini) / (r.width - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight));
    }
    const ini = r.top + parseFloat(st.paddingTop);
    return (e.clientY - ini) / (r.height - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom));
  };
  const tecla = (e: EventoTeclado) => {
    const menos = vertical ? "ArrowLeft" : "ArrowUp";
    const mas = vertical ? "ArrowRight" : "ArrowDown";
    if (e.key !== menos && e.key !== mas) return;
    e.preventDefault();
    alCambiar(acotar(valor + (e.key === mas ? 0.05 : -0.05)));
    alSoltar();
  };
  return (
    <div
      role="separator"
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-label={vertical ? "Ancho de las columnas" : "Alto de las filas"}
      aria-valuenow={Math.round(valor * 100)}
      aria-valuemin={20}
      aria-valuemax={80}
      title="Arrastra para cambiar el tamaño. Doble clic: mitad y mitad."
      tabIndex={0}
      data-testid={vertical ? "borde-columnas" : "borde-filas"}
      className={`group touch-none outline-none ${EN_WIDGET ? "flex" : "hidden lg:flex"} ${vertical ? "col-start-2 row-span-3 row-start-1 cursor-col-resize justify-center" : "col-span-3 col-start-1 row-start-2 cursor-row-resize items-center"}`}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        tomado.current = true;
      }}
      onPointerMove={(e) => {
        if (tomado.current) alCambiar(acotar(posicion(e)));
      }}
      onPointerUp={() => {
        if (!tomado.current) return;
        tomado.current = false;
        alSoltar();
      }}
      onLostPointerCapture={() => {
        if (!tomado.current) return;
        tomado.current = false;
        alSoltar();
      }}
      onDoubleClick={() => {
        alCambiar(0.5);
        alSoltar();
      }}
      onKeyDown={tecla}
    >
      <span className={`rounded-full bg-transparent transition-colors group-hover:bg-acento/60 group-focus-visible:bg-acento ${vertical ? "my-3 w-0.5" : "mx-3 h-0.5 w-full"}`} />
    </div>
  );
}

export function VistaMatriz({ tareaAbierta }: { tareaAbierta: string | null }) {
  const tareas = useTienda((s) => s.tareas);
  const listas = useTienda((s) => s.listas);
  const etiquetas = useTienda((s) => s.etiquetas);
  const actualizarTarea = useTienda((s) => s.actualizarTarea);
  const reordenar = useTienda((s) => s.reordenar);
  const listaId: string | null = null;
  const [etiqueta, setEtiqueta] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<NonNullable<FiltrosMatriz["periodo"]> | null>(null);
  const [dificultad, setDificultad] = useState<Prioridad | null>(null);
  const [creando, setCreando] = useState<Cuadrante | null>(null);
  const [activa, setActiva] = useState<Tarea | null>(null);
  const [division, setDivision] = useState<DivisionMatriz>(leerDivision);
  const actual = useRef(division);
  actual.current = division;
  const cambiar = (eje: keyof DivisionMatriz) => (x: number) => {
    actual.current = { ...actual.current, [eje]: x };
    setDivision(actual.current);
  };
  const soltar = () => guardarDivision(actual.current);
  const tamanos = {
    "--mc1": `${division.columna}fr`,
    "--mc2": `${1 - division.columna}fr`,
    "--mf1": `${division.fila}fr`,
    "--mf2": `${1 - division.fila}fr`,
  } as CSSProperties;

  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const reparto = useMemo(() => repartirEnCuadrantes(tareas, listas, { listaId, etiqueta, periodo, dificultad }), [tareas, listas, listaId, etiqueta, periodo, dificultad]);

  // Soltar sobre otra tarea del mismo cuadrante la sube o la baja; en otro cuadrante, le cambia la importancia
  // y la deja justo antes de la tarea sobre la que cayó.
  const alSoltar = ({ active, over }: DragEndEvent) => {
    setActiva(null);
    if (!over || active.id === over.id) return;
    const tarea = tareas.find((t) => t.id === active.id);
    if (!tarea) return;
    const sobreId = String(over.id);
    const destino = (esCuadrante(sobreId) ? sobreId : over.data.current?.cuadrante) as IdCuadrante | undefined;
    if (!destino) return;
    const lista = reparto[destino];
    if (lista.some((t) => t.id === tarea.id)) {
      if (esCuadrante(sobreId)) return;
      const ids = lista.map((t) => t.id);
      void reordenar(arrayMove(ids, ids.indexOf(tarea.id), ids.indexOf(sobreId)), tarea.id);
      return;
    }
    const indice = esCuadrante(sobreId) ? lista.length : lista.findIndex((t) => t.id === sobreId);
    const orden = ordenEntre(indice > 0 ? lista[indice - 1].orden : null, indice < lista.length ? lista[indice].orden : null);
    actualizarTarea(tarea.id, { prioridad: prioridadDeCuadrante(destino), ...(orden !== null ? { orden } : {}) });
  };

  return (
    <div className="matriz-vista flex min-h-0 flex-1 flex-col" data-widget-matriz={EN_WIDGET || undefined}>
      {/* En el widget: compacto y con la esquina derecha libre para el botón del widget. */}
      <header className={EN_WIDGET ? "matriz-widget-cabecera" : "flex flex-wrap items-center gap-2 px-5 pt-5 pb-3"}>
        <h1 className={EN_WIDGET ? "sr-only" : "text-xl font-semibold"}>Tablero de prioridades</h1>
        <div className={EN_WIDGET ? "matriz-widget-filtros" : "flex flex-wrap gap-2 sm:ml-auto"}>
          <FiltrosTareas etiquetas={etiquetas} periodo={periodo} setPeriodo={setPeriodo} dificultad={dificultad} setDificultad={setDificultad} etiqueta={etiqueta} setEtiqueta={setEtiqueta} />
        </div>
      </header>
      <DndContext
        sensors={sensores}
        collisionDetection={colision}
        onDragStart={({ active }) => setActiva(tareas.find((t) => t.id === active.id) ?? null)}
        onDragEnd={alSoltar}
        onDragCancel={() => setActiva(null)}
        accessibility={{
          screenReaderInstructions: { draggable: "Pulsa Espacio para tomar la tarea, usa las flechas para subirla, bajarla o llevarla a otro cuadrante y Espacio para soltarla. Esc cancela." },
          announcements: { onDragStart: () => "Tarea tomada.", onDragOver: () => "", onDragEnd: () => "Tarea soltada.", onDragCancel: () => "Movimiento cancelado." },
        }}
      >
        <div className={EN_WIDGET ? "min-h-0 flex flex-1" : "matriz-marco matriz-contenido min-h-0 flex-1 px-5 pb-5 lg:pb-1"} style={tamanos}>
        <div
          className={
            EN_WIDGET
              ? "matriz-tablero grid min-h-0 flex-1 grid-cols-[minmax(0,var(--mc1))_8px_minmax(0,var(--mc2))] grid-rows-[minmax(0,var(--mf1))_8px_minmax(0,var(--mf2))] overflow-hidden px-2 pb-2"
              : "matriz-tablero grid min-h-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,var(--mc1))_12px_minmax(0,var(--mc2))] lg:grid-rows-[minmax(0,var(--mf1))_12px_minmax(0,var(--mf2))] lg:gap-0"
          }
        >
          {CUADRANTES.map((c, i) => (
            <ZonaCuadrante key={c.id} clase={LUGAR[i]} numero={i + 1} cuadrante={c} tareas={reparto[c.id]} tareaAbierta={tareaAbierta} alAnadir={() => setCreando(c)} />
          ))}
          <BordeMatriz eje="columna" valor={division.columna} alCambiar={cambiar("columna")} alSoltar={soltar} />
          <BordeMatriz eje="fila" valor={division.fila} alCambiar={cambiar("fila")} alSoltar={soltar} />
        </div>
        </div>
        <DragOverlay dropAnimation={null}>
          {activa && (
            <div className="w-40" data-cuadrante={CUADRANTES.find((c) => c.prioridad === activa.prioridad)?.id}>
              <FichaMatriz tarea={activa} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
      {creando && <DialogoNuevo tipo="tarea" dia={new Date()} prioridadInicial={creando.prioridad} dificultadInicial={dificultad ?? "ninguna"} indoleInicial={etiqueta} alCerrar={() => setCreando(null)} />}
      {!EN_WIDGET && <EnlaceAjustesWidget id="matriz" clase="hidden lg:block px-5 pt-1 pb-2" />}
    </div>
  );
}

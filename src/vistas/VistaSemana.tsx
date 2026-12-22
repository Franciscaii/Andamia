import { IconoFechaFlexible, tieneFechaFlexible } from "../componentes/FilaTarea";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as EventoPuntero, type FormEvent, type HTMLAttributes, type ReactNode } from "react";
import { EnlaceAjustesWidget } from "../componentes/EnlaceAjustesWidget";
import { DialogoCiudadClima, DialogoDetalleClima, IconoClima, ResumenClima, TemperaturasClima } from "../componentes/ClimaSemana";
import { useClimaSemana } from "../logica/climaSemana";
import { SelectorFechaFlexible } from "../componentes/CalendarioRangoTarea";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CampoDuracion, CampoNotas, claseTituloCampo, conNuevaSubtarea, EditorSubtareas, estiloEvento, ICONO_DIFICULTAD, SelectorColorEvento, SelectorIndole, SelectorNivel } from "../componentes/CamposTarea";
import { addDays, addMonths, format, isSameDay, isSameMonth, parseISO, startOfMonth } from "date-fns";
import { es } from "../logica/idioma";
import { lanzarConfeti } from "../logica/confeti";
import { CalendarClock, Check, CheckSquare, ClipboardCheck, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Flame, GripVertical, AlarmClock, Pencil, Plus } from "lucide-react";
import { claseBoton, claseBotonPrincipal, claseCampo, Modal } from "../componentes/Modal";
import { DialogoHabito } from "./VistaHabitos";
import { COLOR_HECHA, COLOR_NIVEL } from "../componentes/FilaTarea";
import { colisionTareasEnZonas } from "../componentes/colision";
import { venceEnDia } from "../logica/calendario";
import { ordenEntre } from "../logica/vistas";
import { useTienda } from "../datos/tienda";
import { fechaDeTarea, tareaAtrasada } from "../logica/fechas";
import { useHoyLocal } from "../logica/useHoyLocal";
import { alternarTarea, hashDe, irA, type Seccion } from "../logica/ruta";
import { habitosDelDia } from "../logica/habitos";
import { contenidoDelDia, dificultadDe, diasDeSemana, hayTareaPendienteElDia, nombreCortoDia, tituloDelDia, alternarFiltroSemana, type FiltroSemana } from "../logica/semana";
import { pesosAutomaticos } from "../logica/anchosSemana";
import { WIDGET_ACTUAL } from "../logica/widgetEscritorio";
import type { Prioridad, Subtarea, Tarea } from "../modelos/tipos";

const SECCION: Seccion = { tipo: "vista", vista: "semana" };
const PREFIJO_EVENTO = "evento:";

const NOMBRE_NIVEL: Record<Prioridad, string> = { alta: "Alta", media: "Media", baja: "Baja", ninguna: "" };

export const FILTROS: { id: FiltroSemana; nombre: string }[] = [
  { id: "tareas", nombre: "Tareas" },
  { id: "eventos", nombre: "Eventos" },
  { id: "habitos", nombre: "Hábitos" },
  { id: "todos", nombre: "Todos" },
];

function hora(t: Tarea): string {
  const fecha = fechaDeTarea(t);
  return fecha && !t.todoElDia ? format(fecha, "HH:mm") : "";
}

export function FilaEvento({ evento, abierta, arrastre }: { evento: Tarea; abierta: boolean; arrastre?: { ref: (n: HTMLElement | null) => void; alPresionar?: (e: EventoPuntero) => void; arrastrando: boolean } }) {
  return (
    <li ref={arrastre?.ref} className={arrastre?.arrastrando ? "opacity-30" : ""}>
      <button
        type="button"
        data-testid="fila-evento"
        title={arrastre ? "Toca para abrir; arrastra para llevarlo a otro día" : undefined}
        onClick={() => alternarTarea(SECCION, evento.id)}
        onPointerDown={arrastre?.alPresionar}
        className={`flex w-full items-center gap-2 rounded-md border-l-4 px-3 py-1.5 text-left text-sm ${arrastre ? "cursor-grab touch-none" : ""} ${abierta ? "ring-2 ring-acento" : ""}`}
        style={{ ...estiloEvento(evento.colorEvento),
          "--color-evento-semana": evento.colorEvento ?? "var(--evento)",
          "--texto-evento-semana": evento.colorEvento && !colorOscuro(evento.colorEvento) ? "#172033" : "#fff",
        } as CSSProperties}
      >
        <span className="min-w-0 flex-1 truncate font-medium">{evento.titulo || "Sin título"}</span>
        {hora(evento) && <span className="shrink-0 text-xs text-tenue tabular-nums">{hora(evento)}</span>}
      </button>
    </li>
  );
}

/** Evento de la Semana que se arrastra entero a otro día; un toque sin mover lo abre. */
function EventoArrastrable({ evento, abierta, dia }: { evento: Tarea; abierta: boolean; dia: string }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: PREFIJO_EVENTO + evento.id, data: { dia, evento: true } });
  return <FilaEvento evento={evento} abierta={abierta} arrastre={{ ref: setNodeRef, alPresionar: listeners?.onPointerDown as ((e: EventoPuntero) => void) | undefined, arrastrando: isDragging }} />;
}

interface Arrastre {
  ref: (n: HTMLElement | null) => void;
  estilo: CSSProperties;
  asa: HTMLAttributes<HTMLButtonElement>;
  /** En el celular: mantener presionada cualquier parte de la fila también la toma. */
  fila?: HTMLAttributes<HTMLLIElement>;
  arrastrando: boolean;
}

function FilaTareaSemana({ tarea, abierta, hoy, arrastre, estrecha = false }: { tarea: Tarea; abierta: boolean; hoy: Date; arrastre?: Arrastre; estrecha?: boolean }) {
  const completarTarea = useTienda((s) => s.completarTarea);
  const etiquetas = useTienda((s) => s.etiquetas);
  const hecha = tarea.estado === "completada";
  // Casilla: color de la importancia. Insignia de abajo: dificultad.
  const dificultad = dificultadDe(tarea);
  const colorCasilla = hecha ? COLOR_HECHA : COLOR_NIVEL[tarea.prioridad];
  const atrasada = tareaAtrasada(tarea, hoy);
  const etiqueta = tarea.etiquetas[0] ? etiquetas.find((e) => e.nombre === tarea.etiquetas[0]) : undefined;
  const pildora = etiqueta && (
    <span
      className={`truncate rounded-full border px-2 py-0.5 text-xs font-medium ${estrecha ? "max-w-full leading-4" : "max-w-[40%] shrink-0"}`}
      style={{ "--color-etiqueta-semana": etiqueta.color, color: etiqueta.color, borderColor: etiqueta.color, background: `color-mix(in srgb, ${etiqueta.color} 14%, transparent)` } as CSSProperties}
    >
      {etiqueta.nombreVisible}
    </span>
  );

  return (
    <li
      ref={arrastre?.ref}
      style={arrastre?.estilo}
      {...arrastre?.fila}
      data-testid="fila-tarea"
      className={`semana-tarea flex items-start gap-2.5 rounded-lg py-2 ${arrastre ? "cursor-grab pr-2 pl-0.5 select-none [-webkit-touch-callout:none]" : "px-2"} ${abierta ? "bg-acento-suave" : "hover:bg-suave"} ${arrastre?.arrastrando ? "relative z-10 bg-panel shadow-lg" : ""}`}
    >
      {arrastre && (
        <button type="button" aria-label={`Mover ${tarea.titulo}`} title="Arrastra para subir o bajar" className="-mr-1.5 shrink-0 cursor-grab touch-none rounded p-0.5 leading-none text-tenue opacity-60 hover:opacity-100" {...arrastre.asa}>
          <GripVertical size={16} />
        </button>
      )}
      <button
        type="button"
        role="checkbox"
        aria-checked={hecha}
        aria-label={hecha ? `Marcar como pendiente: ${tarea.titulo}` : `Completar: ${tarea.titulo}`}
        title={tarea.prioridad !== "ninguna" ? `Importancia ${NOMBRE_NIVEL[tarea.prioridad].toLowerCase()}` : "Sin importancia"}
        onClick={() => void completarTarea(tarea.id, !hecha)}
        style={{ borderColor: colorCasilla, background: hecha ? colorCasilla : undefined }}
        // Alineada con la primera línea del título (text-sm: 20 px de alto).
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded border-2"
      >
        {hecha && <Check size={13} strokeWidth={3} className="text-white" />}
      </button>
      <button type="button" onClick={() => alternarTarea(SECCION, tarea.id)} className="min-w-0 flex-1 text-left">
        <span className={`block text-sm break-words ${hecha ? "text-tenue line-through" : ""}`}>{tarea.titulo || "Sin título"}</span>
        {(dificultad !== "ninguna" || hora(tarea) || atrasada || (estrecha && (pildora || tieneFechaFlexible(tarea)))) && (
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
            {dificultad !== "ninguna" && (
              <span
                data-testid="dificultad"
                title={`Dificultad ${NOMBRE_NIVEL[dificultad].toLowerCase()}`}
                className="inline-flex items-center gap-0.5 rounded-sm border-l-[3px] px-1.5 leading-4 font-medium"
                style={{ borderColor: COLOR_NIVEL[dificultad], background: `color-mix(in srgb, ${COLOR_NIVEL[dificultad]} 22%, transparent)` }}
              >
                <ICONO_DIFICULTAD size={11} aria-hidden style={{ color: COLOR_NIVEL[dificultad] }} />
                <span className="semana-dificultad-nombre">{NOMBRE_NIVEL[dificultad]}</span>
              </span>
            )}
            {hora(tarea) && <span className="text-tenue tabular-nums">{hora(tarea)}</span>}
            {atrasada && <span className="semana-atrasada-texto font-medium text-peligro">Atrasada</span>}
            {estrecha && tieneFechaFlexible(tarea) && <IconoFechaFlexible />}
            {estrecha && pildora}
          </span>
        )}
        {!estrecha && (pildora || atrasada || tieneFechaFlexible(tarea)) && <span className="semana-etiqueta-inferior hidden">
          {atrasada && <span className="semana-atrasada" title="Atrasada" aria-label="Atrasada"><AlarmClock size={17} aria-hidden />!</span>}
          {tieneFechaFlexible(tarea) && <IconoFechaFlexible />}
          {pildora}
        </span>}
      </button>
      {!estrecha && pildora && <span className="semana-etiqueta-lateral contents">{pildora}</span>}
      {!hecha && dificultad !== "ninguna" && (
        <span className="semana-nivel-movil hidden" data-nivel={dificultad} style={{ "--color-dificultad": COLOR_NIVEL[dificultad] } as CSSProperties} aria-hidden>
          <ICONO_DIFICULTAD size={15} />
          <span className="semana-barras-nivel">
            {[1, 2, 3].map((nivel) => <i key={nivel} data-lleno={nivel <= (dificultad === "alta" ? 3 : dificultad === "media" ? 2 : 1) ? "" : undefined} />)}
          </span>
        </span>
      )}
    </li>
  );
}

const claveDia = (d: Date) => format(d, "yyyy-MM-dd");
const ZONA_DIA = "dia:";
const esZonaDia = (id: string) => id.startsWith(ZONA_DIA);

function FilaOrdenableSemana({ tarea, abierta, hoy, estrecha, dia }: { tarea: Tarea; abierta: boolean; hoy: Date; estrecha: boolean; dia: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: tarea.id, data: { dia } });
  // El asa se toma al instante (ratón, teclado); con el dedo, también toda la fila tras mantenerla presionada.
  const { onTouchStart, ...resto } = listeners ?? {};
  // Con el ratón también se toma desde cualquier parte de la fila (no solo desde los seis puntos); un clic sin mover sigue abriendo o completando.
  const alPresionarFila = (e: EventoPuntero<HTMLLIElement>) => {
    if (e.pointerType !== "mouse") return;
    (listeners?.onPointerDown as ((ev: EventoPuntero<HTMLLIElement>) => void) | undefined)?.(e);
  };
  return (
    <FilaTareaSemana
      tarea={tarea}
      abierta={abierta}
      hoy={hoy}
      estrecha={estrecha}
      arrastre={{
        ref: setNodeRef,
        estilo: { transform: CSS.Translate.toString(transform), transition },
        asa: { ...attributes, ...resto, onTouchStart: (e) => e.stopPropagation() },
        fila: { onTouchStart: onTouchStart as HTMLAttributes<HTMLLIElement>["onTouchStart"], onPointerDown: alPresionarFila },
        arrastrando: isDragging,
      }}
    />
  );
}

/** Pendientes del día: se suben o bajan arrastrando el asa (o con Espacio y las flechas), o se llevan a otro día. */
function PendientesOrdenables({ tareas, tareaAbierta, hoy, dia, estrecha = false }: { tareas: Tarea[]; tareaAbierta: string | null; hoy: Date; dia: string; estrecha?: boolean }) {
  return (
    <SortableContext id={`lista:${dia}`} items={tareas.map((t) => t.id)} strategy={verticalListSortingStrategy}>
      <ul aria-label="Tareas" className="mt-2">
        {tareas.map((t) => (
          <FilaOrdenableSemana key={t.id} tarea={t} abierta={t.id === tareaAbierta} hoy={hoy} estrecha={estrecha} dia={dia} />
        ))}
      </ul>
    </SortableContext>
  );
}

/** Un día al que se puede soltar una tarea: la columna (7 días) o el botón del día (Hoy). */
function useZonaDia(dia: Date) {
  return useDroppable({ id: ZONA_DIA + claveDia(dia) });
}

/** Arrastrar dentro de la Semana: subir o bajar en el mismo día, o llevar la tarea a otro día. */
function ArrastreSemana({ ahora, children }: { ahora: Date; children: ReactNode }) {
  const tareas = useTienda((s) => s.tareas);
  const listas = useTienda((s) => s.listas);
  const reordenar = useTienda((s) => s.reordenar);
  const actualizarTarea = useTienda((s) => s.actualizarTarea);
  const [activa, setActiva] = useState<Tarea | null>(null);
  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    // Con el dedo en cualquier parte de la fila: mantener presionado un momento (deslizar sin esperar desplaza la lista).
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const pendientesDe = (dia: string) => contenidoDelDia(tareas, listas, parseISO(dia), ahora).tareas.filter((t) => t.estado === "pendiente");

  const alSoltar = ({ active, over }: DragEndEvent) => {
    setActiva(null);
    if (!over || active.id === over.id) return;
    if (active.data.current?.evento) {
      // Un evento cambia de día y conserva su hora.
      const evento = tareas.find((t) => PREFIJO_EVENTO + t.id === active.id);
      const sobre = String(over.id);
      const destino = esZonaDia(sobre) ? sobre.slice(ZONA_DIA.length) : (over.data.current?.dia as string | undefined);
      if (evento && destino && destino !== active.data.current.dia) actualizarTarea(evento.id, venceEnDia(evento, parseISO(destino)));
      return;
    }
    const tarea = tareas.find((t) => t.id === active.id);
    const origen = active.data.current?.dia as string | undefined;
    if (!tarea || !origen) return;
    const sobreId = String(over.id);
    const destino = esZonaDia(sobreId) ? sobreId.slice(ZONA_DIA.length) : (over.data.current?.dia as string | undefined);
    if (!destino) return;
    const lista = pendientesDe(destino);
    if (destino === origen) {
      if (esZonaDia(sobreId)) return;
      const ids = lista.map((t) => t.id);
      void reordenar(arrayMove(ids, ids.indexOf(tarea.id), ids.indexOf(sobreId)), tarea.id);
      return;
    }
    // A otro día: queda justo antes de la tarea sobre la que cayó, o al final si cayó sobre el día.
    const indice = esZonaDia(sobreId) ? lista.length : Math.max(0, lista.findIndex((t) => t.id === sobreId));
    const orden = ordenEntre(indice > 0 ? lista[indice - 1].orden : null, indice < lista.length ? lista[indice].orden : null);
    actualizarTarea(tarea.id, { ...venceEnDia(tarea, parseISO(destino)), ...(orden !== null ? { orden } : {}) });
  };

  return (
    <DndContext
      sensors={sensores}
      collisionDetection={colisionTareasEnZonas(esZonaDia)}
      onDragStart={({ active }) => setActiva(tareas.find((t) => t.id === active.id || PREFIJO_EVENTO + t.id === active.id) ?? null)}
      onDragEnd={alSoltar}
      onDragCancel={() => setActiva(null)}
      accessibility={{
        screenReaderInstructions: { draggable: "Pulsa Espacio para tomar la tarea, usa las flechas para subirla, bajarla o llevarla a otro día y Espacio para soltarla. Esc cancela." },
        announcements: { onDragStart: () => "Tarea tomada.", onDragOver: () => "Tarea movida.", onDragEnd: () => "Tarea soltada.", onDragCancel: () => "Movimiento cancelado." },
      }}
    >
      {children}
      <DragOverlay dropAnimation={null}>
        {activa &&
          (activa.esEvento ? (
            <ul className="w-56 rounded-md bg-panel shadow-lg">
              <FilaEvento evento={activa} abierta={false} />
            </ul>
          ) : (
            <ul className="semana-tarea-fantasma w-64 rounded-lg border border-acento bg-panel shadow-lg">
              <FilaTareaSemana tarea={activa} abierta={false} hoy={ahora} estrecha />
            </ul>
          ))}
      </DragOverlay>
    </DndContext>
  );
}

/** Barra de avance del día: "1/4 (25%)". */
function BarraProgreso({ hechas, total, porcentaje }: { hechas: number; total: number; porcentaje: number }) {
  return (
    <div data-testid="progreso-dia" className="mt-2 flex items-center gap-3">
      <div role="progressbar" aria-label="Avance de tareas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje} className="h-2.5 flex-1 overflow-hidden rounded-full bg-suave">
        <div className="semana-avance-relleno h-full rounded-full bg-acento transition-[width]" style={{ width: `${porcentaje}%` }}>
          <span className="semana-avance-porcentaje hidden" data-sin-avance={porcentaje === 0 ? "" : undefined}>{porcentaje}%</span>
        </div>
      </div>
      <span className="shrink-0 text-xs text-tenue tabular-nums">
        <span className="semana-avance-total">{hechas}/{total} ({porcentaje}%)</span>
      </span>
    </div>
  );
}

export type TipoNuevo = "tarea" | "evento";

/**
 * Ventana para crear una tarea o un evento con todos sus datos, como la de hábitos:
 * título, fecha, (importancia y dificultad), índole, notas y subtareas.
 */
export function DialogoNuevo({ tipo, dia, alCerrar, prioridadInicial = "ninguna", dificultadInicial = "ninguna", indoleInicial = null }: { tipo: TipoNuevo; dia: Date; alCerrar: () => void; prioridadInicial?: Prioridad; dificultadInicial?: Prioridad; indoleInicial?: string | null }) {
  const crearTarea = useTienda((s) => s.crearTarea);
  const esEvento = tipo === "evento";
  const [titulo, setTitulo] = useState("");
  const [fecha, setFecha] = useState(format(dia, "yyyy-MM-dd"));
  const [fechaFija, setFechaFija] = useState(false);
  const [rango, setRango] = useState<Tarea["rangoFlexible"]>(null);
  const [rangoIncompleto, setRangoIncompleto] = useState(false);
  const [revisionFecha, setRevisionFecha] = useState(0);
  const [prioridad, setPrioridad] = useState<Prioridad>(prioridadInicial);
  const [dificultad, setDificultad] = useState<Prioridad>(dificultadInicial);
  const [duracionMinutos, setDuracionMinutos] = useState<number | null>(null);
  const [indole, setIndole] = useState<string | null>(indoleInicial);
  const [notas, setNotas] = useState("");
  const [nueva, setNueva] = useState("");
  const [subtareas, setSubtareas] = useState<Subtarea[]>([]);
  const [colorEvento, setColorEvento] = useState<string | null>(null);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!titulo.trim() || !fecha || rangoIncompleto) return;
    await crearTarea({
      titulo,
      esEvento,
      colorEvento: esEvento ? colorEvento : null,
      vence: fecha,
      fechaFija: !esEvento && fechaFija,
      rangoFlexible: rango,
      todoElDia: true,
      prioridad: esEvento ? "ninguna" : prioridad,
      dificultad: esEvento ? "ninguna" : dificultad,
      duracionMinutos: esEvento ? null : duracionMinutos,
      etiquetas: indole ? [indole] : [],
      descripcion: notas,
      subtareas: conNuevaSubtarea(subtareas, nueva),
    });
    alCerrar();
  };

  return (
    <Modal titulo={esEvento ? "Nuevo evento" : "Nueva tarea"} alCerrar={alCerrar}
      clasePanel={esEvento ? "formulario-acento-pc" : "formulario-acento-pc formulario-tarea-vertical"}>
      <form onSubmit={enviar} className={esEvento ? "space-y-4" : "space-y-2"}>
        <div className={esEvento ? "space-y-4" : "formulario-tarea-campos space-y-1"}>
          <div className={`min-w-0 ${esEvento ? "space-y-3" : "space-y-1"}`}>
            <label className="block text-xs text-tenue">
              <span className={`${claseTituloCampo} block`}>{esEvento ? "Evento" : "Tarea"}</span>
              <input
                id="entrada-rapida"
                autoFocus
                autoComplete="off"
                aria-label={esEvento ? "Añadir evento" : "Añadir tarea"}
                className={claseCampo}
                placeholder={esEvento ? "Entrevista de trabajo" : "Leer paper"}
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
              />
            </label>
            <label className="block text-xs text-tenue">
              <span className={`${claseTituloCampo} block`}>Fecha</span>
              <input type="date" required aria-label="Fecha" className={claseCampo} value={fecha} onChange={(e) => {
                setFecha(e.target.value);
                setRangoIncompleto(false);
                setRevisionFecha((actual) => actual + 1);
              }} />
            </label>
            {esEvento && <SelectorColorEvento valor={colorEvento} alElegir={setColorEvento} />}
            {!esEvento && (
                <SelectorFechaFlexible key={revisionFecha} fecha={fecha} fija={fechaFija} rango={rango}
                  alCambiar={(fija) => {
                    setFechaFija(fija);
                    if (fija) setRango(null);
                  }}
                  alRango={setRango}
                  alIncompleto={setRangoIncompleto} />
            )}
          </div>
          <div className={`min-w-0 ${esEvento ? "space-y-3" : "space-y-1"}`}>
            {!esEvento && (
              <>
                <SelectorNivel titulo="Prioridad" valor={prioridad} alElegir={setPrioridad} />
                <SelectorNivel titulo="Carga cognitiva" etiquetasEnPunta valor={dificultad} alElegir={setDificultad} />
                <CampoDuracion minutos={duracionMinutos} alCambiar={setDuracionMinutos} />
              </>
            )}
            <SelectorIndole valor={indole} alElegir={setIndole} />
            <CampoNotas valor={notas} alCambiar={setNotas} />
            <EditorSubtareas nueva={nueva} setNueva={setNueva} subtareas={subtareas} alCambiar={setSubtareas} />
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className={claseBoton} onClick={alCerrar}>
            Cancelar
          </button>
          <button type="submit" className={claseBotonPrincipal} disabled={!titulo.trim() || !fecha || rangoIncompleto}>
            {esEvento ? "Crear evento" : "Crear tarea"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Con un filtro puesto, el + crea directamente eso (sin preguntar); con "Todos" ofrece las tres opciones. */
export function MenuNuevo({ alElegir, filtros, etiqueta = "Añadir", atajo = true, pequeno = false, abrirHacia = "izquierda" }: { alElegir: (tipo: TipoNuevo | "habito") => void; filtros: readonly FiltroSemana[]; etiqueta?: string; atajo?: boolean; pequeno?: boolean; abrirHacia?: "izquierda" | "derecha" }) {
  const [abierto, setAbierto] = useState(false);
  const tipos: { filtro: FiltroSemana; tipo: TipoNuevo | "habito"; nombre: string; icono: ReactNode }[] = [
    { filtro: "tareas", tipo: "tarea", nombre: "Tarea", icono: <CheckSquare size={16} /> },
    { filtro: "eventos", tipo: "evento", nombre: "Evento", icono: <CalendarClock size={16} /> },
    { filtro: "habitos", tipo: "habito", nombre: "Hábito", icono: <Flame size={16} /> },
  ];
  const opciones = filtros.includes("todos") ? tipos : tipos.filter((o) => filtros.includes(o.filtro));
  const directo = opciones.length === 1 ? opciones[0].tipo : null;
  const nombres = new Intl.ListFormat("es", { type: "disjunction" }).format(opciones.map((o) => o.nombre.toLowerCase()));
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        data-nueva-tarea={atajo ? "" : undefined}
        aria-label={etiqueta}
        aria-haspopup={directo ? undefined : "menu"}
        aria-expanded={directo ? undefined : abierto}
        title={`Añadir ${nombres}`}
        className={`flex items-center justify-center rounded-full bg-acento text-sobre-acento hover:opacity-90 ${pequeno ? "h-6 w-6" : "h-8 w-8"}`}
        onClick={() => (directo ? alElegir(directo) : setAbierto((a) => !a))}
      >
        <Plus size={pequeno ? 15 : 18} />
      </button>
      {abierto && !directo && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setAbierto(false)} />
          <div role="menu" aria-label={etiqueta} className={`absolute ${abrirHacia === "derecha" ? "left-0" : "right-0"} z-20 mt-1 w-40 rounded-lg border border-borde bg-[var(--panel-solido)] p-1 shadow-lg`}>
            {opciones.map((o) => (
              <button
                key={o.tipo}
                type="button"
                role="menuitem"
                data-crear={o.tipo}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-suave"
                onClick={() => {
                  setAbierto(false);
                  alElegir(o.tipo);
                }}
              >
                <span className="text-tenue">{o.icono}</span>
                {o.nombre}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export type Alcance = "dia" | "semana";
const EN_WIDGET = WIDGET_ACTUAL?.id === "semana";
const CLAVE_HABITOS_HOY_SEMANA = "andamia-semana-habitos-hoy-7-dias";
type AperturaHabitosHoy = { abierto: boolean; cambiar: (abierto: boolean) => void };
// El widget recuerda "Hoy" o "7 días" aparte de la ventana grande, y parte en 7 días.
const CLAVE_ALCANCE = EN_WIDGET ? "andamia-semana-alcance-widget" : "andamia-semana-alcance";

/** La vista de 7 días es solo para pantallas de computador (1024 px o más). */
const CONSULTA_ESCRITORIO = "(min-width: 1024px)";

function useEsEscritorio(): boolean {
  // El widget Semana del escritorio siempre ofrece los 7 días, aunque la ventana sea angosta.
  const [es, setEs] = useState(() => EN_WIDGET || (typeof window !== "undefined" && window.matchMedia(CONSULTA_ESCRITORIO).matches));
  useEffect(() => {
    const m = window.matchMedia(CONSULTA_ESCRITORIO);
    const alCambiar = () => setEs(EN_WIDGET || m.matches);
    m.addEventListener("change", alCambiar);
    return () => m.removeEventListener("change", alCambiar);
  }, []);
  return es;
}

function leerAlcance(): Alcance {
  try {
    const guardado = localStorage.getItem(CLAVE_ALCANCE);
    return guardado === "semana" || (EN_WIDGET && guardado === null) ? "semana" : "dia";
  } catch {
    return "dia";
  }
}

/** Si un color (#rrggbb) es oscuro, para elegir una letra clara encima. */
function colorOscuro(color: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5;
}

/** Los hábitos se marcan tocando su tarjeta, también en las columnas angostas. */
function HabitosDia({ dia, ahora, estrecha, enSieteDias = false, panelHoy }: { dia: Date; ahora: Date; estrecha?: boolean; enSieteDias?: boolean; panelHoy?: AperturaHabitosHoy }) {
  const [abiertoLocal, setAbiertoLocal] = useState(() => !enSieteDias && localStorage.getItem("andamia-semana-habitos") !== "cerrado");
  const abierto = panelHoy?.abierto ?? abiertoLocal;
  const habitos = useTienda((s) => s.habitos);
  const registros = useTienda((s) => s.registros);
  const registrarHabito = useTienda((s) => s.registrarHabito);
  const delDia = habitosDelDia(habitos, registros, dia, ahora);
  if (!delDia.length) return null;
  const fecha = claveDia(dia);
  const lista = (
    <ul aria-label="Hábitos" className="semana-habitos-movil">
      {delDia.map(({ habito: h, estado, marcable }) => {
        const hecho = estado === "hecho";
        const marcar = (valor: boolean, origen?: { x: number; y: number }) => {
          if (valor && h.confeti !== false) lanzarConfeti(origen);
          void registrarHabito(h.id, fecha, valor ? { estado: "hecho", valor: h.metaDiaria } : null);
        };
        return (
          <li key={h.id} data-testid="habito-semana">
            <button type="button" aria-pressed={hecho} disabled={!marcable} title={h.nombre}
              style={hecho ? { backgroundColor: h.color, color: colorOscuro(h.color) ? "#fff" : "#172033" } : undefined}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                marcar(!hecho, { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
              }}>
              {h.nombre}
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className={`semana-habitos-tarjeta mb-1 overflow-hidden rounded-xl border border-borde bg-panel shadow-sm ${estrecha ? "semana-habitos-angosta" : ""}`}>
      <button
        type="button"
        aria-expanded={abierto}
        aria-label="Hábitos"
        onClick={() => {
          if (panelHoy) {
            panelHoy.cambiar(!abierto);
          } else {
            if (!enSieteDias) localStorage.setItem("andamia-semana-habitos", abierto ? "cerrado" : "abierto");
            setAbiertoLocal(!abierto);
          }
        }}
        className={`flex w-full items-center ${estrecha ? "gap-1 px-1.5 py-1 text-[11px]" : `gap-2 text-sm ${EN_WIDGET ? "px-4 py-1" : "px-4 py-2 lg:py-1"}`} font-semibold`}
      >
        <span className="flex-1 text-left">Hábitos</span>
        <span className={`ml-auto flex shrink-0 items-center justify-center rounded-full bg-suave ${estrecha ? "h-3 w-3" : "h-6 w-6"}`}>{abierto ? <ChevronUp size={estrecha ? 11 : 16} /> : <ChevronDown size={estrecha ? 11 : 16} />}</span>
      </button>
      {abierto && <div className={estrecha ? "px-0 pb-1" : "px-2 pb-2"}>{lista}</div>}
    </div>
  );
}

/** Eventos, hábitos y la tarjeta de tareas (pendientes ordenables y completadas) de un día. */
function ContenidoDia({ dia, ahora, verEventos, verTareas, verHabitos, tareaAbierta, compacto, tareasEstrechas = compacto, panelHoy, clima }: { dia: Date; ahora: Date; verEventos: boolean; verTareas: boolean; verHabitos: boolean; tareaAbierta: string | null; compacto: boolean; tareasEstrechas?: boolean; panelHoy?: AperturaHabitosHoy; clima?: ReactNode }) {
  const hayHabitos = useTienda((s) => verHabitos && habitosDelDia(s.habitos, s.registros, dia, ahora).length > 0);
  const tareas = useTienda((s) => s.tareas);
  const listas = useTienda((s) => s.listas);
  const contenido = contenidoDelDia(tareas, listas, dia, ahora);
  const pendientes = contenido.tareas.filter((t) => t.estado === "pendiente");
  const hechas = contenido.tareas.filter((t) => t.estado === "completada");
  const esHoy = isSameDay(dia, ahora);

  if (compacto && !hayHabitos && (!verEventos || contenido.eventos.length === 0) && (!verTareas || contenido.tareas.length === 0)) {
    return <p className="px-1 py-1 text-sm text-tenue">Nada este día.</p>;
  }

  return (
    <>
      {verEventos && contenido.eventos.length > 0 && (
        <ul aria-label="Eventos" className="semana-eventos mb-1 space-y-1">
          {contenido.eventos.map((e) => (
            <EventoArrastrable key={e.id} evento={e} abierta={e.id === tareaAbierta} dia={claveDia(dia)} />
          ))}
        </ul>
      )}
      {verHabitos && <HabitosDia dia={dia} ahora={ahora} enSieteDias={compacto} panelHoy={panelHoy} />}
      {!compacto && !verTareas && verEventos && !hayHabitos && contenido.eventos.length === 0 && <p className="mt-8 text-center text-sm text-tenue">No hay eventos este día. Toca + para añadir.</p>}
      {!compacto && !verTareas && !verEventos && !hayHabitos && <p className="mt-8 text-center text-sm text-tenue">No hay hábitos para este día. Toca + para añadir.</p>}

      {verTareas && (!compacto || contenido.tareas.length > 0) && (
        <div data-testid="tarjeta-tareas" className="overflow-hidden rounded-xl border border-borde bg-panel">
          <section aria-label="Tareas del día" className={`px-2 ${EN_WIDGET ? "pt-2 pb-1" : "pt-3 pb-2 lg:pt-2 lg:pb-1"}`}>
            <div className="semana-avance px-2">
              <h2 data-hoy={esHoy || undefined} className="flex items-center gap-1.5 text-sm font-semibold"><ClipboardCheck size={16} aria-hidden className="text-texto" />{esHoy ? "Tareas de Hoy" : "Tareas del día"}</h2>
              <BarraProgreso {...contenido.progreso} />
              {clima}
            </div>
            {pendientes.length > 0 ? (
              <PendientesOrdenables tareas={pendientes} tareaAbierta={tareaAbierta} hoy={ahora} dia={claveDia(dia)} estrecha={tareasEstrechas} />
            ) : (
              <p className="px-2 py-4 text-sm text-tenue">{hechas.length ? "¡Todo listo por hoy!" : "No hay tareas este día. Toca + para añadir."}</p>
            )}
          </section>
          {(!compacto || hechas.length > 0) && (
            <section aria-label="Completadas" data-testid="tarjeta-completada" className="border-t border-borde px-2 pt-3 pb-2">
              <h2 className="px-2 text-sm font-semibold text-tenue">Completadas</h2>
              {hechas.length > 0 ? (
                <ul className="mt-1">
                  {hechas.map((t) => (
                    <FilaTareaSemana key={t.id} tarea={t} abierta={t.id === tareaAbierta} hoy={ahora} estrecha={tareasEstrechas} />
                  ))}
                </ul>
              ) : (
                <p className="px-2 py-3 text-sm text-tenue">Aún no completas tareas este día.</p>
              )}
            </section>
          )}
        </div>
      )}
    </>
  );
}

/** Día que otra vista pidió mostrar (el "n más" del mes). Se usa una vez al abrir la Semana. */
let diaPedido: Date | null = null;

/** Abre la Semana en la vista "Hoy" con ese día elegido. */
/** Día que pidió un widget del PC al abrir la Semana en la ventana principal (otra página, mismo almacenamiento). */
const CLAVE_DIA_PEDIDO = "andamia-semana-dia-pedido";
function tomarDiaPedido(): Date | null {
  try {
    const v = localStorage.getItem(CLAVE_DIA_PEDIDO);
    localStorage.removeItem(CLAVE_DIA_PEDIDO);
    return v ? parseISO(v) : null;
  } catch {
    return null;
  }
}

export function verDiaEnSemana(dia: Date) {
  if (WIDGET_ACTUAL) {
    // Desde un widget del PC: abre el día en la ventana principal de Andamia.
    try {
      localStorage.setItem(CLAVE_DIA_PEDIDO, claveDia(dia));
      localStorage.setItem("andamia-semana-alcance", "dia");
    } catch {
      // Sin almacenamiento se abre la Semana igual.
    }
    window.location.href = `${window.location.origin}${window.location.pathname}?abrir${hashDe({ tipo: "vista", vista: "semana" })}`;
    return;
  }
  diaPedido = dia;
  // Si la Semana ya está abierta, se cambia de día ahí mismo.
  window.dispatchEvent(new CustomEvent<Date>("andamia-ver-dia", { detail: dia }));
  try {
    localStorage.setItem(CLAVE_ALCANCE, "dia");
  } catch {
    // Sin almacenamiento igual abre en "Hoy": diaPedido manda.
  }
  irA({ tipo: "vista", vista: "semana" });
}

/** Botón de un día en la tira de arriba; también recibe tareas soltadas. */
function BotonDia({ dia, activo, ahora, alElegir, clima }: { dia: Date; activo: boolean; ahora: Date; alElegir: () => void; clima?: ReactNode }) {
  const tareas = useTienda((s) => s.tareas);
  const listas = useTienda((s) => s.listas);
  const { setNodeRef, isOver } = useZonaDia(dia);
  const esHoy = isSameDay(dia, ahora);
  const conPendientes = hayTareaPendienteElDia(tareas, listas, dia, ahora);
  return (
    <button
      ref={setNodeRef}
      type="button"
      aria-pressed={activo}
      aria-label={format(dia, "EEEE d 'de' MMMM", { locale: es })}
      onClick={alElegir}
      data-testid="boton-dia"
      data-dia-activo={activo ? "" : undefined}
      data-dia-hoy={esHoy ? "" : undefined}
      className={`flex flex-col items-center gap-0.5 rounded-lg py-1 hover:bg-suave ${isOver ? "bg-acento-suave ring-2 ring-acento" : ""}`}
    >
      <span className={`flex flex-col items-center gap-0.5 text-xs ${esHoy ? "font-semibold text-acento" : "text-texto"}`}>{nombreCortoDia(dia)}{clima}</span>
      <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm tabular-nums ${activo ? "bg-acento font-semibold text-sobre-acento" : esHoy ? "border-2 border-acento font-semibold" : ""}`}>
        {format(dia, "d")}
      </span>
      <span data-testid={conPendientes ? "punto-dia" : undefined} className={`h-1.5 w-1.5 rounded-full ${conPendientes ? "bg-acento" : "bg-transparent"}`} />
    </button>
  );
}

/** Las 6 semanas (de lunes a domingo) que muestran el mes de ese día. */
function AgarreMes() {
  return (
    <div aria-hidden="true" data-testid="agarre-mes" className="col-span-full mx-auto flex h-4 w-16 cursor-grab items-center justify-center">
      <span className="h-1 w-8 rounded-full bg-acento" />
    </div>
  );
}

export function semanasDelMes(dia: Date): Date[][] {
  const lunes = diasDeSemana(startOfMonth(dia))[0];
  return Array.from({ length: 6 }, (_, s) => Array.from({ length: 7 }, (_, d) => addDays(lunes, s * 7 + d)));
}

/** Un día del mes desplegado (celular): número, círculo si está elegido y punto si tiene algo. */
function DiaDelMes({ dia, activo, delMes, ahora, alElegir }: { dia: Date; activo: boolean; delMes: boolean; ahora: Date; alElegir: () => void }) {
  const tareas = useTienda((s) => s.tareas);
  const listas = useTienda((s) => s.listas);
  const { setNodeRef, isOver } = useZonaDia(dia);
  const esHoy = isSameDay(dia, ahora);
  const conPendientes = hayTareaPendienteElDia(tareas, listas, dia, ahora);
  return (
    <button
      ref={setNodeRef}
      type="button"
      aria-pressed={activo}
      aria-label={format(dia, "EEEE d 'de' MMMM", { locale: es })}
      onClick={alElegir}
      data-testid="dia-mes"
      data-dia-activo={activo ? "" : undefined}
      data-dia-hoy={esHoy ? "" : undefined}
      className={`flex flex-col items-center gap-0.5 rounded-lg py-0.5 ${isOver ? "bg-acento-suave ring-2 ring-acento" : ""}`}
    >
      <span
        className={`flex h-8 w-8 items-center justify-center rounded-full text-sm tabular-nums ${
          activo ? "bg-acento font-semibold text-sobre-acento" : esHoy ? "border-2 border-acento font-semibold" : delMes ? "" : "text-tenue opacity-60"
        }`}
      >
        {format(dia, "d")}
      </span>
      <span data-testid={conPendientes ? "punto-dia" : undefined} className={`h-1.5 w-1.5 rounded-full ${conPendientes ? "bg-acento" : "bg-transparent"}`} />
    </button>
  );
}

/**
 * Reconoce un deslizamiento con el dedo que empieza en la zona: al soltar (aunque sea fuera de ella)
 * entrega lo que se movió en horizontal y en vertical.
 */
function useDeslizar(alSoltar: (dx: number, dy: number) => void, alMover?: (dx: number, dy: number) => boolean) {
  const alSoltarRef = useRef(alSoltar);
  alSoltarRef.current = alSoltar;
  const alMoverRef = useRef(alMover);
  alMoverRef.current = alMover;
  return {
    onPointerDown: (e: EventoPuntero) => {
      const desde = { x: e.clientX, y: e.clientY };
      let resuelto = false;
      const quitar = () => {
        window.removeEventListener("pointerup", fin);
        window.removeEventListener("pointercancel", quitar);
        window.removeEventListener("pointermove", mover);
      };
      // Mientras el dedo se mueve: si `alMover` reconoce el gesto (devuelve true), actúa ya, sin esperar a soltar.
      const mover = (ev: PointerEvent) => {
        if (resuelto || !alMoverRef.current) return;
        if (alMoverRef.current(ev.clientX - desde.x, ev.clientY - desde.y)) resuelto = true;
      };
      const fin = (ev: PointerEvent) => {
        quitar();
        if (!resuelto) alSoltarRef.current(ev.clientX - desde.x, ev.clientY - desde.y);
      };
      window.addEventListener("pointerup", fin);
      window.addEventListener("pointercancel", quitar);
      window.addEventListener("pointermove", mover);
    },
  };
}

/** Columna de un día en la vista de 7 días; también recibe tareas soltadas. */
function ColumnaDia({ dia, esHoy, ahora, estilo, angosta = false, elegida = false, alElegir, children }: { dia: Date; esHoy: boolean; ahora: Date; estilo: CSSProperties; angosta?: boolean; /** En el widget: el día marcado, donde añade el + de arriba. */ elegida?: boolean; alElegir?: () => void; children: ReactNode }) {
  const { setNodeRef, isOver } = useZonaDia(dia);
  return (
    <section
      ref={setNodeRef}
      style={estilo}
      aria-label={tituloDelDia(dia, ahora)}
      data-testid="dia-semana"
      data-angosta={angosta ? "" : undefined}
      data-elegida={elegida ? "" : undefined}
      onClick={alElegir}
      className={`min-w-0 rounded-xl ${angosta ? "p-1.5" : "p-2"} ${alElegir ? "cursor-pointer" : ""} ${isOver || elegida ? "ring-2 ring-acento ring-inset" : ""} ${elegida ? "shadow-md" : ""} ${esHoy ? "bg-acento-suave" : "bg-suave/60"}`}
    >
      {children}
    </section>
  );
}

/** Ancho de un día sin tareas por hacer en la vista de 7 días: una tira angosta con el día y un resumen. */
const ANCHO_DIA_LIBRE = "65px";

/** Contenido de un día angosto: sus eventos (cortos) y, si tiene tareas, un "✓ hechas/total" que abre el día. */
function ResumenDia({ dia, ahora, verEventos, verTareas, verHabitos, tareaAbierta, alAbrir, panelHoy, estrecha }: { dia: Date; ahora: Date; verEventos: boolean; verTareas: boolean; verHabitos: boolean; tareaAbierta: string | null; alAbrir: () => void; panelHoy?: AperturaHabitosHoy; estrecha: boolean }) {
  const tareas = useTienda((s) => s.tareas);
  const listas = useTienda((s) => s.listas);
  const contenido = contenidoDelDia(tareas, listas, dia, ahora);
  const { hechas, total } = contenido.progreso;
  return (
    <div data-testid="resumen-angosto" className="semana-resumen-angosto flex flex-col gap-1.5">
      {verEventos && contenido.eventos.length > 0 && (
        <ul aria-label="Eventos" className="semana-eventos space-y-1">
          {contenido.eventos.map((e) => (
            <EventoArrastrable key={e.id} evento={e} abierta={e.id === tareaAbierta} dia={claveDia(dia)} />
          ))}
        </ul>
      )}
      {verHabitos && <HabitosDia dia={dia} ahora={ahora} estrecha={estrecha} enSieteDias panelHoy={panelHoy} />}
      {verTareas && total > 0 && (
        <button
          type="button"
          onClick={alAbrir}
          title={`${hechas} de ${total} tareas hechas. Toca para ver el día.`}
          className="semana-tareas-resumen flex w-full items-center justify-center gap-1 bg-panel px-1 text-xs font-medium text-tenue tabular-nums hover:text-texto"
        >
          <Check size={13} strokeWidth={3} className="shrink-0 text-acento" />
          {hechas}/{total}
        </button>
      )}
    </div>
  );
}

/**
 * Anchos de las 7 columnas: los días sin tareas por hacer (vacíos o con todo hecho) quedan angostos
 * y todos los demás se reparten el resto por igual. Se recalcula solo al completar o añadir tareas.
 */
function useAnchosSemana(vacios: boolean[]) {
  const pesos = pesosAutomaticos(vacios);
  const estilo = (i: number): CSSProperties => (vacios[i] ? { flex: `0 0 ${ANCHO_DIA_LIBRE}` } : { flex: `${pesos[i]} 1 0px`, minWidth: "10rem" });
  const angosta = (i: number) => vacios[i];
  return { estilo, angosta };
}


export function VistaSemana({ tareaAbierta }: { tareaAbierta: string | null }) {
  const ahora = useHoyLocal();
  const clima = useClimaSemana(claveDia(ahora));
  const [editarCiudad, setEditarCiudad] = useState(false);
  const [detalleClima, setDetalleClima] = useState<Date | null>(null);
  function iconoDelClima(dia: Date) {
    const dato = clima.climaDe(claveDia(dia));
    return dato && <IconoClima clima={dato} ciudad={clima.ciudad.nombre} />;
  }
  const pieDeSemana = (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1">
      {!EN_WIDGET && <EnlaceAjustesWidget id="semana" />}
      <button type="button" onClick={() => setEditarCiudad(true)} aria-label={`Editar ubicación del clima. ${clima.ciudad.nombre}`}
        className="ml-auto flex max-w-full items-center gap-1.5 text-right text-xs text-tenue hover:underline">
        <Pencil size={14} aria-hidden className="shrink-0" /><span>Clima de {clima.ciudad.nombre}</span>
      </button>
    </div>
  );
  if (!diaPedido && !EN_WIDGET) diaPedido = tomarDiaPedido();
  const [elegido, setElegido] = useState(() => diaPedido ?? new Date());
  const [filtro, setFiltro] = useState<FiltroSemana[]>(["todos"]);
  const [alcanceGuardado, setAlcanceEstado] = useState<Alcance>(() => (diaPedido ? "dia" : leerAlcance()));
  useEffect(() => {
    diaPedido = null;
    const verDia = (e: Event) => {
      setElegido((e as CustomEvent<Date>).detail);
      setAlcanceEstado("dia");
      diaPedido = null;
    };
    window.addEventListener("andamia-ver-dia", verDia);
    return () => window.removeEventListener("andamia-ver-dia", verDia);
  }, []);
  const esEscritorio = useEsEscritorio();
  const alcance: Alcance = esEscritorio ? alcanceGuardado : "dia";
  const [habitosHoyAbierto, setHabitosHoyAbierto] = useState(() => localStorage.getItem(CLAVE_HABITOS_HOY_SEMANA) !== "cerrado");
  useEffect(() => {
    const sincronizar = (evento: StorageEvent) => {
      if (evento.key === CLAVE_HABITOS_HOY_SEMANA) setHabitosHoyAbierto(evento.newValue !== "cerrado");
    };
    window.addEventListener("storage", sincronizar);
    return () => window.removeEventListener("storage", sincronizar);
  }, []);
  const aperturaHabitosHoy: AperturaHabitosHoy = {
    abierto: habitosHoyAbierto,
    cambiar: (abierto) => {
      setHabitosHoyAbierto(abierto);
      localStorage.setItem(CLAVE_HABITOS_HOY_SEMANA, abierto ? "abierto" : "cerrado");
    },
  };
  const contenidoDia = useRef<HTMLDivElement>(null);
  const [anchoDesplazamiento, setAnchoDesplazamiento] = useState(0);
  useLayoutEffect(() => {
    const contenido = contenidoDia.current;
    if (!contenido || !esEscritorio || EN_WIDGET) return;
    const medir = () => setAnchoDesplazamiento(contenido.offsetWidth - contenido.clientWidth);
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(contenido);
    return () => observador.disconnect();
  }, [alcance, esEscritorio]);
  const [creando, setCreando] = useState<TipoNuevo | "habito" | null>(null);
  // Día para el que se crea: el elegido, o el de la columna donde se tocó el +.
  const [diaNuevo, setDiaNuevo] = useState(() => new Date());
  const nuevoEn = (tipo: TipoNuevo | "habito", dia: Date) => {
    setDiaNuevo(dia);
    setCreando(tipo);
  };

  const setAlcance = (a: Alcance) => {
    setAlcanceEstado(a);
    try {
      localStorage.setItem(CLAVE_ALCANCE, a);
    } catch {
      // Sin almacenamiento: se recuerda solo mientras la página siga abierta.
    }
  };

  const dias = diasDeSemana(elegido);
  const verEventos = filtro.includes("eventos") || filtro.includes("todos");
  const verTareas = filtro.includes("tareas") || filtro.includes("todos");
  const verHabitos = filtro.includes("habitos") || filtro.includes("todos");
  const mesCorto = format(elegido, "MMM", { locale: es }).replace(".", "");
  const mes = (mesCorto.charAt(0).toUpperCase() + mesCorto.slice(1));
  const anio = elegido.getFullYear();

  const tareasTodas = useTienda((s) => s.tareas);
  const listasTodas = useTienda((s) => s.listas);
  // Solo los días con tareas por hacer se llevan el ancho; los que no tienen nada o ya están
  // completos quedan lo más angostos posible. Con el filtro "Eventos", cuentan los eventos.
  const contenidos = dias.map((d) => contenidoDelDia(tareasTodas, listasTodas, d, ahora));
  const habitosTodos = useTienda((s) => s.habitos);
  const registrosTodos = useTienda((s) => s.registros);
  // Con el filtro "Hábitos", cuentan los hábitos que faltan por marcar.
  const vacios = contenidos.map((c, i) =>
    esEscritorio && verEventos && c.eventos.length > 1
      ? false
      : verTareas
      ? !c.tareas.some((t) => t.estado === "pendiente")
      : verEventos
        ? c.eventos.length === 0
        : !habitosDelDia(habitosTodos, registrosTodos, dias[i], ahora).some((h) => h.estado !== "hecho"),
  );
  const anchos = useAnchosSemana(vacios);

  const moverSemana = (semanas: number) => setElegido((d) => addDays(d, semanas * 7));
  const elegirDia = (d: Date) => setElegido(d);
  // Con 7 días, tocar la tarjeta de un día lo marca: ahí añade el único + de arriba.
  const elegirColumna = (d: Date) => ({ elegida: isSameDay(d, elegido), alElegir: () => setElegido(d) });
  // Arrastrar hacia abajo la tira de días despliega el mes completo (con el dedo o con el ratón); hacia arriba, la vuelve a la semana.
  const [mesAbierto, setMesAbierto] = useState(false);
  const verMes = mesAbierto;
  const moverMes = (meses: number) =>
    setElegido((d) => {
      const primero = startOfMonth(addMonths(d, meses));
      return isSameMonth(primero, ahora) ? ahora : primero;
    });
  const mover = (n: number) => (verMes ? moverMes(n) : moverSemana(n));
  const gestos = useDeslizar((dx, dy) => {
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (ay > 40 && ay > ax) setMesAbierto(dy > 0);
    else if (!esEscritorio && ax > 50 && ax > ay) mover(dx < 0 ? 1 : -1);
  }, (dx, dy) => {
    // El mes se abre o se cierra en cuanto el dedo se arrastra un poco en vertical (sin esperar a soltar).
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) * 1.2) {
      setMesAbierto(dy > 0);
      return true;
    }
    return false;
  });
  return (
    <div className={`flex min-h-0 flex-1 flex-col ${esEscritorio ? "semana-escritorio semana-agenda semana-pc" : "semana-agenda semana-movil"} ${EN_WIDGET ? "widget-semana-pc" : ""}`}>
      <ArrastreSemana ahora={ahora}>
      <header data-widget-cabecera style={{ "--semana-gutter": `${anchoDesplazamiento}px` } as CSSProperties} className="px-4 pt-4 pb-2 sm:px-6">
        <div className={`flex items-center ${esEscritorio ? "gap-2" : "gap-1 min-[450px]:gap-2"}`}>
          <div className={`agenda-periodo flex shrink-0 items-center ${esEscritorio ? "-my-1 rounded-lg border border-borde bg-panel p-0.5" : ""}`}>
            <button type="button" aria-label={verMes ? "Mes anterior" : "Semana anterior"} className="rounded-md border border-borde bg-panel p-0.5 text-texto hover:bg-suave min-[450px]:p-1" onClick={() => mover(-1)}>
              <ChevronLeft size={18} />
            </button>
            <h1 className={`text-center text-sm font-semibold min-[450px]:text-lg ${esEscritorio && !EN_WIDGET ? "px-5" : esEscritorio ? "px-3" : "px-0 sm:px-1.5"}`} title={format(elegido, "MMMM yyyy", { locale: es })}>
              {mes}{esEscritorio && ` ${anio}`}
            </h1>
            <button type="button" aria-label={verMes ? "Mes siguiente" : "Semana siguiente"} className="rounded-md border border-borde bg-panel p-0.5 text-texto hover:bg-suave min-[450px]:p-1" onClick={() => mover(1)}>
              <ChevronRight size={18} />
            </button>
          </div>
          {esEscritorio && (
            <div role="group" aria-label="Ver" className="agenda-alcance ml-auto flex gap-0.5 rounded-md bg-suave p-0.5">
              {(
                [
                  { id: "dia", nombre: "Día" },
                  { id: "semana", nombre: "7 Días" },
                ] as const
              ).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={alcance === o.id}
                  onClick={() => setAlcance(o.id)}
                  className={`rounded px-2.5 py-1 text-xs ${alcance === o.id ? "bg-panel font-medium shadow-sm" : "text-tenue hover:text-texto"}`}
                >
                  {o.nombre}
                </button>
              ))}
            </div>
          )}
          <div role="group" aria-label="Mostrar" className={`agenda-filtros ${esEscritorio ? "" : "ml-auto "}flex shrink-0 gap-0.5 rounded-md bg-suave p-0.5`}>
            {FILTROS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filtro.includes(f.id)}
                onClick={() => setFiltro((actual) => alternarFiltroSemana(actual, f.id))}
                className={`rounded py-1 whitespace-nowrap ${esEscritorio ? "px-2.5 text-xs" : "px-0.5 text-[11px] min-[450px]:px-2 min-[450px]:text-xs"} ${filtro.includes(f.id) ? "bg-panel font-medium shadow-sm" : "text-tenue hover:text-texto"}`}
              >
                {f.nombre}
              </button>
            ))}
          </div>
          {/* Un solo +, junto a los filtros: añade en el día marcado (con 7 días, el de la tarjeta tocada). */}
          <MenuNuevo filtros={filtro} alElegir={(tipo) => nuevoEn(tipo, elegido)} />
        </div>


        {alcance === "dia" && (
          <div {...gestos} data-testid="zona-dias" className="relative touch-none select-none">
            {verMes ? (
              <div className="semana-mes mt-2 rounded-xl bg-panel p-2 shadow-sm" role="group" aria-label="Días del mes">
                <div className="semana-mes-nombres grid grid-cols-7 gap-1">
                  {dias.map((d) => (
                    <span key={d.toISOString()} className="text-center text-xs font-medium text-texto">
                      {nombreCortoDia(d)}
                    </span>
                  ))}
                </div>
                {semanasDelMes(elegido).map((semana) => (
                  <div key={semana[0].toISOString()} className="semana-mes-fila grid grid-cols-7 gap-1">
                    {semana.map((d) => (
                      <DiaDelMes key={d.toISOString()} dia={d} activo={isSameDay(d, elegido)} delMes={isSameMonth(d, elegido)} ahora={ahora} alElegir={() => elegirDia(d)} />
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <div className="semana-dias mt-2 grid grid-cols-7 gap-1" role="group" aria-label="Días de la semana">
                {dias.map((d) => (
                  <BotonDia key={d.toISOString()} dia={d} activo={isSameDay(d, elegido)} ahora={ahora} alElegir={() => elegirDia(d)} clima={iconoDelClima(d)} />
                ))}
                <AgarreMes />
              </div>
            )}
            {verMes && <AgarreMes />}
          </div>
        )}
      </header>

      {alcance === "dia" ? (
        <div ref={contenidoDia} data-widget-desplazable className={`min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 ${EN_WIDGET ? "pb-3" : "pb-8"}`}>
          <div>
            <ContenidoDia dia={elegido} ahora={ahora} verEventos={verEventos} verTareas={verTareas} verHabitos={verHabitos} tareaAbierta={tareaAbierta} compacto={false}
              clima={<ResumenClima clima={clima.climaDe(claveDia(elegido))} ciudad={clima.ciudad.nombre} alAbrir={() => setDetalleClima(elegido)} />} />
          </div>
          {/* Pegado a la tarjeta de tareas. */}
          {pieDeSemana}
        </div>
      ) : (
        // En el computador: los 7 días uno al lado del otro, cada uno en su columna.
        <div ref={contenidoDia} data-widget-desplazable className={`min-h-0 flex-1 overflow-auto px-4 sm:px-6 ${EN_WIDGET ? "pt-1 pb-3" : "pt-2 pb-2"}`}>
          <div className={`flex ${EN_WIDGET ? "min-h-full" : "min-h-[calc(100%-2.25rem)]"}`}>
            {dias.map((d, i) => {
              const esHoy = isSameDay(d, ahora);
              const angosta = anchos.angosta(i);
              const datoClima = clima.climaDe(claveDia(d));
              const pendientes = contenidos[i].tareas.some((t) => t.estado === "pendiente");
              const abrirDia = () => {
                setElegido(d);
                setAlcance("dia");
              };
              const resumir = angosta || (!esHoy && verTareas && !pendientes);
              const resumen = resumir && (
                <ResumenDia
                  dia={d}
                  ahora={ahora}
                  verEventos={verEventos}
                  verTareas={verTareas}
                  verHabitos={verHabitos}
                  tareaAbierta={tareaAbierta}
                  panelHoy={esHoy ? aperturaHabitosHoy : undefined}
                  alAbrir={abrirDia}
                  estrecha={angosta}
                />
              );
              if (angosta) {
                return (
                  <Fragment key={d.toISOString()}>
                  {i > 0 && <div aria-hidden className="w-3 shrink-0" />}
                  <ColumnaDia dia={d} esHoy={esHoy} ahora={ahora} estilo={anchos.estilo(i)} angosta {...elegirColumna(d)}>
                    <div className="mb-2 flex flex-col items-center gap-1">
                      <h2 className="flex flex-col items-center leading-tight">
                        <span className={`text-xs ${esHoy ? "font-semibold text-acento" : "text-texto"}`}>{nombreCortoDia(d)}</span>
                        {iconoDelClima(d)}
                        <span className={`text-lg font-semibold tabular-nums ${esHoy ? "text-acento" : ""}`}>{format(d, "d")}</span>
                      </h2>
                    </div>
                    {resumen}
                  </ColumnaDia>
                  </Fragment>
                );
              }
              return (
                <Fragment key={d.toISOString()}>
                {i > 0 && <div aria-hidden className="w-3 shrink-0" />}
                <ColumnaDia dia={d} esHoy={esHoy} ahora={ahora} estilo={anchos.estilo(i)} {...elegirColumna(d)}>
                  <div className="mb-2 flex items-center gap-1 px-1">
                    <h2 className="flex min-w-0 flex-1 items-baseline gap-1.5">
                      <span className={`text-xs ${esHoy ? "font-semibold text-acento" : "text-texto"}`}>{nombreCortoDia(d)}</span>
                      <span className={`text-lg font-semibold tabular-nums ${esHoy ? "text-acento" : ""}`}>{format(d, "d")}</span>
                      {esHoy && <span className="text-xs font-medium text-acento">Hoy</span>}
                    </h2>
                    {datoClima && <button type="button" aria-label="Ver detalle del clima" className="flex shrink-0 items-center gap-1 rounded px-0.5 text-xs hover:bg-suave"
                      onClick={(evento) => { evento.stopPropagation(); setDetalleClima(d); }}>
                      {iconoDelClima(d)}{pendientes && <TemperaturasClima clima={datoClima} />}
                    </button>}
                  </div>
                  {resumen || <ContenidoDia dia={d} ahora={ahora} verEventos={verEventos} verTareas={verTareas} verHabitos={verHabitos} tareaAbierta={tareaAbierta} compacto tareasEstrechas={!esEscritorio} panelHoy={esHoy ? aperturaHabitosHoy : undefined} />}
                </ColumnaDia>
                </Fragment>
              );
            })}
          </div>
          {pieDeSemana}
        </div>
      )}

      </ArrastreSemana>

      {(creando === "tarea" || creando === "evento") && <DialogoNuevo tipo={creando} dia={diaNuevo} alCerrar={() => setCreando(null)} />}
      {editarCiudad && <DialogoCiudadClima ciudad={clima.ciudad} alCerrar={() => setEditarCiudad(false)} alElegir={(ciudad) => { clima.cambiarCiudad(ciudad); setEditarCiudad(false); }} />}
      {detalleClima && <DialogoDetalleClima clima={clima.climaDe(claveDia(detalleClima))} ciudad={clima.ciudad.nombre}
        fecha={format(detalleClima, "EEEE d 'de' MMMM", { locale: es })} alCerrar={() => setDetalleClima(null)} />}
      {creando === "habito" && <DialogoHabito habito={null} inicioSugerido={claveDia(diaNuevo)} alCerrar={() => setCreando(null)} />}
    </div>
  );
}

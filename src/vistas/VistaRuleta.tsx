import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Check, ChevronRight, Star } from "lucide-react";
import { IndicadorCarga } from "../componentes/CamposTarea";
import { FiltrosTareas } from "../componentes/FiltrosTareas";
import { useTienda } from "../datos/tienda";
import { CUADRANTES, repartirEnCuadrantes, type FiltrosMatriz } from "../logica/matriz";
import { irA } from "../logica/ruta";
import { dificultadDe } from "../logica/semana";
import { textoSobre } from "../logica/temas";
import type { Etiqueta, Prioridad, Tarea } from "../modelos/tipos";

const SECCION = { tipo: "ruleta" } as const;
const COLORES_RUEDA = ["#fffefe", "#95bfee", "#ffbc4e", "#f34d58"];
const COLORES_TITULO = ["#c92d42", "#123e84", "#193ea4", "#fff"];
const COLORES_PRIORIDAD: Record<Prioridad, string> = {
  alta: "#e3374b", media: "#a56500", baja: "#2279c7", ninguna: "#758094",
};

function punto(radio: number, grados: number) {
  const radianes = grados * Math.PI / 180;
  return `${50 + radio * Math.sin(radianes)} ${50 - radio * Math.cos(radianes)}`;
}

function contornoSector(paso: number) {
  const borde = paso / 2 - Math.min(.85, paso / 12);
  const curva = Math.min(6, paso / 6);
  return [
    `M ${punto(8, -borde)} L ${punto(45, -borde)}`,
    `Q ${punto(50, -borde)} ${punto(50, -borde + curva)}`,
    `A 50 50 0 0 1 ${punto(50, borde - curva)}`,
    `Q ${punto(50, borde)} ${punto(45, borde)} L ${punto(8, borde)} Z`,
  ].join(" ");
}

function Sorteo({ opciones, seleccion, alternar, etiquetas }: {
  opciones: Tarea[];
  seleccion: ReadonlySet<string>;
  alternar: (id: string) => void;
  etiquetas: Etiqueta[];
}) {
  const [giro, setGiro] = useState(0);
  const [girando, setGirando] = useState(false);
  const [resultado, setResultado] = useState<Tarea | null>(null);
  const temporizador = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(temporizador.current), []);
  const porClave = new Map(etiquetas.map((etiqueta) => [etiqueta.nombre, etiqueta]));
  function etiquetaDe(clave: string) {
    return porClave.get(clave) ?? { nombreVisible: clave, color: "#475569" };
  }
  function insignias(tarea: Tarea) {
    return tarea.etiquetas.map((clave) => {
      const e = etiquetaDe(clave);
      return <span key={clave} className="inline-block max-w-full break-words rounded-xl px-2 py-0.5 text-xs font-semibold"
        style={{ backgroundColor: e.color, color: textoSobre(e.color) }}>{e.nombreVisible}</span>;
    });
  }
  const tareas = opciones.filter(({ id }) => seleccion.has(id));
  const numeros = new Map(tareas.map(({ id }, indice) => [id, indice + 1]));
  const paso = tareas.length ? 360 / tareas.length : 360;
  const sectores = tareas.map((tarea, indice) => ({
    tarea,
    angulo: indice * paso,
    paleta: tareas.length > 1 && indice === tareas.length - 1 && indice % COLORES_RUEDA.length === 0
      ? 1 : indice % COLORES_RUEDA.length,
  }));
  const contorno = sectores.length > 1 ? contornoSector(paso) : "";

  function girar() {
    if (!tareas.length || girando) return;
    const indice = Math.floor(Math.random() * tareas.length);
    const destino = (180 - indice * paso + 360) % 360;
    const retroceso = ((giro % 360) - destino + 720) % 360;
    const reducirMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setResultado(null);
    setGirando(true);
    setGiro(giro - 5 * 360 - retroceso);
    temporizador.current = window.setTimeout(() => {
      setResultado(tareas[indice]);
      setGirando(false);
    }, reducirMovimiento ? 0 : 3200);
  }

  return (
    <div className="grid flex-none grid-cols-[minmax(0,1fr)] content-start md:flex-1 md:content-center gap-5 rounded-2xl bg-[var(--panel-solido)] p-4 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:p-5">
        <div aria-live="polite" className="grid min-h-16 min-w-0 place-items-center md:col-start-1 md:row-start-1">
            <button type="button" disabled={!resultado} aria-label={resultado ? `Abrir tarea elegida: ${resultado.titulo}` : "Tarea elegida"}
              onClick={() => { if (resultado) irA(SECCION, resultado.id); }}
              className="ruleta-resultado flex w-full max-w-md items-center gap-3 rounded-lg border px-3 py-2.5 text-left enabled:hover:brightness-95">
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-[#204bd4] text-[#ffcf69]">
                <Star size={18} fill="currentColor" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-tenue">Tarea elegida</span>
                <span className="block min-h-6 font-bold break-words">{resultado?.titulo}</span>
                {resultado && <span className="flex flex-wrap gap-1">{insignias(resultado)}</span>}
              </span>
              {resultado && <ChevronRight size={18} className="shrink-0 text-tenue" aria-hidden />}
            </button>
        </div>
      <div className="flex min-w-0 flex-col items-center gap-4 md:col-start-1 md:row-start-2">
        <div className="ruleta-soporte pointer-events-none" aria-hidden="true">
          <div className="ruleta-marco" data-girando={girando || undefined}>
            {Array.from({ length: 10 }, (_, indice) => (
              <span key={indice} className="ruleta-luz"
                style={{ transform: `rotate(${indice * 36}deg)`, animationDelay: `-${indice * 60}ms` }} />
            ))}
            <div className="ruleta-disco" style={{ transform: `rotate(${giro}deg)` }}>
              <svg className="absolute inset-0 size-full" viewBox="0 0 100 100">
                {sectores.length > 1
                  ? sectores.map(({ tarea, angulo, paleta }) => <path key={tarea.id} d={contorno} fill={COLORES_RUEDA[paleta]} transform={`rotate(${angulo} 50 50)`} />)
                  : <circle cx="50" cy="50" r="50" fill={sectores.length ? COLORES_RUEDA[0] : "var(--suave)"} />}
              </svg>
              {tareas.length <= 32 && sectores.map(({ tarea, angulo, paleta }, indice) => {
                const etiqueta = tarea.etiquetas.length ? etiquetaDe(tarea.etiquetas[0]) : null;
                const nivel = dificultadDe(tarea);
                return (
                  <div className="ruleta-sector" key={tarea.id}
                    style={{ transform: `rotate(${angulo - 90}deg)`, color: COLORES_TITULO[paleta] }}>
                    <div className="ruleta-sector-contenido">
                      <span className="block truncate font-extrabold">{tareas.length <= 12 ? tarea.titulo : indice + 1}</span>
                      {tareas.length <= 16 && (
                        <div className="ruleta-sector-insignias">
                          {etiqueta && <span className="ruleta-sector-etiqueta" style={{ background: etiqueta.color, color: textoSobre(etiqueta.color) }}>{etiqueta.nombreVisible}</span>}
                          {tareas.length <= 12 && nivel !== "ninguna" && <IndicadorCarga nivel={nivel} enPunta />}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="ruleta-centro"><Star fill="currentColor" /></div>
            <div className="ruleta-puntero" />
          </div>
        </div>
        <button type="button" onClick={girar} disabled={girando || !tareas.length}
          className="ruleta-girar min-w-32 rounded-lg px-6 py-2.5 font-semibold text-white hover:brightness-95 disabled:opacity-50">
          {girando ? "Girando…" : "Girar"}
        </button>
      </div>
      <section aria-labelledby="ruleta-opciones" className="ruleta-panel flex min-h-0 min-w-0 flex-col gap-3 self-start rounded-2xl border p-4 sm:p-5 md:col-start-2 md:row-start-2">
        <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <div>
            <h2 id="ruleta-opciones" className="text-base font-bold">Opciones en la ruleta</h2>
            {opciones.length > 0 && <p className="mt-1 text-xs text-tenue">Pulsa una tarea para incluirla o quitarla.</p>}
          </div>
          <span className="ruleta-contador shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums" aria-live="polite">
            {tareas.length} {tareas.length === 1 ? "seleccionada" : "seleccionadas"}
          </span>
        </header>
        {!opciones.length && <p className="text-sm text-tenue">No hay tareas pendientes con estos filtros.</p>}
        <ul className="min-h-0 space-y-1.5 overflow-y-auto ruleta-opciones">
          {opciones.map((tarea) => {
            const nivel = dificultadDe(tarea);
            const numero = numeros.get(tarea.id);
            return (
              <li key={tarea.id}>
                <button type="button" aria-pressed={numero !== undefined} disabled={girando}
                  className="ruleta-opcion flex w-full min-w-0 items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm"
                  style={{ "--color-opcion": COLORES_PRIORIDAD[tarea.prioridad] } as CSSProperties}
                  onClick={() => {
                    alternar(tarea.id);
                    setResultado(null);
                  }}>
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="min-w-[min(100%,12rem)] flex-1 break-words font-medium">
                      {numero && tareas.length > 12 && tareas.length <= 32 && <span aria-hidden className="mr-1 text-tenue">{numero}.</span>}
                      {tarea.titulo}
                    </span>
                    {insignias(tarea)}
                    {nivel !== "ninguna" && <span title={`Dificultad ${nivel}`} aria-label={`Dificultad ${nivel}`}><IndicadorCarga nivel={nivel} enPunta /></span>}
                  </span>
                  <span className="ruleta-opcion-marca grid size-5 shrink-0 place-items-center rounded-full" aria-hidden="true">
                    <Check size={13} strokeWidth={2.8} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

export function VistaRuleta() {
  const tareas = useTienda((s) => s.tareas);
  const listas = useTienda((s) => s.listas);
  const etiquetas = useTienda((s) => s.etiquetas);
  const [periodo, setPeriodo] = useState<NonNullable<FiltrosMatriz["periodo"]> | null>(null);
  const [dificultad, setDificultad] = useState<Prioridad | null>(null);
  const [etiqueta, setEtiqueta] = useState<string | null>(null);
  const [excluidas, setExcluidas] = useState<ReadonlySet<string>>(() => new Set());
  const reparto = repartirEnCuadrantes(tareas.filter((tarea) => !tarea.esEvento), listas, { listaId: null, periodo, dificultad, etiqueta });
  const opciones = CUADRANTES.flatMap(({ id }) => reparto[id]);
  const seleccion = new Set(opciones.filter(({ id }) => !excluidas.has(id)).map(({ id }) => id));
  const presentes = new Set(tareas.filter(t => !t.esEvento && !t.eliminadaEn && t.estado === "pendiente").flatMap(t => t.etiquetas));
  function alternar(id: string) {
    setExcluidas((anterior) => {
      const siguiente = new Set(anterior);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 md:px-5 pt-4 pb-5">
      <header className="ruleta-filtros flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Ruleta Rusa</h1>
        <div className="flex flex-wrap items-stretch gap-2">
          <FiltrosTareas etiquetas={etiquetas} periodo={periodo} setPeriodo={setPeriodo} dificultad={dificultad} setDificultad={setDificultad} etiqueta={etiqueta} setEtiqueta={setEtiqueta} />
        </div>
      </header>
      {presentes.size > 0 && <div role="group" aria-label="Etiquetas de la ruleta" className="flex flex-wrap gap-2">
        {etiquetas.filter(e => presentes.has(e.nombre)).map(e =>
          <button type="button" key={e.nombre} aria-pressed={etiqueta === e.nombre}
            onClick={() => setEtiqueta(etiqueta === e.nombre ? null : e.nombre)}
            className="flex max-w-full items-center gap-1 rounded-2xl px-3 py-1.5 text-xs font-semibold aria-pressed:ring-2 aria-pressed:ring-acento aria-pressed:ring-offset-1"
            style={{ backgroundColor: e.color, color: textoSobre(e.color) }}>
            {etiqueta === e.nombre && <Check size={14} aria-hidden />}
            <span className="min-w-0 break-words">{e.nombreVisible}</span>
          </button>)}
      </div>}
      <Sorteo key={JSON.stringify(opciones.map(({ id }) => id))} opciones={opciones} seleccion={seleccion} alternar={alternar} etiquetas={etiquetas} />
    </div>
  );
}

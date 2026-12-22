import { useLayoutEffect, useId, useRef, useState } from "react";
import { ChevronDown, MapPin } from "lucide-react";
import { ciudadDeComuna, type CiudadClima, type ClimaDia } from "../logica/climaSemana";
import { REGIONES_CL } from "../datos/comunasChile";
import { Modal, claseBotonPrincipal, claseCampo } from "./Modal";

function condicion(codigo: number) {
  if (codigo === 0) return "Despejado";
  if (codigo === 1) return "Mayormente despejado";
  if (codigo === 2) return "Parcialmente nublado";
  if (codigo === 3) return "Nublado";
  if (codigo <= 48) return "Niebla";
  if (codigo <= 57) return "Llovizna";
  if ((codigo >= 71 && codigo <= 77) || codigo === 85 || codigo === 86) return "Nieve";
  if (codigo >= 95) return "Tormenta";
  return "Lluvia";
}

export function IconoClima({ clima, ciudad, grande = false, tamano }: { clima: ClimaDia; ciudad: string; grande?: boolean; tamano?: number }) {
  const descripcion = condicion(clima.codigo);
  const mostrarSol = clima.codigo <= 2 || (clima.codigo === 3 && clima.maxima >= 30);
  const detalle = ciudad + " · " + descripcion + " · Máxima " + clima.maxima + " °C, mínima " + clima.minima + " °C";
  return (
    <span role="img" aria-label={detalle} title={detalle} className="inline-flex shrink-0">
      <svg width={tamano ?? (grande ? 25 : 21)} height={tamano ?? (grande ? 25 : 21)} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        {clima.codigo === 0 && <path d="M12 1.5v3m0 15v3M1.5 12h3m15 0h3M4.6 4.6l2.1 2.1m10.6 10.6 2.1 2.1m0-14.8-2.1 2.1M6.7 17.3l-2.1 2.1" stroke="#efa800" strokeWidth="1.6" strokeLinecap="round" />}
        {mostrarSol && <circle cx={clima.codigo === 0 ? 12 : 7} cy={clima.codigo === 0 ? 12 : 7} r={clima.codigo <= 1 ? 6 : clima.codigo === 3 ? 3.8 : 5} fill="#ffc107" />}
        {clima.codigo !== 0 && <path d="M5.4 18.4a4 4 0 0 1-.3-8 6.1 6.1 0 0 1 11.5-1.2 4.6 4.6 0 1 1 1.2 9.2Z"
          transform={clima.codigo === 1 ? "translate(6 6) scale(.74)" : mostrarSol ? "translate(2 2) scale(.9)" : undefined}
          fill={clima.codigo >= 51 ? "#aabbd1" : "#f4f7fc"} stroke="#7588a5" strokeWidth=".75" />}
        {descripcion === "Niebla" && <path d="M5 22h12" stroke="#9aadc8" strokeWidth="1.4" strokeLinecap="round" />}
        {(descripcion === "Lluvia" || descripcion === "Llovizna") && <path d={descripcion === "Lluvia" ? "m9 20-1.3 2.5m6.3-2.5-1.3 2.5m6.3-2.5-1.3 2.5" : "m14 20-1.3 2.5"} stroke="#2980de" strokeWidth="1.7" strokeLinecap="round" />}
        {descripcion === "Nieve" && <circle cx="17.5" cy="21.5" r="1.5" fill="#82bfff" />}
        {descripcion === "Tormenta" && <path d="m13 17-2 3h2l-1 4 4-6h-2l1-1Z" fill="#ffbf2f" />}
      </svg>
    </span>
  );
}

export function TemperaturasClima({ clima }: { clima: ClimaDia }) {
  return <span className="whitespace-nowrap tabular-nums"><strong>{clima.maxima}°</strong><span className="text-tenue"> / {clima.minima}°</span></span>;
}

export function ResumenClima({ clima, ciudad, alAbrir }: { clima?: ClimaDia; ciudad: string; alAbrir: () => void }) {
  return (
    <button type="button" aria-label={"Ver detalle del clima de " + ciudad} title="Ver detalle del clima"
      className="flex shrink-0 items-center gap-1.5 rounded-md border border-borde bg-panel px-2 py-1 text-sm tabular-nums hover:bg-suave"
      onClick={(evento) => { evento.stopPropagation(); alAbrir(); }}>
      {clima ? <><IconoClima clima={clima} ciudad={ciudad} grande /><TemperaturasClima clima={clima} /></>
        : <><MapPin size={14} aria-hidden /><span className="text-tenue">Clima</span></>}
    </button>
  );
}

const SERIES = [
  { id: "temperatura", nombre: "Temperatura", unidad: "°", color: "#e8a400" },
  { id: "lluvia", nombre: "Precipitaciones", unidad: "%", color: "#2980de" },
  { id: "viento", nombre: "Viento", unidad: " km/h", color: "#258974" },
] as const;

export function DialogoDetalleClima({ clima, ciudad, fecha, alCerrar }: { clima?: ClimaDia; ciudad: string; fecha: string; alCerrar: () => void }) {
  const [serie, setSerie] = useState<(typeof SERIES)[number]>(SERIES[0]);
  const horas = clima?.horas ?? [];
  const puntos = horas.filter(({ hora }) => Number(hora.slice(0, 2)) % 3 === 0).map((dato) => ({ hora: dato.hora, valor: dato[serie.id] }));
  const valores = puntos.flatMap(({ valor }) => typeof valor === "number" ? [valor] : []);
  const minimo = Math.min(...valores), maximo = Math.max(...valores);
  const coordenadas = puntos.map(({ valor }, i) => typeof valor === "number"
    ? [((i + .5) * 320) / puntos.length, 78 - ((valor - minimo) / Math.max(1, maximo - minimo)) * 62] : null);
  const ruta = coordenadas.map((p, i) => p ? (i > 0 && coordenadas[i - 1] ? "L" : "M") + p.join(",") : "").join(" ");
  const datoMediodia = horas.find(({ hora }) => hora === "12:00");
  return (
    <Modal titulo="Detalle del clima" alCerrar={alCerrar}>
      <p className="text-sm font-medium">{ciudad}</p>
      <p className="mb-3 text-sm text-tenue">{fecha}</p>
      {!clima ? <p className="text-sm text-tenue">No hay datos para este día.</p> : <>
        <div className="mb-3 flex items-center gap-3 rounded-xl bg-suave p-3">
          <IconoClima clima={clima} ciudad={ciudad} tamano={48} />
          <div><p className="text-2xl"><TemperaturasClima clima={clima} /></p><p className="text-sm text-tenue">{condicion(clima.codigo)} · Máxima y mínima</p></div>
        </div>
        {datoMediodia && <div className="mb-3 text-xs text-tenue">
          <span className="font-medium">A las 12:00</span>
          {datoMediodia.lluvia != null && <> · Prob. de lluvia {datoMediodia.lluvia}%</>}
          {datoMediodia.humedad != null && <> · Humedad {datoMediodia.humedad}%</>}
          {datoMediodia.viento != null && <> · Viento {Math.round(datoMediodia.viento)} km/h</>}
        </div>}
        <div role="group" aria-label="Datos por hora" className="flex flex-wrap gap-1">
          {SERIES.map((item) => <button key={item.id} type="button" aria-pressed={serie.id === item.id} onClick={() => setSerie(item)}
            className="rounded-md px-2 py-1 text-sm hover:bg-suave aria-pressed:bg-acento-suave">{item.nombre}</button>)}
        </div>
        {valores.length ? (
          <div className="mt-3 rounded-xl border border-borde p-2">
            <svg aria-hidden="true" viewBox="0 0 320 84" preserveAspectRatio="none" className="h-24 w-full">
              <path d="M0 82h320" stroke="var(--borde)" />
              <path d={ruta} fill="none" stroke={serie.color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
              {coordenadas.map((p, i) => p && <circle key={i} cx={p[0]} cy={p[1]} r="2.5" fill={serie.color} />)}
            </svg>
            <ul className="flex text-center text-[10px] tabular-nums" aria-label={serie.nombre + " cada tres horas"}>
              {puntos.map(({ hora, valor }) => <li key={hora} className="min-w-0 flex-1"><strong>{typeof valor === "number" ? Math.round(valor) + serie.unidad : "—"}</strong><div className="text-tenue">{hora}</div></li>)}
            </ul>
          </div>
        ) : <p className="mt-3 text-sm text-tenue">No hay datos por hora para este indicador.</p>}
      </>}
      <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="mt-4 inline-block text-xs text-tenue underline">Datos de Open-Meteo</a>
    </Modal>
  );
}

function SelectorUbicacion({ etiqueta, valor, opciones, alElegir, anchoCompleto = false }: {
  etiqueta: string;
  valor: string;
  opciones: { codigo: string; nombre: string }[];
  alElegir: (valor: string) => void;
  anchoCompleto?: boolean;
}) {
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const seleccion = opciones.find((opcion) => opcion.codigo === valor);
  useLayoutEffect(() => {
    const ancla = boton.current;
    const menu = lista.current;
    if (!abierto || !ancla || !menu) return;

    function ubicar() {
      if (!ancla || !menu) return;
      const marco = ancla.getBoundingClientRect();
      const margen = 24;
      const arriba = marco.top - margen;
      const abajo = window.innerHeight - marco.bottom - margen;
      const preferido = anchoCompleto ? arriba : abajo;
      const alternativo = anchoCompleto ? abajo : arriba;
      const haciaArriba = preferido < 160 && alternativo > preferido ? !anchoCompleto : anchoCompleto;
      menu.style.left = marco.left + "px";
      menu.style.width = marco.width + "px";
      menu.style.top = haciaArriba ? "auto" : marco.bottom + "px";
      menu.style.bottom = haciaArriba ? window.innerHeight - marco.top + "px" : "auto";
      menu.style.maxHeight = `min(32rem, ${Math.max(0, haciaArriba ? arriba : abajo)}px)`;
    }
    ubicar();
    const elemento = menu.querySelector<HTMLButtonElement>('[aria-selected="true"]') ?? menu.querySelector<HTMLButtonElement>("button");
    elemento?.focus({ preventScroll: true });
    if (elemento && elemento.getBoundingClientRect().bottom > menu.getBoundingClientRect().bottom) {
      menu.scrollTop = elemento.getBoundingClientRect().bottom - menu.getBoundingClientRect().bottom + 8;
    }
    window.addEventListener("resize", ubicar);
    window.addEventListener("scroll", ubicar, true);
    return () => {
      window.removeEventListener("resize", ubicar);
      window.removeEventListener("scroll", ubicar, true);
    };
  }, [abierto, anchoCompleto]);

  function cerrar() {
    setAbierto(false);
    boton.current?.focus();
  }

  return (
    <div className={`grid min-w-0 gap-1 self-start text-sm ${anchoCompleto ? "col-span-2" : ""}`}
      onBlur={(evento) => { if (!evento.currentTarget.contains(evento.relatedTarget)) setAbierto(false); }}
      onKeyDown={(evento) => {
        if (abierto && evento.key === "Escape") {
          evento.stopPropagation();
          cerrar();
        }
      }}>
      <label id={id + "-label"} htmlFor={id}>{etiqueta}</label>
      <button type="button" id={id} ref={boton} aria-haspopup="listbox" aria-expanded={abierto} aria-controls={abierto ? id + "-opciones" : undefined}
        disabled={!opciones.length} className={claseCampo + " flex items-center justify-between gap-2 text-left"}
        onClick={() => setAbierto(!abierto)}
        onKeyDown={(evento) => {
          if (!abierto && ["ArrowDown", "ArrowUp"].includes(evento.key)) {
            evento.preventDefault();
            setAbierto(true);
          }
        }}>
        <span className="min-w-0 truncate">{seleccion?.nombre ?? `Selecciona ${etiqueta.toLowerCase()}`}</span>
        <ChevronDown size={16} aria-hidden className="shrink-0" />
      </button>
      {abierto && (
        <ul id={id + "-opciones"} ref={lista} role="listbox" aria-labelledby={id + "-label"}
          className="clima-opciones fixed z-[60] overflow-y-scroll border border-borde bg-campo shadow-md"
          onKeyDown={(evento) => {
            const botones = Array.from(evento.currentTarget.querySelectorAll("button"));
            const actual = botones.indexOf(evento.target as HTMLButtonElement);
            const destinos: Record<string, number> = { ArrowDown: actual + 1, ArrowUp: actual - 1, Home: 0, End: botones.length - 1 };
            if (!(evento.key in destinos)) return;
            evento.preventDefault();
            botones[Math.max(0, Math.min(botones.length - 1, destinos[evento.key]))]?.focus();
          }}>
          {opciones.map(({ codigo, nombre }) => <li key={codigo} role="presentation">
            <button type="button" role="option" tabIndex={-1} aria-selected={valor === codigo}
              className="w-full px-3 py-1.5 text-left hover:bg-[#1764cc] hover:text-white focus-visible:bg-[#1764cc] focus-visible:text-white aria-selected:bg-acento-suave"
              onClick={() => { alElegir(codigo); cerrar(); }}>{nombre}</button>
          </li>)}
        </ul>
      )}
    </div>
  );
}

export function DialogoCiudadClima({ ciudad, alElegir, alCerrar }: { ciudad: CiudadClima; alElegir: (ciudad: CiudadClima) => void; alCerrar: () => void }) {
  const [codigoRegion, setRegion] = useState(ciudad.codigoComuna.slice(0, -3));
  const [codigoComuna, setComuna] = useState(ciudad.codigoComuna);
  const region = REGIONES_CL.find((dato) => dato.codigo === codigoRegion);
  const comuna = region?.comunas.find((dato) => dato.codigo === codigoComuna);

  return (
    <Modal titulo="Ubicación del clima" alCerrar={alCerrar}>
      <p className="mb-3 text-sm text-tenue">Ubicación actual: {ciudad.nombre}</p>
      <form className="grid grid-cols-[5rem_minmax(0,1fr)] items-start gap-3" onSubmit={(evento) => {
        evento.preventDefault();
        if (region && comuna) alElegir(comuna.codigo === ciudad.codigoComuna ? ciudad : ciudadDeComuna(region, comuna));
      }}>
        <label className="grid gap-1 text-sm">
          País
          <input readOnly value="Chile" className={claseCampo} />
        </label>
        <SelectorUbicacion etiqueta="Región" valor={codigoRegion}
          opciones={REGIONES_CL.map(({ codigo, nombre }) => ({ codigo, nombre: nombre.replace(/^Región\s+(?:del?\s+)?/i, "") }))}
          alElegir={(codigo) => { if (codigo !== codigoRegion) { setRegion(codigo); setComuna(""); } }} />
        <SelectorUbicacion etiqueta="Comuna" valor={codigoComuna} opciones={region?.comunas ?? []} alElegir={setComuna} anchoCompleto />
        <button type="submit" disabled={!comuna} className={claseBotonPrincipal + " col-span-2 justify-self-end"}>Guardar ubicación</button>
      </form>
      <p className="mt-4 flex flex-wrap gap-x-2 text-xs text-tenue">
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">Datos de Open-Meteo</a>
        <a href="https://datos.bcn.cl/" target="_blank" rel="noreferrer" className="underline">Catálogo territorial BCN</a>
      </p>
    </Modal>
  );
}

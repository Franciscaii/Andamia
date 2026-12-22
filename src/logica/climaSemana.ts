import { useEffect, useState } from "react";
import { REGIONES_CL } from "../datos/comunasChile";

export type CiudadClima = { nombre: string; latitud: number; longitud: number; codigoComuna: string };
export type ClimaHora = { hora: string; temperatura: number | null; lluvia: number | null; viento: number | null; humedad: number | null };
export type ClimaDia = { codigo: number; maxima: number; minima: number; horas: ClimaHora[] };

type Region = typeof REGIONES_CL[number];
type Comuna = Region["comunas"][number];

const CLAVE = "andamia-ciudad-clima";
const SANTIAGO: CiudadClima = { nombre: "Santiago, Región Metropolitana de Santiago, Chile", latitud: -33.45, longitud: -70.67, codigoComuna: "13101" };
const cache = new Map<string, { datos: Map<string, ClimaDia>; caduca: number }>();

export function ciudadDeComuna(region: Region, comuna: Comuna): CiudadClima {
  return {
    nombre: [comuna.nombre, region.nombre, "Chile"].join(", "),
    latitud: comuna.latitud,
    longitud: comuna.longitud,
    codigoComuna: comuna.codigo,
  };
}

function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

function leerCiudad(): CiudadClima {
  try {
    const dato = JSON.parse(localStorage.getItem(CLAVE) ?? "null");
    if (typeof dato?.nombre !== "string" || !Number.isFinite(dato.latitud) || !Number.isFinite(dato.longitud)) return SANTIAGO;
    const pais = normalizar(dato.lugar?.pais || dato.nombre.split(",").at(-1) || "");
    if (pais !== "chile") return SANTIAGO;
    const nombre = normalizar(dato.lugar?.comuna ?? dato.nombre.split(",")[0]);
    const regionGuardada = normalizar(dato.lugar?.region || "").replace(/ de chile$/, "");
    for (const region of REGIONES_CL) {
      if (!dato.codigoComuna && regionGuardada && !normalizar(region.nombre).includes(regionGuardada)) continue;
      const comuna = region.comunas.find((c) => dato.codigoComuna ? c.codigo === dato.codigoComuna : normalizar(c.nombre) === nombre);
      if (comuna) return { ...ciudadDeComuna(region, comuna), latitud: dato.latitud, longitud: dato.longitud };
    }
  } catch { /* Se usa la ciudad inicial. */ }
  return SANTIAGO;
}

async function cargarClima(ciudad: CiudadClima, signal: AbortSignal) {
  const consulta = new URLSearchParams({
    latitude: String(ciudad.latitud), longitude: String(ciudad.longitud),
    daily: "weather_code,temperature_2m_max,temperature_2m_min",
    hourly: "temperature_2m,precipitation_probability,wind_speed_10m,relative_humidity_2m",
    timezone: "auto", past_days: "6", forecast_days: "7",
  });
  const respuesta = await fetch("https://api.open-meteo.com/v1/forecast?" + consulta, { signal });
  if (!respuesta.ok) throw new Error("Pronóstico no disponible.");
  const { daily, hourly } = await respuesta.json() as { daily: {
    time: string[]; weather_code: (number | null)[]; temperature_2m_max: (number | null)[]; temperature_2m_min: (number | null)[];
  }; hourly?: { time: string[] } & Record<"temperature_2m" | "precipitation_probability" | "wind_speed_10m" | "relative_humidity_2m", (number | null)[]> };
  const datos = new Map<string, ClimaDia>();
  daily.time.forEach((dia, indice) => {
    const [codigo, maxima, minima] = [daily.weather_code[indice], daily.temperature_2m_max[indice], daily.temperature_2m_min[indice]];
    if (typeof codigo === "number" && typeof maxima === "number" && typeof minima === "number") {
      datos.set(dia, { codigo, maxima: Math.round(maxima), minima: Math.round(minima), horas: [] });
    }
  });
  hourly?.time.forEach((marca, indice) => {
    const [dia, hora] = marca.split("T");
    datos.get(dia)?.horas.push({ hora, temperatura: hourly.temperature_2m[indice], lluvia: hourly.precipitation_probability[indice],
      viento: hourly.wind_speed_10m[indice], humedad: hourly.relative_humidity_2m[indice] });
  });
  return datos;
}

const CLAVE_WIDGET = "andamia-clima-widget-v2";
export const CAMBIO_CLIMA = "andamia:clima";
type ResumenClima = Record<string, { iconoClima: string; clima: string; temperaturas: string }>;

function guardarResumen(ciudad: CiudadClima, datos: Map<string, ClimaDia>) {
  if (leerCiudad().codigoComuna !== ciudad.codigoComuna) return;
  const dias: ResumenClima = {};
  for (const [fecha, { codigo, minima, maxima }] of datos) {
    const iconoClima = codigo === 0 ? "☀️" : codigo <= 2 ? "🌤️" : codigo === 3 ? "☁️" :
      codigo <= 48 ? "🌫️" : codigo >= 95 ? "⛈️" : (codigo >= 71 && codigo <= 77) || codigo >= 85 ? "❄️" : "🌧️";
    dias[fecha] = { iconoClima, temperaturas: `${maxima}°/${minima}°`, clima: `${iconoClima}  ↑${maxima}°  ↓${minima}°  ·  ${ciudad.nombre.split(",")[0]}` };
  }
  try {
    localStorage.setItem(CLAVE_WIDGET, JSON.stringify({ codigo: ciudad.codigoComuna, hora: Date.now(), dias }));
    window.dispatchEvent(new Event(CAMBIO_CLIMA));
  } catch { /* Puede no haber almacenamiento disponible. */ }
}

export function climaWidget(vigencia = 24 * 3600000): ResumenClima {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_WIDGET) ?? "null");
    if (guardado?.codigo === leerCiudad().codigoComuna && Date.now() - guardado.hora < vigencia) return guardado.dias ?? {};
  } catch { /* El clima es opcional. */ }
  return {};
}

export async function refrescarClimaWidget() {
  if (Object.keys(climaWidget(1800000)).length) return;
  const ciudad = leerCiudad();
  const control = new AbortController();
  const limite = setTimeout(() => control.abort(), 4500);
  try { guardarResumen(ciudad, await cargarClima(ciudad, control.signal)); }
  catch { /* Sin red se conserva el último pronóstico disponible. */ }
  finally { clearTimeout(limite); }
}

export function useClimaSemana(hoy: string) {
  const [ciudad, setCiudad] = useState(leerCiudad);
  const [pronostico, setPronostico] = useState<{ clave: string; datos: Map<string, ClimaDia> }>();
  const clave = [ciudad.latitud, ciudad.longitud, hoy].join("/");
  useEffect(() => {
    function sincronizar(evento: StorageEvent) {
      if (evento.key === CLAVE) setCiudad(leerCiudad());
    }
    window.addEventListener("storage", sincronizar);
    return () => window.removeEventListener("storage", sincronizar);
  }, []);
  useEffect(() => {
    const control = new AbortController();
    function actualizar() {
      const guardado = cache.get(clave);
      if (guardado && guardado.caduca > Date.now()) {
        guardarResumen(ciudad, guardado.datos);
        setPronostico({ clave, datos: guardado.datos });
        return;
      }
      void cargarClima(ciudad, control.signal).then((datos) => {
        if (control.signal.aborted) return;
        cache.set(clave, { datos, caduca: Date.now() + 30 * 60 * 1000 });
        guardarResumen(ciudad, datos);
        setPronostico({ clave, datos });
      }).catch(() => {});
    }
    actualizar();
    window.addEventListener("online", actualizar);
    const reloj = window.setInterval(actualizar, 30 * 60 * 1000);
    return () => {
      control.abort();
      window.clearInterval(reloj);
      window.removeEventListener("online", actualizar);
    };
  }, [ciudad, clave]);

  return {
    ciudad,
    climaDe: (dia: string) => pronostico?.clave === clave ? pronostico.datos.get(dia) : undefined,
    cambiarCiudad(nueva: CiudadClima) {
      setCiudad(nueva);
      try { localStorage.setItem(CLAVE, JSON.stringify(nueva)); } catch { /* La selección sigue activa en esta vista. */ }
      window.dispatchEvent(new Event(CAMBIO_CLIMA));
    },
  };
}

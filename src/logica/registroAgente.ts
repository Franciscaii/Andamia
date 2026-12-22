import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { format } from "date-fns";
import { useCuenta } from "../datos/cuenta";
import { ENERGIAS, ESTADOS, type EstadoAgente } from "./planificador";

type Registro = Record<string, EstadoAgente | null>;
type Preferencias = { habilitado: boolean; dias: Registro };
const EVENTO = "andamia-registro-agente";
const INICIAL: Preferencias = { habilitado: true, dias: {} };

function suscribir(escuchar: () => void) {
  window.addEventListener(EVENTO, escuchar);
  window.addEventListener("storage", escuchar);
  return () => {
    window.removeEventListener(EVENTO, escuchar);
    window.removeEventListener("storage", escuchar);
  };
}

function leer(clave: string) {
  try { return localStorage.getItem(clave); } catch { return null; }
}

function interpretar(datos: string | null): Preferencias {
  try {
    const valores = JSON.parse(datos ?? "null");
    if (!valores || typeof valores.habilitado !== "boolean" || !valores.dias || typeof valores.dias !== "object") return INICIAL;
    const dias = Object.fromEntries(Object.entries(valores.dias).filter(([dia, respuesta]) => {
      const estado = respuesta as EstadoAgente | null;
      return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dia) && (estado === null || (
        ENERGIAS.some(({ id }) => id === estado?.energia) && ESTADOS.some(({ id }) => id === estado?.estado)
      ));
    })) as Registro;
    return { habilitado: valores.habilitado, dias };
  } catch {
    return INICIAL;
  }
}

export function useRegistroAgente() {
  const uid = useCuenta((cuenta) => cuenta.usuario?.uid);
  const clave = `andamia-registro-agente-${uid ?? "local"}`;
  const datos = useSyncExternalStore(suscribir, () => leer(clave));
  const preferencias = useMemo(() => interpretar(datos), [datos]);
  const [hoy, setHoy] = useState(() => format(new Date(), "yyyy-MM-dd"));
  useEffect(() => {
    const actualizar = () => setHoy(format(new Date(), "yyyy-MM-dd"));
    const reloj = window.setInterval(actualizar, 30000);
    window.addEventListener("focus", actualizar);
    return () => {
      window.clearInterval(reloj);
      window.removeEventListener("focus", actualizar);
    };
  }, []);

  function guardar(cambiar: (actual: Preferencias) => Preferencias) {
    try {
      localStorage.setItem(clave, JSON.stringify(cambiar(interpretar(leer(clave)))));
      window.dispatchEvent(new Event(EVENTO));
      return true;
    } catch {
      return false;
    }
  }
  return {
    ...preferencias,
    hoy,
    activar: (habilitado: boolean) => guardar((actual) => ({ ...actual, habilitado })),
    registrar: (respuesta: EstadoAgente | null) => guardar((actual) => ({
      ...actual,
      dias: Object.fromEntries(Object.entries({ ...actual.dias, [hoy]: respuesta }).sort(([a], [b]) => a.localeCompare(b)).slice(-90)),
    })),
  };
}

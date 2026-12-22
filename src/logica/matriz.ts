import type { Lista, Prioridad, Tarea } from "../modelos/tipos";
import { isSameDay, isSameWeek } from "date-fns";
import { fechaDeTarea } from "./fechas";
import { estaPendiente } from "./vistas";

export type IdCuadrante = "urgente-importante" | "importante" | "urgente" | "ninguno";

export interface Cuadrante {
  id: IdCuadrante;
  nombre: string;
  ayuda: string;
  prioridad: Prioridad;
}

/**
 * Diseño de Andamia: cada cuadrante corresponde a un nivel de prioridad.
 * Orden de la usuaria, de izquierda a derecha y de arriba abajo.
 */
export const CUADRANTES: Cuadrante[] = [
  { id: "urgente-importante", nombre: "Urgencia alta + Importancia alta", ayuda: "Hazlo ahora", prioridad: "alta" },
  { id: "urgente", nombre: "Urgencia media + Importancia media", ayuda: "Resuélvelo rápido o delégalo", prioridad: "media" },
  { id: "importante", nombre: "Urgencia baja + Importancia baja", ayuda: "Suele contribuir a objetivos a largo plazo", prioridad: "baja" },
  { id: "ninguno", nombre: "Urgencia mínima + Importancia mínima", ayuda: "Déjalo para después", prioridad: "ninguna" },
];

export function prioridadDeCuadrante(id: IdCuadrante): Prioridad {
  return CUADRANTES.find((c) => c.id === id)?.prioridad ?? "ninguna";
}

export function cuadranteDePrioridad(prioridad: Prioridad): IdCuadrante {
  return CUADRANTES.find((c) => c.prioridad === prioridad)?.id ?? "ninguno";
}

export interface FiltrosMatriz {
  listaId: string | null;
  etiqueta: string | null;
  periodo?: "dia" | "semana" | null;
  dificultad?: Prioridad | null;
}

/** Solo pendientes, en el orden que ella les da arrastrándolas dentro de cada cuadrante. */
export function repartirEnCuadrantes(tareas: Tarea[], listas: Lista[], filtros: FiltrosMatriz, ahora = new Date()): Record<IdCuadrante, Tarea[]> {
  const excluidas = new Set(listas.filter((l) => !l.incluirEnTodas).map((l) => l.id));
  const reparto: Record<IdCuadrante, Tarea[]> = { "urgente-importante": [], importante: [], urgente: [], ninguno: [] };
  for (const t of tareas) {
    if (!estaPendiente(t)) continue;
    // Elegir una lista oculta en las vistas inteligentes la muestra igual.
    if (filtros.listaId ? t.listaId !== filtros.listaId : excluidas.has(t.listaId)) continue;
    if (filtros.etiqueta && !t.etiquetas.includes(filtros.etiqueta)) continue;
    if (filtros.dificultad && (t.dificultad ?? "ninguna") !== filtros.dificultad) continue;
    if (filtros.periodo) {
      const fecha = fechaDeTarea(t);
      if (!fecha || !(filtros.periodo === "dia" ? isSameDay(fecha, ahora) : isSameWeek(fecha, ahora, { weekStartsOn: 1 }))) continue;
    }
    reparto[cuadranteDePrioridad(t.prioridad)].push(t);
  }
  for (const lista of Object.values(reparto)) lista.sort((a, b) => a.orden - b.orden);
  return reparto;
}

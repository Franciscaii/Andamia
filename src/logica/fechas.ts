import { addDays, differenceInCalendarDays, format, isSameYear, parseISO, set, startOfDay } from "date-fns";
import { es } from "./idioma";
import type { Tarea } from "../modelos/tipos";

/** Fecha local de la tarea. Las de todo el día se leen como medianoche local, sin desfase. */
export function fechaDeTarea(tarea: Pick<Tarea, "vence">): Date | null {
  return tarea.vence ? parseISO(tarea.vence) : null;
}

export function fechaEnAgenda(tarea: Tarea, ahora: Date): Date | null {
  const fecha = fechaDeTarea(tarea);
  const rango = !tarea.esEvento && !tarea.fechaFija ? tarea.rangoFlexible : null;
  if (!rango) return fecha;
  if (tarea.estado === "completada") return tarea.completadaEn ? parseISO(tarea.completadaEn) : fecha;
  if (tarea.estado !== "pendiente") return fecha;
  const inicio = parseISO(rango.inicio);
  const asignada = fecha && fecha >= inicio && startOfDay(fecha) <= parseISO(rango.fin) ? fecha : inicio;
  const hoy = startOfDay(ahora);
  return asignada >= hoy ? asignada : set(hoy, { hours: asignada.getHours(), minutes: asignada.getMinutes() });
}

export function tareaAtrasada(tarea: Tarea, ahora: Date): boolean {
  const fin = !tarea.fechaFija ? tarea.rangoFlexible?.fin : undefined;
  return !tarea.esEvento && tarea.estado === "pendiente" && (diasHasta({ vence: fin ?? tarea.vence }, ahora) ?? 0) < 0;
}

export function diasHasta(tarea: Pick<Tarea, "vence">, ahora: Date): number | null {
  const fecha = fechaDeTarea(tarea);
  return fecha ? differenceInCalendarDays(fecha, ahora) : null;
}

export function etiquetaFecha(tarea: Pick<Tarea, "vence" | "todoElDia">, ahora: Date = new Date()): string {
  const fecha = fechaDeTarea(tarea);
  if (!fecha) return "";
  const dias = differenceInCalendarDays(fecha, ahora);
  let dia: string;
  if (dias === 0) dia = "Hoy";
  else if (dias === 1) dia = "Mañana";
  else if (dias === -1) dia = "Ayer";
  else if (dias > 1 && dias < 7) dia = format(fecha, "EEEE", { locale: es });
  else dia = format(fecha, isSameYear(fecha, ahora) ? "d MMM" : "d MMM yyyy", { locale: es });
  dia = dia.charAt(0).toUpperCase() + dia.slice(1);
  return tarea.todoElDia ? dia : `${dia} ${format(fecha, "HH:mm")}`;
}

export function aFechaInput(tarea: Pick<Tarea, "vence">): string {
  const fecha = fechaDeTarea(tarea);
  return fecha ? format(fecha, "yyyy-MM-dd") : "";
}

export function aHoraInput(tarea: Pick<Tarea, "vence" | "todoElDia">): string {
  const fecha = fechaDeTarea(tarea);
  return fecha && !tarea.todoElDia ? format(fecha, "HH:mm") : "";
}

/** Combina los valores de los campos de fecha y hora en el formato guardado. */
export function componerVence(fecha: string, hora: string): { vence: string | null; todoElDia: boolean } {
  if (!fecha) return { vence: null, todoElDia: false };
  if (!hora) return { vence: fecha, todoElDia: true };
  return { vence: parseISO(`${fecha}T${hora}:00`).toISOString(), todoElDia: false };
}

export function diaRelativo(dias: number, ahora: Date = new Date()): string {
  return format(addDays(startOfDay(ahora), dias), "yyyy-MM-dd");
}

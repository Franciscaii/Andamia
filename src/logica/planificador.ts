import { format, isValid, parseISO } from "date-fns";
import type { Prioridad, Tarea } from "../modelos/tipos";
import { diasHasta } from "./fechas";
import { dificultadDe } from "./semana";

export const ENERGIAS = [
  { id: "agotamiento", nombre: "Agotamiento" }, { id: "cansancio", nombre: "Cansancio" },
  { id: "ok", nombre: "OK" }, { id: "vitalidad", nombre: "Vitalidad" }, { id: "alto", nombre: "Alto rendimiento" },
] as const;
export const ESTADOS = [
  { id: "fatiga", nombre: "Fatiga mental" }, { id: "bajo", nombre: "Bajo rendimiento" },
  { id: "intermedio", nombre: "Rendimiento intermedio" }, { id: "dispersa", nombre: "Dispersa" },
  { id: "enfocada", nombre: "Con enfoque" },
] as const;
export type EstadoAgente = { energia: typeof ENERGIAS[number]["id"]; estado: typeof ESTADOS[number]["id"] };
export type ContextoPlan = EstadoAgente & { minutos: number; descanso?: number };
export type CandidataPlan = {
  id: number;
  titulo: string;
  descripcion?: string;
  importancia: Prioridad;
  dificultad: Prioridad;
  diasHasta: number | null;
  minutos: number;
  proyecto?: string;
  fijaHoy: boolean;
  preferencia: number;
};
export type MensajePlan = { rol: "usuario" | "agente"; texto: string };
export type ConsultaPlan = ContextoPlan & { tareas: CandidataPlan[]; chat: MensajePlan[] };
export type SugerenciaPlan = { id: number; motivo: string };
export type RespuestaPlan = { plan: SugerenciaPlan[]; mensaje: string };

const PESO: Record<Prioridad, number> = { ninguna: 0, baja: 1, media: 2, alta: 3 };
const perfil = (tarea: Tarea) => `${tarea.prioridad}/${dificultadDe(tarea)}`;
const energiaBaja = ({ energia }: EstadoAgente) => energia === "cansancio" || energia === "agotamiento";

export function preferenciasDeOrden(tareas: Tarea[], registro: Record<string, EstadoAgente | null>, hoy: EstadoAgente) {
  const porDia = new Map<string, { tarea: Tarea; hora: number }[]>();
  for (const tarea of tareas) {
    if (tarea.estado !== "completada" || tarea.eliminadaEn !== null || tarea.esEvento || !tarea.completadaEn) continue;
    const fecha = parseISO(tarea.completadaEn);
    if (!isValid(fecha)) continue;
    const dia = format(fecha, "yyyy-MM-dd");
    const grupo = porDia.get(dia) ?? [];
    grupo.push({ tarea, hora: fecha.getTime() });
    porDia.set(dia, grupo);
  }
  const puntajes = new Map<string, { total: number; peso: number }>();
  for (const dia of [...porDia.keys()].sort().slice(-60)) {
    const grupo = porDia.get(dia)!;
    if (grupo.length < 2) continue;
    const entrada = registro[dia];
    const peso = entrada ? 1 + Number(entrada.energia === hoy.energia) + Number(entrada.estado === hoy.estado) : 1;
    grupo.sort((a, b) => a.hora - b.hora || a.tarea.orden - b.tarea.orden);
    grupo.forEach(({ tarea }, indice) => {
      const clave = perfil(tarea);
      const acumulado = puntajes.get(clave) ?? { total: 0, peso: 0 };
      acumulado.total += (1 - 2 * indice / (grupo.length - 1)) * peso;
      acumulado.peso += peso;
      puntajes.set(clave, acumulado);
    });
  }
  return new Map([...puntajes].map(([clave, { total, peso }]) => [clave, Math.round(18 * total / (peso + 2))]));
}

export function descansoMaximo(minutos: number) {
  return Math.min(60, minutos - 5);
}

export function duracionValida(horas: number) {
  return Number.isInteger(horas * 2) && horas >= 0.5 && horas <= 8;
}

export function candidatasParaPlan(tareas: Tarea[], contexto: ContextoPlan, ahora = new Date(), preferencias = new Map<string, number>()) {
  const reducirCarga = energiaBaja(contexto) || ["fatiga", "bajo", "dispersa"].includes(contexto.estado);
  const hoy = format(ahora, "yyyy-MM-dd");
  return tareas.map((tarea, indice) => {
    const dificultad = dificultadDe(tarea);
    const dias = diasHasta({ vence: tarea.fechaFija ? tarea.vence : tarea.rangoFlexible?.fin ?? tarea.vence }, ahora);
    const minutos = tarea.duracionMinutos ?? 0;
    const preferencia = preferencias.get(perfil(tarea)) ?? 0;
    const candidata: CandidataPlan = {
      proyecto: tarea.listaId === "bandeja" ? undefined : tarea.listaId, id: indice + 1, titulo: tarea.titulo, descripcion: tarea.descripcion, importancia: tarea.prioridad, dificultad,
      diasHasta: dias, minutos, fijaHoy: Boolean(tarea.fechaFija && dias !== null && dias <= 0 || tarea.rangoFlexible && dias === 0), preferencia,
    };
    const plazo = dias === null ? 0 : dias <= 0 ? 24 : dias === 1 ? 14 : dias <= 7 ? 5 : 0;
    const carga = PESO[dificultad] * (reducirCarga ? -7 : contexto.energia === "alto" || contexto.energia === "vitalidad" ? 3 : -2);
    return { candidata, tarea, puntos: PESO[tarea.prioridad] * 12 + plazo + carga + preferencia };
  }).filter(({ candidata, tarea }) => (!tarea.fechaFija || candidata.fijaHoy)
      && (tarea.fechaFija || !tarea.rangoFlexible || (hoy >= tarea.rangoFlexible.inicio && hoy <= tarea.rangoFlexible.fin))
      && Number.isSafeInteger(candidata.minutos) && candidata.minutos > 0)
    .sort((a, b) => Number(b.candidata.fijaHoy) - Number(a.candidata.fijaHoy)
      || (a.candidata.fijaHoy ? PESO[b.tarea.prioridad] - PESO[a.tarea.prioridad] : 0)
      || b.puntos - a.puntos || a.candidata.minutos - b.candidata.minutos || a.tarea.orden - b.tarea.orden);
}

// Las tareas de hasta diez minutos comparten un bloque de hasta media hora.
export function pausasDe(tareas: { minutos: number }[]) {
  let acumulado = 0;
  return tareas.map(({ minutos }, i) => {
    acumulado += minutos;
    const siguiente = tareas[i + 1];
    const pausa = !!siguiente && (minutos > 10 || siguiente.minutos > 10 || acumulado + siguiente.minutos > 30);
    if (pausa) acumulado = 0;
    return pausa;
  });
}

export function tiempoUsado(tareas: { minutos: number }[], descanso: number) {
  return tareas.reduce((s,t) => s + t.minutos, 0) + pausasDe(tareas).filter(Boolean).length * descanso;
}

export function ajustarAlTiempo(tareas: CandidataPlan[], sugerencias: SugerenciaPlan[], contexto: ContextoPlan, completar = true, directo = false) {
  const descanso = contexto.descanso ?? 0;
  const restante = contexto.minutos;
  if (descanso < 0 || descanso >= restante) throw new Error("El descanso debe ser menor que el tiempo disponible.");
  const propuestas = new Map(sugerencias.map(p => [p.id, p]));
  const orden = new Map(sugerencias.map((p, i) => [p.id, i]));
  const candidatas = tareas.filter(t => completar || t.fijaHoy || propuestas.has(t.id));
  const exigente = (t: CandidataPlan) => t.importancia === "alta" && t.dificultad === "alta";
  const proxima = (t: CandidataPlan) => t.fijaHoy || (t.diasHasta !== null && t.diasHasta <= 2);
  const atrasada = (t: CandidataPlan) => t.fijaHoy && (t.diasHasta ?? 0) < 0;
  const critica = (t: CandidataPlan) => exigente(t) && proxima(t);
  const presion = candidatas.filter(critica).length >= 3;
  const foco = directo || contexto.estado === "dispersa" || contexto.minutos <= 30;
  const carga = (t: CandidataPlan) => t.dificultad === "ninguna" ? 2 : PESO[t.dificultad];
  const urgente = (t: CandidataPlan) => !t.fijaHoy && t.diasHasta === 1 && t.importancia === "alta";
  const prioridad = (a: CandidataPlan, b: CandidataPlan) => PESO[b.importancia] - PESO[a.importancia];
  const fijas = candidatas.filter(t => t.fijaHoy).sort((a,b) =>
    Number(atrasada(b)) - Number(atrasada(a)) || prioridad(a,b) || (presion ? Number(exigente(b)) - Number(exigente(a)) : carga(a) - carga(b)));
  const flexibles = candidatas.filter(t => !t.fijaHoy).sort((a,b) =>
    Number(proxima(b)) - Number(proxima(a)) || Number(urgente(b)) - Number(urgente(a))
    || (presion ? Number(exigente(b)) - Number(exigente(a)) : 0)
    || (foco ? prioridad(a,b) : 0)
    || (energiaBaja(contexto) || contexto.estado === "fatiga" ? carga(a) - carga(b) : 0)
    || (orden.get(a.id) ?? Infinity) - (orden.get(b.id) ?? Infinity));
  let elegidas: CandidataPlan[] = [];
  const ligera = (t: CandidataPlan) => carga(t) === 1 && t.minutos <= 30;
  function ordenar(lista: CandidataPlan[]) {
    lista.sort((a,b) => Number(atrasada(b)) - Number(atrasada(a))
      || (presion ? Number(critica(b)) - Number(critica(a)) : 0)
      || Number(urgente(b)) - Number(urgente(a))
      || Number(b.fijaHoy) - Number(a.fijaHoy)
      || (foco || presion ? prioridad(a,b) : carga(a) - carga(b))
      || prioridad(a,b));
    if (!presion && !foco && !atrasada(lista[0]) && !urgente(lista[0])) {
      const inicio = lista.filter(ligera).sort((a,b) =>
        Number(b.minutos >= 20) - Number(a.minutos >= 20) || prioridad(a,b))[0];
      if (inicio) lista.unshift(...lista.splice(lista.indexOf(inicio),1));
    }
    if (contexto.estado === "enfocada" && !presion) {
      for (let i = 1; i < lista.length; i++) {
        const proyecto = lista[i-1].proyecto;
        if (!proyecto) continue;
        const j = lista.findIndex((t,k) => k >= i && t.proyecto === proyecto
          && t.fijaHoy === lista[i].fijaHoy && t.importancia === lista[i].importancia
          && proxima(t) === proxima(lista[i]) && atrasada(t) === atrasada(lista[i]));
        if (j > i) lista.splice(i,0,...lista.splice(j,1));
      }
    }
    return lista;
  }
  const activar = (t: CandidataPlan) => ligera(t) && t.minutos >= 20;
  if (!foco && !presion && !fijas.some(ligera)) {
    flexibles.sort((a,b) => Number(proxima(b)) - Number(proxima(a)) || Number(activar(b)) - Number(activar(a)));
  }
  for (const t of [...fijas, ...flexibles]) {
    const libre = restante - tiempoUsado(elegidas, descanso);
    if (!t.fijaHoy && elegidas.length && libre <= 15 && !(t.minutos <= 10 && elegidas.at(-1)!.minutos <= 10)) continue;
    if (t.minutos > libre + descanso) continue;
    const propuesta = ordenar([...elegidas,t]);
    if (tiempoUsado(propuesta, descanso) <= restante) elegidas = propuesta;
    if (tiempoUsado(elegidas, descanso) === restante) break;
  }
  return elegidas.map((t,i) => ({
    id: t.id,
    motivo: atrasada(t) ? "Fecha fija atrasada." : presion && critica(t) ? "Hay al menos tres tareas de prioridad y carga altas. Empieza por ellas."
      : urgente(t) ? "Es prioritaria y su plazo termina mañana."
      : !i && foco ? "Concéntrate primero en esta tarea."
      : !i && carga(t) === 1 ? "Empieza con una tarea de carga baja para tomar ritmo."
      : propuestas.get(t.id)?.motivo || (t.fijaHoy ? "Tiene fecha fija para hoy." : "Cabe en el tiempo disponible."),
  }));
}

export function avancePrioritario(tareas: CandidataPlan[], contexto: ContextoPlan) {
  if (contexto.minutos > 30) return;
  return tareas.find(t => t.importancia === "alta" && t.minutos > contexto.minutos
    && (t.fijaHoy || !tareas.some(otra => otra.fijaHoy)));
}

export function avancePosible(tareas: CandidataPlan[], ids: number[], contexto: ContextoPlan) {
  const seleccion = ids.flatMap(id => tareas.filter(t => t.id === id));
  const libre = contexto.minutos - tiempoUsado(seleccion, contexto.descanso ?? 0);
  const minutos = libre - (seleccion.length ? contexto.descanso ?? 0 : 0);
  if ((seleccion.length && libre <= 15) || minutos <= 0) return;
  const tarea = tareas.find(t => !ids.includes(t.id) && t.minutos > minutos && (t.fijaHoy || t.importancia === "alta"));
  if (tarea) return { tarea, minutos };
}

export function planLocal(tareas: CandidataPlan[], contexto: ContextoPlan) {
  const sugerencias = tareas.map((tarea) => ({
    id: tarea.id,
    motivo: tarea.fijaHoy ? "Tiene fecha fija para hoy."
      : tarea.diasHasta !== null && tarea.diasHasta <= 1 ? "Su fecha está próxima o ya pasó."
        : tarea.importancia === "alta" ? "Está marcada con importancia alta."
          : tarea.preferencia > 2 ? "Tienes tendencia a empezar antes por tareas de este tipo."
          : contexto.estado !== "enfocada" || energiaBaja(contexto)
            ? "Cabe en un bloque manejable para tu energía actual."
            : "Cabe en el tiempo disponible.",
  }));
  return ajustarAlTiempo(tareas, sugerencias, contexto);
}

import { describe, expect, it } from "vitest";
import { alternarFiltroSemana, contenidoDelDia, diasDeSemana, hayTareaPendienteElDia, nombreCortoDia, progresoDe, tituloDelDia } from "../../src/logica/semana";
import type { Lista, Tarea } from "../../src/modelos/tipos";
import { entradasEnRango } from "../../src/logica/calendario";
import { tareaAtrasada } from "../../src/logica/fechas";

const base = {
  id: "t", listaId: "bandeja", titulo: "x", descripcion: "", estado: "pendiente", prioridad: "ninguna",
  vence: "2026-11-09", todoElDia: true, zonaHoraria: "America/Santiago", etiquetas: [], subtareas: [],
  repeticion: null, repetirDesde: "vencimiento", repetidaDe: null, recordatorios: [], avisosEnviados: [],
  columnaId: null, orden: 1, completadaEn: null, eliminadaEn: null, creadaEn: "", modificadaEn: "",
} as Tarea;
const listas: Lista[] = [];
const ahora = new Date(2026, 10, 11, 10, 0); // miércoles 11

describe("semana", () => {
  it("mueve la flexible pendiente al día actual y solo la marca atrasada después del fin", () => {
    const tarea = { ...base, vence: "2026-12-12", fechaFija: false, rangoFlexible: { inicio: "2026-12-12", fin: "2026-12-31" } };
    const inicio = new Date(2026, 11, 12);
    const siguiente = new Date(2026, 11, 13);
    const fin = new Date(2026, 11, 31);
    const vencida = new Date(2027, 0, 1);
    expect(contenidoDelDia([tarea], listas, inicio, siguiente).tareas).toEqual([]);
    expect(hayTareaPendienteElDia([tarea], listas, inicio, siguiente)).toBe(false);
    expect(hayTareaPendienteElDia([tarea], listas, siguiente, siguiente)).toBe(true);
    expect(tareaAtrasada(tarea, fin)).toBe(false);
    expect(contenidoDelDia([tarea], listas, fin, vencida).tareas).toEqual([]);
    expect(hayTareaPendienteElDia([tarea], listas, fin, vencida)).toBe(false);
    expect(tareaAtrasada(tarea, vencida)).toBe(true);
    expect(contenidoDelDia([tarea], listas, vencida, vencida).tareas).toEqual([tarea]);
    expect(entradasEnRango([tarea], inicio, vencida, vencida).map((entrada) => entrada.fecha)).toEqual([vencida]);
  });

  it("marca las fechas con tareas pendientes y omite eventos, completadas y atrasos de otro dia", () => {
    const dia = new Date(2026, 10, 9);
    expect(hayTareaPendienteElDia([base], listas, dia, ahora)).toBe(true);
    expect(hayTareaPendienteElDia([{ ...base, esEvento: true }], listas, dia, ahora)).toBe(false);
    expect(hayTareaPendienteElDia([{ ...base, estado: "completada" }], listas, dia, ahora)).toBe(false);
    expect(hayTareaPendienteElDia([base], listas, ahora, ahora)).toBe(false);
  });
  it("permite dos categorias, conserva una y restaura Todos", () => {
    expect(alternarFiltroSemana(["todos"], "eventos")).toEqual(["eventos"]);
    expect(alternarFiltroSemana(["eventos"], "tareas")).toEqual(["eventos", "tareas"]);
    expect(alternarFiltroSemana(["eventos", "tareas"], "habitos")).toEqual(["eventos", "tareas"]);
    expect(alternarFiltroSemana(["eventos", "tareas"], "eventos")).toEqual(["tareas"]);
    expect(alternarFiltroSemana(["tareas"], "tareas")).toEqual(["tareas"]);
    expect(alternarFiltroSemana(["eventos", "tareas"], "todos")).toEqual(["todos"]);
  });

  it("va de lunes a domingo", () => {
    const dias = diasDeSemana(ahora);
    expect(dias.map((d) => d.getDate())).toEqual([9, 10, 11, 12, 13, 14, 15]);
    expect(nombreCortoDia(dias[0])).toBe("Lun");
    expect(tituloDelDia(ahora, ahora)).toBe("Hoy, mié 11 de noviembre");
    expect(tituloDelDia(dias[4], ahora)).toBe("Vie 13 de noviembre");
  });

  it("separa eventos, cuenta el progreso solo con tareas e incluye lo atrasado hoy", () => {
    const tareas = [
      { ...base, id: "a", vence: "2026-11-11" },
      { ...base, id: "b", vence: "2026-11-11", estado: "completada" },
      { ...base, id: "c", vence: "2026-11-09" },
      { ...base, id: "d", vence: "2026-11-11", esEvento: true },
      { ...base, id: "e", vence: "2026-11-09", esEvento: true },
      { ...base, id: "f", vence: "2026-11-11", eliminadaEn: "2026-11-10" },
    ] as Tarea[];
    const hoy = contenidoDelDia(tareas, listas, ahora, ahora);
    expect(hoy.eventos.map((t) => t.id)).toEqual(["d"]);
    expect(hoy.tareas.map((t) => t.id).sort()).toEqual(["a", "b", "c"]);
    expect(hoy.progreso).toEqual({ hechas: 1, total: 3, porcentaje: 33 });

    const lunes = contenidoDelDia(tareas, listas, new Date(2026, 10, 9), ahora);
    expect(lunes.eventos.map((t) => t.id)).toEqual(["e"]);
    expect(lunes.tareas.map((t) => t.id)).toEqual(["c"]);
  });

  it("las tareas del día siguen su orden manual, aunque tengan hora", () => {
    const listas: Lista[] = [];
    const tareas = [
      { ...base, id: "x", vence: "2026-11-11T09:00:00", todoElDia: false, orden: 30 },
      { ...base, id: "y", vence: "2026-11-11", orden: 10 },
      { ...base, id: "z", vence: "2026-11-11", orden: 20 },
    ] as Tarea[];
    expect(contenidoDelDia(tareas, listas, ahora, ahora).tareas.map((t) => t.id)).toEqual(["y", "z", "x"]);
  });

  it("sin tareas el progreso es 0 %", () => {
    expect(progresoDe([])).toEqual({ hechas: 0, total: 0, porcentaje: 0 });
  });
});

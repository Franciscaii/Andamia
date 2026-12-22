import { expect, test } from "vitest";
import { avancePrioritario, tiempoUsado, avancePosible, ajustarAlTiempo, candidatasParaPlan, descansoMaximo, planLocal, type CandidataPlan, type ContextoPlan } from "../../src/logica/planificador";
import type { Tarea } from "../../src/modelos/tipos";

const contexto: ContextoPlan = { minutos: 60, descanso: 10, energia: "ok", estado: "fatiga" };
const fija: CandidataPlan = { id: 1, titulo: "Informe", importancia: "alta", dificultad: "alta", diasHasta: 0, minutos: 30, fijaHoy: true, preferencia: 0 };
const facil: CandidataPlan = { ...fija, id: 2, dificultad: "baja", importancia: "baja", minutos: 10, fijaHoy: false };

test("descanso siempre inferior al total", () => {
  expect(descansoMaximo(30)).toBe(25);
  expect(descansoMaximo(60)).toBe(55);
  expect(descansoMaximo(90)).toBe(60);
  for (const descanso of [30, 40]) expect(() => planLocal([fija], { ...contexto, minutos: 30, descanso })).toThrow();
});
test("la tarea ligera inicia con fatiga solo si cabe junto a la fija y la pausa", () => {
  expect(planLocal([fija, facil], contexto).map(t => t.id)).toEqual([2, 1]);
  expect(planLocal([facil, fija], { ...contexto, minutos: 45 }).map(t => t.id)).toEqual([1]);
  expect(planLocal([facil, fija], { ...contexto, estado: "enfocada", energia: "alto" }).map(t => t.id)).toEqual([2,1]);
});
test("ante varias tareas exigentes se empieza por ellas incluso si el agente sugiere otra", () => {
  const tareas = [facil, fija, { ...fija, id: 4, fijaHoy: false, minutos: 25 }, { ...fija, id: 3, fijaHoy: false, minutos: 20 }];
  expect(ajustarAlTiempo(tareas, [{ id: 2, motivo: "primera" }], contexto).map(t => t.id)).toEqual([1, 3]);
});
test("ventana inclusiva para adelantar flexibles y fecha exacta para fijas", () => {
  const tareas = [false,true].map(fechaFija => ({ fechaFija, vence: "2026-12-20", prioridad: "alta", duracionMinutos: 15, rangoFlexible: fechaFija ? null : { inicio: "2026-12-15", fin: "2026-12-18" } } as Tarea));
  const ids = (dia: number) => candidatasParaPlan(tareas, contexto, new Date(2026,11,dia)).map(t => t.candidata.id);
  expect(ids(14)).toEqual([]);
  expect(ids(15)).toEqual([1]);
  expect(ids(18)).toEqual([1]);
  expect(ids(19)).toEqual([]);
  expect(ids(20)).toEqual([2]);
});
test("dos exigentes no activan la excepción y la dispersión cambia el inicio", () => {
  const tareas = [fija, facil, { ...fija, id: 3, fijaHoy: false }];
  expect(planLocal(tareas, contexto)[0].id).toBe(2);
  expect(planLocal([fija, facil], { ...contexto, estado: "dispersa" })[0].id).toBe(1);
});
test("respeta los 15 minutos finales y solo propone avances", () => {
  const tareas = [{ ...fija, minutos: 45 }, { ...facil, minutos: 5 }];
  expect(planLocal(tareas, contexto).map(t => t.id)).toEqual([1]);
  expect(avancePosible(tareas,[1],contexto)).toBeUndefined();
  const larga = { ...fija, minutos: 90 };
  expect(planLocal([larga], contexto)).toEqual([]);
  expect(avancePosible([larga], [], contexto)?.minutos).toBe(60);
  expect(avancePosible([fija, { ...larga, id: 3 }], [1], contexto)?.minutos).toBe(20);
});
test("el último día del rango se trata como fijo", () => {
  const tarea = { rangoFlexible: { inicio: "2026-12-15", fin: "2026-12-18" }, duracionMinutos: 20, prioridad: "alta" } as Tarea;
  expect(candidatasParaPlan([tarea], contexto, new Date(2026,11,18))[0].candidata.fijaHoy).toBe(true);
});

test("no cuenta para sobrecarga una flexible que vence en cinco días", () => {
  const tareas = [fija, { ...fija, id: 3 }, { ...fija, id: 4, fijaHoy: false, diasHasta: 5 }, facil];
  expect(planLocal(tareas, {...contexto, minutos: 150})[0].id).toBe(2);
});
test("agrupa tareas pequeñas sin perder la pausa antes del bloque siguiente", () => {
  expect(tiempoUsado([{minutos:5},{minutos:10},{minutos:5},{minutos:60}],15)).toBe(95);
});
test("inicio gradual y prioridad producen órdenes distintos sin desplazar la fija", () => {
  const tareas = [fija,{...facil,minutos:20}];
  expect(ajustarAlTiempo(tareas,[],contexto).map(t=>t.id)).toEqual([2,1]);
  expect(ajustarAlTiempo(tareas,[],contexto,true,true).map(t=>t.id)).toEqual([1,2]);
});
test("una fija atrasada va antes que una de hoy", () => {
  const atrasada = {...facil, fijaHoy:true, diasHasta:-1};
  expect(planLocal([fija, atrasada], contexto)[0].id).toBe(2);
});
test("en media hora se ofrece avanzar una tarea importante sin cambiar su duración", () => {
  const larga = {...fija, minutos:120};
  expect(avancePrioritario([larga,facil], {...contexto,minutos:30})).toEqual(larga);
});

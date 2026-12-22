import { useState } from "react";
import { addDays, addMonths, format, isSameMonth, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { es } from "../logica/idioma";
import type { Tarea } from "../modelos/tipos";

export function SelectorFechaFlexible({ fecha, fija, rango, alCambiar, alRango, alIncompleto }: {
  fecha: string;
  fija: boolean;
  rango: Tarea["rangoFlexible"];
  alCambiar: (fija: boolean) => void;
  alRango: (rango: NonNullable<Tarea["rangoFlexible"]>) => void;
  alIncompleto?: (incompleto: boolean) => void;
}) {
  const [abierto, setAbierto] = useState(!fija);
  const [inicio, setInicio] = useState<string | null>(null);
  function elegir(dia: string) {
    if (!inicio) {
      setInicio(dia);
      alIncompleto?.(true);
      return;
    }
    const [desde, hasta] = [inicio, dia].sort();
    alRango({ inicio: desde, fin: hasta });
    setInicio(null);
    alIncompleto?.(false);
  }
  return (
    <section aria-label="¿Fecha flexible?" role="group">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2">
        <h3 className="text-xs font-semibold tracking-wide text-tenue uppercase">¿Fecha flexible?</h3>
        {!fija && rango && <p className="text-xs text-tenue">
          {format(parseISO(rango.inicio), "dd/MM/yyyy")} – {format(parseISO(rango.fin), "dd/MM/yyyy")}
        </p>}
      </div>
      <div className="grid grid-cols-2 gap-1">
        {([{ fija: false, titulo: "Sí", ayuda: "Se puede mover" }, { fija: true, titulo: "No", ayuda: "Debe hacerse ese día" }]).map((opcion) => (
          <button key={opcion.titulo} type="button" title={opcion.ayuda} aria-pressed={fija === opcion.fija}
            aria-expanded={opcion.fija ? undefined : abierto && !fija}
            disabled={opcion.fija && !fecha}
            onClick={() => {
              alCambiar(opcion.fija);
              setAbierto(!opcion.fija);
              if (opcion.fija) {
                setInicio(null);
                alIncompleto?.(false);
              }
            }}
            className="rounded-md border border-borde bg-panel px-1.5 py-1 text-xs font-semibold hover:border-acento aria-pressed:border-acento aria-pressed:bg-acento aria-pressed:text-sobre-acento">
            {opcion.titulo}
          </button>
        ))}
      </div>
      {!fija && abierto && <CalendarioRangoTarea fecha={rango?.inicio ?? fecha}
        inicio={inicio ?? rango?.inicio ?? null} fin={inicio ? null : rango?.fin ?? null} elegir={elegir} />}
    </section>
  );
}

export function CalendarioRangoTarea({ fecha, inicio, fin, elegir }: {
  fecha: string;
  inicio: string | null;
  fin: string | null;
  elegir: (dia: string) => void;
}) {
  const [mes, setMes] = useState(() => startOfMonth(fecha ? parseISO(fecha) : new Date()));
  const primero = startOfWeek(mes, { weekStartsOn: 1 });
  return (
    <section aria-label="Calendario de rango" className="calendario-rango-tarea mt-2 max-w-72 rounded-lg border border-borde bg-panel p-2">
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-label="Mes anterior" className="rounded-md p-1 hover:bg-suave" onClick={() => setMes(addMonths(mes, -1))}><ChevronLeft size={16} /></button>
        <span aria-live="polite" className="text-xs font-semibold capitalize">{format(mes, "MMMM yyyy", { locale: es })}</span>
        <button type="button" aria-label="Mes siguiente" className="rounded-md p-1 hover:bg-suave" onClick={() => setMes(addMonths(mes, 1))}><ChevronRight size={16} /></button>
      </div>
      <p className="mt-1 text-center text-xs text-tenue">{inicio && !fin ? "Selecciona la fecha de fin" : "Selecciona la fecha de inicio"}</p>
      <div className="mt-1 grid grid-cols-7 text-center text-xs">
        {["L", "M", "X", "J", "V", "S", "D"].map((dia) => <span aria-hidden key={dia} className="py-1 text-tenue">{dia}</span>)}
        {Array.from({ length: 42 }, (_, indice) => {
          const dia = addDays(primero, indice);
          const clave = format(dia, "yyyy-MM-dd");
          const extremo = clave === inicio || clave === fin;
          const dentro = inicio && fin && clave > inicio && clave < fin;
          return isSameMonth(dia, mes) ? (
            <button key={clave} type="button" aria-label={format(dia, "d 'de' MMMM 'de' yyyy", { locale: es })}
              aria-pressed={extremo} onClick={() => elegir(clave)}
              className={`rounded-md py-1 tabular-nums hover:outline hover:outline-acento ${extremo ? "bg-acento text-sobre-acento" : dentro ? "bg-acento-suave" : ""}`}>
              {dia.getDate()}
            </button>
          ) : <span key={clave} />;
        })}
      </div>
    </section>
  );
}

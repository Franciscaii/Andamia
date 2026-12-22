import ilustracionesAgente from "../assets/ilustraciones-agente.svg?url";

const POSTURAS: Record<string, { cabeza: readonly [number, number]; cuerpo: string } | undefined> = {
  agotamiento: { cabeza: [25.5, 17], cuerpo: "M20 16.5l-7-.5-7 1-3-1m10 0L8 20H4m15-3 3 3h6" },
  cansancio: { cabeza: [18, 7], cuerpo: "M16.5 10.5 13 16l-2 8m2-8 5 7 3 .5m-5-13 4 3 1 5m-5-8-5 2-1 4" },
  ok: { cabeza: [16, 5], cuerpo: "M16 9v8m0 0-4 7m4-7 4 7M16 9l-5 2-1 6m6-8 5 2 1 6" },
  vitalidad: { cabeza: [16, 8], cuerpo: "M16 12v6m0 0-5 6m5-6 5 6m-5-12-5-2-4-5m9 7 5-2 4-5" },
  alto: { cabeza: [16, 9], cuerpo: "M16 13v5m0 0-3 4m3-4 3 4m-3-9-4-3-1-7m5 10 4-3 1-7M8 19l-1 3m16-3 1 3M16 24v2" },
};

function IconoEnergia({ nivel }: { nivel: string }) {
  const postura = POSTURAS[nivel];
  if (!postura) return null;
  return (
    <svg className="planificador-icono-energia h-6 w-7 shrink-0" viewBox="0 0 32 28" aria-hidden="true" focusable="false">
      <circle cx={postura.cabeza[0]} cy={postura.cabeza[1]} r="2.25" fill="currentColor" />
      <path d={postura.cuerpo} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function OpcionesAgente<T extends string>({ titulo, opciones, valor, cambiar, tono, ilustradas = false }: {
  titulo: string; opciones: readonly { id: T; nombre: string }[]; valor: T | null;
  cambiar: (valor: T) => void; tono: "energia" | "mental"; ilustradas?: boolean;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">{titulo}</legend>
      <div className={ilustradas ? "grid grid-cols-3 gap-1.5 sm:grid-cols-5" : "flex flex-wrap gap-1.5"} data-tono-agente={tono}>
        {opciones.map(({ id, nombre }, indice) => (
          <button key={id} type="button" aria-pressed={valor === id} onClick={() => cambiar(id)}
            className={`planificador-opcion inline-flex items-center gap-1.5 border text-xs font-medium ${ilustradas ? "min-h-18 flex-col justify-center rounded-xl px-1 py-2 text-center leading-tight" : "rounded-full px-3 py-1.5"}`}>
            {ilustradas ? <svg aria-hidden="true" className="agente-ilustracion"><use href={ilustracionesAgente + "#opcion-" + (indice + (tono === "mental" ? 5 : 0))} /></svg>
              : tono === "energia" && <IconoEnergia nivel={id} />}
            {nombre}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

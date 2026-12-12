import { useState } from "react";
import { ChevronDown, Plus, Tag } from "lucide-react";
import { DialogoEtiqueta, FormularioEtiqueta } from "../componentes/Dialogos";
import { Confirmar } from "../componentes/Modal";
import { useTienda } from "../datos/tienda";
import { useEscritorio } from "../logica/useEscritorio";
import type { Etiqueta } from "../modelos/tipos";

/** Todas las etiquetas en tarjetas: el único lugar donde se crean, editan y eliminan. */
export function VistaEtiquetas() {
  const etiquetas = useTienda((s) => s.etiquetas);
  const borrarEtiqueta = useTienda((s) => s.borrarEtiqueta);
  const [creando, setCreando] = useState(false);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [porBorrar, setPorBorrar] = useState<Etiqueta | null>(null);
  const escritorio = useEscritorio();
  const columnas = escritorio
    ? [etiquetas.filter((_, i) => i % 2 === 0), etiquetas.filter((_, i) => i % 2 === 1)]
    : [etiquetas];

  return (
    <div className="etiquetas-vista flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between px-5 pt-10 pb-4 sm:px-6">
        <h1 className="text-lg font-semibold lg:text-2xl">Etiquetas</h1>
        <button type="button" aria-label="Nueva etiqueta" title="Nueva etiqueta" className="flex size-10 items-center justify-center rounded-full bg-[var(--semana-azul,var(--acento))] text-white hover:opacity-90" onClick={() => setCreando(true)}>
          <Plus size={18} />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 sm:px-6">
        {!etiquetas.length && <p className="mt-10 text-center text-sm text-tenue">Aún no tienes etiquetas. Crea una con el +.</p>}
        <div className="grid grid-cols-1 items-start lg:grid-cols-2 lg:gap-4 lg:rounded-2xl lg:border lg:border-borde lg:bg-panel lg:p-6 lg:shadow-sm">
          {columnas.map((columna, i) => (
            <ul key={i} data-testid="columna-etiquetas" className="grid gap-2 lg:gap-3">
              {columna.map((e) => {
                const expandida = abierta === e.nombre;
                return (
                  <li key={e.nombre} data-testid="tarjeta-etiqueta" className="min-w-0 overflow-hidden rounded-xl border bg-suave" style={{ borderColor: expandida ? e.color : "color-mix(in srgb, var(--texto) 38%, transparent)" }}>
                    <button type="button" aria-label={`Editar etiqueta ${e.nombreVisible}`} aria-expanded={expandida}
                      className="flex w-full items-center gap-3 px-4 py-4 text-left hover:bg-panel"
                      style={{ backgroundColor: expandida ? `color-mix(in srgb, ${e.color} 12%, var(--suave))` : undefined }}
                      onClick={() => setAbierta(expandida ? null : e.nombre)}>
                      <Tag aria-hidden size={17} fill="currentColor" className="shrink-0 [&_circle]:stroke-[var(--panel-solido)]" style={{ color: e.color }} />
                      <span className="min-w-0 flex-1 truncate font-medium" title={e.nombreVisible}>{e.nombreVisible}</span>
                      <ChevronDown size={16} className={expandida ? "rotate-180" : ""} />
                    </button>
                    {expandida && (
                      <div role="region" aria-label={`Editar etiqueta ${e.nombreVisible}`} className="bg-[var(--panel-solido)] p-4">
                        <FormularioEtiqueta etiqueta={e} alCerrar={() => setAbierta(null)} alEliminar={() => setPorBorrar(e)} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ))}
        </div>
      </div>

      {creando && <DialogoEtiqueta etiqueta={null} alCerrar={() => setCreando(false)} />}
      {porBorrar && (
        <Confirmar
          titulo={`¿Borrar la etiqueta "${porBorrar.nombreVisible}"?`}
          mensaje="Se quitará de todas las tareas. Las tareas no se borran."
          textoAccion="Borrar etiqueta"
          alCerrar={() => setPorBorrar(null)}
          alConfirmar={() => {
            setAbierta(null);
            void borrarEtiqueta(porBorrar.nombre);
          }}
        />
      )}
    </div>
  );
}

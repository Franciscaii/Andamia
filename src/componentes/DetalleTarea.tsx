import { useRef, useState, type ReactNode } from "react";
import { RotateCcw, Trash2, X } from "lucide-react";
import { listasActivas, opcionesAvanzadas, recordatoriosActivos } from "../config";
import { useTienda } from "../datos/tienda";
import { aFechaInput, aHoraInput, componerVence } from "../logica/fechas";
import { describirRecordatorio, OPCIONES_RECORDATORIO } from "../logica/recordatorios";
import { construirRegla, describirRegla, INICIALES_DIA, leerRegla, NOMBRES_DIA, venceParaRegla, type Frecuencia, type OpcionesRepeticion } from "../logica/repeticion";
import { irA, type Seccion } from "../logica/ruta";
import { nuevoId } from "../logica/texto";
import { LISTA_BANDEJA, type Tarea } from "../modelos/tipos";
import { CampoDuracion, CampoNotas, claseTituloCampo, conNuevaSubtarea, EditorSubtareas, SelectorColorEvento, SelectorIndole, SelectorNivel } from "./CamposTarea";
import { SelectorFechaFlexible } from "./CalendarioRangoTarea";
import { claseBoton, claseBotonPrincipal, claseCampo } from "./Modal";

const UNIDADES: { valor: Frecuencia; nombre: string }[] = [
  { valor: "diaria", nombre: "días" },
  { valor: "semanal", nombre: "semanas" },
  { valor: "mensual", nombre: "meses" },
  { valor: "anual", nombre: "años" },
];

type Preajuste = "ninguna" | Frecuencia | "laborables" | "personalizada";

function preajusteDe(regla: string | null): Preajuste {
  if (!regla) return "ninguna";
  const { frecuencia, intervalo, diasSemana } = leerRegla(regla);
  if (intervalo !== 1) return "personalizada";
  if (frecuencia === "semanal" && diasSemana.join() === "0,1,2,3,4") return "laborables";
  return frecuencia;
}

function EditorRepeticion({ tarea }: { tarea: Tarea }) {
  const actualizarTarea = useTienda((s) => s.actualizarTarea);
  const [forzarPersonalizada, setForzarPersonalizada] = useState(false);
  const opciones: OpcionesRepeticion = tarea.repeticion ? leerRegla(tarea.repeticion) : { frecuencia: "diaria", intervalo: 1, diasSemana: [] };
  const preajuste: Preajuste = forzarPersonalizada ? "personalizada" : preajusteDe(tarea.repeticion);
  const hoyEnSemana = (((tarea.vence ? new Date(tarea.vence.length === 10 ? `${tarea.vence}T00:00:00` : tarea.vence) : new Date()).getDay() + 6) % 7);

  const aplicar = (o: OpcionesRepeticion) => {
    const regla = construirRegla(o);
    actualizarTarea(tarea.id, { repeticion: regla, ...venceParaRegla(regla, tarea, new Date()) });
  };

  const elegir = (valor: Preajuste) => {
    setForzarPersonalizada(valor === "personalizada");
    if (valor === "ninguna") actualizarTarea(tarea.id, { repeticion: null });
    else if (valor === "laborables") aplicar({ frecuencia: "semanal", intervalo: 1, diasSemana: [0, 1, 2, 3, 4] });
    else if (valor === "semanal") aplicar({ frecuencia: "semanal", intervalo: 1, diasSemana: [hoyEnSemana] });
    else if (valor === "personalizada") aplicar(tarea.repeticion ? opciones : { frecuencia: "semanal", intervalo: 2, diasSemana: [hoyEnSemana] });
    else aplicar({ frecuencia: valor, intervalo: 1, diasSemana: [] });
  };

  const alternarDia = (d: number) => {
    const dias = opciones.diasSemana.includes(d) ? opciones.diasSemana.filter((x) => x !== d) : [...opciones.diasSemana, d];
    // Una regla semanal necesita al menos un día.
    if (dias.length) aplicar({ ...opciones, diasSemana: dias });
  };

  return (
    <section>
      <label className="block text-xs text-tenue">
        Repetir
        <select aria-label="Repetir" className={`${claseCampo} mt-1`} value={preajuste} onChange={(e) => elegir(e.target.value as Preajuste)}>
          <option value="ninguna">No se repite</option>
          <option value="diaria">Cada día</option>
          <option value="semanal">Cada semana</option>
          <option value="mensual">Cada mes</option>
          <option value="anual">Cada año</option>
          <option value="laborables">Días laborables (lunes a viernes)</option>
          <option value="personalizada">Personalizada</option>
        </select>
      </label>
      {preajuste === "personalizada" && (
        <div className="mt-2 flex items-center gap-2 text-sm">
          <span className="text-tenue">Cada</span>
          <input
            type="number"
            min={1}
            max={999}
            aria-label="Intervalo de repetición"
            className={`${claseCampo} w-20`}
            value={opciones.intervalo}
            onChange={(e) => aplicar({ ...opciones, intervalo: Number(e.target.value) || 1 })}
          />
          <select
            aria-label="Unidad de repetición"
            className={claseCampo}
            value={opciones.frecuencia}
            onChange={(e) => {
              const frecuencia = e.target.value as Frecuencia;
              aplicar({ ...opciones, frecuencia, diasSemana: frecuencia === "semanal" ? (opciones.diasSemana.length ? opciones.diasSemana : [hoyEnSemana]) : [] });
            }}
          >
            {UNIDADES.map((u) => (
              <option key={u.valor} value={u.valor}>
                {u.nombre}
              </option>
            ))}
          </select>
        </div>
      )}
      {tarea.repeticion && opciones.frecuencia === "semanal" && (
        <div className="mt-2 flex gap-1" role="group" aria-label="Días de la semana">
          {INICIALES_DIA.map((inicial, d) => (
            <button key={d} type="button" aria-label={NOMBRES_DIA[d]} aria-pressed={opciones.diasSemana.includes(d)} onClick={() => alternarDia(d)} className={`h-7 w-7 rounded-full border text-xs ${opciones.diasSemana.includes(d) ? "border-acento bg-acento text-sobre-acento" : "border-borde hover:bg-suave"}`}>
              {inicial}
            </button>
          ))}
        </div>
      )}
      {tarea.repeticion && (
        <>
          <p className="mt-2 text-xs text-tenue">{describirRegla(tarea.repeticion)}</p>
          <label className="mt-2 block text-xs text-tenue">
            Calcular la siguiente fecha desde
            <select aria-label="Calcular la siguiente fecha desde" className={`${claseCampo} mt-1`} value={tarea.repetirDesde} onChange={(e) => actualizarTarea(tarea.id, { repetirDesde: e.target.value as Tarea["repetirDesde"] })}>
              <option value="vencimiento">La fecha de la tarea</option>
              <option value="completado">El día en que la completo</option>
            </select>
          </label>
        </>
      )}
    </section>
  );
}

function EditorRecordatorios({ tarea }: { tarea: Tarea }) {
  const actualizarTarea = useTienda((s) => s.actualizarTarea);
  const [personalizado, setPersonalizado] = useState(false);
  const [cantidad, setCantidad] = useState("10");
  const [unidad, setUnidad] = useState("1");

  const agregar = (minutosAntes: number) => {
    if (!Number.isFinite(minutosAntes) || minutosAntes < 0 || tarea.recordatorios.some((r) => r.minutosAntes === minutosAntes)) return;
    actualizarTarea(tarea.id, { recordatorios: [...tarea.recordatorios, { id: nuevoId(), minutosAntes }].sort((a, b) => a.minutosAntes - b.minutosAntes) });
  };

  return (
    <section>
      <h3 className="mb-1 text-xs font-semibold tracking-wide text-tenue uppercase">Recordatorios</h3>
      {!tarea.vence && <p className="text-xs text-tenue">Elige una fecha para poder añadir recordatorios.</p>}
      <ul className="mb-1.5 flex flex-wrap gap-1">
        {tarea.recordatorios.map((r) => (
          <li key={r.id} className="flex items-center gap-1 rounded-full bg-suave px-2 py-0.5 text-xs">
            {describirRecordatorio(r.minutosAntes, tarea.todoElDia)}
            <button type="button" aria-label={`Quitar recordatorio: ${describirRecordatorio(r.minutosAntes, tarea.todoElDia)}`} onClick={() => actualizarTarea(tarea.id, { recordatorios: tarea.recordatorios.filter((x) => x.id !== r.id) })}>
              <X size={12} />
            </button>
          </li>
        ))}
      </ul>
      {tarea.vence && (
        <select
          aria-label="Añadir recordatorio"
          className={claseCampo}
          value=""
          onChange={(e) => {
            if (e.target.value === "personalizado") setPersonalizado(true);
            else if (e.target.value) agregar(Number(e.target.value));
          }}
        >
          <option value="">Añadir recordatorio…</option>
          {OPCIONES_RECORDATORIO.map((o) => (
            <option key={o.minutos} value={o.minutos}>
              {describirRecordatorio(o.minutos, tarea.todoElDia)}
            </option>
          ))}
          <option value="personalizado">Personalizado…</option>
        </select>
      )}
      {tarea.vence && personalizado && (
        <form
          className="mt-2 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            agregar(Math.round(Number(cantidad) * Number(unidad)));
            setPersonalizado(false);
          }}
        >
          <input type="number" min={0} aria-label="Cantidad de tiempo" className={`${claseCampo} w-20`} value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
          <select aria-label="Unidad de tiempo" className={claseCampo} value={unidad} onChange={(e) => setUnidad(e.target.value)}>
            <option value="1">minutos antes</option>
            <option value="60">horas antes</option>
            <option value="1440">días antes</option>
          </select>
          <button type="submit" className={claseBoton}>
            Añadir
          </button>
        </form>
      )}
    </section>
  );
}

/** Botón rojo de eliminar, abajo a la izquierda del detalle. */
export const claseBotonEliminar = "flex items-center gap-1.5 rounded-md bg-peligro px-3 py-1.5 text-sm font-medium text-white hover:opacity-90";

/** El detalle es una ventana emergente al medio y encima, como "Nueva tarea" (en el celular y en el PC). */
export const clasePanelDetalle = "ventana relative flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-borde bg-[var(--panel-solido)] shadow-xl";

export function FondoDetalle({ alCerrar, children }: { alCerrar: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && alCerrar()}>
      {children}
    </div>
  );
}

/** Lo que se edita en el detalle y que Cancelar devuelve a como estaba. */
const CAMPOS_EDITABLES = ["titulo", "descripcion", "prioridad", "dificultad", "duracionMinutos", "fechaFija", "rangoFlexible", "esEvento", "colorEvento", "vence", "todoElDia", "etiquetas", "subtareas", "repeticion", "repetirDesde", "recordatorios", "listaId", "columnaId"] as const;

export function DetalleTarea({ tareaId, seccion }: { tareaId: string; seccion: Seccion }) {
  const tarea = useTienda((s) => s.tareas.find((t) => t.id === tareaId));
  // Cómo estaba la tarea al abrir el detalle: Cancelar vuelve a eso.
  const [nueva, setNueva] = useState("");
  const original = useRef<Tarea | undefined>(undefined);
  if (!original.current && tarea) original.current = tarea;
  const listas = useTienda((s) => s.listas);
  const actualizarTarea = useTienda((s) => s.actualizarTarea);
  const enviarAPapelera = useTienda((s) => s.enviarAPapelera);
  const restaurarTarea = useTienda((s) => s.restaurarTarea);

  const cerrar = () => irA(seccion);
  // Los cambios se guardan al escribir; Cancelar deja la tarea como estaba al abrir el detalle.
  const cancelar = () => {
    const antes = original.current;
    if (antes && tarea) {
      const cambios: Record<string, unknown> = {};
      for (const campo of CAMPOS_EDITABLES) {
        if (JSON.stringify(antes[campo]) === JSON.stringify(tarea[campo])) continue;
        cambios[campo] = campo === "duracionMinutos" || campo === "rangoFlexible" ? antes[campo] ?? null : campo === "fechaFija" ? antes[campo] ?? false : antes[campo];
      }
      if (Object.keys(cambios).length > 0) actualizarTarea(tarea.id, cambios as Partial<Tarea>);
    }
    cerrar();
  };
  const clasePanel = clasePanelDetalle;
  // Función (no componente) para no volver a montar el formulario en cada tecla.
  const envolver = (children: ReactNode) => <FondoDetalle alCerrar={cerrar}>{children}</FondoDetalle>;

  if (!tarea) {
    return envolver(
      <aside aria-label="Detalle de la tarea" className={clasePanel}>
        <div className="flex items-center justify-between p-4 text-sm text-tenue">
          Esta tarea ya no existe.
          <button type="button" aria-label="Cerrar detalle" onClick={cerrar}>
            <X size={18} />
          </button>
        </div>
      </aside>
    );
  }

  const enPapelera = tarea.eliminadaEn !== null;
  const fecha = aFechaInput(tarea);
  const hora = aHoraInput(tarea);
  const vertical = !tarea.esEvento;

  return envolver(
    <aside aria-label="Detalle de la tarea" className={`${clasePanel} formulario-acento-pc ${vertical ? "formulario-tarea-vertical" : ""}`}>
      <div className={`sin-barra min-h-0 flex-1 overflow-y-auto ${vertical ? "formulario-tarea-cuerpo p-4" : "p-5"}`}>
        {!tarea.esEvento && <h2 className={`text-xl font-semibold ${vertical ? "mb-2" : "mb-4"}`}>Detalle de Tarea</h2>}
        <fieldset disabled={enPapelera} className={`min-w-0 ${vertical ? "formulario-tarea-campos space-y-1" : "space-y-4"}`}>
          <div className={`min-w-0 ${vertical ? "space-y-1" : "space-y-3"}`}>
            <label className="block text-xs text-tenue">
              <span className={`${claseTituloCampo} block`}>{tarea.esEvento ? "Título" : "Nombre"}</span>
              <input
                className={claseCampo}
                placeholder="Sin título"
                value={tarea.titulo}
                onChange={(e) => actualizarTarea(tarea.id, { titulo: e.target.value })}
              />
            </label>

            <section className={opcionesAvanzadas ? "grid grid-cols-2 gap-2" : ""}>
              <label className="block text-xs text-tenue">
                <span className={`${claseTituloCampo} block`}>Fecha</span>
                <input
                  type="date"
                  aria-label="Fecha"
                  className={claseCampo}
                  value={fecha}
                  required
                  onChange={(e) => {
                    // Toda tarea debe tener fecha: borrarla no hace nada.
                    if (!e.target.value) return;
                    actualizarTarea(tarea.id, componerVence(e.target.value, hora));
                  }}
                />
              </label>
              {opcionesAvanzadas && (
                <label className="text-xs text-tenue">
                  Hora
                  <input type="time" disabled={!fecha} className={`${claseCampo} mt-1 disabled:opacity-50`} value={hora} onChange={(e) => actualizarTarea(tarea.id, componerVence(fecha, e.target.value))} />
                </label>
              )}
            </section>
            {!tarea.esEvento && (
              <SelectorFechaFlexible fecha={fecha} fija={tarea.fechaFija === true} rango={tarea.rangoFlexible}
                alCambiar={(fechaFija) => {
                  if (fechaFija !== (tarea.fechaFija === true)) {
                    actualizarTarea(tarea.id, fechaFija ? { fechaFija, rangoFlexible: null } : { fechaFija });
                  }
                }}
                alRango={(rangoFlexible) => actualizarTarea(tarea.id, { fechaFija: false, rangoFlexible })} />
            )}

            {opcionesAvanzadas && <EditorRepeticion tarea={tarea} />}
            {recordatoriosActivos && <EditorRecordatorios tarea={tarea} />}

            {opcionesAvanzadas && (
              <section>
                <h3 className="mb-1 text-xs font-semibold tracking-wide text-tenue uppercase">Tipo</h3>
                <div className="flex gap-1">
                  {[
                    { valor: false, nombre: "Tarea" },
                    { valor: true, nombre: "Evento" },
                  ].map((o) => (
                    <button
                      key={o.nombre}
                      type="button"
                      aria-pressed={(tarea.esEvento ?? false) === o.valor}
                      onClick={() => actualizarTarea(tarea.id, { esEvento: o.valor })}
                      className={`flex flex-1 items-center justify-center rounded-md border px-1.5 py-1 text-xs ${(tarea.esEvento ?? false) === o.valor ? "border-acento bg-acento-suave font-medium" : "border-borde hover:bg-suave"}`}
                    >
                      {o.nombre}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {tarea.esEvento && <SelectorColorEvento valor={tarea.colorEvento ?? null} alElegir={(colorEvento) => actualizarTarea(tarea.id, { colorEvento })} />}
          </div>
          <div className={`min-w-0 ${vertical ? "space-y-1" : "space-y-3"}`}>

            {!tarea.esEvento && (
              <>
                <SelectorNivel titulo="Prioridad" valor={tarea.prioridad} alElegir={(prioridad) => actualizarTarea(tarea.id, { prioridad })} />
                <SelectorNivel titulo="Carga cognitiva" etiquetasEnPunta valor={tarea.dificultad ?? "ninguna"} alElegir={(dificultad) => actualizarTarea(tarea.id, { dificultad })} />
                <CampoDuracion key={tarea.id} minutos={tarea.duracionMinutos ?? null} alCambiar={(duracionMinutos) => actualizarTarea(tarea.id, { duracionMinutos })} />
              </>
            )}

            <SelectorIndole
              valor={tarea.etiquetas[0] ?? null}
              alElegir={(clave) => actualizarTarea(tarea.id, { etiquetas: clave ? [clave, ...tarea.etiquetas.slice(1).filter((x) => x !== clave)] : tarea.etiquetas.slice(1) })}
            />

            {(listasActivas || listas.length > 0) && (
              <label className="block text-xs text-tenue">
                Lista
                <select aria-label="Lista" className={`${claseCampo} mt-1`} value={tarea.listaId} onChange={(e) => actualizarTarea(tarea.id, { listaId: e.target.value, columnaId: null })}>
                  <option value={LISTA_BANDEJA}>Bandeja de entrada</option>
                  {listas.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.nombre}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <CampoNotas valor={tarea.descripcion} alCambiar={(descripcion) => actualizarTarea(tarea.id, { descripcion })} />
            <EditorSubtareas nueva={nueva} setNueva={setNueva} subtareas={tarea.subtareas} alCambiar={(subtareas) => actualizarTarea(tarea.id, { subtareas })} />
          </div>
        </fieldset>
      </div>

      {/* Sin casilla ni X arriba: el panel se cierra tocando de nuevo la tarea o el evento, o con Guardar. */}
      <footer className="flex items-center justify-between gap-2 border-t border-borde px-5 py-3">
        {enPapelera ? (
          <button type="button" className={`${claseBoton} flex items-center gap-1.5`} onClick={() => void restaurarTarea(tarea.id)}>
            <RotateCcw size={14} /> Restaurar
          </button>
        ) : (
          <button
            type="button"
            aria-label="Enviar a la papelera"
            title="Enviar a la papelera"
            className={claseBotonEliminar}
            onClick={() => {
              void enviarAPapelera(tarea.id);
              cerrar();
            }}
          >
            <Trash2 size={14} /> Eliminar
          </button>
        )}
        {/* Los cambios se van guardando al escribir; Guardar los confirma y cierra el panel, y Cancelar los deshace. */}
        <div className="flex items-center gap-2">
          <button type="button" className={claseBoton} onClick={cancelar}>
            Cancelar
          </button>
          <button type="button" className={claseBotonPrincipal} onClick={() => {
            if (nueva.trim()) actualizarTarea(tarea.id, { subtareas: conNuevaSubtarea(tarea.subtareas, nueva) });
            cerrar();
          }}>
            Guardar
          </button>
        </div>
      </footer>
    </aside>
  );
}

import { useEffect, useRef, useState, type FormEvent } from "react";
import { format } from "date-fns";
import { ArrowUpRight, Bot, Coffee, Minus, Plus, Send } from "lucide-react";
import { IndicadorCarga } from "../componentes/CamposTarea";
import { OpcionesAgente } from "../componentes/RegistroDiarioAgente";
import { useTienda } from "../datos/tienda";
import { diasHasta } from "../logica/fechas";
import { avancePrioritario, avancePosible, ajustarAlTiempo, candidatasParaPlan, descansoMaximo, duracionValida, ENERGIAS, ESTADOS, planLocal, pausasDe, tiempoUsado, type CandidataPlan, type EstadoAgente, type MensajePlan, type SugerenciaPlan } from "../logica/planificador";
import { puenteEscritorio } from "../logica/puenteEscritorio";
import { useHoyLocal } from "../logica/useHoyLocal";
import { irA } from "../logica/ruta";
import { tareasDeVista } from "../logica/vistas";

const SECCION = { tipo: "planificador" } as const;
const PEDIR_PLAN = "¿En qué orden me conviene hacer mis tareas hoy?";
const TIEMPOS_RAPIDOS = [0.5, 1, 2, 3];

type Bloque = CandidataPlan & { tareaId: string; motivo: string };
type Aviso = { id: string; titulo: string; duracion?: number | null };
type Plan = { alternativa?: Plan; avance?: Bloque; bloques: Bloque[]; origen: "local" | "Gemini"; minutos: number; descanso: number; fuera: Aviso[]; vencidas: Aviso[] };
type Turno = MensajePlan & { plan?: Plan; esFormulario?: boolean };

function duracion(minutos: number) {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (!horas) return resto + " min";
  return resto ? horas + " h " + resto + " min" : horas + " h";
}

function RepartoDelTiempo({ plan }: { plan: Plan }) {
  const pausas = pausasDe(plan.bloques);
  const tramos = plan.bloques.flatMap(({ minutos, titulo }, i) => [
    { pausa: false, minutos, nombre: "Tarea " + (i + 1), titulo },
    ...(pausas[i] && plan.descanso > 0
      ? [{ pausa: true, minutos: plan.descanso, nombre: "Descanso", titulo: "Descanso" }]
      : []),
  ]);
  if (!tramos.length) return null;
  return (
    <ol aria-label="Tiempo de tareas y descansos" className="mt-2 flex gap-0.5 overflow-x-auto rounded-lg">
      {tramos.map(({ pausa, minutos, nombre, titulo }, i) => (
        <li key={i} title={titulo + " · " + duracion(minutos)} aria-label={nombre + " · " + duracion(minutos)}
          style={{ flex: minutos }}
          className={pausa ? "tramo-agente min-w-16 bg-[#ffda9f] text-[#713800]" : "tramo-agente min-w-24 bg-acento text-sobre-acento"}>
          <span aria-hidden className="flex h-8 items-center justify-center gap-1 text-xs font-semibold whitespace-nowrap">
            {pausa ? <Coffee size={14} /> : <span>{nombre} · </span>}
            {duracion(minutos)}
          </span>
        </li>
      ))}
    </ol>
  );
}

function AvatarAgente() {
  return <span className="agente-avatar grid shrink-0 place-items-center rounded-full"><Bot size={22} aria-hidden /></span>;
}

function AvisosPlan({ titulo, tareas }: { titulo: string; tareas: Aviso[] }) {
  if (!tareas.length) return null;
  return (
    <div className="mt-3 rounded-lg bg-suave p-2.5 text-xs">
      <p className="font-semibold">{titulo}</p>
      <ul className="mt-1 space-y-1 text-tenue">
        {tareas.map((tarea) => (
          <li key={tarea.id}>
            <button type="button" className="text-left underline" onClick={() => irA(SECCION, tarea.id)}>{tarea.titulo}</button>
            {tarea.duracion !== undefined && <> · {tarea.duracion ? duracion(tarea.duracion) : "Sin tiempo estimado"}</>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlanEnChat({ plan }: { plan: Plan }) {
  const [directo, elegir] = useState(false);
  return <>
    {plan.alternativa && <div className="mt-3 flex flex-wrap gap-2">
      {[plan.alternativa.bloques.length ? "Inicio gradual" : "Completar tareas", plan.alternativa.bloques.length ? "Prioridad primero" : "Avance parcial"].map((nombre,i) =>
        <button key={nombre} type="button" aria-pressed={directo === Boolean(i)} onClick={() => elegir(Boolean(i))}
          className="rounded-full border border-borde px-3 py-1 text-sm aria-pressed:bg-acento aria-pressed:text-sobre-acento">{nombre}</button>)}
    </div>}
    <div hidden={directo}><EditarPlan original={plan} /></div>
    {plan.alternativa && <div hidden={!directo}><EditarPlan original={plan.alternativa} /></div>}
  </>;
}

function EditarPlan({ original }: { original: Plan }) {
  const [aceptado, decidir] = useState<boolean | null>(null);
  const avance = original.avance;
  const base = aceptado && avance ? {
    ...original, bloques: [...original.bloques, avance],

  } : original;
  const [orden, cambiar] = useState<number[]>([]);
  const bloques = [...base.bloques].sort((a,b) => (orden.indexOf(a.id)+1 || Infinity) - (orden.indexOf(b.id)+1 || Infinity));
  const plan = { ...base, bloques };
  const pausas = pausasDe(bloques);
  const ocupados = tiempoUsado(bloques, plan.descanso);
  const mover = (i: number, j: number) => {
    const copia = [...bloques];
    copia.splice(j,0,...copia.splice(i,1));
    if (tiempoUsado(copia, plan.descanso) <= plan.minutos) cambiar(copia.map(t => t.id));
  };
  return (
    <section aria-label="Plan de hoy" className="mt-3 border-t border-borde pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold">Plan de hoy</h2>
        <span className="rounded-full bg-suave px-2.5 py-1 text-xs">{plan.origen === "local" ? "Plan local" : "Gemini"} · {duracion(ocupados)} / {duracion(plan.minutos)}</span>
      </div>
      <RepartoDelTiempo plan={plan} />
      {ocupados < plan.minutos && <p className="mt-2 text-xs text-tenue">Tiempo libre · {duracion(plan.minutos - ocupados)}</p>}
      <ol className="mt-2 space-y-2">
        {plan.bloques.map(({ tareaId, titulo, minutos, dificultad, motivo, fijaHoy }, indice) => (
          <li key={tareaId} className="planificador-bloque grid grid-cols-[auto_minmax(0,1fr)] gap-2 rounded-xl border p-2.5">
            <span aria-hidden className="planificador-posicion grid size-6 place-items-center rounded-md text-xs font-bold">{indice + 1}</span>
            <div className="min-w-0">
              {bloques.length > 1 && <div className="float-right flex gap-1">
                {[-1,1].map(d => <button key={d} type="button" className="rounded-lg border border-borde px-2 disabled:opacity-30"
                  aria-label={(d < 0 ? "Subir " : "Bajar ") + titulo} disabled={!bloques[indice+d] || tiempoUsado(bloques.map((b,k) => k === indice ? bloques[indice+d] : k === indice+d ? bloques[indice] : b), plan.descanso) > plan.minutos}
                  onClick={() => mover(indice, indice+d)}>{d < 0 ? "↑" : "↓"}</button>)}
              </div>}
              <button type="button" onClick={() => irA(SECCION, tareaId)} className="flex items-start gap-1 text-left text-sm font-semibold hover:underline">
                <span className="break-words">{titulo}</span><ArrowUpRight size={14} aria-hidden className="mt-0.5 shrink-0 text-tenue" />
              </button>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-tenue">
                <span>{duracion(minutos)}</span>
                {fijaHoy && <span className="font-semibold text-acento">{(bloques[indice].diasHasta ?? 0) < 0 ? "Atrasada" : "Vence hoy"}</span>}
                {dificultad !== "ninguna" && <span aria-label={"Carga cognitiva " + dificultad}><IndicadorCarga nivel={dificultad} enPunta /></span>}
              </div>
              {!orden.length && motivo && <p className="mt-1 text-xs text-tenue">{motivo}</p>}
              {minutos >= 120 && <p className="mt-1 text-xs text-tenue">Al cumplir dos horas, revisa tu energía antes de continuar.</p>}
              {pausas[indice] && <p className="mt-2 text-xs font-medium text-acento">Después, {duracion(plan.descanso)} de descanso</p>}
            </div>
          </li>
        ))}
      </ol>
      {avance && aceptado === null && tiempoUsado([...bloques, avance], plan.descanso) <= plan.minutos && <div className="mt-3 rounded-xl bg-suave p-3 text-sm">
        <p>¿Quieres avanzar {duracion(avance.minutos)} en «{avance.titulo}»? Su duración original se mantendrá.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="rounded-lg bg-acento px-3 py-2 text-sobre-acento" onClick={() => decidir(true)}>Añadir avance</button>
          <button type="button" className="rounded-lg border border-borde px-3 py-2" onClick={() => decidir(false)}>Dejar tiempo libre</button>
        </div>
      </div>}
      <AvisosPlan titulo="Obligaciones de hoy sin completar" tareas={plan.fuera} />
      <AvisosPlan titulo="Fechas fijas vencidas" tareas={plan.vencidas} />
    </section>
  );
}

export function VistaPlanificador() {
  const tareas = useTienda((estado) => estado.tareas);
  const listas = useTienda((estado) => estado.listas);
  const puente = puenteEscritorio()?.planificador;
  const hoy = useHoyLocal();
  const diaActual = format(hoy, "yyyy-MM-dd");
  const [horas, guardarHoras] = useState(1);
  const [descanso, setDescanso] = useState(10);
  const [sesion, setSesion] = useState<(EstadoAgente & { dia: string }) | null>(null);
  const [conectado, setConectado] = useState(false);
  const [consulta, preguntar] = useState<Aviso[] | null>(null);
  const [guardando, guardar] = useState(false);
  const pregunta = useRef<HTMLDivElement>(null);
  const [chat, setChat] = useState<Turno[]>([]);
  const [contextoExtra, setContextoExtra] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [borrador, setBorrador] = useState("");
  const [generando, setGenerando] = useState(false);
  const trabajando = useRef(false);
  const conversacion = useRef<HTMLDivElement>(null);
  const indicaciones = useRef<HTMLTextAreaElement>(null);
  const ultimoTurno = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let vigente = true;
    void puente?.estado().then((hayClave) => { if (vigente) setConectado(hayClave); })
      .catch(() => { if (vigente) setConectado(false); });
    return () => { vigente = false; };
  }, [puente]);

  useEffect(() => {
    const historial = conversacion.current;
    if (historial && consulta && pregunta.current) {
      historial.scrollTop = pregunta.current.offsetTop;
      return;
    }
    if (!historial || !chat.length) return;
    if (generando && !chat.at(-1)?.esFormulario) historial.scrollTop = historial.scrollHeight;
    else if (!generando && ultimoTurno.current) historial.scrollTop = ultimoTurno.current.offsetTop;
  }, [chat, generando, consulta]);

  const minutos = horas * 60;
  function setHoras(valor: number) {
    guardarHoras(valor);
    setDescanso(actual => Math.min(actual, descansoMaximo(valor * 60)));
  }
  const comoEstoy = (sesion?.dia === diaActual ? sesion : null)
    ?? { energia: "ok", estado: "intermedio" } as const;
  const contexto = { minutos, descanso, energia: comoEstoy.energia, estado: comoEstoy.estado };
  async function enviar(texto: string, pedirPlan: boolean) {
    if (!texto.trim() || trabajando.current || !duracionValida(horas)) return;
    trabajando.current = true;
    setGenerando(true);
    setError("");
    const siguiente: Turno[] = [...chat, { rol: "usuario", texto: texto.trim(), esFormulario: pedirPlan }];
    setChat(siguiente);


    const pendientes = tareasDeVista(useTienda.getState().tareas, "todas", listas).filter((tarea) => !tarea.esEvento);
    const candidatas = candidatasParaPlan(pendientes, contexto, hoy);
    const todas = candidatas.filter(item => item.candidata.minutos <= minutos).map(({ candidata }) => candidata);
    const porId = new Map(candidatas.map((item) => [item.candidata.id, item]));
    const fijas = pendientes.filter(t => t.fechaFija || t.rangoFlexible?.fin === diaActual).map(tarea => ({ tarea, dias: tarea.fechaFija ? diasHasta(tarea, hoy) : 0 }));

    function construirPlan(sugerencias: SugerenciaPlan[], origen: Plan["origen"], comparar = pedirPlan): Plan {
      const bloques = sugerencias.flatMap(({ id, motivo }) => {
        const item = porId.get(id);
        return item ? [{ ...item.candidata, tareaId: item.tarea.id, motivo }] : [];
      });
      const ids = new Set(bloques.map(({ tareaId }) => tareaId));
      const parcial = avancePosible(candidatas.map(c => c.candidata), bloques.map(b => b.id), contexto);
      const item = parcial && porId.get(parcial.tarea.id);
      const directo = comparar ? ajustarAlTiempo(todas, sugerencias, contexto, true, true) : [];
      const larga = comparar && bloques.length ? avancePrioritario(candidatas.map(c => c.candidata), contexto) : undefined;
      const distinta = directo.some((t,i) => t.id !== bloques[i]?.id) || directo.length !== bloques.length;
      return {
        alternativa: larga ? { ...construirPlan([], origen, false), avance: {
          ...larga, minutos, tareaId: porId.get(larga.id)!.tarea.id, motivo: "Avance parcial. Duración original de " + duracion(larga.minutos),
        }} : comparar && distinta ? construirPlan(directo, origen, false) : undefined,
        bloques, origen, minutos, descanso,
        avance: parcial && item ? { ...parcial.tarea, tareaId: item.tarea.id, minutos: parcial.minutos,
          motivo: "Avance parcial de " + duracion(parcial.tarea.minutos) + " en total." } : undefined,
        fuera: fijas.filter(({ tarea, dias }) => dias === 0 && tarea.duracionMinutos && !ids.has(tarea.id))
          .map(({ tarea }) => ({ id: tarea.id, titulo: tarea.titulo, duracion: tarea.duracionMinutos ?? null })),
        vencidas: fijas.filter(({ tarea, dias }) => dias !== null && dias < 0 && tarea.duracionMinutos && !ids.has(tarea.id)).map(({ tarea }) => ({ id: tarea.id, titulo: tarea.titulo })),
      };
    }

    try {
      if (!conectado || !puente || (pedirPlan && !todas.length)) throw new Error("Gemini no está disponible.");
      const disponibles = todas.slice(0, 30);
      const historial = siguiente.slice(-12).map(({ rol, texto }) => ({ rol, texto }));
      const respuesta = await puente.generar({ ...contexto, tareas: disponibles, chat: historial });
      const orden = respuesta.plan.length ? ajustarAlTiempo(todas, respuesta.plan, contexto, pedirPlan) : [];
      if (pedirPlan && disponibles.length && !orden.length) throw new Error("Gemini no devolvió un orden para la sesión.");
      setChat([...siguiente, { rol: "agente", texto: respuesta.mensaje, plan: orden.length || pedirPlan ? construirPlan(orden, "Gemini") : undefined }]);
    } catch (fallo) {
      if (pedirPlan) {
        const plan = construirPlan(planLocal(todas, contexto), "local");
        const texto = plan.bloques.length
          ? "Preparé un orden local según la prioridad, las fechas y el tiempo disponible."
          : plan.avance ? "Puedes avanzar una parte de una tarea larga si te parece bien." : pendientes.length ? "No hay tareas con duración estimada que estén disponibles hoy y quepan en esta sesión." : "No tienes tareas pendientes.";
        setChat([...siguiente, { rol: "agente", texto, plan }]);
      } else {
        setChat(chat);
        setBorrador(texto);
        setError(fallo instanceof Error ? fallo.message.replace(/^Error invoking remote method '[^']+': Error: /, "") : "No se pudo enviar el mensaje.");
      }
    } finally {
      trabajando.current = false;
      setGenerando(false);
    }
  }

  function iniciar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setEnviado(true);
    const faltan = tareasDeVista(tareas, "todas", listas).filter(t => !t.esEvento && !t.duracionMinutos &&
      (t.fechaFija ? (diasHasta(t,hoy) ?? 1) <= 0 : !t.rangoFlexible ||
        (diaActual >= t.rangoFlexible.inicio && diaActual <= t.rangoFlexible.fin)));
    if (faltan.length) {
      preguntar(faltan.map(({ id, titulo }) => ({ id, titulo })));
      return;
    }
    planificar();
  }

  async function confirmarTiempos(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!consulta || guardando) return;
    const datos = new FormData(evento.currentTarget);
    const valores = new Map<string, number>();
    for (const {id} of consulta) {
      const valor = datos.get(id);
      if (valor) valores.set(id, Number(valor));
    }
    guardar(true);
    const ok = !valores.size || await useTienda.getState().guardarDuraciones(valores);
    guardar(false);
    if (!ok) return;
    preguntar(null);
    planificar();
  }

  function planificar() {
    void enviar([PEDIR_PLAN, contextoExtra.trim()].filter(Boolean).join("\n"), true);
  }

  function enviarChat(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!conectado || trabajando.current || !borrador.trim()) return;
    const texto = borrador;
    setBorrador("");
    void enviar(texto, false);
  }

  return (
    <div className="agente-vista flex min-h-0 flex-1 justify-center">
      <section aria-labelledby="planificador-chat" className="agente-panel planificador-panel flex min-h-0 w-full flex-col">
        <header className="mb-3 flex items-center gap-3 px-1">
          <AvatarAgente />
          <h1 id="planificador-chat" className="text-xl font-bold">Chat con el agente</h1>
        </header>
        <div className="planificador-conversacion flex min-h-0 flex-1 flex-col">
          <div ref={conversacion} className="agente-historial relative min-h-0 flex-1 overflow-y-auto">
            <form onSubmit={iniciar} className="agente-formulario" data-enviado={enviado || undefined}>
              {enviado && <p className="agente-enviado">Formulario enviado</p>}
              <fieldset disabled={enviado || generando} className="min-w-0">
                <div className="agente-campos">
                <div className="grid gap-3 rounded-2xl border border-borde p-3 sm:grid-cols-2">
                  <div className="min-w-0">
                    <h2 className="mb-2 text-sm font-semibold">Tiempo disponible para hoy</h2>
                    <div className="agente-stepper flex items-center justify-between">
                      <button type="button" aria-label="Menos tiempo" disabled={horas <= 0.5} onClick={() => setHoras(horas - 0.5)} className="grid size-10 place-items-center rounded-xl border border-borde bg-[var(--panel-solido)] disabled:opacity-40"><Minus size={18} aria-hidden /></button>
                      <output aria-label="Tiempo disponible" className="text-xl font-bold tabular-nums">{duracion(minutos)}</output>
                      <button type="button" aria-label="Más tiempo" disabled={horas >= 8} onClick={() => setHoras(horas + 0.5)} className="grid size-10 place-items-center rounded-xl border border-borde bg-[var(--panel-solido)] disabled:opacity-40"><Plus size={18} aria-hidden /></button>
                    </div>
                    <div className="mt-2 grid grid-cols-4 gap-2">
                      {TIEMPOS_RAPIDOS.map((valor) => <button type="button" key={valor} aria-pressed={horas === valor} onClick={() => setHoras(valor)}
                        className="rounded-xl border border-borde bg-suave px-1 py-2 text-xs font-medium aria-pressed:border-acento aria-pressed:bg-acento-suave">{valor === 0.5 ? "30min" : valor + "h"}</button>)}
                    </div>
                  </div>
                  <div className="min-w-0 border-t border-borde pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3" role="group" aria-labelledby="agente-descanso">
                    <h2 id="agente-descanso" className="mb-2 text-sm font-semibold">Descanso entre tareas</h2>
                    <div className="agente-stepper flex items-center justify-between">
                      <button type="button" aria-label="Menos descanso" disabled={descanso <= 10} onClick={() => setDescanso(descanso - 5)}
                        className="grid size-10 place-items-center rounded-xl border border-borde bg-[var(--panel-solido)] disabled:opacity-40"><Minus size={18} aria-hidden /></button>
                      <output aria-label="Duración del descanso" className="text-xl font-bold tabular-nums">{descanso} min</output>
                      <button type="button" aria-label="Más descanso" disabled={descanso >= descansoMaximo(minutos)} onClick={() => setDescanso(descanso + 5)}
                        className="grid size-10 place-items-center rounded-xl border border-borde bg-[var(--panel-solido)] disabled:opacity-40"><Plus size={18} aria-hidden /></button>
                    </div>
                    <div className="mt-2 grid grid-cols-4 gap-2">
                      {[10, 20, 30, 60].map((valor) => (
                        <button key={valor} type="button" disabled={valor >= minutos} aria-pressed={descanso === valor} onClick={() => setDescanso(valor)}
                          className="rounded-xl border border-borde bg-suave px-1 py-2 text-xs font-medium aria-pressed:border-acento aria-pressed:bg-acento-suave">{valor} min</button>
                      ))}
                    </div>
                  </div>
                </div>
                <OpcionesAgente titulo="Energía" tono="energia" opciones={ENERGIAS} valor={comoEstoy.energia} cambiar={(energia) => setSesion({ ...comoEstoy, energia, dia: diaActual })} ilustradas />
                <OpcionesAgente titulo="Estado mental" tono="mental" opciones={ESTADOS} valor={comoEstoy.estado} cambiar={(estado) => setSesion({ ...comoEstoy, estado, dia: diaActual })} ilustradas />
                <div className="agente-indicaciones">
                  <label htmlFor="agente-contexto" className="block text-sm font-semibold">¿Algo más que quieres que tenga en consideración?</label>
                  <div className={`mt-2 ${enviado ? "agente-nota-enviada" : "agente-compositor agente-compositor-inicial flex items-center"}`}>
                    {!enviado && <button type="button" aria-label="Añadir indicaciones" onClick={() => indicaciones.current?.focus()} className="agente-editar grid shrink-0 place-items-center rounded-full"><Plus size={19} aria-hidden /></button>}
                    <textarea id="agente-contexto" ref={indicaciones} value={contextoExtra} onChange={(evento) => setContextoExtra(evento.target.value)} maxLength={1000} rows={enviado ? 2 : 1}
                      placeholder="Por ejemplo, mañana tengo examen de matemáticas, así que quiero que la tarea de estudiar matemáticas en la planificación salga primero." className="block w-full min-w-0 flex-1 resize-none rounded-xl bg-transparent px-2 py-2 text-sm" />
                    {!enviado && <button type="submit" className="agente-planificar flex shrink-0 items-center justify-center gap-2 rounded-full bg-acento text-sm font-semibold text-sobre-acento">
                      <Send size={18} aria-hidden /> Planificar mi día
                    </button>}
                  </div>
                </div>
                </div>
              </fieldset>
            </form>
            <div role="log" aria-label="Conversación" className={chat.length || consulta ? "space-y-3 px-2 pt-3 pb-3" : ""}>
              {chat.map(({ rol, texto, plan, esFormulario }, indice) => esFormulario ? null : (
                <div key={indice} ref={indice === chat.length - 1 ? ultimoTurno : undefined} className={rol === "usuario" ? "flex justify-end" : "flex items-end gap-2"}>
                  {rol === "agente" && <AvatarAgente />}
                  <div className={rol === "usuario" ? "max-w-[78%] rounded-2xl rounded-br-sm bg-acento px-3 py-2 text-sobre-acento" : "agente-respuesta min-w-0 rounded-2xl border border-borde bg-[var(--panel-solido)] p-3"}>
                    <p className="whitespace-pre-wrap break-words text-sm">{texto}</p>
                    {plan && <PlanEnChat plan={plan} />}
                  </div>
                </div>
              ))}
              {consulta && <div ref={pregunta} className="flex items-end gap-2">
                <AvatarAgente />
                <form onSubmit={confirmarTiempos} className="agente-respuesta min-w-0 rounded-2xl border border-borde bg-[var(--panel-solido)] p-4">
                  <h2 className="text-sm font-bold">¿Cuánto tiempo necesitas para cada tarea?</h2>
                  <p className="mt-1 text-xs text-tenue">Guardaré los minutos en cada tarea antes de preparar tu plan. Deja en blanco las que quieras omitir por ahora.</p>
                  <fieldset disabled={guardando} className="mt-3 min-w-0 divide-y divide-borde">
                    {consulta.map(({id, titulo}) => <label key={id} className="flex items-center gap-2 py-2 text-sm">
                      <span className="min-w-0 flex-1 break-words">{titulo || "Sin título"}</span>
                      <input type="number" min="1" step="1" inputMode="numeric" placeholder="—" name={id}
                        aria-label={`Minutos para ${titulo}`} className="w-20 rounded-lg border border-borde bg-suave p-2 text-center focus:border-acento" />
                      <span className="text-xs text-tenue">min</span>
                    </label>)}
                  </fieldset>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <button type="submit" disabled={guardando} className="rounded-full bg-acento px-4 py-2 text-sm font-semibold text-sobre-acento">{guardando ? "Guardando…" : "Guardar y planificar"}</button>
                    <button type="button" disabled={guardando} className="text-sm text-acento" onClick={() => { preguntar(null); setEnviado(false); conversacion.current?.scrollTo({top:0}); }}>Volver al formulario</button>
                  </div>
                </form>
              </div>}
              {generando && <div role="status" className="flex items-end gap-2"><AvatarAgente /><span className="agente-escribiendo"><span className="sr-only">Preparando una respuesta…</span><i /><i /><i /></span></div>}
            </div>
          </div>
          {error && <p role="alert" className="mt-2 text-xs text-peligro">{error}</p>}
          {enviado && !consulta && <form onSubmit={enviarChat} className="agente-compositor flex items-center">
            <button type="button" aria-label="Editar formulario" disabled={generando} onClick={() => { setEnviado(false); conversacion.current?.scrollTo({ top: 0 }); }} className="agente-editar grid shrink-0 place-items-center rounded-full"><Plus size={19} aria-hidden /></button>
            <textarea aria-label="Mensaje al agente" rows={1} maxLength={1200} value={borrador}
              placeholder="Escríbele otra cosa al agente…" onChange={(evento) => setBorrador(evento.target.value)} disabled={!conectado || generando}
              className="min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none disabled:opacity-60" />
            <button type="submit" aria-label="Enviar mensaje" disabled={!conectado || generando || !borrador.trim()}
              className="grid size-10 shrink-0 place-items-center rounded-full bg-acento text-sobre-acento disabled:opacity-50"><Send size={17} aria-hidden /></button>
          </form>}
          {enviado && !consulta && !conectado && <p className="mt-1 px-3 text-xs text-tenue">Puedes generar un plan local. Los mensajes de seguimiento requieren Gemini.</p>}
        </div>
      </section>
    </div>
  );
}

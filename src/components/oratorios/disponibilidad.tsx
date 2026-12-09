'use client';

// Mis huecos: la semana tipo de quien lo lleva, con su horario pintado debajo. Cada toque
// cicla óptima → alternativa → último recurso → nada y se guarda solo. «Desde mi horario» marca
// como óptimas las horas
// que el horario ya tiene como Oratorio o como taller. Con «Al tocar: Cursos», el toque dice para qué niveles
// es el hueco (Jose Miguel: «los lunes de 16:15 son para 1er ciclo siempre»). Va con `key` = la
// persona: cambiar de responsable monta una rejilla nueva con la suya.
import { Eraser, Star, Users, Zap } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { Aviso } from '@/components/ui/aviso';
import { Button } from '@/components/ui/button';
import { ConfirmarEnLinea } from '@/components/ui/confirmar';
import { Filtro, Filtros } from '@/components/ui/filtro';
import { Segmentado } from '@/components/ui/segmentado';
import { ETAPAS_VISIBLES, etapaDeCurso, nombreClase } from '@/lib/cursos';
import {
  aMin,
  diaCorto,
  ETAPA_LABELS,
  etiquetaCursosHueco,
  esHoraDeMomento,
  etiquetaNivel,
  franjasPorEtapa,
  horaBonita,
  huecoEn,
  NIVEL_INFO,
  nivelesDeEtiquetaHora,
  nivelesDeTipo,
  periodoDeFecha,
  siguienteNivel,
  type Disponibilidad,
  type Nivel,
} from '@/lib/oratorios';
import { api, IconoNivel } from './comun';
import { SelectorResponsable } from './planificar';
import type { Estado } from './panel';

const FONDO: Record<Nivel, string> = {
  optima: 'bg-emerald-100 border-emerald-400 text-emerald-900 dark:bg-emerald-500/20 dark:border-emerald-500/50 dark:text-emerald-100',
  alternativa: 'bg-amber-100 border-amber-400 text-amber-900 dark:bg-amber-500/20 dark:border-amber-500/50 dark:text-amber-100',
  ultima: 'bg-zinc-200 border-zinc-400 border-dashed text-zinc-700 dark:bg-zinc-700/60 dark:border-zinc-500 dark:text-zinc-200',
};

export function EditorDisponibilidad({ e }: { e: Estado }) {
  const email = e.responsable;
  const profeId = e.datos.profes.find((p) => p.email === email)?.id ?? null;
  const periodo = periodoDeFecha(e.datos.periodos, e.datos.hoy);

  // Lo que tiene esa persona en su horario, por día y hora.
  const mio = useMemo(
    () => (profeId && periodo ? e.datos.horario.filter((h) => h.periodoId === periodo.id && h.profes.some((p) => p.id === profeId)) : []),
    [e.datos.horario, profeId, periodo],
  );
  // La rejilla por defecto: la de las etapas donde da clase, o la del primer tipo activo.
  const etapasMias = [...new Set(mio.map((h) => etapaDeCurso(h.curso)).filter((x): x is NonNullable<typeof x> => x !== null))];
  const [etapas, setEtapas] = useState<string[]>(() => (etapasMias.length ? etapasMias : (e.tipos.find((t) => t.activo)?.etapas ?? ['ESO'])));
  const [huecos, setHuecos] = useState<Disponibilidad[]>(e.disponibilidad[email] ?? []);
  const [estado, setEstado] = useState<'ok' | 'guardando' | 'sucio'>('ok');
  // Qué hace el toque: ciclar el nivel, o poner los cursos elegidos (null = todos).
  const [modo, setModo] = useState<'nivel' | 'cursos'>('nivel');
  const [pincel, setPincel] = useState<string[] | null>(null);
  const niveles = useMemo(() => nivelesDeTipo({ clases: null, etapas }, e.datos.clases), [etapas, e.datos.clases]);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Una rejilla por etapa: Infantil y Primaria tienen horas distintas y mezcladas se pisaban.
  // Los huecos que ya existen a una hora que no está en ninguna rejilla salen aparte.
  const grupos = useMemo(() => {
    const porEtapa = franjasPorEtapa(e.datos.tramos, etapas).map((g) => ({ clave: g.etapa, titulo: ETAPA_LABELS[g.etapa] ?? g.etapa, franjas: g.franjas }));
    const conocidas = new Set(porEtapa.flatMap((g) => g.franjas.map((f) => f.horaInicio)));
    const sueltas = new Map<string, { horaInicio: string; horaFin: string }>();
    for (const h of huecos) if (!conocidas.has(h.horaInicio)) sueltas.set(`${h.horaInicio}-${h.horaFin}`, { horaInicio: h.horaInicio, horaFin: h.horaFin });
    if (sueltas.size > 0) porEtapa.push({ clave: 'otras', titulo: 'Otras horas', franjas: [...sueltas.values()].sort((a, b) => aMin(a.horaInicio) - aMin(b.horaInicio)) });
    return porEtapa;
  }, [e.datos.tramos, etapas, huecos]);

  function guardar(nuevos: Disponibilidad[]) {
    setHuecos(nuevos);
    setEstado('sucio');
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(async () => {
      setEstado('guardando');
      try {
        const guardados = await api.disponibilidad(email, nuevos);
        e.setDisponibilidad(email, guardados);
        setEstado('ok');
      } catch (err) {
        setEstado('sucio');
        haptic.warning();
        toast.error(err instanceof Error ? err.message : 'No se ha podido guardar');
      }
    }, 700);
  }

  function tocar(dia: number, f: { horaInicio: string; horaFin: string }) {
    haptic.tap();
    const actual = huecoEn(huecos, dia, f);
    const sin = huecos.filter((h) => !(h.dia === dia && h.horaInicio === f.horaInicio));
    if (modo === 'cursos') {
      // Un hueco sin marcar se marca ⭐ a la vez: si dices para quién es, es que lo quieres.
      const cursos = pincel && pincel.length > 0 ? pincel : null;
      guardar([...sin, { dia, horaInicio: f.horaInicio, horaFin: f.horaFin, nivel: actual?.nivel ?? 'optima', cursos }]);
      return;
    }
    const siguiente = siguienteNivel(actual?.nivel ?? null);
    guardar(siguiente ? [...sin, { dia, horaInicio: f.horaInicio, horaFin: f.horaFin, nivel: siguiente, cursos: actual?.cursos ?? null }] : sin);
  }

  function desdeMiHorario() {
    // Las horas de Oratorio y las que llevan en la etiqueta el nombre de un tipo (el taller:
    // «Taller de Pensamiento Computacional · 1ER CICLO»; esa etiqueta dice además los cursos).
    const delMomento = mio.filter((h) => esHoraDeMomento(h, e.tipos));
    if (delMomento.length === 0) {
      toast.info(
        mio.length === 0
          ? 'No hay horario importado a tu nombre: marca tus huecos tocando la rejilla'
          : 'Tu horario no tiene horas de Oratorio ni de ningún taller (con su nombre en la etiqueta). Marca tus huecos tocando la rejilla',
      );
      return;
    }
    const nuevos = [...huecos];
    const deEstaVez = new Map<string, string[] | null>();
    for (const h of delMomento) {
      const clave = `${h.dia}|${h.horaInicio}`;
      const i = nuevos.findIndex((x) => x.dia === h.dia && x.horaInicio === h.horaInicio);
      const derivados = nivelesDeEtiquetaHora(h.materia);
      // Dos horas a la vez (3ºA y 3ºB): los cursos de las dos. Si una no dice cursos, queda abierto.
      const previo = deEstaVez.get(clave);
      const cursos = deEstaVez.has(clave) ? (previo && derivados ? [...new Set([...previo, ...derivados])] : null) : (derivados ?? (i >= 0 ? (nuevos[i].cursos ?? null) : null));
      deEstaVez.set(clave, cursos);
      const hueco = { dia: h.dia, horaInicio: h.horaInicio, horaFin: h.horaFin, nivel: 'optima' as const, cursos };
      if (i >= 0) nuevos[i] = hueco;
      else nuevos.push(hueco);
    }
    guardar(nuevos);
    toast.success(
      deEstaVez.size === 1 ? '1 hora de tu horario marcada como óptima' : `${deEstaVez.size} horas de tu horario marcadas como óptimas`,
    );
  }

  // Si se sale con un cambio sin guardar (el guardado espera 0,7 s), el navegador pregunta.
  useEffect(() => {
    if (estado === 'ok') return;
    const aviso = (ev: BeforeUnloadEvent) => ev.preventDefault();
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [estado]);

  const cuenta = (n: Nivel) => huecos.filter((h) => h.nivel === n).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SelectorResponsable e={e} />
        <Filtros etiqueta="Etapas de la rejilla">
          {ETAPAS_VISIBLES.map((et) => (
            <Filtro key={et} activo={etapas.includes(et)} onClick={() => setEtapas(etapas.includes(et) ? etapas.filter((x) => x !== et) : [...etapas, et])}>
              {ETAPA_LABELS[et]}
            </Filtro>
          ))}
        </Filtros>
        {/* Las dos palabras en la misma celda: el ancho es el de la más larga y no baila al guardar. */}
        <span role="status" className="ml-auto inline-grid text-xs text-zinc-500">
          <span className={cn('col-start-1 row-start-1', estado !== 'ok' && 'invisible')}>Guardado</span>
          <span className={cn('col-start-1 row-start-1', estado === 'ok' && 'invisible')}>Guardando…</span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={desdeMiHorario} disabled={!profeId} title="Marca como óptimas las horas de Oratorio o de taller de tu horario, con sus cursos si la etiqueta los dice">
          <Zap /> Desde mi horario
        </Button>
        {huecos.length > 0 && (
          <ConfirmarEnLinea
            etiqueta="Vaciar"
            icono={<Eraser />}
            tamano="default"
            pregunta="¿Vaciar todos los huecos?"
            confirmar="Sí, vaciar"
            onConfirmar={() => guardar([])}
          />
        )}
        <span className="flex flex-wrap gap-3 text-sm text-zinc-700 dark:text-zinc-300">
          {(Object.keys(NIVEL_INFO) as Nivel[]).map((n) => (
            <span key={n} className="inline-flex items-center gap-1">
              <IconoNivel nivel={n} /> {NIVEL_INFO[n].label} <span className="font-semibold tabular-nums">{cuenta(n)}</span>
            </span>
          ))}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Segmentado
          etiqueta="Al tocar un hueco"
          valor={modo}
          onChange={setModo}
          opciones={[
            { valor: 'nivel', etiqueta: 'Nivel', icono: <Star aria-hidden /> },
            { valor: 'cursos', etiqueta: 'Para qué cursos', icono: <Users aria-hidden /> },
          ]}
        />
        {modo === 'cursos' && (
          <Filtros etiqueta="Cursos que se ponen al tocar">
            <Filtro activo={pincel === null || pincel.length === 0} onClick={() => setPincel(null)}>
              Todos
            </Filtro>
            {niveles.map((n) => (
              <Filtro key={n} activo={pincel?.includes(n) ?? false} onClick={() => setPincel(pincel?.includes(n) ? pincel.filter((x) => x !== n) : [...(pincel ?? []), n])}>
                {etiquetaNivel(n)}
              </Filtro>
            ))}
          </Filtros>
        )}
      </div>
      {modo === 'cursos' && (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Elige los cursos y toca los huecos: el asistente solo propondrá ahí esas clases. «Todos» lo deja abierto a cualquiera.
        </p>
      )}
      {!profeId && <Aviso tono="aviso">{email} no está en la BBDD central de profes: no se puede pintar su horario.</Aviso>}

      <div className="-mx-4 overflow-x-auto overscroll-x-contain px-4">
        <div className="grid min-w-[560px] gap-1" style={{ gridTemplateColumns: '3.5rem repeat(5, minmax(0, 1fr))' }}>
          <div />
          {[1, 2, 3, 4, 5].map((d) => (
            <div key={d} className="py-1 text-center text-xs font-semibold text-zinc-600 dark:text-zinc-300">
              {diaCorto(d)}
            </div>
          ))}
          {grupos.map((g) => (
            <Fragment key={g.clave}>
              {(grupos.length > 1) && (
                <div className="col-span-6 mt-1 border-b border-zinc-200 pb-0.5 text-xs font-semibold tracking-wide text-zinc-600 uppercase dark:border-zinc-700 dark:text-zinc-300">{g.titulo}</div>
              )}
              {g.franjas.map((f) => (
                <FilaHuecos key={`${g.clave}-${f.horaInicio}-${f.horaFin}`} franja={f} huecos={huecos} mio={mio} onTocar={tocar} />
              ))}
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}

function FilaHuecos({
  franja,
  huecos,
  mio,
  onTocar,
}: {
  franja: { horaInicio: string; horaFin: string };
  huecos: Disponibilidad[];
  mio: Estado['datos']['horario'];
  onTocar: (dia: number, f: { horaInicio: string; horaFin: string }) => void;
}) {
  return (
    <>
      <div className="flex flex-col items-end justify-center pr-1 text-xs leading-tight text-zinc-500 tabular-nums">
        <span>{horaBonita(franja.horaInicio)}</span>
        <span>{horaBonita(franja.horaFin)}</span>
      </div>
      {[1, 2, 3, 4, 5].map((dia) => {
        const hueco = huecoEn(huecos, dia, franja);
        const nivel = hueco?.nivel ?? null;
        const paraQuien = etiquetaCursosHueco(hueco?.cursos);
        const aqui = mio.filter((h) => h.dia === dia && aMin(h.horaInicio) < aMin(franja.horaFin) && aMin(franja.horaInicio) < aMin(h.horaFin));
        const esOratorio = aqui.some((h) => h.actividad === 'oratorio');
        const etiquetas = [...new Set(aqui.map((h) => (h.curso ? nombreClase(h.curso, h.letra) : h.materia)).filter(Boolean))].sort();
        const materia = aqui.find((h) => h.curso)?.materia;
        return (
          <button
            key={dia}
            type="button"
            onClick={() => onTocar(dia, franja)}
            className={cn(
              'flex min-h-14 flex-col items-start gap-0.5 rounded-lg border p-1.5 text-left text-xs transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              nivel ? FONDO[nivel] : 'border-zinc-200 bg-white hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800',
            )}
          >
            {nivel ? (
              <span className="inline-flex items-center gap-1 font-semibold">
                <IconoNivel nivel={nivel} /> {NIVEL_INFO[nivel].label}
              </span>
            ) : (
              <span className="sr-only">Sin marcar</span>
            )}
            {paraQuien && (
              <span className="inline-flex max-w-full items-center gap-1 truncate rounded bg-white/70 px-1 font-medium dark:bg-black/30" title={`Solo ${paraQuien}`}>
                <Users className="h-3 w-3 shrink-0" aria-hidden /> {paraQuien}
              </span>
            )}
            {etiquetas.length > 0 && (
              <span className={cn('w-full truncate', nivel ? 'opacity-80' : 'text-zinc-500')}>
                {esOratorio ? 'Oratorio · ' : ''}
                {etiquetas.join(', ')}
                {materia && <span className="block truncate opacity-70">{materia}</span>}
              </span>
            )}
          </button>
        );
      })}
    </>
  );
}

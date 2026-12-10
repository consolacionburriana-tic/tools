'use client';

import { createContext, useContext, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ChevronDown,
  ChevronUp,
  Frown,
  Lightbulb,
  MessageSquareQuote,
  Search,
  Smile,
  Star,
  ThumbsDown,
  ThumbsUp,
  Users,
} from 'lucide-react';
import { LetraBadge } from '@/components/evaluaciones/color-picker';
import { PanelIA, type EstadoIA, type InsightCliente } from '@/components/evaluaciones/resultados-ia';
import { Rotulo } from '@/components/evaluaciones/ui';
import { Input } from '@/components/ui/input';
import { Segmentado } from '@/components/ui/segmentado';
import { claseTarjeta as PANEL } from '@/components/ui/tarjeta';
import {
  claseLabel,
  clasificarComentario,
  comentarioUtil,
  escalaDe,
  escalaValora,
  normalizarComentario,
  plural,
  tonoDe,
  type TipoComentario,
} from '@/lib/evaluaciones';
import type { ComentarioDestacado, RespuestaCritica, Resultados } from '@/lib/evaluaciones-server';
import { ETAPA_LABEL, esEtapa, etapaDeCurso } from '@/lib/cursos';

const TONO_BARRA: Record<string, string> = {
  bien: 'bg-emerald-500',
  regular: 'bg-amber-500',
  flojo: 'bg-rose-500',
  sin: 'bg-zinc-300 dark:bg-zinc-700',
};

const TONO_TEXTO: Record<string, string> = {
  bien: 'text-emerald-600 dark:text-emerald-400',
  regular: 'text-amber-600 dark:text-amber-400',
  flojo: 'text-rose-600 dark:text-rose-400',
  sin: 'text-zinc-400',
};

/** Borde izquierdo de un comentario: de un vistazo, si lo escribió alguien contento o no. */
const TONO_BORDE: Record<string, string> = {
  bien: 'border-l-emerald-400 dark:border-l-emerald-500/70',
  regular: 'border-l-amber-400 dark:border-l-amber-500/70',
  flojo: 'border-l-rose-500 dark:border-l-rose-500/80',
  sin: 'border-l-zinc-200 dark:border-l-zinc-700',
};

const TONO_FICHA: Record<string, string> = {
  bien: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  regular: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300',
  flojo: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
  sin: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300',
};

const CHIP = 'inline-flex min-h-10 items-center rounded-full px-3 py-1.5 text-sm font-medium transition-colors';
const CHIP_ON = 'bg-blue-600 text-white';
const CHIP_OFF = 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700';

function etapaLabel(e: string): string {
  return esEtapa(e) ? ETAPA_LABEL[e] : e;
}

function normalizar(t: string): string {
  return t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

function Nota({ pct, escala }: { pct: number | null; escala: string }) {
  if (pct === null) return <span className="text-xs text-zinc-400">sin datos</span>;
  const puntos = escalaDe(escala).puntos;
  const min = puntos[0].valor;
  const max = puntos[puntos.length - 1].valor;
  const enEscala = min + (pct / 100) * (max - min);
  return (
    <span className={`text-sm font-bold tabular-nums ${TONO_TEXTO[tonoDe(pct)]}`}>
      {enEscala.toFixed(1)}
      <span className="text-xs font-normal text-zinc-400"> / {max}</span>
    </span>
  );
}

function Barra({ pct }: { pct: number | null }) {
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
      <div className={`h-2 rounded-full transition-[width] duration-300 ease-fuerte motion-reduce:transition-none ${TONO_BARRA[tonoDe(pct)]}`} style={{ width: `${pct ?? 0}%` }} />
    </div>
  );
}

/** Nota 0-100 en grande y con su color: lo primero que se lee de una fila. */
function Cien({ pct, className = '' }: { pct: number | null; className?: string }) {
  return (
    <span className={`font-bold tabular-nums ${TONO_TEXTO[tonoDe(pct)]} ${className}`}>
      {pct === null ? '—' : Math.round(pct)}
    </span>
  );
}

/**
 * Color de un punto de la escala dentro de la rampa ordinal. Un solo tono de claro
 * a oscuro (nunca colores distintos por opción: "Poco" y "Mucho" no son categorías
 * independientes, son más y menos de lo mismo). Los pasos intermedios se interpolan
 * en oklab, así que la rampa funciona igual con 2, 4 o 5 puntos.
 */
function tonoOrdinal(indice: number, n: number): string {
  const t = n <= 1 ? 100 : (indice / (n - 1)) * 100;
  return `color-mix(in oklab, var(--eval-ord-hi) ${t}%, var(--eval-ord-lo))`;
}

/**
 * Distribución de una fila como una sola barra apilada. Antes eran cuatro barritas
 * sueltas, que se leían como cuatro medidas independientes en vez de como el reparto
 * de un total. Los 2px de hueco entre segmentos son del fondo, no un borde: así se
 * distinguen los tramos sin meter una línea de color que compita con los datos.
 */
function Distribucion({
  distribucion,
  n,
}: {
  distribucion: { valor: number; label: string; n: number }[];
  n: number;
}) {
  if (n === 0) return <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800" />;
  return (
    <div className="flex h-1.5 gap-[2px]" role="img" aria-label={distribucion.map((d) => `${d.label}: ${d.n}`).join(', ')}>
      {distribucion.map((d, i) => {
        if (d.n === 0) return null;
        return (
          <div
            key={d.valor}
            title={`${d.label}: ${d.n} de ${n}`}
            style={{ width: `${(d.n / n) * 100}%`, background: tonoOrdinal(i, distribucion.length) }}
            className="h-1.5 rounded-full first:rounded-l-full last:rounded-r-full"
          />
        );
      })}
    </div>
  );
}

/** Leyenda de la escala. Con 2+ tramos siempre va: el color solo nunca basta. */
function LeyendaEscala({ escala }: { escala: string }) {
  const puntos = escalaDe(escala).puntos;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {puntos.map((p, i) => (
        <span key={p.valor} className="inline-flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: tonoOrdinal(i, puntos.length) }} />
          {p.label}
        </span>
      ))}
    </div>
  );
}

/**
 * Una fila de Sí/No. No es una nota (suele ser una preferencia: "¿quitarías el oratorio?"),
 * así que no lleva verde/rojo: reparto en azul neutro y el porcentaje de cada lado.
 */
function FilaSiNo({ texto, mostrarTexto, f }: { texto: string; mostrarTexto: boolean; f: Resultados['bloques'][number]['preguntas'][number]['filas'][number] }) {
  const si = f.distribucion.find((d) => d.valor === 1)?.n ?? 0;
  const pctSi = f.n ? Math.round((si / f.n) * 100) : 0;
  return (
    <div>
      {mostrarTexto && <p className="text-sm leading-snug text-zinc-600 dark:text-zinc-300">{texto}</p>}
      <div className="mt-1 flex items-center gap-2 text-xs tabular-nums">
        <span className="w-14 shrink-0 font-semibold text-blue-700 dark:text-blue-300">Sí {pctSi} %</span>
        <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
          <div className="h-2 bg-blue-500" style={{ width: `${pctSi}%` }} />
        </div>
        <span className="w-14 shrink-0 text-right text-zinc-500">No {100 - pctSi} %</span>
        <span className="w-8 shrink-0 text-right text-xs text-zinc-400">{f.n}</span>
      </div>
    </div>
  );
}

/** Etiqueta de dónde viene una respuesta (clase o etapa). Nunca quién. */
function Procedencia({ clase, etapa }: { clase: string | null; etapa: string | null }) {
  const texto = clase ?? (etapa ? etapaLabel(etapa) : null);
  if (!texto) return null;
  return (
    <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
      {texto}
    </span>
  );
}

// ─── Destacados (estrella) ────────────────────────────────────────────────────

interface Destacables {
  esta: (id: string) => boolean;
  alternar: (c: { id: string; valor: string; pregunta: string; bloque: string; clase: string | null; etapa: string | null }) => void;
}

const DestacadosCtx = createContext<Destacables>({ esta: () => false, alternar: () => {} });

function BotonEstrella({ c }: { c: Parameters<Destacables['alternar']>[0] }) {
  const { esta, alternar } = useContext(DestacadosCtx);
  const on = esta(c.id);
  return (
    <button
      type="button"
      onClick={() => alternar(c)}
      title={on ? 'Quitar de destacados' : 'Destacar este comentario'}
      aria-pressed={on}
      className={`-m-2 grid size-10 shrink-0 place-items-center rounded-lg transition-colors ${
        on
          ? 'text-amber-500 hover:bg-amber-100 dark:hover:bg-amber-500/20'
          : 'text-zinc-300 hover:bg-zinc-200/70 hover:text-amber-500 dark:text-zinc-600 dark:hover:bg-zinc-700'
      }`}
    >
      <Star className="h-4 w-4" fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}

const MAX_DESTACADOS_A_LA_VISTA = 4;

/** Lo que alguien ha marcado con estrella: arriba del todo, en todas las pestañas. */
function PanelDestacados({ lista }: { lista: ComentarioDestacado[] }) {
  const [todos, setTodos] = useState(false);
  if (lista.length === 0) return null;
  const visibles = todos ? lista : lista.slice(0, MAX_DESTACADOS_A_LA_VISTA);
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
      <p className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-amber-900 dark:text-amber-200">
        <Star className="h-4 w-4 text-amber-500" fill="currentColor" /> Destacados
        <span className="rounded-full bg-amber-200/70 px-1.5 text-xs tabular-nums text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
          {lista.length}
        </span>
      </p>
      <div className="grid gap-2 md:grid-cols-2">
        {visibles.map((d) => (
          <div key={d.answerId} className="flex gap-2 rounded-xl bg-white px-3.5 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:bg-zinc-900">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] leading-relaxed wrap-anywhere whitespace-pre-line text-zinc-800 dark:text-zinc-100">“{d.valor.trim()}”</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <Procedencia clase={d.clase} etapa={d.etapa} />
                <span className="truncate" title={d.pregunta}>
                  {d.bloque}
                </span>
              </div>
            </div>
            <BotonEstrella
              c={{ id: d.answerId, valor: d.valor, pregunta: d.pregunta, bloque: d.bloque, clase: d.clase, etapa: d.etapa }}
            />
          </div>
        ))}
      </div>
      {lista.length > MAX_DESTACADOS_A_LA_VISTA && (
        <button
          type="button"
          onClick={() => setTodos((t) => !t)}
          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:underline dark:text-amber-300"
        >
          {todos ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {todos ? 'Ver menos' : `Ver los ${lista.length}`}
        </button>
      )}
    </div>
  );
}

// ─── Tipos de la vista ────────────────────────────────────────────────────────

type Pestana = 'resumen' | 'comentarios' | 'criticos';

interface Comentario {
  id: string;
  valor: string;
  clase: string | null;
  etapa: string | null;
  pct: number | null;
  tipo: TipoComentario;
  /** Cuántas personas escribieron exactamente lo mismo (se pinta una vez, con ×N). */
  repetido: number;
  pregunta: string;
  bloque: string;
}

interface GrupoComentarios {
  id: string;
  texto: string;
  bloque: string;
  letra: string;
  color: string | null;
  utiles: Comentario[];
  sinCambios: Comentario[];
  vacios: Comentario[];
}

/** Críticos primero (media más baja), y a igualdad, el comentario más largo. */
function ordenCriticos(a: Comentario, b: Comentario): number {
  return (a.pct ?? 101) - (b.pct ?? 101) || b.valor.length - a.valor.length;
}

/** Junta los comentarios idénticos (mismo texto normalizado) en uno con ×N. */
function juntarRepetidos(lista: Comentario[]): Comentario[] {
  const por = new Map<string, Comentario>();
  for (const c of lista) {
    const clave = normalizarComentario(c.valor);
    const previo = por.get(clave);
    if (previo) {
      previo.repetido++;
      // Se queda con la media más baja: si uno de los que lo dice está enfadado, que se vea.
      if ((c.pct ?? 101) < (previo.pct ?? 101)) previo.pct = c.pct;
    } else {
      por.set(clave, { ...c });
    }
  }
  return [...por.values()];
}

export function ResultadosPanel({
  resultados,
  formId,
  claseActiva,
  etapaActiva,
  destacados: destacadosIniciales,
  ia,
  insight,
}: {
  resultados: Resultados;
  formId: string;
  claseActiva: string | null;
  etapaActiva: string | null;
  destacados: ComentarioDestacado[];
  ia: EstadoIA;
  insight: InsightCliente | null;
}) {
  const [pestana, setPestana] = useState<Pestana>('resumen');
  const [preguntaFoco, setPreguntaFoco] = useState<string | null>(null);
  const [destacados, setDestacados] = useState(destacadosIniciales);
  const pestanasRef = useRef<HTMLDivElement>(null);
  const cobertura =
    resultados.objetivo && resultados.objetivo > 0 ? Math.round((resultados.totalRespuestas / resultados.objetivo) * 100) : null;

  const base = `/gestion/evaluaciones/${formId}/resultados`;
  const hrefEtapa = (e: string | null) => (e ? `${base}?etapa=${encodeURIComponent(e)}` : base);
  const hrefClase = (clave: string) => {
    const curso = clave.split('|')[0];
    const etapa = etapaDeCurso(curso);
    return `${base}?clase=${encodeURIComponent(clave)}${etapa ? `&etapa=${etapa}` : ''}`;
  };

  const destacables: Destacables = useMemo(() => {
    const ids = new Set(destacados.map((d) => d.answerId));
    return {
      esta: (id) => ids.has(id),
      alternar: (c) => {
        const destacar = !ids.has(c.id);
        // Optimista: se pinta ya y se deshace si el servidor dice que no.
        const antes = destacados;
        setDestacados(
          destacar
            ? [
                {
                  answerId: c.id,
                  valor: c.valor,
                  pregunta: c.pregunta,
                  bloque: c.bloque,
                  clase: c.clase,
                  etapa: c.etapa,
                  createdByEmail: null,
                  createdAt: new Date(),
                },
                ...antes,
              ]
            : antes.filter((d) => d.answerId !== c.id),
        );
        fetch('/api/evaluaciones/admin/destacados', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answerId: c.id, destacar }),
        })
          .then(async (res) => {
            if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'No se ha podido guardar');
          })
          .catch((e) => {
            setDestacados(antes);
            toast.error(e instanceof Error ? e.message : 'No se ha podido guardar');
          });
      },
    };
  }, [destacados]);

  // Comentarios de todas las preguntas abiertas, ya clasificados y con los repetidos juntos.
  const grupos: GrupoComentarios[] = useMemo(
    () =>
      resultados.bloques.flatMap((b, bi) =>
        b.preguntas
          .filter((q) => q.tipo === 'texto')
          .map((q) => {
            const todos: Comentario[] = q.textos.map((t) => ({
              ...t,
              tipo: clasificarComentario(t.valor),
              repetido: 1,
              pregunta: q.texto,
              bloque: b.titulo,
            }));
            return {
              id: q.id,
              texto: q.texto,
              bloque: b.titulo,
              letra: String.fromCharCode(65 + bi),
              color: b.color,
              utiles: juntarRepetidos(todos.filter((c) => c.tipo === 'util')),
              sinCambios: todos.filter((c) => c.tipo === 'sinCambios'),
              vacios: todos.filter((c) => c.tipo === 'vacio'),
            };
          }),
      ),
    [resultados.bloques],
  );
  const totalUtiles = grupos.reduce((s, g) => s + g.utiles.reduce((t, c) => t + c.repetido, 0), 0);
  const mostrarFiltroEtapa = resultados.etapas.length > 1;
  const clasesVisibles = etapaActiva
    ? resultados.clases.filter((c) => etapaDeCurso(c.curso) === etapaActiva)
    : resultados.clases;
  const criticosBajo70 = resultados.criticas.filter((c) => c.mediaPct < 70).length;

  function irAComentarios(preguntaId: string | null) {
    setPreguntaFoco(preguntaId);
    setPestana('comentarios');
    pestanasRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <DestacadosCtx.Provider value={destacables}>
      <div className="anim-stagger space-y-4">
        {/* ─── Qué se mira: etapa y clase ─── */}
        {(mostrarFiltroEtapa || resultados.clases.length > 0) && (
          <div className={`${PANEL} space-y-3 p-4`}>
            {mostrarFiltroEtapa && (
              <div>
                <Rotulo className="mb-2">Etapa</Rotulo>
                <div className="flex flex-wrap gap-1.5">
                  <Link href={hrefEtapa(null)} className={`${CHIP} ${!etapaActiva && !claseActiva ? CHIP_ON : CHIP_OFF}`}>
                    Todas
                  </Link>
                  {resultados.etapas.map((e) => {
                    const activa = etapaActiva === e.etapa;
                    return (
                      <Link
                        key={e.etapa}
                        href={hrefEtapa(e.etapa)}
                        className={`inline-flex items-center gap-1.5 ${CHIP} ${activa ? CHIP_ON : CHIP_OFF}`}
                      >
                        {etapaLabel(e.etapa)}
                        <span className={`text-xs ${activa ? 'text-blue-100' : 'text-zinc-400'}`}>{e.respuestas}</span>
                        {e.mediaPct !== null && (
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${TONO_BARRA[tonoDe(e.mediaPct)]}`}
                            title={`${Math.round(e.mediaPct)}/100`}
                          />
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            {clasesVisibles.length > 0 && (
              <div>
                <Rotulo className="mb-2 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" /> Clase
                </Rotulo>
                <div className="flex flex-wrap gap-1.5">
                  {!mostrarFiltroEtapa && (
                    <Link href={base} className={`${CHIP} ${!claseActiva ? CHIP_ON : CHIP_OFF}`}>
                      Todas
                    </Link>
                  )}
                  {clasesVisibles.map((c) => {
                    const clave = `${c.curso}|${c.letra ?? ''}`;
                    const activa = claseActiva === clave;
                    return (
                      <Link
                        key={clave}
                        href={activa ? hrefEtapa(etapaActiva) : hrefClase(clave)}
                        className={`inline-flex items-center gap-1.5 ${CHIP} ${activa ? CHIP_ON : CHIP_OFF}`}
                      >
                        {claseLabel(c)}
                        <span className={`text-xs ${activa ? 'text-blue-100' : 'text-zinc-400'}`}>
                          {c.respuestas}
                          {c.objetivo > 0 && `/${c.objetivo}`}
                        </span>
                        {c.mediaPct !== null && (
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${TONO_BARRA[tonoDe(c.mediaPct)]}`}
                            title={`${Math.round(c.mediaPct)}/100`}
                          />
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── Cifras de cabecera ─── */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className={`${PANEL} p-4`}>
            <p className="text-xs text-zinc-500">Respuestas</p>
            <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-zinc-100">{resultados.totalRespuestas}</p>
            {cobertura !== null && (
              <p className="text-xs text-zinc-400">
                de {resultados.objetivo} ({cobertura} %)
              </p>
            )}
          </div>
          <div className={`${PANEL} p-4`}>
            <p className="text-xs text-zinc-500">Valoración media</p>
            <p className="mt-1 text-2xl">
              <Cien pct={resultados.mediaPct} />
              <span className="text-sm font-normal text-zinc-400"> / 100</span>
            </p>
            <p className="text-xs text-zinc-400">comparable entre escalas</p>
          </div>
          <Animo animo={resultados.animo} onCriticos={() => setPestana('criticos')} />
        </div>

        <PanelDestacados lista={destacados} />

        {resultados.totalRespuestas === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
            Todavía no hay respuestas{claseActiva ? ' de esta clase' : etapaActiva ? ' de esta etapa' : ''}.
          </div>
        ) : (
          <>
            {/* ─── Pestañas ─── */}
            <div ref={pestanasRef} className="scroll-mt-20 flex gap-1 overflow-x-auto rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800/60">
              {(
                [
                  { valor: 'resumen', label: 'Resumen', corto: 'Resumen', n: null },
                  { valor: 'comentarios', label: 'Comentarios', corto: 'Comentarios', n: totalUtiles },
                  { valor: 'criticos', label: 'Los más críticos', corto: 'Críticos', n: criticosBajo70 },
                ] as const
              ).map((p) => {
                const activa = pestana === p.valor;
                return (
                  <button
                    key={p.valor}
                    type="button"
                    onClick={() => {
                      setPestana(p.valor);
                      if (p.valor === 'comentarios') setPreguntaFoco(null);
                    }}
                    className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-2 text-sm font-semibold transition-colors sm:px-3 ${
                      activa
                        ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-50'
                        : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                    }`}
                  >
                    <span className="sm:hidden">{p.corto}</span>
                    <span className="hidden sm:inline">{p.label}</span>
                    {p.n !== null && (
                      <span
                        className={`rounded-full px-1.5 text-xs tabular-nums ${
                          activa ? 'bg-zinc-100 text-zinc-600 dark:bg-zinc-600 dark:text-zinc-200' : 'bg-zinc-200/70 dark:bg-zinc-700'
                        }`}
                      >
                        {p.n}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {pestana === 'resumen' && (
              <VistaResumen
                resultados={resultados}
                grupos={grupos}
                mostrarAvisos={!claseActiva}
                mostrarEtapas={!etapaActiva && !claseActiva && mostrarFiltroEtapa}
                mostrarClases={!claseActiva}
                hrefEtapa={hrefEtapa}
                hrefClase={hrefClase}
                onVerComentarios={irAComentarios}
                ia={
                  <PanelIA
                    key={`${claseActiva ?? ''}-${etapaActiva ?? ''}`}
                    formId={formId}
                    estado={ia}
                    inicial={insight}
                    clase={claseActiva}
                    etapa={claseActiva ? null : etapaActiva}
                    totalRespuestas={resultados.totalRespuestas}
                  />
                }
              />
            )}
            {pestana === 'comentarios' && <VistaComentarios grupos={grupos} foco={preguntaFoco} onFoco={setPreguntaFoco} />}
            {pestana === 'criticos' && <VistaCriticos criticas={resultados.criticas} audiencia={resultados.form.audiencia} />}
          </>
        )}
      </div>
    </DestacadosCtx.Provider>
  );
}

// ─── Ánimo: cuánta gente sale contenta, regular o descontenta ────────────────

function Animo({ animo, onCriticos }: { animo: Resultados['animo']; onCriticos: () => void }) {
  const total = animo.bien + animo.regular + animo.flojo;
  const tramos = [
    { clave: 'bien', n: animo.bien, label: 'contentos', pista: '70 o más' },
    { clave: 'regular', n: animo.regular, label: 'regular', pista: 'entre 45 y 70' },
    { clave: 'flojo', n: animo.flojo, label: 'descontentos', pista: 'menos de 45' },
  ] as const;
  return (
    <div className={`${PANEL} col-span-2 p-4`}>
      <p className="text-xs text-zinc-500">Cómo sale la gente</p>
      {total === 0 ? (
        <p className="mt-2 text-sm text-zinc-400">Sin valoraciones todavía.</p>
      ) : (
        <>
          <div className="mt-2.5 flex h-3 gap-[2px] overflow-hidden rounded-full">
            {tramos.map((t) =>
              t.n === 0 ? null : (
                <div
                  key={t.clave}
                  className={`h-3 first:rounded-l-full last:rounded-r-full ${TONO_BARRA[t.clave]}`}
                  style={{ width: `${(t.n / total) * 100}%` }}
                  title={`${t.n} ${t.label} (${t.pista})`}
                />
              ),
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {tramos.map((t) => {
              const contenido = (
                <>
                  <span className={`h-2 w-2 rounded-full ${TONO_BARRA[t.clave]}`} />
                  <span className="font-semibold tabular-nums text-zinc-800 dark:text-zinc-200">
                    {Math.round((t.n / total) * 100)} %
                  </span>
                  <span className="text-zinc-500">
                    {t.label} ({t.n})
                  </span>
                </>
              );
              return t.clave === 'flojo' && t.n > 0 ? (
                <button
                  key={t.clave}
                  type="button"
                  onClick={onCriticos}
                  title="Ver sus respuestas"
                  className="inline-flex items-center gap-1.5 rounded underline decoration-rose-300 decoration-dotted underline-offset-2 hover:decoration-rose-500"
                >
                  {contenido}
                </button>
              ) : (
                <span key={t.clave} className="inline-flex items-center gap-1.5" title={t.pista}>
                  {contenido}
                </span>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Resumen ──────────────────────────────────────────────────────────────────

function VistaResumen({
  resultados,
  grupos,
  mostrarAvisos,
  mostrarEtapas,
  mostrarClases,
  hrefEtapa,
  hrefClase,
  onVerComentarios,
  ia,
}: {
  resultados: Resultados;
  grupos: GrupoComentarios[];
  mostrarAvisos: boolean;
  mostrarEtapas: boolean;
  mostrarClases: boolean;
  hrefEtapa: (e: string | null) => string;
  hrefClase: (clave: string) => string;
  onVerComentarios: (preguntaId: string | null) => void;
  ia: React.ReactNode;
}) {
  // Las filas que son NOTA (no Sí/No) de todo el formulario, para "lo mejor / lo que menos".
  const filas = resultados.bloques.flatMap((b, bi) =>
    b.preguntas
      .filter((q) => q.tipo === 'escala' && escalaValora(q.escala))
      .flatMap((q) =>
        q.filas
          .filter((f) => f.mediaPct !== null)
          .map((f) => ({
            clave: `${q.id}:${f.clave}`,
            texto: f.texto,
            pregunta: q.texto,
            letra: String.fromCharCode(65 + bi),
            color: b.color,
            pct: f.mediaPct!,
          })),
      ),
  );
  const ordenadas = [...filas].sort((a, b) => b.pct - a.pct);
  const cuantas = Math.min(3, Math.floor(ordenadas.length / 2));
  const mejores = ordenadas.slice(0, cuantas);
  const peores = ordenadas.slice(-cuantas).reverse();
  const variosBloques = resultados.bloques.length > 1;
  const clasesConDatos = resultados.clases.filter((c) => c.respuestas > 0);

  return (
    <div className="space-y-4">
      {ia}

      {mostrarAvisos && resultados.avisos.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
          <p className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-amber-900 dark:text-amber-300">
            <Lightbulb className="h-4 w-4" /> Lo que salta a la vista
          </p>
          <ul className="space-y-1 text-sm text-amber-800 dark:text-amber-200">
            {resultados.avisos.map((a) => (
              <li key={a}>· {a}</li>
            ))}
          </ul>
        </div>
      )}

      {cuantas > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {(
            [
              { titulo: 'Lo mejor valorado', icono: <ThumbsUp className="h-4 w-4 text-emerald-600" />, lista: mejores },
              { titulo: 'Lo que menos', icono: <ThumbsDown className="h-4 w-4 text-rose-600" />, lista: peores },
            ] as const
          ).map((col) => (
            <div key={col.titulo} className={`${PANEL} p-4`}>
              <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                {col.icono} {col.titulo}
              </p>
              <ul className="space-y-2.5">
                {col.lista.map((f) => (
                  <li key={f.clave}>
                    <div className="flex items-start gap-2">
                      {variosBloques && <LetraBadge letra={f.letra} color={f.color} className="!h-5 !w-5 !rounded-md !text-xs" />}
                      <span
                        className="min-w-0 flex-1 text-sm leading-snug text-zinc-700 dark:text-zinc-300"
                        title={f.pregunta !== f.texto ? f.pregunta : undefined}
                      >
                        {f.texto}
                      </span>
                      <Cien pct={f.pct} className="text-sm" />
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <Barra pct={f.pct} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {mostrarEtapas && (
        <div className={`${PANEL} p-4`}>
          <p className="mb-2.5 text-sm font-semibold text-zinc-800 dark:text-zinc-200">Por etapa</p>
          <div className="space-y-1">
            {resultados.etapas.map((e) => (
              <Link
                key={e.etapa}
                href={hrefEtapa(e.etapa)}
                className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
              >
                <span className="w-24 shrink-0 text-sm text-zinc-600 dark:text-zinc-300">{etapaLabel(e.etapa)}</span>
                <Barra pct={e.mediaPct} />
                <Cien pct={e.mediaPct} className="w-8 shrink-0 text-right text-sm" />
                <span className="w-20 shrink-0 text-right text-xs tabular-nums text-zinc-400">{e.respuestas} resp.</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {mostrarClases && clasesConDatos.length > 1 && (
        <div className={`${PANEL} p-4`}>
          <p className="mb-2.5 text-sm font-semibold text-zinc-800 dark:text-zinc-200">Por clase</p>
          <div className="space-y-0.5">
            {clasesConDatos.map((c) => {
              const clave = `${c.curso}|${c.letra ?? ''}`;
              const part = c.objetivo > 0 ? Math.round((c.respuestas / c.objetivo) * 100) : null;
              return (
                <Link
                  key={clave}
                  href={hrefClase(clave)}
                  className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                >
                  <span className="w-20 shrink-0 text-sm text-zinc-600 dark:text-zinc-300">{claseLabel(c)}</span>
                  <Barra pct={c.mediaPct} />
                  <Cien pct={c.mediaPct} className="w-8 shrink-0 text-right text-sm" />
                  <span
                    className={`w-20 shrink-0 text-right text-xs tabular-nums ${part !== null && part < 40 ? 'font-semibold text-amber-600' : 'text-zinc-400'}`}
                    title="Han respondido / alumnado de la clase"
                  >
                    {c.respuestas}
                    {c.objetivo > 0 && `/${c.objetivo}`} resp.
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {resultados.bloques.map((b, bi) => (
        <div key={b.id} className={`${PANEL} p-4`}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <LetraBadge letra={String.fromCharCode(65 + bi)} color={b.color} />
              <h2 className="min-w-0 font-bold break-words text-zinc-900 dark:text-zinc-100">{b.titulo}</h2>
            </div>
            <span className="shrink-0 text-sm">
              <Cien pct={b.mediaPct} />
              <span className="text-xs font-normal text-zinc-400"> / 100</span>
            </span>
          </div>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {b.preguntas.map((q) => (
              <div key={q.id} className="py-3 first:pt-0 last:pb-0">
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{q.texto}</p>

                {q.tipo === 'escala' && !escalaValora(q.escala) && (
                  <div className="mt-2 space-y-2.5">
                    {q.filas.map((f) => (
                      <FilaSiNo key={f.clave || q.id} f={f} texto={f.texto} mostrarTexto={q.filas.length > 1 || f.texto !== q.texto} />
                    ))}
                  </div>
                )}

                {q.tipo === 'escala' && escalaValora(q.escala) && (
                  <div className="mt-2 space-y-3">
                    <LeyendaEscala escala={q.escala} />
                    {q.filas.map((f) => (
                      <div key={f.clave || q.id}>
                        {q.filas.length > 1 || f.texto !== q.texto ? (
                          <div className="flex items-start gap-3">
                            <span className="min-w-0 flex-1 text-sm leading-snug text-zinc-600 dark:text-zinc-300">{f.texto}</span>
                            <Nota pct={f.mediaPct} escala={q.escala} />
                          </div>
                        ) : (
                          <div className="flex justify-end">
                            <Nota pct={f.mediaPct} escala={q.escala} />
                          </div>
                        )}
                        <div className="mt-1 flex items-center gap-2">
                          <Barra pct={f.mediaPct} />
                          <span className="w-8 shrink-0 text-right text-xs tabular-nums text-zinc-400">{f.n}</span>
                        </div>
                        <div className="mt-1">
                          <Distribucion distribucion={f.distribucion} n={f.n} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {(q.tipo === 'opcion' || q.tipo === 'varias' || q.tipo === 'quiz') && (
                  <div className="mt-2 space-y-1.5">
                    {q.opciones
                      .filter((o) => o.texto.trim() || o.n > 0)
                      .map((o) => (
                        <div key={o.clave} className="flex items-center gap-3">
                          <span className="min-w-0 flex-1 text-sm leading-snug text-zinc-600 dark:text-zinc-300">
                            {o.correcta && <span className="mr-1 text-emerald-600">✓</span>}
                            {o.texto.trim() || <span className="italic text-zinc-400">(opción sin texto)</span>}
                          </span>
                          <div className="h-2 w-28 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800 sm:w-40">
                            <div
                              className={`h-2 rounded-full ${o.correcta ? 'bg-emerald-500' : 'bg-blue-500'}`}
                              style={{ width: `${q.n > 0 ? (o.n / q.n) * 100 : 0}%` }}
                            />
                          </div>
                          <span className="w-16 shrink-0 text-right text-xs tabular-nums text-zinc-500">
                            {o.n}
                            <span className="text-zinc-400"> · {q.n > 0 ? Math.round((o.n / q.n) * 100) : 0}%</span>
                          </span>
                        </div>
                      ))}
                    {q.otras.filter(comentarioUtil).length > 0 && (
                      <p className="text-xs text-zinc-500">Otras: {q.otras.filter(comentarioUtil).join(' · ')}</p>
                    )}
                  </div>
                )}

                {q.tipo === 'texto' && (
                  <AdelantoComentarios grupo={grupos.find((g) => g.id === q.id)} onVerTodos={() => onVerComentarios(q.id)} />
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** En el resumen, los tres comentarios más críticos de una pregunta y el enlace al resto. */
function AdelantoComentarios({ grupo, onVerTodos }: { grupo: GrupoComentarios | undefined; onVerTodos: () => void }) {
  if (!grupo) return null;
  const utiles = [...grupo.utiles].sort(ordenCriticos);
  const total = utiles.reduce((s, c) => s + c.repetido, 0);
  if (utiles.length === 0) {
    return (
      <p className="mt-1.5 text-xs text-zinc-400">
        {grupo.sinCambios.length > 0 && `${grupo.sinCambios.length} ${grupo.sinCambios.length === 1 ? 'dice' : 'dicen'} que no cambiaría${grupo.sinCambios.length === 1 ? '' : 'n'} nada. `}
        {grupo.vacios.length > 0 ? `${plural(grupo.vacios.length, 'respuesta', 'respuestas')} sin contenido («no», «nada»…).` : ''}
        {grupo.sinCambios.length + grupo.vacios.length === 0 && 'Sin respuestas.'}
      </p>
    );
  }
  return (
    <div className="mt-2 space-y-1.5">
      {utiles.slice(0, 3).map((c) => (
        <TarjetaComentario key={c.id} c={c} />
      ))}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={onVerTodos}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/10"
        >
          <MessageSquareQuote className="h-3.5 w-3.5" />
          {total > 3 ? `Leer los ${total} comentarios` : 'Ir a comentarios'}
        </button>
        {grupo.sinCambios.length > 0 && <SinCambiosTexto n={grupo.sinCambios.length} />}
      </div>
    </div>
  );
}

function SinCambiosTexto({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
      <Smile className="h-3.5 w-3.5" /> {n} dice{n === 1 ? '' : 'n'} que no cambiaría{n === 1 ? '' : 'n'} nada
    </span>
  );
}

function TarjetaComentario({ c, busqueda }: { c: Comentario; busqueda?: string }) {
  const tono = tonoDe(c.pct);
  return (
    <div
      className={`flex gap-2 rounded-r-xl border-l-[3px] bg-zinc-50 py-2.5 pl-3.5 pr-2 dark:bg-zinc-800/40 ${TONO_BORDE[tono]} ${
        c.tipo === 'vacio' ? 'opacity-60' : ''
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-relaxed wrap-anywhere whitespace-pre-line text-zinc-800 dark:text-zinc-100">
          <Resaltado texto={c.valor} busqueda={busqueda} />
          {c.repetido > 1 && (
            <span
              className="ml-2 rounded-full bg-blue-100 px-1.5 py-0.5 align-middle text-xs font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
              title={`${c.repetido} personas escribieron lo mismo`}
            >
              ×{c.repetido}
            </span>
          )}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
          <Procedencia clase={c.clase} etapa={c.etapa} />
          {c.pct !== null && (
            <span title="Valoración media de quien lo escribió">
              su media <span className={`font-semibold ${TONO_TEXTO[tono]}`}>{Math.round(c.pct)}</span>/100
            </span>
          )}
        </div>
      </div>
      {c.tipo !== 'vacio' && <BotonEstrella c={c} />}
    </div>
  );
}

function Resaltado({ texto, busqueda }: { texto: string; busqueda?: string }) {
  const q = busqueda?.trim();
  if (!q) return <>{texto}</>;
  // Se busca sin tildes, pero se pinta el texto original (misma longitud tras quitar
  // las marcas combinadas solo si el texto viene en NFC, que es lo normal).
  const norm = normalizar(texto);
  if (norm.length !== texto.length) return <>{texto}</>;
  const nq = normalizar(q);
  const partes: React.ReactNode[] = [];
  let desde = 0;
  let i = norm.indexOf(nq);
  while (i !== -1 && nq.length > 0) {
    partes.push(texto.slice(desde, i));
    partes.push(
      <mark key={i} className="rounded bg-yellow-200/80 px-0.5 text-inherit dark:bg-yellow-500/30">
        {texto.slice(i, i + nq.length)}
      </mark>,
    );
    desde = i + nq.length;
    i = norm.indexOf(nq, desde);
  }
  partes.push(texto.slice(desde));
  return <>{partes}</>;
}

// ─── Comentarios ──────────────────────────────────────────────────────────────

const POR_PREGUNTA = 8;

function VistaComentarios({
  grupos,
  foco,
  onFoco,
}: {
  grupos: GrupoComentarios[];
  foco: string | null;
  onFoco: (id: string | null) => void;
}) {
  const [orden, setOrden] = useState<'criticos' | 'largos' | 'repetidos'>('criticos');
  const [busqueda, setBusqueda] = useState('');
  const [abiertos, setAbiertos] = useState<Record<string, 'sinCambios' | 'vacios' | null>>({});
  const [enteros, setEnteros] = useState<Record<string, boolean>>({});

  if (grupos.length === 0) {
    return <div className={`${PANEL} p-8 text-center text-sm text-zinc-500`}>Esta evaluación no tiene preguntas abiertas.</div>;
  }

  const nq = normalizar(busqueda.trim());
  const visibles = foco ? grupos.filter((g) => g.id === foco) : grupos;
  const ordenar =
    orden === 'criticos'
      ? ordenCriticos
      : orden === 'largos'
        ? (a: Comentario, b: Comentario) => b.valor.length - a.valor.length
        : (a: Comentario, b: Comentario) => b.repetido - a.repetido || ordenCriticos(a, b);

  return (
    <div className="space-y-4">
      <div className={`${PANEL} space-y-3 p-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[12rem] flex-1">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <Input
              type="search"
              aria-label="Buscar en los comentarios"
              enterKeyHint="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar en los comentarios… (salidas, juegos, tiempo…)"
              className="pl-9"
            />
          </label>
          <Segmentado etiqueta="Orden de los comentarios"
            opciones={[
              { valor: 'criticos', etiqueta: 'Críticos primero' },
              { valor: 'repetidos', etiqueta: 'Más repetidos' },
              { valor: 'largos', etiqueta: 'Más largos' },
            ]}
            valor={orden}
            onChange={setOrden}
          />
        </div>
        {grupos.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => onFoco(null)} className={`${CHIP} !py-1 !text-xs ${!foco ? CHIP_ON : CHIP_OFF}`}>
              Todas las preguntas
            </button>
            {grupos.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onFoco(g.id)}
                title={`${g.bloque} · ${g.texto}`}
                className={`${CHIP} inline-flex max-w-[18rem] items-center gap-1.5 !py-1 !text-xs ${foco === g.id ? CHIP_ON : CHIP_OFF}`}
              >
                <span className="font-bold opacity-70">{g.letra}</span>
                <span className="truncate">{g.bloque}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {visibles.map((g) => {
        const lista = g.utiles.filter((c) => !nq || normalizar(c.valor).includes(nq)).sort(ordenar);
        const total = g.utiles.reduce((s, c) => s + c.repetido, 0);
        const abierto = abiertos[g.id] ?? null;
        const alternar = (que: 'sinCambios' | 'vacios') => setAbiertos((a) => ({ ...a, [g.id]: a[g.id] === que ? null : que }));
        return (
          <div key={g.id} className={`${PANEL} p-4`}>
            <div className="mb-3 flex items-start gap-2">
              <LetraBadge letra={g.letra} color={g.color} className="!h-6 !w-6 !text-xs" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-snug text-zinc-900 dark:text-zinc-100">{g.texto}</p>
                <p className="text-xs text-zinc-400">
                  {g.bloque} · {total} comentario{total === 1 ? '' : 's'}
                </p>
              </div>
            </div>
            {lista.length === 0 ? (
              <p className="text-sm text-zinc-400">{nq ? 'Ningún comentario con ese texto.' : 'Nadie ha escrito nada que leer aquí.'}</p>
            ) : (
              <div className="space-y-2">
                {/* Con 80 comentarios por pregunta, enseñarlos todos de golpe esconde las otras
                    preguntas: los primeros (ya ordenados) y el resto a un clic. Buscando, todos. */}
                {(nq || enteros[g.id] || foco === g.id ? lista : lista.slice(0, POR_PREGUNTA)).map((c) => (
                  <TarjetaComentario key={c.id} c={c} busqueda={busqueda} />
                ))}
                {!nq && foco !== g.id && lista.length > POR_PREGUNTA && (
                  <button
                    type="button"
                    onClick={() => setEnteros((e) => ({ ...e, [g.id]: !e[g.id] }))}
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/10"
                  >
                    {enteros[g.id] ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    {enteros[g.id] ? 'Ver menos' : `Ver los ${lista.length - POR_PREGUNTA} restantes`}
                  </button>
                )}
              </div>
            )}

            {(g.sinCambios.length > 0 || g.vacios.length > 0) && !nq && (
              <div className="mt-3 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {g.sinCambios.length > 0 && (
                    <button
                      type="button"
                      onClick={() => alternar('sinCambios')}
                      className="inline-flex min-h-10 items-center gap-1 rounded-lg px-1.5 py-1 text-left text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
                    >
                      <Smile className="h-3.5 w-3.5" />
                      {g.sinCambios.length} dice{g.sinCambios.length === 1 ? '' : 'n'} que no cambiaría{g.sinCambios.length === 1 ? '' : 'n'} nada o que todo bien
                      {abierto === 'sinCambios' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                  )}
                  {g.vacios.length > 0 && (
                    <button
                      type="button"
                      onClick={() => alternar('vacios')}
                      className="inline-flex min-h-10 items-center gap-1 rounded-lg px-1.5 py-1 text-left text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      {plural(g.vacios.length, 'respuesta', 'respuestas')} sin contenido («nada», «no sé»…) {g.vacios.length === 1 ? 'oculta' : 'ocultas'}
                      {abierto === 'vacios' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                  )}
                </div>
                {abierto && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(abierto === 'sinCambios' ? g.sinCambios : g.vacios).map((c) => (
                      <span
                        key={c.id}
                        className={`rounded-lg px-2 py-1 text-xs ${
                          abierto === 'sinCambios'
                            ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300'
                            : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800'
                        }`}
                      >
                        {c.valor.trim()}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Los más críticos ─────────────────────────────────────────────────────────

const POR_PAGINA = 10;

function VistaCriticos({ criticas, audiencia }: { criticas: RespuestaCritica[]; audiencia: string }) {
  const [umbral, setUmbral] = useState<'45' | '70' | 'todas'>('70');
  const [cuantas, setCuantas] = useState(POR_PAGINA);

  if (criticas.length === 0) {
    return (
      <div className={`${PANEL} p-8 text-center text-sm text-zinc-500`}>
        Esta evaluación no tiene preguntas de valoración: no hay nada que ordenar.
      </div>
    );
  }

  const bajo45 = criticas.filter((c) => c.mediaPct < 45).length;
  const bajo70 = criticas.filter((c) => c.mediaPct < 70).length;
  const lista = criticas.filter((c) => (umbral === '45' ? c.mediaPct < 45 : umbral === '70' ? c.mediaPct < 70 : true));
  const quien = audiencia === 'alumnos' ? 'solo se ve su clase' : 'solo se ve su etapa, si la marcó';

  return (
    <div className="space-y-3">
      <div className={`${PANEL} flex flex-wrap items-center justify-between gap-3 p-3`}>
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          <Frown className="mr-1 inline h-4 w-4 -translate-y-px text-rose-500" />
          Quien peor ha valorado, de la nota más baja a la más alta. Anónimo: {quien}.
        </p>
        <Segmentado etiqueta="Qué valoraciones ver"
          opciones={[
            { valor: '45', etiqueta: `Descontentos · ${bajo45}` },
            { valor: '70', etiqueta: `Bajo 70 · ${bajo70}` },
            { valor: 'todas', etiqueta: `Las ${criticas.length} más bajas` },
          ]}
          valor={umbral}
          onChange={(v) => {
            setUmbral(v);
            setCuantas(POR_PAGINA);
          }}
        />
      </div>

      {lista.length === 0 ? (
        <div className={`${PANEL} p-8 text-center`}>
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
            🎉 Nadie ha valorado por debajo de {umbral === '45' ? 45 : 70}.
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            La valoración más baja es {Math.round(criticas[0].mediaPct)}/100.{' '}
            <button type="button" onClick={() => setUmbral('todas')} className="font-semibold text-blue-600 hover:underline">
              Ver igualmente las más bajas
            </button>
          </p>
        </div>
      ) : (
        <>
          {lista.slice(0, cuantas).map((c) => (
            <TarjetaCritica key={c.id} c={c} />
          ))}
          {lista.length > cuantas && (
            <button
              type="button"
              onClick={() => setCuantas((n) => n + POR_PAGINA)}
              className="mx-auto flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/10"
            >
              <ChevronDown className="h-4 w-4" /> Ver {Math.min(POR_PAGINA, lista.length - cuantas)} más (quedan{' '}
              {lista.length - cuantas})
            </button>
          )}
        </>
      )}
    </div>
  );
}

function TarjetaCritica({ c }: { c: RespuestaCritica }) {
  const [todas, setTodas] = useState(false);
  const tono = tonoDe(c.mediaPct);
  const bajas = c.valoraciones.filter((v) => v.pct < 70);
  const resto = c.valoraciones.length - bajas.length;
  const mostradas = todas ? c.valoraciones : bajas;
  const comentarios = c.comentarios.filter((x) => comentarioUtil(x.valor));

  return (
    <div className={`${PANEL} border-l-4 p-4 ${TONO_BORDE[tono]}`}>
      <div className="flex items-center gap-3">
        <div className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl ${TONO_FICHA[tono]}`}>
          <span className="text-base font-bold leading-none tabular-nums">{Math.round(c.mediaPct)}</span>
          <span className="text-xs leading-none opacity-70">/100</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <Procedencia clase={c.clase} etapa={c.etapa} />
          {c.enLoMasBajo > 0 && (
            <span className="text-xs text-rose-600 dark:text-rose-400">
              {c.enLoMasBajo} {c.enLoMasBajo === 1 ? 'vez' : 'veces'} lo más bajo de la escala
            </span>
          )}
        </div>
      </div>

      {comentarios.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {comentarios.map((x) => (
            <div key={x.id} className="flex gap-2 rounded-xl bg-zinc-50 py-2.5 pl-3.5 pr-2 dark:bg-zinc-800/40">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-zinc-400">{x.pregunta}</p>
                <p className="text-[15px] leading-relaxed wrap-anywhere whitespace-pre-line text-zinc-800 dark:text-zinc-100">“{x.valor}”</p>
              </div>
              <BotonEstrella c={{ id: x.id, valor: x.valor, pregunta: x.pregunta, bloque: x.bloque, clase: c.clase, etapa: c.etapa }} />
            </div>
          ))}
        </div>
      )}

      {mostradas.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {mostradas.map((v, i) => (
            <li
              key={i}
              title={v.fila ? `${v.bloque} · ${v.pregunta}` : v.bloque}
              className={`rounded-lg px-2 py-1 text-xs ${TONO_FICHA[tonoDe(v.pct)]}`}
            >
              {v.fila ?? v.pregunta}: <span className="font-semibold">{v.label}</span>
            </li>
          ))}
        </ul>
      )}
      {resto > 0 && (
        <button
          type="button"
          onClick={() => setTodas((t) => !t)}
          className="mt-2 inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
        >
          {todas ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {todas ? 'Solo lo que valoró bajo' : `Ver también lo que valoró bien (${resto})`}
        </button>
      )}
    </div>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, CalendarDays, Check, ChevronDown, ChevronUp, Copy, MapPin, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { haptic } from '@/lib/haptics';
import { AUDIENCIAS, CATEGORIAS, plural, type Categoria } from '@/lib/evaluaciones';
import { ColorDotButton } from '@/components/evaluaciones/color-picker';
import { Filtro, Filtros } from '@/components/ui/filtro';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Vacio } from '@/components/ui/vacio';
import { IconoAudiencia, IconoCategoria } from '@/components/evaluaciones/ui';

const GRACIA_BORRADO_MS = 4500;

export interface ActividadFila {
  id: string;
  nombre: string;
  fecha: string | null;
  lugar: string | null;
  categoria: string;
  objetivo: string | null;
  resumen: string | null;
  notas: string | null;
  color: string | null;
  academicYear: string;
  formularios: { id: string; titulo: string; audiencia: string; estado: string; respuestas: number }[];
}

interface Props {
  academicYear: string;
  academicYearAnterior: string;
  actividades: ActividadFila[];
  actividadesAnterior: { id: string; nombre: string; categoria: string }[];
}


const COLOR_CATEGORIA: Record<string, string> = {
  pastoral: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  innovacion: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  general: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  otra: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300',
};

/**
 * Catálogo de actividades del curso. Aquí se afinan los textos que luego rellenan
 * solos los formularios: el `objetivo` (que ve el profesorado encima de las preguntas)
 * y el `resumen` (la versión para alumnado, que explica sin soltar el objetivo).
 */
export function ActividadesPanel({ academicYear, academicYearAnterior, actividades, actividadesAnterior }: Props) {
  const router = useRouter();
  const [abierta, setAbierta] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [filtro, setFiltro] = useState<string | null>(null);
  const [nueva, setNueva] = useState('');
  // Archivar con papelera de deshacer: se oculta ya mismo y solo se confirma en el
  // servidor si pasa el plazo sin que se pulse "Deshacer" (igual que en el editor).
  const [archivadasOcultas, setArchivadasOcultas] = useState<Set<string>>(new Set());
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const montado = useRef(true);
  useEffect(
    () => () => {
      montado.current = false;
    },
    [],
  );

  async function patch(id: string, cambios: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch(`/api/evaluaciones/admin/actividades/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cambios),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? 'No se pudo guardar');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  }

  async function crear() {
    if (nueva.trim().length < 2) return;
    setBusy(true);
    try {
      const res = await fetch('/api/evaluaciones/admin/actividades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'crear', nombre: nueva.trim(), academicYear, categoria: (filtro as Categoria) ?? 'pastoral' }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? 'No se pudo crear');
      haptic.success();
      setNueva('');
      toast.success('Actividad creada');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  }

  async function copiar(id: string, nombre: string) {
    setBusy(true);
    try {
      const res = await fetch('/api/evaluaciones/admin/actividades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'copiar', id, academicYear }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? 'No se pudo copiar');
      haptic.success();
      toast.success(`"${nombre}" traída a ${academicYear}`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  }

  function archivarConDeshacer(actividad: ActividadFila) {
    haptic.warning();
    setArchivadasOcultas((s) => new Set(s).add(actividad.id));
    timers.current[actividad.id] = setTimeout(() => {
      delete timers.current[actividad.id];
      void patch(actividad.id, { archivada: true });
      if (montado.current) {
        setArchivadasOcultas((s) => {
          const n = new Set(s);
          n.delete(actividad.id);
          return n;
        });
      }
    }, GRACIA_BORRADO_MS);
    toast(`"${actividad.nombre}" archivada`, {
      duration: GRACIA_BORRADO_MS,
      description: 'Deja de salir en los selectores; sus datos se conservan.',
      action: {
        label: 'Deshacer',
        onClick: () => {
          clearTimeout(timers.current[actividad.id]);
          delete timers.current[actividad.id];
          setArchivadasOcultas((s) => {
            const n = new Set(s);
            n.delete(actividad.id);
            return n;
          });
          haptic.tap();
        },
      },
    });
  }

  const sinArchivar = actividades.filter((a) => !archivadasOcultas.has(a.id));
  const visibles = filtro ? sinArchivar.filter((a) => a.categoria === filtro) : sinArchivar;
  const yaTraidas = new Set(actividades.map((a) => a.nombre.toLowerCase()));

  return (
    <div className="anim-stagger space-y-4">
      <Filtros etiqueta="Categoría">
        <Filtro activo={filtro === null} onClick={() => setFiltro(null)} cuenta={sinArchivar.length}>
          Todas
        </Filtro>
        {CATEGORIAS.map((c) => (
          <Filtro
            key={c.value}
            activo={filtro === c.value}
            onClick={() => setFiltro(c.value)}
            cuenta={sinArchivar.filter((a) => a.categoria === c.value).length}
          >
            {c.label}
          </Filtro>
        ))}
      </Filtros>

      <div className="flex gap-2">
        <Input
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void crear()}
          placeholder={`Nueva actividad de ${academicYear}…`}
          aria-label="Nombre de la nueva actividad"
          autoCapitalize="sentences"
          enterKeyHint="done"
        />
        <Button
          type="button"
          size="icon"
          aria-label="Crear la actividad"
          disabled={nueva.trim().length < 2}
          cargando={busy}
          onClick={() => void crear()}
          className="shrink-0"
        >
          {!busy && <Plus aria-hidden />}
        </Button>
      </div>

      {visibles.length === 0 ? (
        <Vacio titulo={`No hay actividades${filtro ? ' de este tipo' : ''} en ${academicYear}`} />
      ) : (
        visibles.map((a) => (
          <div key={a.id} className="rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-zinc-200/70 dark:bg-zinc-900 dark:ring-zinc-800">
            {/* div, no button: el punto de color de dentro ya es un botón, y anidar
               botones rompe el HTML. Mismo comportamiento con role+tabIndex+teclado. */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setAbierta((v) => (v === a.id ? null : a.id))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setAbierta((v) => (v === a.id ? null : a.id));
                }
              }}
              className="flex w-full cursor-pointer items-start gap-3 p-4 text-left"
            >
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium text-zinc-900 dark:text-zinc-100">
                  {/* Detiene la propagación: si no, tocar el punto también abriría/cerraría la fila. */}
                  <span onClick={(e) => e.stopPropagation()} className="inline-flex">
                    <ColorDotButton color={a.color} onChange={(c) => void patch(a.id, { color: c })} />
                  </span>
                  <span className="min-w-0 break-words">{a.nombre}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COLOR_CATEGORIA[a.categoria] ?? ''}`}>
                    {CATEGORIAS.find((c) => c.value === a.categoria)?.label ?? a.categoria}
                  </span>
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-zinc-500">
                  {a.fecha && (
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {new Date(`${a.fecha}T00:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
                    </span>
                  )}
                  {a.lugar && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {a.lugar}
                    </span>
                  )}
                  {a.formularios.length === 0 ? (
                    <span>sin evaluación todavía</span>
                  ) : (
                    a.formularios.map((f) => (
                      <span key={f.id} className="inline-flex items-center gap-1">
                        <IconoAudiencia audiencia={f.audiencia} className="h-3.5 w-3.5" />
                        <span className="sr-only">{AUDIENCIAS.find((x) => x.value === f.audiencia)?.label}:</span>
                        {plural(f.respuestas, 'respuesta', 'respuestas')}
                      </span>
                    ))
                  )}
                </p>
              </div>
              {abierta === a.id ? <ChevronUp className="h-5 w-5 text-zinc-400" /> : <ChevronDown className="h-5 w-5 text-zinc-400" />}
            </div>

            {abierta === a.id && (
              <div className="space-y-3 border-t border-zinc-100 p-4 dark:border-zinc-800">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`act-${a.id}-fecha`} className="mb-1 block text-xs font-semibold tracking-wide text-zinc-500 uppercase">Fecha</label>
                    <Input
                      id={`act-${a.id}-fecha`}
                      type="date"
                      defaultValue={a.fecha ?? ''}
                      onBlur={(e) => e.target.value !== (a.fecha ?? '') && void patch(a.id, { fecha: e.target.value || null })}
                    />
                  </div>
                  <div>
                    <label htmlFor={`act-${a.id}-lugar`} className="mb-1 block text-xs font-semibold tracking-wide text-zinc-500 uppercase">Lugar</label>
                    <Input
                      id={`act-${a.id}-lugar`}
                      autoCapitalize="sentences"
                      defaultValue={a.lugar ?? ''}
                      onBlur={(e) => e.target.value !== (a.lugar ?? '') && void patch(a.id, { lugar: e.target.value || null })}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor={`act-${a.id}-objetivo`} className="mb-1 block text-xs font-semibold tracking-wide text-zinc-500 uppercase">
                    Objetivo · lo que ve el profesorado
                  </label>
                  <Textarea
                    id={`act-${a.id}-objetivo`}
                    defaultValue={a.objetivo ?? ''}
                    rows={2}
                    placeholder="Dinámicas en las que trabajamos la carta del Papa sobre la educación."
                    onBlur={(e) => e.target.value !== (a.objetivo ?? '') && void patch(a.id, { objetivo: e.target.value || null })}
                  />
                </div>
                <div>
                  <label htmlFor={`act-${a.id}-resumen`} className="mb-1 block text-xs font-semibold tracking-wide text-zinc-500 uppercase">
                    Resumen · la versión para el alumnado
                  </label>
                  <Textarea
                    id={`act-${a.id}-resumen`}
                    defaultValue={a.resumen ?? ''}
                    rows={2}
                    placeholder="Celebración de la ceniza en la capilla."
                    onBlur={(e) => e.target.value !== (a.resumen ?? '') && void patch(a.id, { resumen: e.target.value || null })}
                  />
                </div>

                <Filtros etiqueta={`Tipo de ${a.nombre}`}>
                  {CATEGORIAS.map((c) => (
                    <Filtro
                      key={c.value}
                      activo={a.categoria === c.value}
                      onClick={() => void patch(a.id, { categoria: c.value })}
                      icono={<IconoCategoria categoria={c.value} />}
                    >
                      {c.label}
                    </Filtro>
                  ))}
                </Filtros>

                {a.formularios.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                    {a.formularios.map((f) => (
                      <Link
                        key={f.id}
                        href={`/gestion/evaluaciones/${f.id}/resultados`}
                        className="inline-flex min-h-10 max-w-full items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-medium break-words text-blue-700 hover:bg-blue-100 dark:bg-blue-500/10 dark:text-blue-300"
                      >
                        <IconoAudiencia audiencia={f.audiencia} className="h-3.5 w-3.5 shrink-0" /> {f.titulo} · {plural(f.respuestas, 'respuesta', 'respuestas')}
                      </Link>
                    ))}
                  </div>
                )}

                <Button type="button" variant="ghost" size="sm" onClick={() => archivarConDeshacer(a)} className="-ml-2 text-zinc-600 hover:text-rose-600">
                  <Archive aria-hidden /> Archivar
                </Button>
              </div>
            )}
          </div>
        ))
      )}

      {actividadesAnterior.filter((a) => !yaTraidas.has(a.nombre.toLowerCase())).length > 0 && (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white/60 p-4 dark:border-zinc-700 dark:bg-zinc-900/40">
          <p className="mb-1 text-sm font-medium text-zinc-800 dark:text-zinc-200">De {academicYearAnterior}</p>
          <p className="mb-2.5 text-xs text-zinc-500">
            Tócala y se copia a {academicYear} conservando el hilo entre cursos, para poder comparar las dos ediciones.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {actividadesAnterior
              .filter((a) => !yaTraidas.has(a.nombre.toLowerCase()))
              .map((a) => (
                <button
                  key={a.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void copiar(a.id, a.nombre)}
                  className="inline-flex min-h-10 max-w-full items-center gap-1 rounded-full border border-zinc-300 px-3 py-1.5 text-left text-sm break-words text-zinc-500 hover:border-blue-400 hover:text-blue-600 disabled:opacity-50 dark:border-zinc-600"
                >
                  <Copy className="h-3.5 w-3.5" /> {a.nombre}
                </button>
              ))}
          </div>
        </div>
      )}

      <p className="flex items-center gap-1.5 text-xs text-zinc-400">
        <Check className="h-3.5 w-3.5" /> Los cambios se guardan al salir de cada campo.
      </p>
    </div>
  );
}

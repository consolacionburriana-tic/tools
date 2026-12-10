'use client';

// Pestaña «Alumnado»: la clase en tabla y cómo tiene el iPad cada uno, de un toque.
//
// Lo que se repite cien veces (elegir la modalidad, el curso de compra, a casa o en el cole) se
// hace en la propia fila, sin abrir nada. Lo que se hace de vez en cuando (qué iPad del cole,
// de qué hermano viene, notas, historial) va a la ficha, que se abre tocando el nombre.
import { useMemo, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { haptic } from '@/lib/haptics';
import { toast } from 'sonner';
import {
  COOKIE_CLASE,
  cuotaDe,
  cursosDeCompra,
  llevaCompra,
  MODALIDAD_LABEL,
  MODALIDADES,
  seguroDe,
  TEXTO_SEGURO,
  USO_SUSTITUCION,
  type EstadoSeguro,
  type Modalidad,
} from '@/lib/dispositivos';
import type { AlumnoDis, AparatoDis, EstadoDis, PanelDispositivos } from '@/lib/dispositivos-server';
import type { Acciones } from './panel';
import { normalizar, pedir } from './comun';
import { Button } from '@/components/ui/button';
import { Estado, type TonoEstado } from '@/components/ui/estado';
import { Segmentado } from '@/components/ui/segmentado';
import { Input } from '@/components/ui/input';
import { Selector } from '@/components/ui/selector';
import { Filtro, Filtros } from '@/components/ui/filtro';
import { Vacio } from '@/components/ui/vacio';

export type FiltroAlumnado = 'todos' | 'sin' | Modalidad | 'vencido' | 'falta';

const FILTRO_LABEL: Record<FiltroAlumnado, string> = {
  todos: 'Todos',
  sin: 'Sin informar',
  comprado: 'Comprado',
  casa: 'De casa',
  prestado: 'Prestado',
  hermano: 'De hermano',
  vencido: 'Seguro vencido',
  falta: 'Falta un dato',
};

const TONO_SEGURO: Record<EstadoSeguro, TonoEstado> = {
  vigente: 'ok',
  ultimo: 'info',
  vencido: 'aviso',
  sin_dato: 'aviso',
};

function claveDe(a: { curso: string; letra: string | null }) {
  return `${a.curso}|${a.letra ?? ''}`;
}

/** ¿Le falta algo para saber qué paga o qué iPad tiene? */
function faltaDato(a: AlumnoDis, delCole: AparatoDis | undefined): boolean {
  const e = a.estado;
  if (!e) return false;
  if (llevaCompra(e.modalidad) && !e.cursoCompra) return true;
  return e.modalidad === 'prestado' && !delCole;
}

export function TablaAlumnado({
  panel,
  acciones,
  filtro,
  setFiltro,
  claseInicial,
}: {
  panel: PanelDispositivos;
  acciones: Acciones;
  filtro: FiltroAlumnado;
  setFiltro: (f: FiltroAlumnado) => void;
  claseInicial: string;
}) {
  const { cursoActual } = panel;
  const [clase, setClase] = useState<string>(claseInicial);
  const [busca, setBusca] = useState('');

  function elegirClase(c: string) {
    setClase(c);
    try {
      document.cookie = `${COOKIE_CLASE}=${encodeURIComponent(c)}; path=/gestion/dispositivos; samesite=lax`;
    } catch {
      /* sin cookies: la próxima vez empieza por «Todas» */
    }
  }

  const clases = useMemo(() => {
    const vistas = new Map<string, string>();
    for (const a of panel.alumnos) if (!vistas.has(claveDe(a))) vistas.set(claveDe(a), a.clase);
    return [...vistas];
  }, [panel.alumnos]);

  // El iPad del cole que tiene cada uno (de sustitución): prestado para el curso si el alumno
  // es «Prestado», o dejado mientras arreglan el suyo si no.
  const delColeDe = useMemo(
    () => new Map(panel.aparatos.filter((a) => a.uso === USO_SUSTITUCION && a.titular?.tipo === 'alumno').map((a) => [a.titular!.id, a])),
    [panel.aparatos],
  );

  const q = normalizar(busca.trim());
  const deLaClase = panel.alumnos.filter((a) => (q ? normalizar(a.nombre).includes(q) : !clase || claveDe(a) === clase));

  const pasa = (a: AlumnoDis, f: FiltroAlumnado) => {
    const e = a.estado;
    switch (f) {
      case 'todos':
        return true;
      case 'sin':
        return !e;
      case 'vencido':
        return Boolean(e && llevaCompra(e.modalidad) && seguroDe(e.cursoCompra, cursoActual).estado === 'vencido');
      case 'falta':
        return faltaDato(a, delColeDe.get(a.id));
      default:
        return e?.modalidad === f;
    }
  };
  const filas = deLaClase.filter((a) => pasa(a, filtro));
  const cuenta = (f: FiltroAlumnado) => deLaClase.filter((a) => pasa(a, f)).length;
  const sinInformar = deLaClase.filter((a) => !a.estado);
  const nombreClase = q ? 'la búsqueda' : clase ? clases.find(([k]) => k === clase)?.[1] ?? '' : 'todo el alcance';

  return (
    <div className="space-y-4">
      {/* Clases: un carril fijo, como en Alumnado. */}
      <Filtros etiqueta="Clase" className="gap-1.5">
        <Filtro activo={!clase} onClick={() => elegirClase('')}>
          Todas
        </Filtro>
        {clases.map(([k, label]) => (
          <Filtro key={k} activo={clase === k} onClick={() => elegirClase(k)}>
            {label}
          </Filtro>
        ))}
      </Filtros>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <span className="sr-only">Buscar alumno</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <Input
            type="search" buscar
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar en todo el alcance…"
            className="pl-9"
          />
        </label>
        <Filtros etiqueta="Mostrar">
          {(Object.keys(FILTRO_LABEL) as FiltroAlumnado[]).map((f) => {
            const n = cuenta(f);
            if (n === 0 && f !== 'todos' && f !== filtro) return null;
            return (
              <Filtro
                key={f}
                activo={filtro === f}
                onClick={() => setFiltro(f)}
                cuenta={n}
                tono={n > 0 && (f === 'sin' || f === 'falta' || f === 'vencido') ? 'aviso' : undefined}
              >
                {FILTRO_LABEL[f]}
              </Filtro>
            );
          })}
        </Filtros>
      </div>

      {sinInformar.length > 0 && (filtro === 'sin' || filtro === 'todos') && (
        <EnBloque
          alumnos={sinInformar}
          donde={nombreClase}
          cursoActual={cursoActual}
          onHecho={(estados, aparatos) => {
            acciones.mezclarEstados(estados);
            acciones.mezclarAparatos(aparatos);
          }}
        />
      )}

      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        {filas.length === 0 ? (
          <Vacio icono={<Search />} titulo="Nadie con ese filtro aquí" className="rounded-none border-0">
            {q ? 'Prueba con otra parte del nombre o del apellido.' : 'Cambia de clase o quita el filtro.'}
          </Vacio>
        ) : (
          filas.map((a) => (
            <Fila
              key={a.id}
              alumno={a}
              delCole={delColeDe.get(a.id)}
              cursoActual={cursoActual}
              conClase={!clase || Boolean(q)}
              acciones={acciones}
            />
          ))
        )}
      </div>
    </div>
  );
}

function Fila({
  alumno: a,
  delCole,
  cursoActual,
  conClase,
  acciones,
}: {
  alumno: AlumnoDis;
  delCole?: AparatoDis;
  cursoActual: string;
  conClase: boolean;
  acciones: Acciones;
}) {
  const e = a.estado;
  const ocupado = acciones.guardando === a.id;
  const cuota = e ? cuotaDe(e, cursoActual) : null;

  function elegir(m: Modalidad) {
    if (e?.modalidad === m) return acciones.abrirFicha(a.id);
    void acciones.guardar({ eduStudentId: a.id, modalidad: m }).then((ok) => {
      // Prestado sin iPad todavía: se abre la ficha para elegir cuál.
      if (ok && m === 'prestado') acciones.abrirFicha(a.id);
    });
  }

  return (
    <div className="flex flex-col gap-2.5 border-b border-zinc-100 px-4 py-3 last:border-b-0 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_84px] lg:items-center lg:gap-4 dark:border-zinc-800">
      <button
        type="button"
        onClick={() => acciones.abrirFicha(a.id)}
        className="-mx-1 min-h-10 min-w-0 cursor-pointer rounded-lg px-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="block font-medium break-words text-zinc-900 hover:underline dark:text-zinc-100">{a.nombre}</span>
        <span className="block text-xs break-words text-zinc-500">
          {conClase ? `${a.clase} · ` : ''}iPad
          {delCole && e?.modalidad !== 'prestado' ? ` · con el ${delCole.codigo} mientras arreglan el suyo` : ''}
        </span>
      </button>

      <div className="flex flex-wrap items-center gap-1.5">
        {/* Tocar la que ya tiene abre la ficha. Sin informar, ninguna elegida. */}
        <Segmentado
          etiqueta={`Cómo tiene el iPad ${a.nombre}`}
          valor={e?.modalidad ?? null}
          disabled={ocupado}
          onChange={elegir}
          opciones={MODALIDADES.map((m) => ({ valor: m, etiqueta: MODALIDAD_LABEL[m] }))}
        />
        {/* Siempre en su sitio (invisible si no guarda): los botones no se recolocan al tocar. */}
        <Loader2 aria-hidden className={cn('h-4 w-4 text-zinc-500', ocupado ? 'animate-spin' : 'invisible')} />
      </div>

      <Detalle alumno={a} estado={e} delCole={delCole} cursoActual={cursoActual} acciones={acciones} />

      <div className="text-sm lg:text-right">
        {cuota?.aviso ? (
          <span className="font-semibold text-amber-700 dark:text-amber-300">¿?</span>
        ) : cuota?.concepto ? (
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            {cuota.importe.toLocaleString('es-ES')} €/{cuota.concepto === 'mensual' ? 'mes' : 'año'}
          </span>
        ) : (
          <span className="text-zinc-400">{e ? '—' : ''}</span>
        )}
      </div>
    </div>
  );
}

function Detalle({
  alumno: a,
  estado: e,
  delCole,
  cursoActual,
  acciones,
}: {
  alumno: AlumnoDis;
  estado: EstadoDis | null;
  delCole?: AparatoDis;
  cursoActual: string;
  acciones: Acciones;
}) {
  if (!e) return <span className="text-sm text-amber-700 italic dark:text-amber-300">Sin informar</span>;

  if (e.modalidad === 'casa') return <span className="text-sm text-zinc-500">Comprado fuera del cole</span>;

  if (e.modalidad === 'prestado') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Segmentado
          etiqueta={`Dónde está el iPad de ${a.nombre}`}
          valor={e.aCasa ? 'casa' : 'cole'}
          onChange={(v) => {
            const aCasa = v === 'casa';
            if (Boolean(e.aCasa) === aCasa) return;
            void acciones.guardar({ eduStudentId: a.id, modalidad: 'prestado', aCasa });
          }}
          opciones={[
            { valor: 'casa', etiqueta: 'A casa' },
            { valor: 'cole', etiqueta: 'En el cole' },
          ]}
        />
        <Button
          variant={delCole ? 'suave' : 'outline'}
          size="sm"
          className={cn(!delCole && 'border-dashed border-amber-500 text-amber-900 dark:border-amber-500 dark:text-amber-200')}
          onClick={() => acciones.abrirFicha(a.id)}
        >
          {delCole ? delCole.codigo : '¿Qué iPad?'}
        </Button>
      </div>
    );
  }

  // Comprado o de hermano: el curso de compra, en la propia fila.
  const seguro = seguroDe(e.cursoCompra, cursoActual);
  const hermano = e.modalidad === 'hermano' ? a.hermanos.find((h) => h.id === e.hermanoId) : undefined;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Selector
        aria-label={`Curso de compra de ${a.nombre}`}
        value={e.cursoCompra ?? ''}
        onChange={(ev) => {
          haptic.tap();
          void acciones.guardar({ eduStudentId: a.id, modalidad: e.modalidad, cursoCompra: ev.target.value || null });
        }}
        className={cn(
          'w-auto',
          !e.cursoCompra && '[&_select]:border-dashed [&_select]:border-amber-500 [&_select]:text-amber-900 dark:[&_select]:text-amber-200',
        )}
      >
        <option value="">¿Curso de compra?</option>
        {cursosDeCompra(cursoActual, 8).map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </Selector>
      {seguro.estado !== 'sin_dato' && (
        <Estado tono={TONO_SEGURO[seguro.estado]}>
          {seguro.estado === 'vigente' ? `seguro hasta ${seguro.hasta}` : TEXTO_SEGURO[seguro.estado]}
        </Estado>
      )}
      {e.modalidad === 'hermano' && (
        <Button variant="ghost" size="sm" onClick={() => acciones.abrirFicha(a.id)}>
          {hermano ? `de ${hermano.nombre.split(' ')[0]}` : '¿de quién?'}
        </Button>
      )}
    </div>
  );
}

/** «A todos los sin informar»: el primer volcado de una clase, en un toque y con confirmación. */
function EnBloque({
  alumnos,
  donde,
  cursoActual,
  onHecho,
}: {
  alumnos: AlumnoDis[];
  donde: string;
  cursoActual: string;
  onHecho: (estados: Record<string, EstadoDis>, aparatos: AparatoDis[]) => void;
}) {
  const [modalidad, setModalidad] = useState<Modalidad | ''>('');
  const [curso, setCurso] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const n = alumnos.length;

  async function aplicar() {
    if (!modalidad) return;
    setOcupado(true);
    try {
      const r = await pedir<{ estados: Record<string, EstadoDis>; aparatos: AparatoDis[] }>('/api/dispositivos/alumnos/masivo', 'POST', {
        eduStudentIds: alumnos.map((a) => a.id),
        modalidad,
        cursoCompra: llevaCompra(modalidad) ? curso || null : null,
        aCasa: false,
      });
      onHecho(r.estados, r.aparatos);
      haptic.success();
      const hechos = Object.keys(r.estados).length;
      toast.success(hechos === 1 ? '1 alumno actualizado' : `${hechos} alumnos actualizados`);
      setConfirmar(false);
      setModalidad('');
    } catch (error) {
      haptic.warning();
      toast.error(error instanceof Error ? error.message : 'No se ha podido guardar');
    } finally {
      setOcupado(false);
    }
  }

  const texto = modalidad ? `${MODALIDAD_LABEL[modalidad]}${llevaCompra(modalidad) && curso ? ` ${curso}` : ''}` : '';

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-amber-400 bg-amber-50/70 px-4 py-3 text-sm dark:border-amber-500/40 dark:bg-amber-500/5">
      {confirmar ? (
        <>
          <span className="font-medium text-amber-950 dark:text-amber-100">
            ¿{texto} {n === 1 ? 'al único' : `a los ${n}`} sin informar de {donde}?
          </span>
          <div className="ml-auto flex gap-2">
            <Button variant="outline" onClick={() => setConfirmar(false)} disabled={ocupado}>
              Cancelar
            </Button>
            <Button onClick={() => void aplicar()} cargando={ocupado}>
              {n === 1 ? 'Sí, a ese' : `Sí, a los ${n}`}
            </Button>
          </div>
        </>
      ) : (
        <>
          <span className="text-amber-950 dark:text-amber-100">
            <strong>{n}</strong> sin informar en {donde}. A todos:
          </span>
          <Selector
            value={modalidad}
            onChange={(e) => setModalidad(e.target.value as Modalidad | '')}
            className="w-auto"
            aria-label="Modalidad para todos"
          >
            <option value="">Elige…</option>
            {MODALIDADES.map((m) => (
              <option key={m} value={m}>
                {MODALIDAD_LABEL[m]}
              </option>
            ))}
          </Selector>
          {modalidad && llevaCompra(modalidad) && (
            <Selector
              value={curso}
              onChange={(e) => setCurso(e.target.value)}
              className="w-auto"
              aria-label="Curso de compra para todos"
            >
              <option value="">Curso de compra…</option>
              {cursosDeCompra(cursoActual, 8).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Selector>
          )}
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            disabled={!modalidad}
            onClick={() => {
              haptic.tap();
              setConfirmar(true);
            }}
          >
            Aplicar…
          </Button>
        </>
      )}
    </div>
  );
}

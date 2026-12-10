'use client';

// La pantalla de envío de licencias. El flujo real que sostiene: «me llega un Excel, filtro lo
// que me han mandado, pego los códigos, miro que cuadre y envío» — así que todo el filtrado y
// el orden pasan EN EL NAVEGADOR sobre las ~2.000 filas de la campaña, cargadas de una vez. Un
// viaje a Neon por cada clic de filtro haría de esto un formulario, y esto es una hoja de
// cálculo.
//
// Las de pago y las gratis del banco NO se mezclan nunca: llegan en Excel distintos, de
// editoriales distintas y por vías distintas (ver Fase 3 de la ficha). Por eso son dos
// pestañas con su propio recuento, no un filtro más.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BadgeCheck,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  EyeOff,
  History,
  ListFilter,
  Mail,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { haptic } from '@/lib/haptics';
import { cursoLabel } from '@/lib/licencias';
import { ordenCurso } from '@/lib/cursos';
import {
  FILTROS_INICIALES,
  compararLicencias,
  filtrarLicencias,
  librosDe,
  ordenNatural,
  type CampoOrden,
  type Destino,
  type EstadoFiltro,
  type Filtros,
  type LicenciaFila,
  type ResumenLicencias,
  type TipoLicencia,
} from '@/lib/licencias-envios';
import { useConfirmar } from '@/components/ui/confirmar';
import { Button } from '@/components/ui/button';
import { CasillaFila } from '@/components/ui/casilla';
import { Cifra, Cifras } from '@/components/ui/cifra';
import { Filtro, Filtros as FiltrosPastillas } from '@/components/ui/filtro';
import { Input } from '@/components/ui/input';
import { Segmentado } from '@/components/ui/segmentado';
import { Selector } from '@/components/ui/selector';
import { Vacio } from '@/components/ui/vacio';
import { plural } from '@/lib/texto';
import { Skeleton, SkeletonCard, SkeletonTabla } from '@/components/ui/skeleton';
import { EnviosAsignar } from '@/components/licencias/envios-asignar';
import { EnviosEnviar } from '@/components/licencias/envios-enviar';
import { EnviosSobrantes } from '@/components/licencias/envios-sobrantes';
import { EnviosProfes } from '@/components/licencias/envios-profes';

interface Preset {
  clave: string;
  nombre: string;
  subject: string;
  body: string;
}

interface EnvioRegistro {
  id: string;
  tipo: string;
  para: string;
  asunto: string;
  numLicencias: number;
  ok: boolean;
  error: string | null;
  enviadoAt: string;
  alumno: string;
}

type Vista = 'licencias' | 'sobrantes' | 'profes' | 'enviadas';

const ESTADOS: { valor: EstadoFiltro; label: string }[] = [
  { valor: 'todas', label: 'Todas' },
  { valor: 'sin-codigo', label: 'Sin código (faltan por asignar)' },
  { valor: 'listas', label: 'Listas para enviar' },
  { valor: 'enviadas', label: 'Ya enviadas' },
  { valor: 'error', label: 'Con error de envío' },
  { valor: 'sin-correo', label: 'Sin correo de destino' },
  { valor: 'descartadas', label: 'Descartadas («no le toca»)' },
];

function fecha(d: string | null) {
  return d ? new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '';
}

export function EnviosPanel({ presets }: { presets: Preset[] }) {
  const { confirmar, dialogo } = useConfirmar();
  const [filas, setFilas] = useState<LicenciaFila[]>([]);
  const [resumen, setResumen] = useState<Record<TipoLicencia, ResumenLicencias> | null>(null);
  // Arrancan en `true` porque al montar ya se está sincronizando: así el primer `cargar()` no
  // tiene que tocar estado antes de su primer `await` (y no dispara re-render en cascada).
  const [cargando, setCargando] = useState(true);
  const [sincronizando, setSincronizando] = useState(true);
  const [tipo, setTipo] = useState<TipoLicencia>('pago');
  const [destino, setDestino] = useState<Destino>('alumno');
  const [vista, setVista] = useState<Vista>('licencias');
  const [filtros, setFiltros] = useState<Filtros>({ ...FILTROS_INICIALES, tipo: 'pago' });
  const [orden, setOrden] = useState<{ campo: CampoOrden; asc: boolean }>({ campo: 'curso', asc: true });
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  /** La celda de código que se está editando a mano, y lo que se lleva tecleado. */
  const [editando, setEditando] = useState<{ id: string; valor: string } | null>(null);
  const [guardandoCodigo, setGuardandoCodigo] = useState(false);
  const [abrirAsignar, setAbrirAsignar] = useState(false);
  const [abrirEnviar, setAbrirEnviar] = useState(false);
  /** Filas ya enviadas que se quieren reenviar; abre el mismo diálogo pero solo con ellas y forzado. */
  const [reenviarIds, setReenviarIds] = useState<string[] | null>(null);
  const [envios, setEnvios] = useState<EnvioRegistro[]>([]);

  const cargar = useCallback(
    async (sync = false) => {
      try {
        const res = await fetch(
          `/api/licencias/admin/licencias?destino=${destino}${sync ? '&sync=1' : ''}`,
        );
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error ?? 'No se han podido cargar las licencias');
          return;
        }
        setFilas(data.filas ?? []);
        setResumen(data.resumen ?? null);
        if (sync && data.sync) {
          const s = data.sync;
          const nuevas = (s.creadasPago ?? 0) + (s.creadasBanco ?? 0);
          const partes = [];
          if (nuevas) partes.push(`${nuevas} ${nuevas === 1 ? 'licencia nueva' : 'licencias nuevas'}`);
          if (s.descartadas) partes.push(`${s.descartadas} fuera del censo`);
          if (s.sellados) partes.push(`${s.sellados} ${s.sellados === 1 ? 'pedido marcado' : 'pedidos marcados'} 📤`);
          toast.success(partes.length ? partes.join(' · ') : 'Todo al día');
        }
      } finally {
        setCargando(false);
        setSincronizando(false);
      }
    },
    [destino],
  );

  // Al entrar se sincroniza una vez: así aparecen los pedidos nuevos y los alumnos que han
  // entrado desde la última visita sin tener que acordarse de pulsar nada.
  useEffect(() => {
    void cargar(true);
    // Solo al montar; los cambios de `destino` recargan sin sincronizar (efecto de abajo).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cambiar de destinatario recarga (el correo de destino se resuelve en el servidor), pero no
  // en el primer render: de eso ya se encarga el efecto de arriba, y si no saldrían dos viajes.
  const yaMontado = useRef(false);
  useEffect(() => {
    if (!yaMontado.current) {
      yaMontado.current = true;
      return;
    }
    void cargar(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destino]);

  useEffect(() => {
    if (vista !== 'enviadas') return;
    fetch('/api/licencias/admin/licencias/enviados')
      .then((r) => r.json())
      .then((d) => setEnvios(d.envios ?? []))
      .catch(() => setEnvios([]));
  }, [vista]);

  function cambiarTipo(nuevo: TipoLicencia) {
    setTipo(nuevo);
    setFiltros({ ...FILTROS_INICIALES, tipo: nuevo });
    setSeleccion(new Set());
  }

  function ordenarPor(campo: CampoOrden) {
    setOrden((o) => (o.campo === campo ? { campo, asc: !o.asc } : { campo, asc: true }));
  }

  const delTipo = useMemo(() => filas.filter((f) => f.tipo === tipo && f.studentId), [filas, tipo]);
  const visibles = useMemo(() => {
    const lista = filtrarLicencias(filas, { ...filtros, tipo });
    return [...lista].sort((a, b) => (orden.asc ? 1 : -1) * compararLicencias(a, b, orden.campo));
  }, [filas, filtros, tipo, orden]);

  const cursos = useMemo(
    () => [...new Set(delTipo.map((f) => f.curso))].sort((a, b) => ordenCurso(a) - ordenCurso(b)),
    [delTipo],
  );
  const clases = useMemo(
    () => [...new Set(delTipo.map((f) => f.letra ?? '').filter(Boolean))].sort(),
    [delTipo],
  );
  const editoriales = useMemo(
    () => [...new Set(delTipo.map((f) => f.editorial).filter(Boolean))].sort(),
    [delTipo],
  );
  // Los libros que se ofrecen respetan el curso ya filtrado: si estoy en 1ºESO no quiero ver
  // el Inglés de 4º en el desplegable.
  const libros = useMemo(
    () => librosDe(delTipo.filter((f) => filtros.curso === 'todos' || f.curso === filtros.curso)),
    [delTipo, filtros.curso],
  );

  // Lo que se lleva cada botón. La asignación va contra lo VISIBLE y pendiente, en el orden de
  // la tabla; el envío, contra lo seleccionado (o lo visible que esté listo si no hay nada).
  const candidatasAsignar = useMemo(
    () => visibles.filter((f) => !f.codigo && !f.descartadoAt).sort(ordenNatural),
    [visibles],
  );
  const listasVisibles = useMemo(
    () => visibles.filter((f) => f.codigo && f.estado !== 'enviado' && f.destinatario),
    [visibles],
  );
  const paraEnviar = useMemo(() => {
    const elegidas = listasVisibles.filter((f) => seleccion.has(f.id));
    return elegidas.length ? elegidas : listasVisibles;
  }, [listasVisibles, seleccion]);
  const filasReenviar = useMemo(
    () => (reenviarIds ? visibles.filter((f) => reenviarIds.includes(f.id)) : null),
    [visibles, reenviarIds],
  );

  const r = resumen?.[tipo];
  const pct = r && r.total ? Math.round((r.enviadas / r.total) * 100) : 0;
  // El contador de sobrantes suma los dos tipos: su pestaña los enseña todos juntos.
  const totalSobrantes = (resumen?.pago.sobrantes ?? 0) + (resumen?.banco.sobrantes ?? 0);

  async function accionSobreSeleccion(
    url: string,
    body: unknown,
    okMsg: string,
    metodo: 'POST' | 'DELETE' = 'POST',
  ) {
    const res = await fetch(url, {
      method: metodo,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error ?? 'No se ha podido');
      return;
    }
    haptic.success();
    toast.success(okMsg);
    setSeleccion(new Set());
    await cargar(false);
  }

  const seleccionadas = useMemo(() => visibles.filter((f) => seleccion.has(f.id)), [visibles, seleccion]);
  const conCodigo = useMemo(() => seleccionadas.filter((f) => f.codigo), [seleccionadas]);
  // Reenviable = ya enviada y con correo al que mandarla (el servidor vuelve a comprobarlo).
  const reenviables = useMemo(
    () => seleccionadas.filter((f) => f.codigo && f.estado === 'enviado' && f.destinatario),
    [seleccionadas],
  );

  /** Reenvía el mismo código a una licencia ya enviada, sin tocarlo (ver `ponerCodigo` para el
   * camino de «ha cambiado el código»). Abre el mismo diálogo de envío, forzado a esa única fila. */
  async function reenviar(fila: LicenciaFila) {
    const si = await confirmar({
      titulo: `¿Reenviar el correo a ${fila.alumno}?`,
      descripcion: `Ya recibió el código ${fila.codigo}. Se le manda el mismo correo otra vez.`,
      boton: 'Reenviar el mismo correo',
      peligro: false,
    });
    if (!si) return;
    setReenviarIds([fila.id]);
    setAbrirEnviar(true);
  }

  /** Reenvía de golpe las ya enviadas de entre las marcadas, con el mismo código. */
  async function reenviarSeleccion() {
    const si = await confirmar({
      titulo: `¿Reenviar ${reenviables.length} ${reenviables.length === 1 ? 'licencia ya enviada' : 'licencias ya enviadas'}?`,
      descripcion: 'Cada una recibe otra vez el mismo correo, con el mismo código.',
      boton: `Reenviar ${reenviables.length}`,
      peligro: false,
    });
    if (!si) return;
    setReenviarIds(reenviables.map((f) => f.id));
    setAbrirEnviar(true);
  }

  /**
   * Guarda el código tecleado en una celda. Vía de escape para lo que el pegado en bloque no
   * cubre: la licencia suelta que manda la editorial por correo, un código mal copiado, el
   * alumno que llega tarde.
   */
  async function guardarCodigo(fila: LicenciaFila, valor: string) {
    const codigo = valor.trim();
    if (!codigo || codigo === fila.codigo) {
      setEditando(null);
      return;
    }
    // Cambiar el código de una ya enviada la devuelve a la cola, porque el alumno tiene el
    // viejo. Se dice antes, que no es evidente.
    if (
      fila.estado === 'enviado' &&
      !(await confirmar({
        titulo: `¿Cambiar el código de ${fila.alumno}?`,
        descripcion: `Ya recibió el código ${fila.codigo}. Al cambiarlo, esta licencia vuelve a «pendiente» para que se le mande el nuevo.`,
        boton: 'Cambiar código',
        peligro: false,
      }))
    ) {
      setEditando(null);
      return;
    }
    setGuardandoCodigo(true);
    try {
      const res = await fetch('/api/licencias/admin/licencias/codigo', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: fila.id, codigo }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error ?? 'No se ha podido guardar');
        return;
      }
      haptic.success();
      toast.success(data.reenviar ? 'Código cambiado · vuelve a estar pendiente de enviar' : 'Código guardado');
      setEditando(null);
      await cargar(false);
    } finally {
      setGuardandoCodigo(false);
    }
  }

  if (cargando) return <EnviosCargando />;

  return (
    <div className="space-y-4">
      {/* Pago / Banco: dos mundos, nunca mezclados */}
      <div className="flex flex-wrap items-center gap-2">
        <FiltrosPastillas etiqueta="Licencias">
          {(['pago', 'banco'] as const).map((t) => (
            <Filtro key={t} activo={tipo === t} onClick={() => cambiarTipo(t)} cuenta={resumen?.[t].total ?? 0}>
              {t === 'pago' ? 'De pago' : 'Banco de libros (gratis)'}
            </Filtro>
          ))}
        </FiltrosPastillas>

        <label className="ml-auto flex items-center gap-2 text-sm text-zinc-500">
          Enviar a
          <Selector value={destino} onChange={(e) => setDestino(e.target.value as Destino)} className="w-56">
            <option value="alumno">correo del alumno</option>
            <option value="familia">correo de la familia</option>
          </Selector>
        </label>

        <Button
          variant="outline"
          onClick={() => {
            setSincronizando(true);
            void cargar(true);
          }}
          cargando={sincronizando}
        >
          <RefreshCw aria-hidden />
          Actualizar
        </Button>
      </div>

      {r && (
        <Cifras className="sm:grid-cols-5">
          <Cifra
            etiqueta="Licencias"
            valor={String(r.total)}
            nota={r.descartadas ? plural(r.descartadas, 'descartada', 'descartadas') : undefined}
          />
          <Cifra etiqueta="Falta el código" valor={String(r.sinCodigo)} tono={r.sinCodigo ? 'aviso' : undefined} />
          <Cifra etiqueta="Listas para enviar" valor={String(r.listasParaEnviar)} tono={r.listasParaEnviar ? 'ok' : undefined} />
          <Cifra etiqueta="Enviadas" valor={`${r.enviadas}`} nota={`${pct}% del total`} barra={pct / 100} />
          <Cifra
            etiqueta="Incidencias"
            valor={String(r.conError + r.sinCorreo)}
            nota={r.sinCorreo ? `${r.sinCorreo} sin correo` : r.conError ? `${r.conError} con error` : 'ninguna'}
            tono={r.conError + r.sinCorreo ? 'aviso' : undefined}
          />
        </Cifras>
      )}

      <Segmentado<Vista>
        etiqueta="Ver"
        valor={vista}
        onChange={setVista}
        opciones={[
          { valor: 'licencias', etiqueta: 'Licencias' },
          { valor: 'sobrantes', etiqueta: 'Sobrantes', cuenta: totalSobrantes || undefined },
          { valor: 'profes', etiqueta: 'Profesorado' },
          { valor: 'enviadas', etiqueta: 'Registro de envíos' },
        ]}
      />

      {/* Los sobrantes NO se filtran por pestaña: se cruzan de pago a banco y al revés. */}
      {vista === 'sobrantes' && <EnviosSobrantes filas={filas} onCambio={() => cargar(false)} />}

      {/* Las del profesorado van aparte: se usan poco y son una anotación, no un censo (Fase 5b). */}
      {vista === 'profes' && <EnviosProfes />}

      {vista === 'enviadas' && (
        envios.length === 0 ? (
          <Vacio icono={<History />} titulo="Todavía no se ha enviado nada" />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800">
            <table className="w-full min-w-[48rem] text-sm">
              <thead className="bg-zinc-50 text-left text-xs text-zinc-500 dark:bg-zinc-800/50">
                <tr>
                  <th className="px-3 py-2">Cuándo</th>
                  <th className="px-3 py-2">Alumno</th>
                  <th className="px-3 py-2">A</th>
                  <th className="px-3 py-2">Asunto</th>
                  <th className="px-3 py-2 text-right">Licencias</th>
                </tr>
              </thead>
              <tbody>
                {envios.map((e) => (
                  <tr key={e.id} className="border-t dark:border-zinc-800">
                    <td className="whitespace-nowrap px-3 py-1.5 text-xs text-zinc-500">
                      {new Date(e.enviadoAt).toLocaleString('es-ES')}
                    </td>
                    <td className="px-3 py-1.5">{e.alumno}</td>
                    <td className="px-3 py-1.5 text-xs wrap-anywhere text-zinc-500">{e.para}</td>
                    <td className="px-3 py-1.5 text-xs wrap-anywhere">
                      {e.ok ? (
                        e.asunto
                      ) : (
                        <>
                          {e.asunto}
                          <span className="mt-0.5 block font-medium text-red-700 dark:text-red-400">No salió: {e.error}</span>
                        </>
                      )}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{e.numLicencias}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {vista === 'licencias' && (
        <>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <Input
              buscar
              type="search"
              aria-label="Buscar alumno o código"
              value={filtros.q}
              onChange={(e) => setFiltros((f) => ({ ...f, q: e.target.value }))}
              placeholder="Buscar alumno o código…"
            />
            <Selector
              aria-label="Curso"
              value={filtros.curso}
              onChange={(e) => setFiltros((f) => ({ ...f, curso: e.target.value, libro: 'todos' }))}
            >
              <option value="todos">Todos los cursos</option>
              {cursos.map((c) => (
                <option key={c} value={c}>
                  {cursoLabel(c)}
                </option>
              ))}
            </Selector>
            <Selector
              aria-label="Clase"
              value={filtros.clase}
              onChange={(e) => setFiltros((f) => ({ ...f, clase: e.target.value }))}
            >
              <option value="todas">Todas las clases</option>
              {clases.map((c) => (
                <option key={c} value={c}>
                  Clase {c}
                </option>
              ))}
            </Selector>
            <Selector
              aria-label="Libro"
              value={filtros.libro}
              onChange={(e) => setFiltros((f) => ({ ...f, libro: e.target.value }))}
            >
              <option value="todos">Todos los libros</option>
              {libros.map((l) => (
                <option key={l.clave} value={l.clave}>
                  {l.asignatura} · {cursoLabel(l.curso)} ({l.pendientes} sin código)
                </option>
              ))}
            </Selector>
            <Selector
              aria-label="Editorial"
              value={filtros.editorial}
              onChange={(e) => setFiltros((f) => ({ ...f, editorial: e.target.value }))}
            >
              <option value="todas">Todas las editoriales</option>
              {editoriales.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </Selector>
            <Selector
              aria-label="Estado"
              value={filtros.estado}
              onChange={(e) => setFiltros((f) => ({ ...f, estado: e.target.value as EstadoFiltro }))}
            >
              {ESTADOS.map((e) => (
                <option key={e.valor} value={e.valor}>
                  {e.label}
                </option>
              ))}
            </Selector>
          </div>

          {/* Las dos acciones del día: pegar lo que ha llegado y mandar lo que ya está */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
            <Button variant="suave" onClick={() => setAbrirAsignar(true)} disabled={candidatasAsignar.length === 0}>
              <ClipboardPaste aria-hidden />
              Pegar códigos ({candidatasAsignar.length} sin asignar)
            </Button>
            <Button onClick={() => setAbrirEnviar(true)} disabled={paraEnviar.length === 0}>
              <Send aria-hidden />
              Enviar{' '}
              {seleccionadas.length
                ? plural(paraEnviar.length, 'seleccionada', 'seleccionadas')
                : plural(paraEnviar.length, 'lista', 'listas')}
            </Button>

            {seleccionadas.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-zinc-500 tabular-nums">{plural(seleccionadas.length, 'marcada', 'marcadas')}:</span>
                {reenviables.length > 0 && (
                  <Button variant="outline" size="sm" onClick={reenviarSeleccion}>
                    <Send aria-hidden /> Reenviar ({reenviables.length})
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    accionSobreSeleccion(
                      '/api/licencias/admin/licencias/descartar',
                      { ids: [...seleccion], motivo: 'no le toca' },
                      'Descartadas',
                    )
                  }
                >
                  <EyeOff aria-hidden /> No le toca
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    accionSobreSeleccion(
                      '/api/licencias/admin/licencias/descartar',
                      { ids: [...seleccion], motivo: null },
                      'Descarte deshecho',
                    )
                  }
                >
                  <RotateCcw aria-hidden /> Deshacer descarte
                </Button>
                {conCodigo.length > 0 && (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={async () => {
                      const enviadas = conCodigo.filter((f) => f.estado === 'enviado').length;
                      const si = await confirmar({
                        titulo: `¿Desasignar el código de ${plural(conCodigo.length, 'licencia', 'licencias')}?`,
                        descripcion: enviadas
                          ? enviadas === 1
                            ? '1 ya se envió: volverá a «pendiente» y habrá que reenviarla con el código nuevo.'
                            : `${enviadas} ya se enviaron: volverán a «pendiente» y habrá que reenviarlas con el código nuevo.`
                          : undefined,
                        boton: `Desasignar ${plural(conCodigo.length, 'código', 'códigos')}`,
                      });
                      if (!si) return;
                      void accionSobreSeleccion(
                        '/api/licencias/admin/licencias/codigo',
                        { ids: conCodigo.map((f) => f.id) },
                        plural(conCodigo.length, 'código quitado', 'códigos quitados'),
                        'DELETE',
                      );
                    }}
                  >
                    <Trash2 aria-hidden /> Desasignar códigos ({conCodigo.length})
                  </Button>
                )}
              </div>
            )}
          </div>

          {visibles.length === 0 ? (
            <Vacio icono={<ListFilter />} titulo="Nada con estos filtros" />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800">
              <table className="w-full min-w-[56rem] text-sm">
                <thead className="bg-zinc-50 text-left text-xs text-zinc-500 dark:bg-zinc-800/50">
                  <tr>
                    <th className="w-12 py-1 pr-0 pl-3">
                      <CasillaFila
                        marcada={visibles.length > 0 && seleccion.size === visibles.length}
                        mixta={seleccion.size > 0 && seleccion.size < visibles.length}
                        etiqueta="Seleccionar todas las que se ven"
                        onCambio={() =>
                          setSeleccion(seleccion.size === visibles.length ? new Set() : new Set(visibles.map((v) => v.id)))
                        }
                      />
                    </th>
                    {(
                      [
                        ['alumno', 'Alumno'],
                        ['curso', 'Curso'],
                        ['asignatura', 'Asignatura'],
                        ['codigo', 'Código'],
                        ['estado', 'Estado'],
                        ['enviado', 'Enviada'],
                      ] as const
                    ).map(([campo, label]) => (
                      <th key={campo} className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => ordenarPor(campo as CampoOrden)}
                          className="-mx-1 flex h-10 cursor-pointer items-center gap-1 rounded-md px-1 outline-none hover:text-zinc-700 focus-visible:ring-3 focus-visible:ring-ring/50 dark:hover:text-zinc-200"
                        >
                          {label}
                          {orden.campo === campo &&
                            (orden.asc ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
                        </button>
                      </th>
                    ))}
                    <th className="px-3 py-2">Destino</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((f) => (
                    <tr
                      key={f.id}
                      className={`border-t dark:border-zinc-800 ${
                        f.descartadoAt ? 'opacity-45' : ''
                      } ${seleccion.has(f.id) ? 'bg-blue-50/60 dark:bg-blue-500/5' : ''}`}
                    >
                      <td className="py-1 pr-0 pl-3">
                        <CasillaFila
                          marcada={seleccion.has(f.id)}
                          etiqueta={`Seleccionar ${f.alumno} · ${f.asignatura}`}
                          onCambio={() =>
                            setSeleccion((prev) => {
                              const s = new Set(prev);
                              if (s.has(f.id)) s.delete(f.id);
                              else s.add(f.id);
                              return s;
                            })
                          }
                        />
                      </td>
                      <td className="px-3 py-1.5">{f.alumno}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-zinc-500">
                        {cursoLabel(f.curso)}
                        {f.letra ? ` ${f.letra}` : ''}
                      </td>
                      <td className="px-3 py-1.5">
                        {f.asignatura}
                        <span className="ml-1 text-xs text-zinc-500">{f.editorial}</span>
                      </td>
                      <td className="px-3 py-1.5 font-mono text-[13px]">
                        {editando?.id === f.id ? (
                          <Input
                            autoFocus
                            aria-label={`Código de ${f.alumno}`}
                            autoComplete="off"
                            autoCorrect="off"
                            autoCapitalize="none"
                            spellCheck={false}
                            value={editando.valor}
                            disabled={guardandoCodigo}
                            onChange={(e) => setEditando({ id: f.id, valor: e.target.value })}
                            onBlur={() => guardarCodigo(f, editando.valor)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') guardarCodigo(f, editando.valor);
                              if (e.key === 'Escape') setEditando(null);
                            }}
                            placeholder="pega o teclea el código"
                            className="h-10 w-48 font-mono"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditando({ id: f.id, valor: f.codigo ?? '' })}
                            aria-label={f.codigo ? `Corregir el código de ${f.alumno}: ${f.codigo}` : `Poner el código de ${f.alumno}`}
                            className="-mx-1 min-h-10 cursor-pointer rounded-md px-1 text-left wrap-anywhere outline-none hover:bg-blue-50 focus-visible:ring-3 focus-visible:ring-ring/50 dark:hover:bg-blue-500/10"
                          >
                            {f.codigo ?? <span className="text-blue-700 dark:text-blue-400">— poner —</span>}
                          </button>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5">
                        {f.descartadoAt ? (
                          <span className="text-xs text-zinc-500">no le toca</span>
                        ) : f.estado === 'enviado' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs">
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                              <BadgeCheck className="h-3.5 w-3.5" /> enviada
                            </span>
                            <Button
                              variant="link"
                              className="min-h-10 text-xs"
                              onClick={() => void reenviar(f)}
                              aria-label={`Volver a mandarle el mismo código a ${f.alumno}`}
                            >
                              reenviar
                            </Button>
                          </span>
                        ) : f.estado === 'error' ? (
                          <span className="block max-w-56 text-xs font-medium whitespace-normal wrap-anywhere text-red-700 dark:text-red-400">
                            error{f.error ? `: ${f.error}` : ''}
                          </span>
                        ) : f.codigo ? (
                          <span className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400">
                            <Mail className="h-3.5 w-3.5" /> lista
                          </span>
                        ) : (
                          <Button
                            variant="link"
                            className="min-h-10 text-xs"
                            onClick={() => setEditando({ id: f.id, valor: '' })}
                            aria-label={`Poner el código de ${f.alumno} a mano`}
                          >
                            falta código
                          </Button>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-xs text-zinc-500">{fecha(f.enviadoAt)}</td>
                      <td className="px-3 py-1.5 text-xs wrap-anywhere text-zinc-500">
                        {f.destinatario ?? <span className="text-amber-600 dark:text-amber-400">sin correo</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="text-xs text-zinc-500">
            {plural(visibles.length, 'fila', 'filas')} a la vista de {delTipo.length}. Los sobrantes están en su pestaña.{' '}
            <Link href="/gestion/licencias/proceso" className="underline">
              Ver el proceso completo
            </Link>
            .
          </p>
        </>
      )}

      <EnviosAsignar
        abierto={abrirAsignar}
        onCerrar={() => setAbrirAsignar(false)}
        tipo={tipo}
        candidatas={candidatasAsignar}
        onHecho={() => cargar(false)}
      />
      <EnviosEnviar
        key={tipo}
        abierto={abrirEnviar}
        onCerrar={() => {
          setAbrirEnviar(false);
          setReenviarIds(null);
        }}
        tipo={tipo}
        destino={destino}
        seleccionadas={filasReenviar ?? paraEnviar}
        forzar={Boolean(filasReenviar)}
        aLaVista={visibles.length}
        listasALaVista={listasVisibles.length}
        porSeleccion={filasReenviar ? true : listasVisibles.some((f) => seleccion.has(f.id))}
        presets={presets}
        onHecho={() => cargar(false)}
      />
      {dialogo}
    </div>
  );
}

/**
 * Lo que se ve mientras llegan las licencias, con la forma del panel (la barra de arriba, las
 * cinco cifras, las pestañas, los filtros y la tabla). Lo usa también `envios/loading.tsx`, así
 * que entre el esqueleto de la ruta y el del panel no hay salto, y del panel a los datos tampoco.
 */
export function EnviosCargando() {
  return (
    <div className="space-y-4" aria-busy="true">
      <span className="sr-only">Cargando las licencias…</span>
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-10 w-28 rounded-full" />
        <Skeleton className="h-10 w-56 rounded-full" />
        <Skeleton className="ml-auto h-11 w-72 max-w-full rounded-xl" />
        <Skeleton className="h-11 w-32 rounded-xl" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5" aria-hidden>
        {Array.from({ length: 5 }).map((_, i) => (
          <SkeletonCard key={i}>
            <Skeleton className="h-4 w-20" />
            <Skeleton className="mt-2 h-7 w-14" />
          </SkeletonCard>
        ))}
      </div>
      <Skeleton className="h-12 w-full max-w-lg rounded-2xl" />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-11 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-16 w-full rounded-2xl" />
      <SkeletonTabla n={8} columnas={6} />
    </div>
  );
}

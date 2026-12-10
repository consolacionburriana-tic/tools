'use client';

// Navegador de alumnado: clases → lista → ficha.
//
// Tres decisiones que son las que hacen que vaya rápido:
//
//  1. **La lista entera viaja en el HTML de la página** (639 alumnos, ~90 KB de texto). Así
//     buscar y cambiar de clase NO cuesta ni una petición: se filtra en memoria y se pinta
//     en el mismo frame. La ficha, que sí es cara, se pide al abrirla.
//  2. **Las clases son un carril fijo, no un desplegable.** Son 28 y son las mismas todos
//     los años (dicho por David), así que caben a la vista: dos toques menos que un select
//     y se ve de un golpe dónde estás. Va **a lo ancho y arriba**, no en la columna de la
//     lista: en la columna ocupaba diez filas y dejaba la lista por debajo del pliegue.
//     Sin clase elegida se ve el centro entero, para que la pantalla nunca esté muerta.
//  3. **Las fichas ya abiertas se quedan en una caché** del cliente. Ir y venir entre dos
//     hermanos, o volver a un alumno que acabas de mirar, es instantáneo.
//
// El alumno abierto vive en la URL (`?alumno=<id>`), así que la pantalla se puede recargar,
// compartir o volver atrás con el botón del navegador y sigue donde estaba. Para moverlo se
// usa `window.history.replaceState`, **no** `router.replace`: esta página es
// `force-dynamic` y lee `searchParams`, así que un `router.replace` re-renderizaba la página
// ENTERA en el servidor a cada clic —el listado de 639 y la ficha, otra vez— y volvía a
// mandar ~90 KB por la red. Era la causa gorda de que «fuera lentillo». Next integra el
// history nativo con `useSearchParams` justo para esto (guía «Shallow routing on the
// client» en `node_modules/next/dist/docs/01-app/02-guides/single-page-applications.md`).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  BookMarked,
  Camera,
  CameraOff,
  FileText,
  HeartHandshake,
  History,
  Library,
  List,
  Palette,
  Search,
  ShoppingBag,
  Users,
  Tablet,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { FichaAlumnoPanel, useEscape } from '@/components/alumnado/ficha-alumno';
import { HistorialCambios } from '@/components/alumnado/historial-cambios';
import { Informes } from '@/components/alumnado/informes';
import { TablaMateriales } from '@/components/alumnado/tabla-materiales';
import { TablaParticipacion } from '@/components/alumnado/tabla-participacion';
import { TablaProteccion } from '@/components/alumnado/tabla-proteccion';
import { TablaServicios } from '@/components/alumnado/tabla-servicios';
import { casaBusqueda, colorAvatar, iniciales, type EstadoMaterial, type Servicio } from '@/lib/alumnado';
import type { ClaveColumna } from '@/lib/alumnado-informe';
import type { AlumnoLista, ClaseListado, FichaAlumno, MaterialLista, ProteccionLista } from '@/lib/alumnado-server';
import { haptic } from '@/lib/haptics';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Rotulo } from '@/components/ui/rotulo';
import { Segmentado } from '@/components/ui/segmentado';
import { Vacio } from '@/components/ui/vacio';
import { ETAPA_LABEL as ETAPA_LABEL_ETAPAS, ETAPAS, type Etapa } from '@/lib/cursos';
import { plural } from '@/lib/texto';

const ETAPA_ORDEN = ETAPAS;
const ETAPA_LABEL: Record<string, string> = { ...ETAPA_LABEL_ETAPAS, otras: 'Otras' };

const claveClase = (c: { curso: string; letra: string | null }) => `${c.curso}|${c.letra ?? ''}`;

type Vista = 'fichas' | 'proteccion' | 'banco' | 'ampa' | 'servicios' | 'materiales' | 'informes' | 'historial';

export function AlumnadoPanel({
  alumnos,
  clases,
  etapas,
  propias,
  fichaInicial,
  puedeEditarProteccion,
  puedeParticipacion,
  puedeServicios,
  materiales: materialesIniciales,
  puedeGestionarMateriales,
  veBecas,
  puedeHistorial = false,
}: {
  alumnos: AlumnoLista[];
  clases: ClaseListado[];
  /** Etapas que alcanza quien mira. Vacío = todo el centro. */
  etapas: readonly Etapa[];
  /** Sus tutorías: se entra directamente en la primera. */
  propias: readonly { curso: string; letra: string | null }[];
  /** La ficha de `?alumno=…`, ya resuelta en el servidor. Ver el comentario de arriba. */
  fichaInicial: FichaAlumno | null;
  /** ¿Puede cambiar la protección de datos? (secretaría, jefatura, dirección, TIC.) */
  puedeEditarProteccion: boolean;
  /** ¿Puede marcar banco de libros y AMPA? (dirección/TIC con el módulo del banco.) */
  puedeParticipacion: boolean;
  /** ¿Puede marcar comedor y complementarias? (secretaría, dirección, TIC.) */
  puedeServicios: boolean;
  /** Los materiales a la venta este curso que van a alguna de sus clases. */
  materiales: MaterialLista[];
  /** ¿Puede crear materiales y marcar pagos? (secretaría, dirección, TIC.) */
  puedeGestionarMateriales: boolean;
  /** ¿Ve «becado»? Si no, el servidor ya se lo manda como «pagado». */
  veBecas: boolean;
  /** ¿Ve el libro de cambios y puede restaurar? (secretaría, dirección, TIC.) */
  puedeHistorial?: boolean;
}) {
  const params = useSearchParams();
  const abiertoId = params.get('alumno');

  // Se entra **en la tutoría propia**, que es lo que un tutor quiere el 90% de las veces;
  // el resto de su etapa está a un toque. Quien no tutoriza nada (o ve el centro entero)
  // entra en la lista completa, que es útil y no una pantalla en blanco.
  const [clase, setClase] = useState<string | null>(() => {
    const suya = propias.find((p) => clases.some((c) => claveClase(c) === claveClase(p)));
    if (suya) return claveClase(suya);
    return clases.length === 1 ? claveClase(clases[0]) : null;
  });
  const [termino, setTermino] = useState('');
  // Dos vistas sobre la misma lista: las fichas (lo de siempre) y la tabla de protección de
  // datos de la clase entera, que es la que hace posible llenarla sin morir en el intento.
  // Desde el 23-sep-2026 también banco de libros, AMPA, venta de materiales e informes: cada
  // una es la clase entera en tabla, con el mismo carril de clases arriba.
  const [vista, setVista] = useState<Vista>('fichas');
  const [materiales, setMateriales] = useState<MaterialLista[]>(materialesIniciales);
  // Lo que trae el botón «Informe» de cada tabla. `n` fuerza a montar de nuevo el formulario
  // con esas columnas aunque ya estuviera abierto.
  const [preset, setPreset] = useState<{ columnas: ClaveColumna[]; filtro?: string; n: number }>({ columnas: [], n: 0 });
  // La caché arranca con la ficha que ya trae el servidor, si se ha entrado por enlace.
  const [fichas, setFichas] = useState<Record<string, FichaAlumno>>(() =>
    fichaInicial ? { [fichaInicial.id]: fichaInicial } : {},
  );
  const [fallidas, setFallidas] = useState<Record<string, true>>({});
  // Lo que se cambia desde la ficha (protección de datos, banco, AMPA) no vuelve a pedir el
  // listado entero: el listado viaja en el HTML y recargarlo por un interruptor costaría los
  // ~90 KB de los 639. Se guarda aquí la corrección y la lista la aplica al pintar.
  const [retoques, setRetoques] = useState<Record<string, Partial<AlumnoLista>>>({});
  // Ids ya pedidos (o en vuelo), para no pedir dos veces lo mismo. Solo se toca dentro de
  // manejadores y efectos, nunca durante el render.
  const pedidas = useRef<Set<string>>(new Set(fichaInicial ? [fichaInicial.id] : []));
  const buscador = useRef<HTMLInputElement>(null);

  const porEtapa = useMemo(() => {
    const mapa = new Map<string, ClaseListado[]>();
    for (const c of clases) {
      const k = c.etapa ?? 'otras';
      mapa.set(k, [...(mapa.get(k) ?? []), c]);
    }
    return mapa;
  }, [clases]);

  // Buscar manda sobre la clase elegida: si escribes «roldan», quieres encontrarlo esté
  // donde esté, no que te digan que en 2ºA no hay ningún Roldán.
  const buscando = termino.trim().length >= 2;
  const visibles = useMemo(() => {
    const base = buscando
      ? alumnos.filter((a) => casaBusqueda(a.busca, termino)).slice(0, 60)
      : clase
        ? alumnos.filter((a) => claveClase(a) === clase)
        : alumnos;
    return base.map((a) => (retoques[a.id] ? { ...a, ...retoques[a.id] } : a));
  }, [alumnos, buscando, termino, clase, retoques]);

  /** Trae la ficha y la guarda en la caché. Idempotente: un id solo se pide una vez. */
  const cargarFicha = useCallback(async (id: string) => {
    if (pedidas.current.has(id)) return;
    pedidas.current.add(id);
    try {
      const res = await fetch(`/api/alumnado/${id}`);
      const datos = await res.json();
      if (!res.ok) throw new Error(datos.error ?? 'No se pudo abrir la ficha');
      setFichas((f) => ({ ...f, [id]: datos.ficha as FichaAlumno }));
    } catch (error) {
      // Sin esto, un id que falla deja el panel girando para siempre. Y se saca de
      // `pedidas` para que reintentarlo (volver a tocar el alumno) vuelva a probar.
      pedidas.current.delete(id);
      setFallidas((f) => ({ ...f, [id]: true }));
      haptic.warning();
      toast.error(error instanceof Error ? error.message : 'No se pudo abrir la ficha');
    }
  }, []);

  /** Lo que cambia la ficha vuelve a la caché y, si se ve en la fila, también a la lista. */
  const actualizar = useCallback((id: string, cambio: Partial<FichaAlumno>) => {
    setFichas((f) => (f[id] ? { ...f, [id]: { ...f[id], ...cambio } } : f));
    const enLaFila: Partial<AlumnoLista> = {};
    if (cambio.bancoLibros !== undefined) enLaFila.bancoLibros = cambio.bancoLibros;
    if (cambio.ampa !== undefined) enLaFila.ampa = cambio.ampa;
    if (cambio.comedor !== undefined) enLaFila.comedor = cambio.comedor;
    if (cambio.complementarias !== undefined) enLaFila.complementarias = cambio.complementarias;
    if (cambio.proteccion) {
      const { imagen, redes, ampa, ong, desestimaCorreo } = cambio.proteccion;
      enLaFila.proteccion = { imagen, redes, ampa, ong, desestimaCorreo };
    }
    if (Object.keys(enLaFila).length > 0) {
      setRetoques((r) => ({ ...r, [id]: { ...r[id], ...enLaFila } }));
    }
  }, []);

  /** Lo que devuelve la tabla (una fila o una clase entera) se aplica a la lista y a la caché. */
  const actualizarProteccion = useCallback((filas: (ProteccionLista & { id: string })[]) => {
    setRetoques((r) => {
      const siguiente = { ...r };
      for (const { id, ...proteccion } of filas) siguiente[id] = { ...siguiente[id], proteccion };
      return siguiente;
    });
    setFichas((f) => {
      let cambiado = false;
      const siguiente = { ...f };
      for (const { id, ...proteccion } of filas) {
        const ficha = siguiente[id];
        if (!ficha?.proteccion) continue;
        siguiente[id] = { ...ficha, proteccion: { ...ficha.proteccion, ...proteccion } };
        cambiado = true;
      }
      return cambiado ? siguiente : f;
    });
  }, []);

  /** Banco de libros / AMPA desde su tabla: a la lista y, si estaban abiertas, a las fichas. */
  const actualizarParticipacion = useCallback(
    (ids: string[], cambio: Partial<Pick<AlumnoLista, 'bancoLibros' | 'ampa' | Servicio>>) => {
      setRetoques((r) => {
        const siguiente = { ...r };
        for (const id of ids) siguiente[id] = { ...siguiente[id], ...cambio };
        return siguiente;
      });
      setFichas((f) => {
        let cambiado = false;
        const siguiente = { ...f };
        for (const id of ids) {
          if (!siguiente[id]) continue;
          siguiente[id] = { ...siguiente[id], ...cambio };
          cambiado = true;
        }
        return cambiado ? siguiente : f;
      });
    },
    [],
  );

  const porId = useMemo(() => new Map(alumnos.map((a) => [a.id, a])), [alumnos]);

  /** Un pago marcado: se mezcla con lo que ya tuviera ese alumno de otros materiales. */
  const actualizarMaterial = useCallback(
    (materialId: string, ids: string[], estado: EstadoMaterial | null) => {
      setRetoques((r) => {
        const siguiente = { ...r };
        for (const id of ids) {
          const antes = siguiente[id]?.materiales ?? porId.get(id)?.materiales ?? {};
          const materiales = { ...antes };
          if (estado) materiales[materialId] = estado;
          else delete materiales[materialId];
          siguiente[id] = { ...siguiente[id], materiales };
        }
        return siguiente;
      });
    },
    [porId],
  );

  const pedirInforme = useCallback((columnas: ClaveColumna[], filtro?: string) => {
    haptic.tap();
    setPreset((p) => ({ columnas, filtro, n: p.n + 1 }));
    setVista('informes');
  }, []);

  const abrir = useCallback(
    (id: string) => {
      haptic.tap();
      const url = new URL(window.location.href);
      url.searchParams.set('alumno', id);
      // `pushState`, no `replaceState`: así el botón «atrás» del navegador (y el gesto de
      // deslizar en el iPad) vuelve al alumno anterior, que es lo que uno espera.
      window.history.pushState(null, '', `${url.pathname}${url.search}`);
      void cargarFicha(id);
    },
    [cargarFicha],
  );

  const cerrar = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('alumno');
    window.history.pushState(null, '', `${url.pathname}${url.search}`);
  }, []);

  // La ficha de la primera carga viene del servidor, así que aquí NO se busca nada al
  // montar. Lo único que hay que atender es el botón «atrás»/«adelante» del navegador:
  // cambia la URL sin pasar por `abrir`, y la ficha de destino puede no estar en caché.
  useEffect(() => {
    const alVolver = () => {
      const id = new URLSearchParams(window.location.search).get('alumno');
      if (id) void cargarFicha(id);
    };
    window.addEventListener('popstate', alVolver);
    return () => window.removeEventListener('popstate', alVolver);
  }, [cargarFicha]);

  useEscape(Boolean(abiertoId), cerrar);

  // `/` enfoca el buscador, como en todas partes. No se roba la tecla si ya se está
  // escribiendo en un campo.
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      const destino = e.target as HTMLElement | null;
      if (destino && /^(INPUT|TEXTAREA|SELECT)$/.test(destino.tagName)) return;
      if (e.key === '/') {
        e.preventDefault();
        buscador.current?.focus();
      }
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, []);

  const ficha = abiertoId ? (fichas[abiertoId] ?? null) : null;
  // Derivado, no estado: está cargando si hay alguien abierto, no tenemos su ficha y no ha
  // fallado. Una verdad menos que mantener sincronizada a mano.
  const cargando = Boolean(abiertoId) && !ficha && !(abiertoId && fallidas[abiertoId]);
  const claseActual = clases.find((c) => claveClase(c) === clase);
  // La pestaña de protección de datos solo aparece si hay algo que enseñar en ella: a un
  // tutor de otra etapa no se le pinta una pestaña que va a estar siempre vacía.
  const hayProteccion = useMemo(() => alumnos.some((a) => a.proteccion), [alumnos]);
  const ambito = buscando ? plural(visibles.length, 'resultado', 'resultados') : (claseActual?.clase ?? 'Todo el centro');
  // Con varias clases a la vez (buscando, o sin clase elegida), cada fila dice la suya.
  const conClase = buscando || !clase;

  return (
    <div className="space-y-3">
      {/* ── Carril de clases, a lo ancho: se ve el centro entero de un golpe ── */}
      {clases.length > 1 && (
        <div className="flex flex-wrap items-start gap-x-5 gap-y-2 rounded-2xl bg-white px-3.5 py-3 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
          {[...ETAPA_ORDEN, 'otras'].map((etapa) => {
            const deLaEtapa = porEtapa.get(etapa);
            if (!deLaEtapa || deLaEtapa.length === 0) return null;
            return (
              <div key={etapa} className="min-w-0">
                <Rotulo as="p" className="mb-1">
                  {ETAPA_LABEL[etapa]}
                </Rotulo>
                <div className="flex flex-wrap gap-1">
                  {deLaEtapa.map((c) => {
                    const k = claveClase(c);
                    const puesta = clase === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          haptic.tap();
                          setClase(puesta ? null : k);
                        }}
                        aria-pressed={puesta}
                        title={c.tutores.length > 0 ? c.tutores.join(' + ') : 'Sin tutor asignado'}
                        className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
                          puesta
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {c.clase}
                        <span className={`text-xs tabular-nums ${puesta ? 'opacity-70' : 'text-zinc-500 dark:text-zinc-400'}`}>
                          {c.alumnos}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {clase && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                haptic.tap();
                setClase(null);
              }}
              className="mt-4 self-end text-blue-700 dark:text-blue-400"
            >
              Ver todas
            </Button>
          )}
        </div>
      )}

      {/* ── Las vistas ───────────────────────────────────────────────── */}
      <Segmentado<Vista>
        etiqueta="Ver"
        valor={vista}
        onChange={setVista}
        opciones={[
          { valor: 'fichas', etiqueta: 'Fichas', icono: <List aria-hidden /> },
          ...(hayProteccion
            ? [{ valor: 'proteccion' as const, etiqueta: 'Protección de datos', icono: <Camera aria-hidden /> }]
            : []),
          { valor: 'banco', etiqueta: 'Banco de libros', icono: <Library aria-hidden /> },
          { valor: 'ampa', etiqueta: 'AMPA', icono: <HeartHandshake aria-hidden /> },
          { valor: 'servicios', etiqueta: 'Comedor y complementarias', icono: <UtensilsCrossed aria-hidden /> },
          { valor: 'materiales', etiqueta: 'Venta de materiales', icono: <ShoppingBag aria-hidden /> },
          { valor: 'informes', etiqueta: 'Listas e informes', icono: <FileText aria-hidden /> },
          ...(puedeHistorial
            ? [{ valor: 'historial' as const, etiqueta: 'Historial de cambios', icono: <History aria-hidden /> }]
            : []),
        ]}
      />

      {vista === 'proteccion' ? (
        <TablaProteccion
          alumnos={visibles}
          ambito={ambito}
          conClase={conClase}
          puedeEditar={puedeEditarProteccion}
          onCambio={actualizarProteccion}
          onInforme={pedirInforme}
        />
      ) : vista === 'banco' || vista === 'ampa' ? (
        <TablaParticipacion
          key={vista}
          campo={vista === 'banco' ? 'bancoLibros' : 'ampa'}
          alumnos={visibles}
          ambito={ambito}
          conClase={conClase}
          puedeEditar={puedeParticipacion}
          onCambio={actualizarParticipacion}
          onInforme={pedirInforme}
        />
      ) : vista === 'servicios' ? (
        <TablaServicios
          alumnos={visibles}
          ambito={ambito}
          conClase={conClase}
          puedeEditar={puedeServicios}
          onCambio={actualizarParticipacion}
          onInforme={pedirInforme}
        />
      ) : vista === 'materiales' ? (
        <TablaMateriales
          alumnos={visibles}
          clases={clases}
          materiales={materiales}
          ambito={ambito}
          conClase={conClase}
          puedeGestionar={puedeGestionarMateriales}
          veBecas={veBecas}
          onEstados={actualizarMaterial}
          onMateriales={setMateriales}
          onInforme={pedirInforme}
        />
      ) : vista === 'informes' ? (
        <Informes
          key={preset.n}
          clases={clases}
          claseActual={claseActual ?? null}
          materiales={materiales}
          veProteccion={hayProteccion}
          preset={preset.columnas}
          presetFiltro={preset.filtro}
        />
      ) : vista === 'historial' && puedeHistorial ? (
        <HistorialCambios />
      ) : (
      <div className="lg:grid lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] lg:gap-5">
      {/* ── Columna izquierda: buscador + lista ─────────────────────── */}
      <div className={`space-y-3 ${abiertoId ? 'hidden lg:block' : ''}`}>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <Input
            ref={buscador}
            type="search"
            buscar
            value={termino}
            onChange={(e) => setTermino(e.target.value)}
            placeholder="Buscar por nombre, NIA o DNI…"
            aria-label="Buscar alumnado"
            className="pr-12 pl-9"
          />
          {termino && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setTermino('')}
              className="absolute top-1/2 right-0.5 -translate-y-1/2"
              aria-label="Limpiar la búsqueda"
            >
              <X aria-hidden />
            </Button>
          )}
        </div>

        <div className="rounded-2xl bg-white ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-3 py-2 dark:border-zinc-800">
            <p className="text-xs font-medium text-zinc-500">
              {buscando
                ? plural(visibles.length, 'resultado', 'resultados')
                : claseActual
                  ? `${claseActual.clase} · ${plural(visibles.length, 'alumno', 'alumnos')}`
                  : `Todo el centro · ${plural(visibles.length, 'alumno', 'alumnos')}`}
            </p>
            {claseActual && claseActual.tutores.length > 0 && !buscando && (
              <p className="min-w-0 text-right text-xs break-words text-zinc-500">{claseActual.tutores.join(' + ')}</p>
            )}
          </div>

          {visibles.length === 0 ? (
            <Vacio
              icono={buscando ? <Search /> : <Users />}
              titulo={buscando ? 'Nadie con ese nombre, NIA ni DNI' : 'No hay alumnado activo aquí'}
              className="rounded-none border-0 px-3 py-8"
            />
          ) : (
            <ul className="max-h-[calc(100dvh-16rem)] divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800">
              {visibles.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => abrir(a.id)}
                    className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors ${
                      abiertoId === a.id
                        ? 'bg-blue-50 dark:bg-blue-950/30'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-semibold ${colorAvatar(a.id)}`}
                    >
                      {iniciales(a.nombre, a.apellidos)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium break-words text-zinc-900 dark:text-zinc-100">
                        {a.numero !== null && <span className="mr-1.5 text-xs text-zinc-500 dark:text-zinc-400">{a.numero}</span>}
                        {a.completo}
                      </span>
                      {(buscando || !clase) && (
                        <span className="block text-xs text-zinc-500">{a.clase}</span>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      {a.bancoLibros && (
                        <span title="Banco de libros" aria-label="Banco de libros">
                          <Library className="h-3.5 w-3.5 text-emerald-500" />
                        </span>
                      )}
                      {a.ipadEnCole && (
                        <span title="No se lleva el iPad a casa" aria-label="No se lleva el iPad a casa">
                          <Tablet className="h-3.5 w-3.5 text-orange-600" />
                        </span>
                      )}
                      {a.comedor && (
                        <span title="Se queda a comer" aria-label="Comedor">
                          <UtensilsCrossed className="h-3.5 w-3.5 text-orange-500" />
                        </span>
                      )}
                      {a.complementarias && (
                        <span title="Va a complementarias" aria-label="Complementarias">
                          <Palette className="h-3.5 w-3.5 text-sky-500" />
                        </span>
                      )}
                      {a.proteccion?.imagen === false && (
                        <span title="NO puede salir en fotos" aria-label="No puede salir en fotos">
                          <CameraOff className="h-3.5 w-3.5 text-red-500" />
                        </span>
                      )}
                      {a.pedidoHecho === false && (
                        <span title="Licencias pendientes" aria-label="Licencias pendientes">
                          <BookMarked className="h-3.5 w-3.5 text-amber-500" />
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {etapas.length > 0 && clases.length === 0 && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
            No tienes ninguna etapa asignada en tu ficha de profesorado, así que no se puede saber qué alumnado te
            toca. Pídeselo al equipo TIC.
          </p>
        )}
      </div>

      {/* ── Columna derecha: la ficha ────────────────────────────────── */}
      <div className={abiertoId ? 'block' : 'hidden lg:block'}>
        <div className="lg:sticky lg:top-20">
          <FichaAlumnoPanel
            ficha={ficha}
            cargando={cargando}
            onCerrar={cerrar}
            onIrA={abrir}
            onActualizar={actualizar}
          />
        </div>
      </div>
      </div>
      )}
    </div>
  );
}

/** «Secundaria», «Infantil y Primaria»… tal y como se dice en voz alta. */
export function listaEtapas(etapas: readonly Etapa[]): string {
  const nombres = ETAPA_ORDEN.filter((e) => etapas.includes(e)).map((e) => ETAPA_LABEL[e]);
  if (nombres.length <= 1) return nombres[0] ?? 'tu etapa';
  return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
}

/**
 * Cabecera con el recuento. Lleva la etapa dentro («…en 10 clases de Secundaria») porque es
 * la respuesta a «¿por qué no me sale tal alumno?» y tiene que estar siempre a la vista, no
 * en una nota al pie de una lista de 200 filas.
 */
export function ResumenAlumnado({
  total,
  clases,
  etapas,
}: {
  total: number;
  clases: number;
  etapas: readonly Etapa[];
}) {
  return (
    <p className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
      <Users className="h-3.5 w-3.5" /> {total} {total === 1 ? 'alumno' : 'alumnos'} activos en {clases}{' '}
      {clases === 1 ? 'clase' : 'clases'}
      {etapas.length > 0 && <span className="text-zinc-500 dark:text-zinc-400">de {listaEtapas(etapas)}</span>}
    </p>
  );
}

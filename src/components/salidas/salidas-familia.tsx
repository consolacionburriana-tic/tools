'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Bus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleSlash,
  Clock,
  Eye,
  FileUp,
  Link2,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { Aviso } from '@/components/ui/aviso';
import { Button } from '@/components/ui/button';
import { Campo } from '@/components/ui/campo';
import { Estado } from '@/components/ui/estado';
import { Filtro, Filtros } from '@/components/ui/filtro';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { claseTarjeta } from '@/components/ui/tarjeta';
import { stepAnim } from '@/lib/motion';
import { COLEGIO } from '@/lib/colegio';
import { importeEuros } from '@/lib/salidas';
import { CONFIGURACION } from '@/lib/configuracion';

interface Hijo {
  eduStudentId: string;
  maskedName: string;
  curso: string | null;
  letra: string | null;
  /** Entrada manual: la familia no se encontró y tecleó clase + nombre */
  manual?: boolean;
}
interface ClaseOpt {
  curso: string;
  letra: string | null;
  label: string;
}
interface Trip {
  tripId: string;
  nombre: string;
  descripcion: string | null;
  fecha: string | null;
  importe: string | null;
  estado: 'pendiente' | 'no_va' | 'subido';
  justificanteSubidoAt: string | null;
}

function claseDe(h: Hijo): string {
  if (!h.curso) return '';
  return h.letra && h.letra !== 'PDC' ? `${h.curso} ${h.letra}` : h.curso;
}

function fechaBonita(fecha: string | null): string | null {
  if (!fecha) return null;
  return new Date(fecha + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
}

function fechaEnvioBonita(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

function EstadoChip({ estado }: { estado: Trip['estado'] }) {
  if (estado === 'subido')
    return (
      <Estado tono="ok" icono={<CheckCircle2 aria-hidden />}>
        Justificante enviado
      </Estado>
    );
  if (estado === 'no_va')
    return (
      <Estado tono="neutro" icono={<CircleSlash aria-hidden />}>
        No irá
      </Estado>
    );
  return (
    <Estado tono="aviso" icono={<Clock aria-hidden />}>
      Justificante pendiente
    </Estado>
  );
}

/** Fila que se toca para elegir (un hijo, una salida). */
const claseOpcion =
  'flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-left outline-none transition-colors hover:bg-zinc-50 focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800';

export function SalidasFamilia({ tokenAcceso = null }: { tokenAcceso?: string | null }) {
  const quieto = useReducedMotion();
  const [identificador, setIdentificador] = useState('');
  // Acceso por enlace: el token hace de identificador en todas las llamadas. Si el enlace ya
  // no identifica a nadie (revocado/caducado), lo soltamos y caemos al DNI/NIA de siempre.
  const [token, setToken] = useState<string | null>(tokenAcceso);
  const [tokenInvalido, setTokenInvalido] = useState(false);
  const autoElegido = useRef(false);
  const [hijosRecibidos, setHijos] = useState<Hijo[] | null>(null);
  // Identificador cuyo resultado ya tenemos (ver licencias-form: estado derivado).
  const [buscadoPara, setBuscadoPara] = useState('');
  const [hijo, setHijo] = useState<Hijo | null>(null);
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [email, setEmail] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [hecho, setHecho] = useState<'subido' | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  // Camino manual ("no me encuentra")
  const [modoManual, setModoManual] = useState(false);
  const [clases, setClases] = useState<ClaseOpt[] | null>(null);
  const [claseManual, setClaseManual] = useState<ClaseOpt | null>(null);
  const [nombreManual, setNombreManual] = useState('');

  async function abrirManual() {
    setModoManual(true);
    if (clases === null) {
      try {
        const res = await fetch('/api/salidas/clases');
        const data = await res.json();
        setClases(data.clases ?? []);
      } catch {
        setClases([]);
      }
    }
  }

  async function continuarManual() {
    if (!claseManual || nombreManual.trim().length < 5) {
      toast.error('Elige la clase y escribe el nombre completo del alumno/a');
      return;
    }
    const h: Hijo = {
      eduStudentId: '',
      maskedName: nombreManual.trim(),
      curso: claseManual.curso,
      letra: claseManual.letra,
      manual: true,
    };
    setHijo(h);
    setTrips(null);
    setHecho(null);
    try {
      const res = await fetch('/api/salidas/estado-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ curso: claseManual.curso, letra: claseManual.letra }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const lista: Trip[] = data.trips ?? [];
      setTrips(lista);
      if (lista.length === 1) setTrip(lista[0]);
      haptic.tap();
    } catch {
      toast.error('No se pudieron cargar las salidas. Inténtalo de nuevo.');
      setHijo(null);
    }
  }

  const identificadorActivo = (token ?? identificador).trim();

  // Estado derivado (ver licencias-form): la ruedecita aparece en el mismo golpe de
  // tecla, sin esperar al debounce, y `hijos` sigue siendo null mientras no tengamos
  // el resultado de lo que hay escrito ahora (así no se enseña "no encontrado" viejo).
  const buscando = identificadorActivo.length >= 5 && buscadoPara !== identificadorActivo;
  const hijos = buscadoPara === identificadorActivo ? hijosRecibidos : null;

  // Buscar hijos con debounce (inmediato si viene de un enlace, sin esperar a que "deje de teclear")
  useEffect(() => {
    const q = identificadorActivo;
    if (q.length < 5) return;
    const handle = setTimeout(async () => {
      try {
        const res = await fetch('/api/salidas/identify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identificador: q }),
        });
        const data = await res.json();
        const encontrados: Hijo[] = res.ok ? (data.hijos ?? []) : [];
        setHijos(encontrados);
        if (token && encontrados.length === 0) {
          setTokenInvalido(true);
          setToken(null); // enlace caducado: volvemos al DNI/NIA de siempre
        }
      } catch {
        setHijos([]);
      } finally {
        setBuscadoPara(q); // ya hay resultado para `q`: se apaga el "Buscando…"
      }
    }, token ? 0 : 350);
    return () => clearTimeout(handle);
  }, [identificadorActivo, token]);

  // Enlace con un solo hijo: entramos directos a sus salidas (un clic menos).
  useEffect(() => {
    if (!token || autoElegido.current) return;
    if (hijo || hijos?.length !== 1) return;
    autoElegido.current = true;
    void elegirHijo(hijos[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, hijos, hijo]);

  function entrarConDocumento() {
    setToken(null);
    setTokenInvalido(false);
    setHijos(null);
    setIdentificador('');
  }

  async function elegirHijo(h: Hijo) {
    setHijo(h);
    setTrips(null);
    setTrip(null);
    setHecho(null);
    try {
      const res = await fetch('/api/salidas/estado', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identificador: identificadorActivo, eduStudentId: h.eduStudentId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const lista: Trip[] = data.trips ?? [];
      setTrips(lista);
      if (lista.length === 1) setTrip(lista[0]);
      haptic.tap();
    } catch {
      toast.error('No se pudieron cargar las salidas. Inténtalo de nuevo.');
      setHijo(null);
    }
  }

  async function subir() {
    if (!hijo || !trip || !file) return;
    setEnviando(true);
    try {
      const fd = new FormData();
      fd.append('identificador', identificadorActivo);
      if (hijo.manual) {
        fd.append('manualNombre', hijo.maskedName);
        fd.append('manualClase', `${hijo.curso ?? ''}${hijo.letra && hijo.letra !== 'PDC' ? ` ${hijo.letra}` : ''}`);
      } else {
        fd.append('eduStudentId', hijo.eduStudentId);
      }
      fd.append('tripId', trip.tripId);
      if (email.trim()) fd.append('email', email.trim());
      fd.append('file', file);
      const res = await fetch('/api/salidas/justificante', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'No se pudo enviar');
      setHecho('subido');
      haptic.success();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error inesperado');
      haptic.warning();
    } finally {
      setEnviando(false);
    }
  }

  /** Abre en una pestaña nueva el justificante que ya se envió, para verlo sin tener que
   *  volver a mandar uno a ciegas. Se abre la pestaña ANTES del fetch para que el navegador
   *  no la bloquee por no venir de un clic directo. */
  async function verJustificante(h: Hijo, t: Trip) {
    const ventana = window.open('', '_blank');
    try {
      const body: Record<string, string> = { tripId: t.tripId };
      if (h.manual) {
        body.manualNombre = h.maskedName;
        body.manualClase = `${h.curso ?? ''}${h.letra && h.letra !== 'PDC' ? ` ${h.letra}` : ''}`;
      } else {
        body.identificador = identificadorActivo;
        body.eduStudentId = h.eduStudentId;
      }
      const res = await fetch('/api/salidas/justificante/ver', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'No se pudo abrir el archivo');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (ventana) ventana.location.href = url;
      else window.open(url, '_blank');
    } catch (e) {
      ventana?.close();
      toast.error(e instanceof Error ? e.message : 'No se pudo abrir el archivo');
    }
  }

  const paso: 'identificar' | 'salidas' | 'subir' | 'hecho' = hecho
    ? 'hecho'
    : trip
      ? 'subir'
      : hijo
        ? 'salidas'
        : 'identificar';

  return (
    <div className="space-y-4">
      <AnimatePresence mode="wait">
        {paso === 'identificar' && (
          <motion.div key="id" {...stepAnim}>
            <div className={cn(claseTarjeta, 'p-5 sm:p-6')}>
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">Justificante de pago de salidas</h2>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                Identifícate para ver las salidas activas de tu hijo/a y enviar el justificante de pago.
              </p>

              {tokenInvalido && (
                <Aviso tono="aviso" className="mt-4">
                  Tu enlace no ha podido identificar a ningún alumno (puede haber caducado). No pasa nada: entra
                  con el DNI/NIE del tutor o el NIA del alumno/a.
                </Aviso>
              )}

              {token ? (
                <Aviso tono="info" icono={<Link2 />} className="mt-5">
                  Has entrado con <strong>tu enlace personal</strong>, no hace falta teclear ningún dato.
                  {hijos && hijos.length > 1 && ' Abajo tienes a tus hijos/as: elige por quién empiezas.'}
                </Aviso>
              ) : (
                <Campo
                  className="mt-5"
                  id="salidas-identificador"
                  etiqueta="DNI/NIE de la madre, padre o tutor legal, o NIA del alumno/a"
                >
                  <Input
                    id="salidas-identificador"
                    value={identificador}
                    onChange={(e) => setIdentificador(e.target.value)}
                    placeholder="12345678A"
                    autoComplete="off"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="done"
                    className="h-12 tracking-wide"
                  />
                </Campo>
              )}
              <div className="mt-3 min-h-[1.25rem]">
                {buscando && (
                  <p role="status" className="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
                    <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> {token ? 'Entrando…' : 'Buscando…'}
                  </p>
                )}
                {!buscando && !token && hijos !== null && hijos.length === 0 && identificador.trim().length >= 5 && (
                  <Aviso tono="aviso">No encontramos ningún alumno con ese dato. Revisa el DNI o el NIA.</Aviso>
                )}
              </div>
              {token && (
                <Button type="button" variant="ghost" size="sm" className="-ml-3 h-auto min-h-10 py-2 text-left whitespace-normal" onClick={entrarConDocumento}>
                  ¿Falta algún hijo/a? Entrar con DNI/NIE o NIA
                </Button>
              )}
              {!modoManual && !token && (
                <Button type="button" variant="ghost" size="sm" className="-ml-3 h-auto min-h-10 py-2 text-left whitespace-normal" onClick={() => void abrirManual()}>
                  ¿No te encuentra? Introduce los datos a mano
                </Button>
              )}

              {modoManual && (
                <motion.div
                  initial={quieto ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
                  className="overflow-hidden"
                >
                  <div className="mt-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-800/50">
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      Sin problema: dinos la clase y el nombre y lo revisamos nosotros.
                    </p>
                    <p className="mt-1 mb-3 text-sm text-zinc-500 dark:text-zinc-400">Solo salen las clases con salidas activas.</p>
                    {clases === null ? (
                      <p role="status" className="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
                        <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> Cargando clases…
                      </p>
                    ) : clases.length === 0 ? (
                      <p className="text-sm text-zinc-500 dark:text-zinc-400">Ahora mismo no hay ninguna salida activa.</p>
                    ) : (
                      <>
                        <Filtros etiqueta="Clase del alumno/a">
                          {clases.map((c) => (
                            <Filtro key={c.label} activo={claseManual?.label === c.label} onClick={() => setClaseManual(c)}>
                              {c.label}
                            </Filtro>
                          ))}
                        </Filtros>
                        <Input
                          aria-label="Nombre y apellidos del alumno/a"
                          value={nombreManual}
                          onChange={(e) => setNombreManual(e.target.value)}
                          placeholder="Nombre y apellidos del alumno/a"
                          autoComplete="off"
                          autoCapitalize="words"
                          enterKeyHint="done"
                          className="mt-3"
                        />
                        <Button type="button" className="mt-3 w-full" onClick={() => void continuarManual()}>
                          Continuar
                        </Button>
                      </>
                    )}
                  </div>
                </motion.div>
              )}

              {hijos !== null && hijos.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    {hijos.length > 1 ? 'Selecciona a tu hijo/a' : 'Confirma al alumno/a'} (nombre abreviado por privacidad):
                  </p>
                  {hijos.map((h) => (
                    <button
                      key={h.eduStudentId}
                      type="button"
                      onClick={() => void elegirHijo(h)}
                      className={claseOpcion}
                    >
                      <span className="min-w-0 font-semibold break-words text-zinc-900 dark:text-zinc-100">
                        {h.maskedName}
                        <span className="ml-2 text-sm font-normal text-zinc-500 dark:text-zinc-400">{claseDe(h)}</span>
                      </span>
                      <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-zinc-400" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}

        {paso === 'salidas' && hijo && (
          <motion.div key="salidas" {...stepAnim}>
            <div className={cn(claseTarjeta, 'p-5 sm:p-6')}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-ml-3 text-zinc-600 dark:text-zinc-400"
                onClick={() => {
                  setHijo(null);
                  setTrips(null);
                }}
              >
                <ChevronLeft aria-hidden /> Cambiar de alumno
              </Button>
              {hijo.manual && (
                <Aviso tono="info" className="mt-2">
                  Datos introducidos a mano: el equipo del cole los revisará al enlazar el justificante.
                </Aviso>
              )}
              <h2 className="mt-3 text-lg font-semibold break-words text-zinc-900 dark:text-zinc-100">
                Salidas de {hijo.maskedName}{' '}
                <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">{claseDe(hijo)}</span>
              </h2>
              {trips === null ? (
                // Mismo alto que una fila de salida: al llegar la lista no empuja nada.
                <div role="status" className="mt-4 space-y-2">
                  <span className="sr-only">Cargando las salidas…</span>
                  <Skeleton className="h-[4.5rem] w-full rounded-xl" />
                </div>
              ) : trips.length === 0 ? (
                <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">
                  Ahora mismo no hay ninguna salida activa para su clase. Si crees que debería haberla, contacta con el
                  tutor/a.
                </p>
              ) : (
                <div className="mt-4 space-y-2">
                  {trips.map((t) => (
                    <button
                      key={t.tripId}
                      type="button"
                      onClick={() => setTrip(t)}
                      className={cn(claseOpcion, 'flex-wrap')}
                    >
                      <span className="min-w-0">
                        <span className="block font-semibold break-words text-zinc-900 dark:text-zinc-100">{t.nombre}</span>
                        <span className="block text-sm text-zinc-500 dark:text-zinc-400">
                          {fechaBonita(t.fecha) ?? 'fecha por concretar'}
                          {t.importe ? ` · ${importeEuros(t.importe)}` : ''}
                        </span>
                      </span>
                      <EstadoChip estado={t.estado} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}

        {paso === 'subir' && hijo && trip && (
          <motion.div key="subir" {...stepAnim}>
            <div className={cn(claseTarjeta, 'p-5 sm:p-6')}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-ml-3 text-zinc-600 dark:text-zinc-400"
                onClick={() => {
                  setTrip(null);
                  setFile(null);
                }}
              >
                <ChevronLeft aria-hidden /> {trips && trips.length > 1 ? 'Otras salidas' : 'Atrás'}
              </Button>
              <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold break-words text-zinc-900 dark:text-zinc-100">{trip.nombre}</h2>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    {fechaBonita(trip.fecha) ?? 'fecha por concretar'}
                    {trip.importe ? ` · ${importeEuros(trip.importe)}` : ''} · {hijo.maskedName}
                  </p>
                </div>
                <EstadoChip estado={trip.estado} />
              </div>
              {trip.descripcion && <p className="mt-3 text-sm break-words whitespace-pre-line text-zinc-600 dark:text-zinc-300">{trip.descripcion}</p>}

              {trip.estado === 'no_va' ? (
                <Aviso tono="info" className="mt-5">
                  El profesorado ha anotado que no irá a esta salida. Si es un error, subid igualmente el justificante
                  o habladlo con el tutor/a.
                </Aviso>
              ) : trip.estado === 'subido' ? (
                <Aviso tono="ok" className="mt-5">
                  <p>
                    Ya enviaste el justificante{trip.justificanteSubidoAt ? ` el ${fechaEnvioBonita(trip.justificanteSubidoAt)}` : ''}.{' '}
                    Si quieres corregirlo, sube uno nuevo abajo y sustituirá al anterior.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() => void verJustificante(hijo, trip)}
                  >
                    <Eye aria-hidden /> Ver archivo enviado
                  </Button>
                </Aviso>
              ) : null}

              {/* El input va antes (y es `peer`) para que la caja enseñe el foco del teclado. */}
              <input
                ref={fileRef}
                id="justificante"
                type="file"
                accept="image/jpeg,image/png,image/heic,image/heif,application/pdf"
                className="peer sr-only"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <label
                htmlFor="justificante"
                className={cn(
                  'mt-5 flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 px-4 py-7 text-center transition-colors peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 hover:border-blue-400 hover:bg-blue-50/50 active:bg-blue-50 dark:hover:border-blue-500 dark:hover:bg-blue-500/5 dark:active:bg-blue-500/10',
                  file
                    ? 'border-solid border-emerald-300 bg-emerald-50/40 dark:border-emerald-500/40 dark:bg-emerald-500/5'
                    : 'border-dashed border-zinc-300 dark:border-zinc-700',
                )}
              >
                <FileUp aria-hidden className={cn('h-7 w-7', file ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400')} />
                <span className="max-w-full text-sm font-medium wrap-anywhere text-zinc-900 dark:text-zinc-100">
                  {file ? file.name : trip.estado === 'subido' ? 'Sustituir justificante' : 'Foto o PDF del justificante de pago'}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {file ? 'Toca para elegir otro' : `jpg, png, heic o pdf · máx. ${CONFIGURACION.archivos.maxMB} MB`}
                </span>
              </label>

              <Campo
                className="mt-4"
                id="salidas-email"
                etiqueta="Tu correo"
                opcional
                ayuda="Para mandarte la confirmación de la entrega."
              >
                <Input
                  id="salidas-email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="done"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tucorreo@ejemplo.com"
                />
              </Campo>

              <Button
                type="button"
                size="lg"
                className="mt-5 w-full"
                cargando={enviando}
                disabled={!file}
                onClick={() => void subir()}
              >
                <Check aria-hidden />
                Enviar justificante
              </Button>
            </div>
          </motion.div>
        )}

        {paso === 'hecho' && hijo && trip && (
          <motion.div key="hecho" {...stepAnim}>
            <div className={cn(claseTarjeta, 'flex flex-col items-center px-5 py-10 text-center sm:p-10')}>
              <motion.div initial={{ scale: 0.5, opacity: 0, rotate: -12 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
                <CheckCircle2 aria-hidden className="h-16 w-16 text-emerald-500" />
              </motion.div>
              <p className="mt-4 text-lg font-semibold text-zinc-900 dark:text-zinc-100">¡Justificante enviado!</p>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                El equipo responsable de «{trip.nombre}» lo revisará.{' '}
                {email.trim() ? 'Te hemos enviado una confirmación por email.' : ''}
              </p>
              {trips && trips.length > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-6"
                  onClick={() => {
                    setHecho(null);
                    setTrip(null);
                    setFile(null);
                    void elegirHijo(hijo);
                  }}
                >
                  <Bus aria-hidden /> Ver más salidas
                </Button>
              ) : (
                <Button type="button" variant="outline" className="mt-6" onClick={() => void verJustificante(hijo, trip)}>
                  <Eye aria-hidden /> Ver archivo enviado
                </Button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <p className="text-center text-sm wrap-anywhere text-zinc-500 dark:text-zinc-400">
        ¿Dudas? Escríbenos a{' '}
        <a href={`mailto:${COLEGIO.correoTic}`} className="underline underline-offset-2 hover:text-zinc-700 dark:hover:text-zinc-200">
          {COLEGIO.correoTic}
        </a>
      </p>
    </div>
  );
}

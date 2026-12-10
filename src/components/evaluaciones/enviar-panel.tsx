'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { BookmarkPlus, CalendarClock, CheckCircle2, ChevronRight, GraduationCap, Link2, Loader2, RotateCw, Send, Trash2, TriangleAlert, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { haptic } from '@/lib/haptics';
import { AUDIENCIAS, VARIABLES_CORREO, plural, type Audiencia } from '@/lib/evaluaciones';
import { PLANTILLAS_FABRICA } from '@/lib/evaluaciones-plantillas';
import { TEMA_CLASSROOM, TEXTO_CLASSROOM_POR_DEFECTO, type TipoPublicacion } from '@/lib/evaluaciones-classroom';
import { Segmentado } from '@/components/ui/segmentado';
import { useConfirmar } from '@/components/ui/confirmar';
import { COLEGIO } from '@/lib/colegio';
import { ETAPA_LABEL, ETAPAS_VISIBLES as ETAPAS_CENTRO } from '@/lib/cursos';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

interface Plantilla {
  id: string;
  nombre: string;
  audiencia: string;
  subject: string;
  body: string;
}

interface Props {
  formId: string;
  titulo: string;
  audiencia: Audiencia;
  estado: string;
  academicYear: string;
  enlace: string;
  personalizado: boolean;
  clasesElegidas: number;
}

interface Preview {
  total: number;
  sinCorreo: string[];
  yaRespondieron: number;
  personalizado: boolean;
  puedeProgramar?: boolean;
  ejemplo: Record<string, string>;
}

interface Envio {
  id: string;
  estado: 'programado' | 'enviando' | 'enviado' | 'cancelado';
  programadoPara: string | null;
  asunto: string;
  /** Correos ya salidos. */
  total: number;
  errores: number;
  /** Destinatarios del envío en segundo plano (0 en los envíos antiguos). */
  previstos: number;
  aviso: string | null;
  ultimaActividadAt: string | null;
  soloPendientes: boolean;
  createdByEmail: string | null;
  createdAt: string;
}

type Canal = 'correo' | 'classroom' | 'ambos';

interface EmparejamientoVista {
  etiqueta: string;
  curso: string;
  letra: string | null;
  destino: { id: string; nombre: string | null } | null;
  origen: 'manual' | 'auto' | null;
  motivo: 'sin-clase' | 'ambigua' | 'fijada-sin-acceso' | null;
  candidatas: string[];
  yaPublicada: boolean;
}

interface PostVista {
  id: string;
  etiqueta: string;
  tipo: 'tarea' | 'anuncio';
  enlace: string | null;
  programadoPara: string | null;
  createdAt: string;
  retiradoAt: string | null;
  retirable: boolean;
}

interface ResultadoClassroom {
  publicadas: number;
  resultados: { etiqueta: string; clase: string | null; ok: boolean; error: string | null; aviso: string | null; enlace: string | null }[];
  sinClase: { etiqueta: string; motivo: string | null }[];
  posts: PostVista[];
}

const fmtFecha = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Valor para <input type="datetime-local"> en hora local: "2026-09-25T08:30". */
function aLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Atajos de lo que se programa de verdad: primera hora de mañana o del lunes. */
function atajos(ahora: number): { label: string; fecha: Date }[] {
  const manana = new Date(ahora);
  manana.setDate(manana.getDate() + 1);
  manana.setHours(8, 30, 0, 0);
  const lunes = new Date(ahora);
  lunes.setDate(lunes.getDate() + (((8 - lunes.getDay()) % 7) || 7));
  lunes.setHours(8, 30, 0, 0);
  const out = [{ label: 'Mañana 8:30', fecha: manana }];
  if (lunes.getTime() !== manana.getTime()) out.push({ label: 'El lunes 8:30', fecha: lunes });
  return out;
}

const ESTADO_ENVIO: Record<Envio['estado'], string> = {
  programado: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  enviando: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  enviado: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  cancelado: 'bg-zinc-200 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300',
};

/** «230 de 250 correos · 20 con error». Los envíos antiguos no guardan `previstos` y `total` son los salidos. */
function resumenCorreos(e: Envio): string {
  const parcial = e.previstos > 0 && (e.estado === 'enviando' || e.estado === 'cancelado');
  const base = parcial ? `${e.total} de ${plural(e.previstos, 'correo', 'correos')}` : plural(e.total, 'correo', 'correos');
  return e.errores > 0 ? `${base} · ${e.errores} con error` : base;
}

function duracion(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000));
  return min < 2 ? 'menos de 2 min' : `unos ${min} min`;
}

/** El envío que está saliendo ahora mismo, con su barra en vivo. Se puede cerrar la ventana. */
function EnvioEnMarcha({
  envio,
  ahora,
  ocupado,
  onParar,
  onSeguir,
}: {
  envio: Envio;
  ahora: number;
  ocupado: boolean;
  onParar: () => void;
  onSeguir: () => void;
}) {
  const hechos = envio.total + envio.errores;
  const pct = envio.previstos > 0 ? Math.min(100, Math.round((hechos / envio.previstos) * 100)) : 0;
  const transcurrido = ahora - new Date(envio.createdAt).getTime();
  const quedan = envio.previstos - hechos;
  const restante = hechos >= 5 && transcurrido > 0 && quedan > 0 ? duracion((transcurrido / hechos) * quedan) : null;
  const sinSenales = !!envio.ultimaActividadAt && ahora - new Date(envio.ultimaActividadAt).getTime() > 100_000;
  return (
    <div role="status" aria-live="polite" className="rounded-2xl bg-blue-50 p-4 ring-1 ring-blue-200 dark:bg-blue-500/10 dark:ring-blue-500/30">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-300" />
        <p className="text-sm font-semibold text-blue-900 tabular-nums dark:text-blue-100">Enviando… {envio.total} de {envio.previstos}</p>
        <span className="text-xs text-blue-700/80 tabular-nums dark:text-blue-200/70">
          {pct}%{restante && ` · faltan ${restante}`}
          {envio.errores > 0 && ` · ${envio.errores} con error`}
        </span>
        <div className="ml-auto flex gap-1">
          {sinSenales && (
            <button type="button" disabled={ocupado} onClick={onSeguir} className="inline-flex min-h-10 items-center rounded-lg px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50 dark:text-blue-200 dark:hover:bg-blue-500/20">
              Seguir ahora
            </button>
          )}
          <button type="button" disabled={ocupado} onClick={onParar} className="inline-flex min-h-10 items-center rounded-lg px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-300 dark:hover:bg-rose-500/10">
            Parar
          </button>
        </div>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-blue-100 dark:bg-blue-500/20" aria-hidden>
        <div className="h-full rounded-full bg-blue-600 transition-[width] duration-500 ease-fuerte motion-reduce:transition-none dark:bg-blue-400" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-xs text-blue-800/80 dark:text-blue-200/70">
        Sigue en el servidor: puedes cerrar esta ventana y el envío no se para.
      </p>
      {envio.aviso && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{envio.aviso}</p>}
    </div>
  );
}

const ETAPAS = ETAPAS_CENTRO.map((value) => ({ value, label: ETAPA_LABEL[value] }));


export function EnviarPanel({
  formId,
  titulo,
  audiencia,
  estado,
  academicYear,
  enlace,
  personalizado,
  clasesElegidas,
}: Props) {
  // Arranca con la primera plantilla de fábrica de la audiencia: cero clics para el caso normal.
  const inicial = PLANTILLAS_FABRICA.find((p) => p.audiencia === audiencia);
  const { confirmar, pedirTexto, dialogo } = useConfirmar();
  const [subject, setSubject] = useState(inicial?.subject ?? '');
  const [body, setBody] = useState(inicial?.body ?? '');
  const [soloPendientes, setSoloPendientes] = useState(true);
  const [etapas, setEtapas] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  // Recontando tras cambiar el filtro: se queda la cifra anterior, atenuada, en vez de
  // volver al spinner (y a «0 correos» en el botón) en cada toque.
  const [contando, setContando] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [guardadas, setGuardadas] = useState<Plantilla[]>([]);
  const [modo, setModo] = useState<'ahora' | 'programar'>('ahora');
  const [cuando, setCuando] = useState('');
  const [abrirSola, setAbrirSola] = useState(true);
  const [envios, setEnvios] = useState<Envio[]>([]);
  const [cancelando, setCancelando] = useState<string | null>(null);
  // Programar solo existe con Resend; con Gmail no se ofrece. Hasta saberlo, tampoco.
  const [puedeProgramar, setPuedeProgramar] = useState(false);
  const empujados = useRef<Record<string, number>>({});

  // Classroom (solo alumnado): la evaluación se publica en la tutoría de cada clase.
  const [canal, setCanal] = useState<Canal>('correo');
  const [tipoCr, setTipoCr] = useState<TipoPublicacion>('tarea');
  const [tituloCr, setTituloCr] = useState<string>(TEXTO_CLASSROOM_POR_DEFECTO.titulo);
  const [textoCr, setTextoCr] = useState<string>(TEXTO_CLASSROOM_POR_DEFECTO.cuerpo);
  const [limite, setLimite] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    d.setHours(23, 59, 0, 0);
    return aLocal(d);
  });
  const [emp, setEmp] = useState<{ buzon: string; emparejamientos: EmparejamientoVista[] } | null>(null);
  const [empError, setEmpError] = useState<string | null>(null);
  const [ultimoCr, setUltimoCr] = useState<ResultadoClassroom | null>(null);
  const [posts, setPosts] = useState<PostVista[]>([]);
  const [editando, setEditando] = useState<string | null>(null);
  const [enlaceManual, setEnlaceManual] = useState('');
  const [confirmRetirar, setConfirmRetirar] = useState<string | null>(null);
  const [busyCr, setBusyCr] = useState(false);
  const usaCorreo = canal !== 'classroom';
  const usaCr = audiencia === 'alumnos' && canal !== 'correo';
  // Las que ya tienen una publicación activa se saltan al publicar (no se duplica).
  const clasesConDestino = emp?.emparejamientos.filter((m) => m.destino && !m.yaPublicada).length ?? 0;

  // "Ahora" como estado (y no Date.now() en el render): se refresca cada medio minuto para
  // que los límites del selector y la validación no se queden viejos con la pestaña abierta.
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const cuandoFecha = cuando ? new Date(cuando) : null;
  const cuandoValido =
    !!cuandoFecha &&
    !Number.isNaN(cuandoFecha.getTime()) &&
    cuandoFecha.getTime() > ahora + 60_000 &&
    cuandoFecha.getTime() < ahora + 29.5 * 864e5;
  // Enviar ya exige que esté abierta; programar vale también en borrador si se abre sola.
  const puedeEnviarBase =
    modo === 'ahora' ? estado === 'abierto' : cuandoValido && estado !== 'cerrado' && (estado === 'abierto' || abrirSola);
  const limiteFecha = limite ? new Date(limite) : null;
  const limiteValido =
    tipoCr !== 'tarea' ||
    !limiteFecha ||
    (!Number.isNaN(limiteFecha.getTime()) && limiteFecha.getTime() > (modo === 'programar' && cuandoFecha ? cuandoFecha.getTime() : ahora));
  const destinosListos =
    (!usaCorreo || (!contando && (preview?.total ?? 0) > 0)) &&
    (!usaCr || (clasesConDestino > 0 && !!tituloCr.trim() && !!textoCr.trim() && limiteValido));
  const puedeEnviar = puedeEnviarBase && destinosListos;
  // «12 correos y 3 clases de Classroom»: lo que va a salir, para el botón y la confirmación.
  const resumenEnvio = [
    usaCorreo ? plural(preview?.total ?? 0, 'correo', 'correos') : null,
    usaCr ? `${plural(clasesConDestino, 'clase', 'clases')} de Classroom` : null,
  ]
    .filter(Boolean)
    .join(' y ');

  function cargarEnvios() {
    fetch('/api/evaluaciones/admin/enviar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ formId, accion: 'envios' }),
    })
      .then((r) => r.json())
      .then((d) => {
        setEnvios(d.envios ?? []);
        setPuedeProgramar(!!d.puedeProgramar);
        setAhora(Date.now());
      })
      .catch(() => {});
  }

  // Mientras haya un envío en marcha se mira cómo va cada par de segundos. El envío NO depende
  // de esta ventana: corre en el servidor; esto solo lo enseña.
  const enMarcha = envios.some((e) => e.estado === 'enviando');
  useEffect(() => {
    if (!enMarcha) return;
    const t = setInterval(cargarEnvios, 2000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enMarcha, formId]);

  // Si un envío lleva rato sin dar señales (se cortó una vuelta), este panel lo empuja solo.
  useEffect(() => {
    for (const e of envios) {
      if (e.estado !== 'enviando' || !e.ultimaActividadAt) continue;
      const parado = Date.now() - new Date(e.ultimaActividadAt).getTime() > 100_000;
      if (parado && Date.now() - (empujados.current[e.id] ?? 0) > 60_000) {
        empujados.current[e.id] = Date.now();
        void accionEnvio(e.id, 'seguir', true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [envios]);

  async function accionEnvio(id: string, tipo: 'cancelar' | 'reintentar' | 'seguir', silencioso = false) {
    if (!silencioso) setCancelando(id);
    try {
      const res = await fetch('/api/evaluaciones/admin/enviar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formId, accion: tipo, envioId: id }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? 'No se pudo');
      if (!silencioso) {
        haptic.success();
        toast.success(
          tipo === 'reintentar'
            ? `Reintentando ${plural(d.reintentados, 'correo', 'correos')}`
            : tipo === 'seguir'
              ? 'Siguiendo con el envío'
              : d.parado
                ? 'Envío parado: lo que no ha salido ya no saldrá'
                : d.noCancelables > 0
                  ? `Cancelado (${d.noCancelables} ya habían salido)`
                  : 'Envío cancelado: no saldrá ningún correo',
        );
      }
      cargarEnvios();
    } catch (e) {
      if (!silencioso) {
        haptic.warning();
        toast.error(e instanceof Error ? e.message : 'Error inesperado');
      }
    } finally {
      if (!silencioso) setCancelando(null);
    }
  }

  const deFabrica = useMemo(() => PLANTILLAS_FABRICA.filter((p) => p.audiencia === audiencia), [audiencia]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => cargarEnvios(), [formId]);

  useEffect(() => {
    fetch('/api/evaluaciones/admin/plantillas-correo')
      .then((r) => r.json())
      .then((d) => setGuardadas(d.plantillas ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const handle = setTimeout(() => {
      setContando(true);
      fetch('/api/evaluaciones/admin/enviar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formId, accion: 'preview', soloPendientes, etapas }),
      })
        .then((r) => r.json())
        .then((d) => setPreview(d.error ? null : d))
        .catch(() => {})
        .finally(() => setContando(false));
    }, 200);
    return () => clearTimeout(handle);
  }, [formId, soloPendientes, etapas]);

  const vars = preview?.ejemplo ?? { nombre: 'María', curso: '1ESO', titulo, enlace, curso_escolar: academicYear };
  const rellenar = (t: string) => (t ?? '').replace(/\{(\w+)\}/g, (m, k: string) => vars[k.toLowerCase()] ?? m);

  // Carga a qué clase de Classroom iría cada clase del formulario (lee las clases de la cuenta
  // publicadora, así que solo se pide cuando el canal lo usa).
  useEffect(() => {
    if (!usaCr) return;
    let vivo = true;
    fetch('/api/evaluaciones/admin/classroom', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ formId, accion: 'preview' }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (!vivo) return;
        setEmpError(d.error ?? null);
        if (!d.error) {
          setEmp(d);
          setPosts(d.posts ?? []);
        }
      })
      .catch(() => vivo && setEmpError('No se pudo consultar Classroom'));
    return () => {
      vivo = false;
    };
  }, [formId, usaCr]);

  // Fijar a mano (o quitar lo fijado) la tutoría de una clase, y retirar lo publicado.
  async function llamarClassroom(cuerpo: Record<string, unknown>) {
    setBusyCr(true);
    try {
      const res = await fetch('/api/evaluaciones/admin/classroom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formId, ...cuerpo }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? 'No se pudo');
      return d;
    } catch (e) {
      haptic.warning();
      toast.error(e instanceof Error ? e.message : 'Error inesperado');
      return null;
    } finally {
      setBusyCr(false);
    }
  }

  async function gestionarDestino(c: { accion: 'fijar' | 'olvidar'; curso: string; letra: string | null; enlace?: string }) {
    const d = await llamarClassroom(c);
    if (!d) return;
    setEmp(d);
    setPosts(d.posts ?? []);
    setEditando(null);
    setEnlaceManual('');
    haptic.success();
    toast.success(c.accion === 'fijar' ? 'Tutoría fijada para todo el curso' : 'Quitada: se vuelve a buscar por el nombre');
  }

  async function retirar(ids: string[] | null) {
    const d = await llamarClassroom({ accion: 'retirar', ids });
    setConfirmRetirar(null);
    if (!d) return;
    setPosts(d.posts ?? []);
    const mal = (d.resultados as { ok: boolean }[]).filter((r) => !r.ok).length;
    // Lo retirado deja de contar como «ya publicada»: se refresca el emparejamiento.
    setEmp((prev) =>
      prev
        ? {
            ...prev,
            emparejamientos: prev.emparejamientos.map((m) => ({
              ...m,
              yaPublicada: !!m.destino && (d.posts as PostVista[]).some((p) => !p.retiradoAt && p.etiqueta === m.etiqueta),
            })),
          }
        : prev,
    );
    if (mal > 0) {
      haptic.warning();
      toast.error(`${mal} no se pudo retirar: ${(d.resultados as { ok: boolean; mensaje: string }[]).find((r) => !r.ok)?.mensaje}`);
    } else {
      haptic.success();
      toast.success('Retirado de Classroom');
    }
  }

  async function publicarEnClassroom(): Promise<ResultadoClassroom> {
    const res = await fetch('/api/evaluaciones/admin/classroom', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        formId,
        accion: 'publicar',
        tipo: tipoCr,
        titulo: tituloCr,
        texto: textoCr,
        limite: tipoCr === 'tarea' && limiteFecha ? limiteFecha.toISOString() : null,
        programadoPara: modo === 'programar' && cuandoFecha ? cuandoFecha.toISOString() : null,
        abrirSola,
      }),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error ?? 'No se pudo publicar en Classroom');
    setPosts(d.posts ?? []);
    // Lo recién publicado cuenta ya como «ya publicada».
    setEmp((prev) =>
      prev
        ? {
            ...prev,
            emparejamientos: prev.emparejamientos.map((m) => ({
              ...m,
              yaPublicada: m.yaPublicada || (d.resultados as { etiqueta: string; ok: boolean }[]).some((r) => r.ok && r.etiqueta === m.etiqueta),
            })),
          }
        : prev,
    );
    return d as ResultadoClassroom;
  }

  async function accion(tipo: 'test' | 'enviar' | 'programar') {
    setBusy(true);
    try {
      let mensajeCorreo: string | null = null;
      if (tipo === 'test' || usaCorreo) {
        const res = await fetch('/api/evaluaciones/admin/enviar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            formId,
            accion: tipo,
            subject,
            body,
            testEmail: testEmail.trim() || null,
            soloPendientes,
            etapas,
            programadoPara: tipo === 'programar' && cuandoFecha ? cuandoFecha.toISOString() : null,
            abrirSola,
          }),
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error ?? 'No se pudo enviar');
        mensajeCorreo =
          tipo === 'test'
            ? `Prueba enviada a ${d.destino}`
            : tipo === 'programar'
              ? `${d.enviados} correos programados para ${fmtFecha(d.programadoPara)}`
              : `Envío en marcha: ${d.previstos} correos. Puedes cerrar esta ventana: sigue solo en el servidor`;
      }
      // El correo va primero: si falla, no se ha publicado nada en Classroom; y un correo
      // programado todavía se puede cancelar, una tarea ya publicada no desde aquí.
      let mensajeCr: string | null = null;
      if (tipo !== 'test' && usaCr) {
        try {
          const r = await publicarEnClassroom();
          setUltimoCr(r);
          const fallos = r.resultados.filter((x) => !x.ok).length + r.sinClase.length;
          mensajeCr = `${plural(r.publicadas, 'clase', 'clases')} en Classroom${fallos > 0 ? ` (${fallos} sin publicar, mira abajo)` : ''}`;
          if (r.publicadas === 0) throw new Error('No se ha publicado en ninguna clase de Classroom: mira el detalle abajo');
        } catch (e) {
          // Si el correo ya salió, que no se pueda repetir con otro clic en «Sí, enviar».
          if (mensajeCorreo) {
            setConfirmando(false);
            cargarEnvios();
            throw new Error(`${mensajeCorreo}, pero Classroom ha fallado: ${e instanceof Error ? e.message : 'error inesperado'}`);
          }
          throw e;
        }
      }
      haptic.success();
      toast.success([mensajeCorreo, mensajeCr].filter(Boolean).join(' · '));
      setConfirmando(false);
      if (tipo !== 'test' && usaCorreo) cargarEnvios();
    } catch (e) {
      haptic.warning();
      toast.error(e instanceof Error ? e.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  }

  async function guardarPlantilla() {
    const nombre = await pedirTexto({
      titulo: 'Guardar la plantilla',
      descripcion: 'La verá todo el claustro. Si ya hay una con ese nombre, se actualiza.',
      etiqueta: 'Nombre de la plantilla',
      boton: 'Guardar plantilla',
    });
    if (!nombre?.trim()) return;
    const existente = guardadas.find((p) => p.nombre.toLowerCase() === nombre.trim().toLowerCase());
    const res = await fetch('/api/evaluaciones/admin/plantillas-correo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: existente?.id, nombre: nombre.trim(), audiencia, subject, body }),
    });
    const d = await res.json();
    if (!res.ok) return void toast.error(d.error ?? 'No se pudo guardar');
    setGuardadas((prev) => [d.plantilla, ...prev.filter((p) => p.id !== d.plantilla.id)]);
    toast.success(existente ? 'Plantilla actualizada' : 'Plantilla guardada para todo el claustro');
  }

  async function borrarPlantilla(p: Plantilla) {
    if (!(await confirmar({ titulo: `¿Borrar la plantilla «${p.nombre}»?`, boton: 'Borrar plantilla' }))) return;
    await fetch('/api/evaluaciones/admin/plantillas-correo', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: p.id }),
    });
    setGuardadas((prev) => prev.filter((x) => x.id !== p.id));
    toast.success('Plantilla borrada');
  }

  return (
    <div className="anim-stagger space-y-4">
      {envios
        .filter((e) => e.estado === 'enviando')
        .map((e) => (
          <EnvioEnMarcha key={e.id} envio={e} ahora={ahora} ocupado={cancelando === e.id} onParar={() => void accionEnvio(e.id, 'cancelar')} onSeguir={() => void accionEnvio(e.id, 'seguir')} />
        ))}
      <div className="rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-zinc-200/70 p-4 dark:bg-zinc-900 dark:ring-zinc-800">
        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{titulo}</p>
        <p className="mt-0.5 text-xs text-zinc-500">
          Responde: {AUDIENCIAS.find((a) => a.value === audiencia)?.label} · {academicYear} · estado {estado}
        </p>
        {estado !== 'abierto' && (
          <p className="mt-2 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            <TriangleAlert className="h-4 w-4 shrink-0" />
            Está en <strong>{estado}</strong>: ábrela antes de enviar o los enlaces no dejarán responder.
            {estado === 'borrador' && ' También puedes programar el envío y que se abra sola a esa hora.'}
          </p>
        )}
        {audiencia === 'alumnos' && clasesElegidas === 0 && (
          <p className="mt-2 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            <TriangleAlert className="h-4 w-4 shrink-0" />
            No hay clases marcadas en los ajustes del formulario, así que no hay a quién enviárselo.{' '}
            <Link href={`/gestion/evaluaciones/${formId}`} className="underline">
              Elegir clases
            </Link>
          </p>
        )}
        {audiencia === 'alumnos' && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Por dónde</span>
            <Segmentado etiqueta="Por dónde enviarla"
              valor={canal}
              onChange={(c) => {
                setCanal(c);
                setConfirmando(false);
              }}
              opciones={[
                { valor: 'correo', etiqueta: 'Correo' },
                { valor: 'classroom', etiqueta: 'Classroom' },
                { valor: 'ambos', etiqueta: 'Los dos' },
              ]}
            />
          </div>
        )}
        <p className="mt-2 flex items-center gap-1.5 text-xs text-zinc-500">
          <Link2 className="h-3.5 w-3.5" />
          {canal === 'classroom'
            ? 'En Classroom sale el enlace general, el mismo para toda la clase: se pide la clase al empezar y no se sabe quién falta.'
            : personalizado
              ? `Cada alumno/a recibirá su propio enlace por correo (queda registrado internamente de quién viene cada respuesta)${canal === 'ambos' ? '. En Classroom va el enlace general' : ''}.`
              : 'Todos reciben el mismo enlace, sin identificar a nadie.'}
        </p>
      </div>

      {usaCorreo && (
        <>
      <div className="rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-zinc-200/70 p-4 dark:bg-zinc-900 dark:ring-zinc-800">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <p
            className={`text-sm font-medium text-zinc-800 transition-opacity duration-150 dark:text-zinc-200 ${contando && preview ? 'opacity-50' : ''}`}
          >
            {preview === null ? (
              <Loader2 className="inline h-4 w-4 animate-spin text-zinc-400" />
            ) : (
              <>
                {plural(preview.total, 'destinatario', 'destinatarios')}
                {preview.yaRespondieron > 0 && <span className="text-zinc-500"> · {preview.yaRespondieron} ya {preview.yaRespondieron === 1 ? 'ha' : 'han'} respondido</span>}
              </>
            )}
          </p>
        </div>

        {audiencia === 'alumnos' && (
          <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm text-zinc-600 dark:text-zinc-300">
            <input type="checkbox" className="size-5 shrink-0 accent-blue-600" checked={soloPendientes} onChange={(e) => setSoloPendientes(e.target.checked)} />
            Solo a quien todavía no ha respondido
          </label>
        )}

        {audiencia === 'profesores' && (
          <div className="mt-3">
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">Etapas (vacío = todo el claustro)</p>
            <div className="flex flex-wrap gap-1.5">
              {ETAPAS.map((e) => (
                <button
                  key={e.value}
                  type="button"
                  aria-pressed={etapas.includes(e.value)}
                  onClick={() => setEtapas((prev) => (prev.includes(e.value) ? prev.filter((x) => x !== e.value) : [...prev, e.value]))}
                  className={`inline-flex min-h-10 items-center rounded-full px-3 py-1.5 text-sm font-medium ${
                    etapas.includes(e.value)
                      ? 'bg-blue-600 text-white'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {e.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              En profesorado no se puede filtrar por &quot;quien falta&quot;: la evaluación es 100 % anónima y no se guarda quién responde.
            </p>
          </div>
        )}

        {preview && preview.sinCorreo.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer text-xs text-amber-700 dark:text-amber-400">
              {preview.sinCorreo.length} sin correo (no reciben nada)
            </summary>
            <p className="mt-1 text-xs text-zinc-500">{preview.sinCorreo.slice(0, 40).join(' · ')}</p>
          </details>
        )}
      </div>

      <div className="rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-zinc-200/70 p-4 dark:bg-zinc-900 dark:ring-zinc-800">
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Plantillas</span>
          {deFabrica.map((p) => (
            <button
              key={p.nombre}
              type="button"
              onClick={() => {
                setSubject(p.subject);
                setBody(p.body);
                toast.success('Plantilla cargada');
              }}
              className="inline-flex min-h-10 items-center rounded-lg bg-zinc-100 px-2.5 py-1.5 text-xs text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
            >
              {p.nombre}
            </button>
          ))}
          {guardadas
            .filter((p) => p.audiencia === audiencia)
            .map((p) => (
              <span key={p.id} className="inline-flex items-center overflow-hidden rounded-lg bg-blue-50 dark:bg-blue-500/10">
                <button
                  type="button"
                  onClick={() => {
                    setSubject(p.subject);
                    setBody(p.body);
                    toast.success('Plantilla cargada');
                  }}
                  className="inline-flex min-h-10 items-center px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:text-blue-300"
                >
                  {p.nombre}
                </button>
                <button type="button" aria-label={`Borrar la plantilla ${p.nombre}`} onClick={() => void borrarPlantilla(p)} className="grid size-10 place-items-center text-blue-600 hover:text-rose-600">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          <button
            type="button"
            onClick={() => void guardarPlantilla()}
            className="min-h-10 ml-auto inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
          >
            <BookmarkPlus className="h-3.5 w-3.5" /> Guardar esta
          </button>
        </div>

        <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Asunto</label>
        <Input value={subject} onChange={(e) => setSubject(e.target.value)} />

        <label className="mb-1 mt-3 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Mensaje</label>
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={10} className="font-mono text-sm" />

        <div className="mt-2 flex flex-wrap gap-1.5">
          {VARIABLES_CORREO.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setBody((b) => `${b}{${v}}`)}
              className="inline-flex min-h-10 items-center rounded-md bg-zinc-100 px-2 py-1 font-mono text-xs text-zinc-500 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400"
            >
              {`{${v}}`}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-xl bg-zinc-50 p-4 dark:bg-zinc-800/50">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">Vista previa</p>
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">{rellenar(subject)}</p>
          <p className="mt-1.5 whitespace-pre-wrap text-sm text-zinc-600 dark:text-zinc-300">{rellenar(body)}</p>
          <div className="mt-3">
            <span className="inline-block rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Rellenar la evaluación</span>
          </div>
        </div>
      </div>
        </>
      )}

      {usaCr && (
        <div className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-zinc-200/70 dark:bg-zinc-900 dark:ring-zinc-800">
          <div className="flex flex-wrap items-center gap-2">
            <GraduationCap className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">Classroom</p>
            <span className="ml-auto">
              <Segmentado etiqueta="Tipo de publicación en Classroom"
                valor={tipoCr}
                onChange={setTipoCr}
                opciones={[
                  { valor: 'tarea', etiqueta: 'Tarea' },
                  { valor: 'anuncio', etiqueta: 'Anuncio' },
                ]}
              />
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            {tipoCr === 'tarea'
              ? `Sale en «Tareas» de cada alumno/a, dentro del tema «${TEMA_CLASSROOM}» (se crea solo si falta), con fecha límite y «marcar como hecha». Quien la marca no demuestra que haya respondido, pero ayuda a perseguir.`
              : 'Sale en el tablón de la clase, sin fecha límite ni seguimiento. Más discreto, pero se pierde entre otros mensajes.'}
          </p>

          <label className="mb-1 mt-3 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Título</label>
          <Input value={tituloCr} onChange={(e) => setTituloCr(e.target.value)} />
          <label className="mb-1 mt-3 block text-sm font-medium text-zinc-700 dark:text-zinc-300">Texto</label>
          <Textarea value={textoCr} onChange={(e) => setTextoCr(e.target.value)} rows={5} className="text-sm" />
          <p className="mt-1 text-xs text-zinc-500">
            El enlace va solo, como adjunto. Variables: <code>{'{titulo}'}</code> <code>{'{curso}'}</code> <code>{'{curso_escolar}'}</code>
          </p>

          {tipoCr === 'tarea' && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Fecha límite</label>
              <Input
                type="datetime-local"
                value={limite}
                onChange={(e) => setLimite(e.target.value)}
                className="w-auto"
              />
              {limite && (
                <button type="button" onClick={() => setLimite('')} className="inline-flex min-h-10 items-center text-xs text-zinc-500 underline">
                  sin fecha
                </button>
              )}
              {!limiteValido && <span className="text-xs text-rose-600 dark:text-rose-400">Tiene que ser posterior al momento de publicar.</span>}
            </div>
          )}

          {/* Zona discreta: ¿se ha encontrado la tutoría de cada clase? Plegada de serie; si falta
              alguna, el resumen se vuelve ámbar y dentro se pega el enlace de la clase a mano. */}
          <details className="group mt-4">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs text-zinc-500 [&::-webkit-details-marker]:hidden">
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-open:rotate-90" />
              {empError ? (
                <span className="text-rose-700 dark:text-rose-300">No se pudo consultar Classroom</span>
              ) : emp === null ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="h-3 w-3 animate-spin" /> Buscando las tutorías…
                </span>
              ) : emp.emparejamientos.every((m) => m.destino) ? (
                <span>
                  Tutorías encontradas: {emp.emparejamientos.length} de {emp.emparejamientos.length}
                </span>
              ) : (
                <span className="text-amber-700 dark:text-amber-300">
                  Tutorías encontradas: {emp.emparejamientos.filter((m) => m.destino).length} de {emp.emparejamientos.length} · faltan{' '}
                  {emp.emparejamientos.filter((m) => !m.destino).length}
                </span>
              )}
            </summary>
            <div className="mt-2 rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/50">
              {empError ? (
                <p className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> <span className="min-w-0 wrap-anywhere">{empError}</span>
                </p>
              ) : emp === null ? null : (
                <>
                  <p className="mb-1.5 text-xs wrap-anywhere text-zinc-500">
                    Se publica como {emp.buzon}, solo en las clases donde es profe. Si una no sale, pega aquí el enlace de su tutoría (se
                    recuerda para todo el curso).
                  </p>
                  <ul className="space-y-1.5 text-sm">
                    {emp.emparejamientos.map((m) => (
                      <li key={m.etiqueta}>
                        <div className="flex items-start gap-2">
                          {m.destino ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          )}
                          <span className="min-w-0 flex-1 wrap-anywhere text-zinc-700 dark:text-zinc-200">
                            <strong>{m.etiqueta}</strong>{' '}
                            {m.destino ? (
                              <span className="text-zinc-500">
                                → {m.destino.nombre}
                                {m.origen === 'manual' && ' (a mano)'}
                                {m.yaPublicada && ' · ya publicada'}
                              </span>
                            ) : m.motivo === 'ambigua' ? (
                              <span className="text-amber-700 dark:text-amber-300">varias candidatas: {m.candidatas.join(' · ')}</span>
                            ) : m.motivo === 'fijada-sin-acceso' ? (
                              <span className="text-amber-700 dark:text-amber-300">
                                la que se pegó ya no está entre las activas de {emp.buzon}
                              </span>
                            ) : (
                              <span className="text-amber-700 dark:text-amber-300">no la encuentro entre las de {emp.buzon}</span>
                            )}
                          </span>
                          {(m.destino ? m.origen === 'manual' : true) && (
                            <button
                              type="button"
                              disabled={busyCr}
                              onClick={() => {
                                if (m.destino && m.origen === 'manual') void gestionarDestino({ accion: 'olvidar', curso: m.curso, letra: m.letra });
                                else {
                                  setEditando(editando === m.etiqueta ? null : m.etiqueta);
                                  setEnlaceManual('');
                                }
                              }}
                              className="shrink-0 text-xs text-zinc-500 underline disabled:opacity-50"
                            >
                              {m.destino && m.origen === 'manual' ? 'quitar' : 'pegar enlace'}
                            </button>
                          )}
                        </div>
                        {editando === m.etiqueta && (
                          <form
                            className="mt-1.5 flex gap-2 pl-6"
                            onSubmit={(e) => {
                              e.preventDefault();
                              void gestionarDestino({ accion: 'fijar', curso: m.curso, letra: m.letra, enlace: enlaceManual });
                            }}
                          >
                            <Input
                              value={enlaceManual}
                              onChange={(e) => setEnlaceManual(e.target.value)}
                              placeholder="https://classroom.google.com/c/…"
                              className="text-xs"
                              autoFocus
                            />
                            <button
                              type="submit"
                              disabled={busyCr || !enlaceManual.trim()}
                              className="shrink-0 rounded-lg bg-zinc-800 px-3 text-xs font-medium text-white disabled:opacity-50 dark:bg-zinc-200 dark:text-zinc-900"
                            >
                              Fijar
                            </button>
                          </form>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </details>

          {ultimoCr && (ultimoCr.resultados.some((r) => !r.ok || r.aviso) || ultimoCr.sinClase.length > 0) && (
            <div className="mt-3 rounded-xl bg-amber-50 p-3 text-xs dark:bg-amber-500/10">
              <p className="mb-1 font-semibold text-amber-800 dark:text-amber-300">Lo que no salió del todo en Classroom</p>
              <ul className="space-y-0.5 text-zinc-700 dark:text-zinc-200">
                {ultimoCr.resultados
                  .filter((r) => !r.ok || r.aviso)
                  .map((r) => (
                    <li key={r.etiqueta} className="flex items-start gap-1.5 wrap-anywhere">
                      <TriangleAlert aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span className="min-w-0">
                        <strong>{r.etiqueta}</strong> {r.ok ? r.aviso : r.error}
                      </span>
                    </li>
                  ))}
                {ultimoCr.sinClase.map((s) => (
                  <li key={s.etiqueta} className="flex items-start gap-1.5">
                    <TriangleAlert aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span className="min-w-0">
                      <strong>{s.etiqueta}</strong> sin tutoría encontrada: no se publicó
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {posts.length > 0 && (
            <div className="mt-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
              <div className="mb-1.5 flex items-center gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Publicado en Classroom</p>
                {posts.some((p) => p.retirable) &&
                  (confirmRetirar === 'todas' ? (
                    <span className="ml-auto flex items-center gap-2 text-xs">
                      <span className="text-zinc-600 dark:text-zinc-300">¿Retirar todas?</span>
                      <button type="button" disabled={busyCr} onClick={() => void retirar(null)} className="inline-flex min-h-10 items-center font-semibold text-rose-700 underline dark:text-rose-300">
                        Sí
                      </button>
                      <button type="button" onClick={() => setConfirmRetirar(null)} className="inline-flex min-h-10 items-center text-zinc-500 underline">
                        No
                      </button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setConfirmRetirar('todas')} className="inline-flex min-h-10 items-center ml-auto text-xs text-zinc-500 underline">
                      Retirar todas
                    </button>
                  ))}
              </div>
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {posts.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1.5 text-xs">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        p.retiradoAt
                          ? 'bg-zinc-200 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300'
                          : p.programadoPara && new Date(p.programadoPara).getTime() > ahora
                            ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                      }`}
                    >
                      {p.retiradoAt ? 'retirada' : p.programadoPara && new Date(p.programadoPara).getTime() > ahora ? 'programada' : 'publicada'}
                    </span>
                    <strong className="text-zinc-800 dark:text-zinc-200">{p.etiqueta}</strong>
                    <span className="text-zinc-500">
                      {p.tipo} · {fmtFecha(p.programadoPara ?? p.createdAt)}
                    </span>
                    {p.enlace && !p.retiradoAt && (
                      <a href={p.enlace} target="_blank" rel="noreferrer" className="text-zinc-500 underline">
                        abrir
                      </a>
                    )}
                    {p.retirable &&
                      (confirmRetirar === p.id ? (
                        <span className="ml-auto flex items-center gap-2">
                          <button type="button" disabled={busyCr} onClick={() => void retirar([p.id])} className="inline-flex min-h-10 items-center font-semibold text-rose-700 underline dark:text-rose-300">
                            Sí, retirar
                          </button>
                          <button type="button" onClick={() => setConfirmRetirar(null)} className="inline-flex min-h-10 items-center text-zinc-500 underline">
                            No
                          </button>
                        </span>
                      ) : (
                        <button type="button" onClick={() => setConfirmRetirar(p.id)} className="inline-flex min-h-10 items-center ml-auto text-zinc-500 underline">
                          Retirar
                        </button>
                      ))}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-zinc-200/70 p-4 dark:bg-zinc-900 dark:ring-zinc-800">
        {usaCorreo && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-xs font-medium text-zinc-500">Enviar una prueba a</label>
            <Input
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder={`tu@${COLEGIO.dominio}`}
            />
          </div>
          <button
            type="button"
            disabled={busy || !subject.trim() || !body.trim()}
            onClick={() => void accion('test')}
            className="rounded-xl border border-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Probar
          </button>
        </div>
        )}

        <div className={`space-y-3 ${usaCorreo ? 'mt-4 border-t border-zinc-100 pt-4 dark:border-zinc-800' : ''}`}>
          {puedeProgramar && (
          <Segmentado etiqueta="Cuándo enviarla"
            valor={modo}
            onChange={(m) => {
              setModo(m);
              setConfirmando(false);
              if (m === 'programar' && !cuando) setCuando(aLocal(atajos(ahora)[0].fecha));
            }}
            opciones={[
              { valor: 'ahora', etiqueta: 'Enviar ahora' },
              { valor: 'programar', etiqueta: 'Programar' },
            ]}
          />
          )}

          {/* Programar: la hora la guarda Resend y lo dispara él. Aquí no queda nada
             corriendo: por eso no hay cron, y por eso se puede cerrar la pestaña. */}
          {modo === 'programar' && (
            <div className="anim-up space-y-2.5 rounded-xl bg-violet-50/60 p-3 dark:bg-violet-500/5">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="datetime-local"
                  value={cuando}
                  min={aLocal(new Date(ahora + 5 * 60_000))}
                  max={aLocal(new Date(ahora + 29 * 864e5))}
                  onChange={(e) => setCuando(e.target.value)}
                  className="w-auto"
                />
                {atajos(ahora).map((a) => (
                  <button
                    key={a.label}
                    type="button"
                    onClick={() => setCuando(aLocal(a.fecha))}
                    className="inline-flex min-h-10 items-center rounded-full bg-white px-3 py-1.5 text-xs font-medium text-violet-700 ring-1 ring-violet-200 hover:bg-violet-100 dark:bg-zinc-900 dark:text-violet-300 dark:ring-violet-500/30"
                  >
                    {a.label}
                  </button>
                ))}
              </div>
              {cuando && !cuandoValido && (
                <p className="text-xs text-rose-600 dark:text-rose-400">Elige una hora futura, como mucho a 30 días vista.</p>
              )}
              {estado === 'borrador' && (
                <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1 text-sm text-zinc-600 dark:text-zinc-300">
                  <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-blue-600" checked={abrirSola} onChange={(e) => setAbrirSola(e.target.checked)} />
                  <span>
                    <strong>Abrirla sola a esa hora.</strong> Sigue en borrador hasta entonces, así que nadie puede responder
                    antes de tiempo.
                  </span>
                </label>
              )}
              <p className="text-xs text-zinc-500">
                {usaCorreo &&
                  (audiencia === 'alumnos' && soloPendientes
                    ? 'Los destinatarios se calculan ahora: "quien falta" es quien falta en este momento. '
                    : 'Los destinatarios se calculan ahora, al programarlo. ')}
                {usaCorreo && 'Los correos se pueden cancelar hasta la hora del envío. '}
                {usaCr && 'Lo de Classroom queda como borrador programado en cada clase y lo publica Classroom a esa hora; se retira desde la propia clase.'}
              </p>
            </div>
          )}

          {confirmando ? (
            <div className="space-y-2">
              <p className="text-sm text-zinc-700 dark:text-zinc-200">
                {modo === 'programar' && cuandoFecha ? (
                  <>
                    Se programarán <strong>{resumenEnvio}</strong> para el <strong>{fmtFecha(cuandoFecha.toISOString())}</strong>. ¿Seguimos?
                  </>
                ) : (
                  <>
                    Se enviarán <strong>{resumenEnvio}</strong>. ¿Seguimos?
                  </>
                )}
                {usaCr && modo === 'ahora' && ' Lo de Classroom no se puede retirar desde aquí.'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void accion(modo === 'programar' ? 'programar' : 'enviar')}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold text-white disabled:opacity-50 ${
                    modo === 'programar' ? 'bg-violet-600 hover:bg-violet-700' : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {busy ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : modo === 'programar' ? (
                    <CalendarClock className="h-5 w-5" />
                  ) : (
                    <Send className="h-5 w-5" />
                  )}
                  {modo === 'programar' ? 'Sí, programar' : 'Sí, enviar ahora'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmando(false)}
                  className="rounded-xl border border-zinc-200 px-4 py-3 text-sm font-medium text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy || !puedeEnviar}
              onClick={() => setConfirmando(true)}
              className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold text-white disabled:opacity-50 ${
                modo === 'programar' ? 'bg-violet-600 hover:bg-violet-700' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {modo === 'programar' ? <CalendarClock className="h-5 w-5" /> : <Send className="h-5 w-5" />}
              {modo === 'programar'
                ? `Programar ${resumenEnvio}${cuandoValido && cuandoFecha ? ` · ${fmtFecha(cuandoFecha.toISOString())}` : ''}`
                : `Enviar ${resumenEnvio}`}
            </button>
          )}
        </div>
      </div>

      {envios.length > 0 && (
        <div className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] ring-1 ring-zinc-200/70 dark:bg-zinc-900 dark:ring-zinc-800">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">Envíos</p>
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {envios.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ESTADO_ENVIO[e.estado]}`}>{e.estado}</span>
                <span className="font-medium text-zinc-800 dark:text-zinc-200">
                  {fmtFecha(e.programadoPara ?? e.createdAt)}
                </span>
                <span className="min-w-0 flex-[1_1_12rem] break-words text-zinc-500">
                  {resumenCorreos(e)} · {e.asunto}
                </span>
                {e.estado === 'enviado' && e.errores > 0 && e.previstos > 0 && (
                  <button
                    type="button"
                    disabled={cancelando !== null}
                    onClick={() => void accionEnvio(e.id, 'reintentar')}
                    className="min-h-10 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50 dark:text-blue-300 dark:hover:bg-blue-500/10"
                  >
                    {cancelando === e.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCw className="h-3.5 w-3.5" />}
                    Reintentar los {e.errores} fallidos
                  </button>
                )}
                {e.estado === 'programado' && (
                  <button
                    type="button"
                    disabled={cancelando !== null}
                    onClick={() => void accionEnvio(e.id, 'cancelar')}
                    className="min-h-10 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-300 dark:hover:bg-rose-500/10"
                  >
                    {cancelando === e.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}
                    Cancelar envío
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {dialogo}
    </div>
  );
}

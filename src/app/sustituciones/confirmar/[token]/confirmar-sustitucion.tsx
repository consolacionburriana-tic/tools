'use client';

// El enlace del correo de aviso (docs/32, decisión 10): al abrirlo, la sustitución queda confirmada
// SIN un segundo botón (David, 2-dic-2026: «pam, sustitución confirmada»). Es un POST que lanza la
// propia página al cargar (no un GET, para que los revisores de enlaces del correo no confirmen por
// nadie), con una animación de «hecho» y una tarjeta por hora con el sitio, las indicaciones y el
// botón para añadirla a Google Calendar. Nunca sale el motivo de la ausencia.
import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CalendarPlus, CheckCheck, Clock, Loader2, MapPin, RotateCcw, TriangleAlert, UserRound } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { ExplosionCentral } from '@/components/ui/estallido';
import { Tarjeta } from '@/components/ui/tarjeta';
import { haptic } from '@/lib/haptics';
import { enlaceGoogleCalendar, fechaLarga, hora, lugarDe, mayuscula } from '@/lib/sustituciones';
import type { HoraDeEnlace } from '@/lib/sustituciones-server';
import { cn } from '@/lib/utils';

type Estado = 'cargando' | 'confirmada' | 'ya_confirmada' | 'no_encontrada' | 'error';

export default function ConfirmarSustitucion({ token }: { token: string }) {
  const [estado, setEstado] = useState<Estado>('cargando');
  const [horas, setHoras] = useState<HoraDeEnlace[]>([]);
  // En desarrollo React monta dos veces el efecto: una sola petición por carga.
  const lanzada = useRef(false);

  const confirmar = useCallback(async () => {
    setEstado('cargando');
    try {
      const r = await fetch(`/api/sustituciones/confirmar/${token}`, { method: 'POST' });
      const datos = (await r.json().catch(() => null)) as { estado?: Estado; horas?: HoraDeEnlace[] } | null;
      if (!datos?.estado) throw new Error('respuesta vacía');
      setHoras(datos.horas ?? []);
      setEstado(datos.estado);
      if (datos.estado === 'confirmada') haptic.success();
    } catch {
      setEstado('error');
    }
  }, [token]);

  useEffect(() => {
    if (lanzada.current) return;
    lanzada.current = true;
    void confirmar();
  }, [confirmar]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center justify-center gap-6 px-4 py-10">
      {estado === 'cargando' && (
        <p role="status" className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
          <Loader2 aria-hidden className="size-5 animate-spin" /> Confirmando tu sustitución…
        </p>
      )}

      {(estado === 'confirmada' || estado === 'ya_confirmada') && <Hecho nueva={estado === 'confirmada'} horas={horas} />}

      {estado === 'no_encontrada' && (
        <div role="alert" className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
            <TriangleAlert aria-hidden className="size-7" />
          </span>
          <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">Este enlace ya no vale</h1>
          <p className="text-zinc-600 dark:text-zinc-300">Puede que la sustitución haya cambiado o se haya anulado. Pregunta a Jefatura.</p>
        </div>
      )}

      {estado === 'error' && (
        <div role="alert" className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300">
            <TriangleAlert aria-hidden className="size-7" />
          </span>
          <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">No hemos podido confirmarla</h1>
          <p className="text-zinc-600 dark:text-zinc-300">Ha fallado la conexión. No se ha perdido nada: vuelve a intentarlo.</p>
          <Button onClick={() => void confirmar()}>
            <RotateCcw aria-hidden /> Reintentar
          </Button>
        </div>
      )}
    </main>
  );
}

/** El «hecho»: círculo verde con el check que se dibuja, el mensaje y una tarjeta por hora. */
function Hecho({ nueva, horas }: { nueva: boolean; horas: HoraDeEnlace[] }) {
  const quieto = useReducedMotion();
  return (
    <>
      <div className="relative flex w-full flex-col items-center gap-3 text-center">
        {nueva && <ExplosionCentral />}
        <div className="relative flex size-24 items-center justify-center">
          {!quieto && (
            <motion.span
              initial={{ scale: 0.5, opacity: 0.5 }}
              animate={{ scale: 2, opacity: 0 }}
              transition={{ duration: 1.2, delay: 0.2, ease: 'easeOut' }}
              className="absolute size-24 rounded-full border-2 border-emerald-400"
            />
          )}
          <motion.span
            initial={quieto ? false : { scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 15 }}
            className="flex size-20 items-center justify-center rounded-full bg-emerald-500 text-white"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="size-10">
              <motion.path
                d="M5 12.5l4.5 4.5L19 7.5"
                initial={quieto ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ delay: 0.25, duration: 0.45, ease: 'easeOut' }}
              />
            </svg>
          </motion.span>
        </div>
        <motion.div
          initial={quieto ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.45, type: 'spring', stiffness: 220, damping: 18 }}
          role="status"
          className="space-y-1"
        >
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">{nueva ? '¡Sustitución confirmada!' : 'Ya la tenías confirmada'}</h1>
          <p className="text-zinc-600 dark:text-zinc-300">{nueva ? 'Jefatura ya lo sabe. Gracias por echar una mano.' : 'Jefatura ya lo sabía. Aquí tienes los datos.'}</p>
        </motion.div>
      </div>

      <ul className="flex w-full flex-col gap-3">
        {horas.map((h, i) => (
          <motion.li
            key={`${h.fecha}-${h.horaInicio}-${i}`}
            initial={quieto ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            // Detrás del titular y con poco escalonado: con cinco horas, la última no espera más de un segundo.
            transition={{ delay: 0.55 + Math.min(i, 5) * 0.06, type: 'spring', stiffness: 200, damping: 20 }}
          >
            <TarjetaHora h={h} destacada={i === 0} />
          </motion.li>
        ))}
      </ul>
    </>
  );
}

/** La tarjeta de una hora: cuándo, dónde, a quién cubre, las indicaciones y «Añadir a mi Google Calendar». */
function TarjetaHora({ h, destacada }: { h: HoraDeEnlace; destacada: boolean }) {
  const lugar = lugarDe(h);
  const enlace = enlaceGoogleCalendar({
    titulo: `Sustitución · ${[h.grupos, h.materia].filter(Boolean).join(' · ') || h.cubreA}`,
    fecha: h.fecha,
    horaInicio: h.horaInicio,
    horaFin: h.horaFin,
    lugar: h.aula ? mayuscula(h.aula) : h.grupos,
    detalles: [`Cubres a ${h.cubreA}.`, h.indicaciones].filter(Boolean).join('\n\n'),
  });
  return (
    <Tarjeta className="overflow-hidden">
      <div className="border-b border-zinc-200 bg-emerald-50 px-5 py-2.5 dark:border-zinc-800 dark:bg-emerald-500/10">
        <p className="flex items-center gap-2 text-sm font-medium text-emerald-800 dark:text-emerald-300">
          <CheckCheck aria-hidden className="size-4" /> {mayuscula(fechaLarga(h.fecha))}
        </p>
      </div>
      <div className="space-y-3 p-5">
        <div>
          <p className="flex items-center gap-2 text-3xl font-semibold min-[360px]:text-4xl tracking-tight text-zinc-900 tabular-nums dark:text-zinc-50">
            <Clock aria-hidden className="size-6 text-zinc-400" />
            <span>
              {hora(h.horaInicio)} <span className="text-zinc-400">–</span> {hora(h.horaFin)}
            </span>
          </p>
          {h.tramo && <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">{h.tramo} hora</p>}
        </div>
        {lugar && (
          <p className="flex items-start gap-2 text-lg font-medium text-zinc-900 dark:text-zinc-100">
            <MapPin aria-hidden className="mt-1 size-5 shrink-0 text-zinc-500" />
            {lugar}
          </p>
        )}
        <p className="flex items-start gap-2 text-zinc-600 dark:text-zinc-300">
          <UserRound aria-hidden className="mt-0.5 size-5 shrink-0 text-zinc-500" />
          {h.enAula ? `Ya estás en el aula: te quedas con el grupo (falta ${h.cubreA}).` : `Cubres a ${h.cubreA}.`}
        </p>
        {h.indicaciones && <p className="rounded-xl bg-blue-50 px-3 py-2 text-sm whitespace-pre-line wrap-anywhere text-blue-950 dark:bg-blue-500/10 dark:text-blue-100">{h.indicaciones}</p>}
        <a href={enlace} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: destacada ? 'default' : 'suave' }), 'w-full')}>
          <CalendarPlus aria-hidden /> Añadir a mi Google Calendar
        </a>
      </div>
    </Tarjeta>
  );
}

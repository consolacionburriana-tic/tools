'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { haptic } from '@/lib/haptics';

// El segmentado de la app, como el del iPad: pista gris y la opción activa en blanco.
// Sirve para cambiar de VISTA (Lista / Por clase / Cuotas). Para FILTRAR una lista, `Filtro`
// (pastillas, la activa en negro). Hasta cinco opciones; con más, la pista se desplaza.

const PISTA =
  'max-w-full gap-1 overflow-x-auto rounded-2xl bg-zinc-200/60 p-1 [scrollbar-width:none] dark:bg-zinc-800/80 [&::-webkit-scrollbar]:hidden';
const SEGMENTO =
  'inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-4 [&_svg]:shrink-0';
const ACTIVO = 'bg-white font-semibold text-zinc-900 shadow-sm dark:bg-zinc-950 dark:text-zinc-100';
const INACTIVO = 'font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100';

/**
 * Cuando la pista no cabe y se desplaza, difumina el lado por el que queda algo: sin eso, la
 * última opción se corta en seco contra el borde y no parece que se pueda deslizar.
 */
function useDifuminado<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  const [lados, setLados] = useState({ inicio: false, fin: false });
  const medir = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const inicio = el.scrollLeft > 1;
    const fin = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setLados((l) => (l.inicio === inicio && l.fin === fin ? l : { inicio, fin }));
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [medir]);
  const mascara =
    lados.inicio || lados.fin
      ? `linear-gradient(to right, ${lados.inicio ? 'transparent, black 2rem' : 'black'}, ${lados.fin ? 'black calc(100% - 2rem), transparent' : 'black'})`
      : undefined;
  return { ref, onScroll: medir, style: mascara ? { maskImage: mascara, WebkitMaskImage: mascara } : undefined };
}

export interface OpcionSegmentado<T extends string> {
  valor: T;
  etiqueta: React.ReactNode;
  icono?: React.ReactNode;
  /** Un número al lado (cuántos hay en esa vista). */
  cuenta?: number;
  /**
   * La cuenta es algo pendiente (alumnos sin informar…): va en una pastilla ámbar y dice qué
   * es (`aviso: 'sin informar'`) al lector de pantalla y al pasar el ratón.
   */
  aviso?: string;
}

function Cuenta({ n, aviso }: { n: number; aviso?: string }) {
  if (aviso)
    return (
      <span
        title={`${n} ${aviso}`}
        className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-amber-900 dark:bg-amber-500/20 dark:text-amber-200"
      >
        {n}
        <span className="sr-only"> {aviso}</span>
      </span>
    );
  return <span className="font-mono text-xs tabular-nums opacity-70">{n}</span>;
}

/**
 * Vistas de una misma pantalla, con estado local. `etiqueta` es para el lector de pantalla
 * («Ver por»). Con `lleno`, las opciones se reparten todo el ancho.
 *
 * Sirve también para elegir entre dos a cuatro valores cortos en un formulario (Sí / No,
 * Pagado / Beca / No): `valor` puede ser `null` (aún sin decidir) y tocar la opción que ya
 * está elegida vuelve a llamar a `onChange` con ella, por si quien lo usa quiere desmarcarla.
 */
export function Segmentado<T extends string>({
  opciones,
  valor,
  onChange,
  etiqueta,
  lleno = false,
  disabled = false,
  className,
}: {
  opciones: readonly OpcionSegmentado<T>[];
  valor: T | null;
  onChange: (valor: T) => void;
  etiqueta: string;
  lleno?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const difuminado = useDifuminado<HTMLDivElement>();
  // Si la pista se desplaza, la opción elegida siempre a la vista (también al llegar con ella ya
  // elegida desde la URL).
  const pista = difuminado.ref;
  useEffect(() => {
    const el = pista.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    const caja = pista.current;
    if (!el || !caja || caja.scrollWidth <= caja.clientWidth) return;
    const izq = el.getBoundingClientRect().left - caja.getBoundingClientRect().left + caja.scrollLeft;
    if (izq < caja.scrollLeft || izq + el.offsetWidth > caja.scrollLeft + caja.clientWidth) {
      const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      caja.scrollTo({ left: izq - (caja.clientWidth - el.offsetWidth) / 2, behavior: suave ? 'smooth' : 'auto' });
    }
  }, [valor, pista]);
  return (
    <div role="group" aria-label={etiqueta} {...difuminado} className={cn(PISTA, lleno ? 'flex w-full' : 'inline-flex', className)}>
      {opciones.map((o) => {
        const activo = o.valor === valor;
        return (
          <button
            key={o.valor}
            type="button"
            aria-pressed={activo}
            disabled={disabled}
            onClick={() => {
              if (!activo) haptic.tap();
              onChange(o.valor);
            }}
            className={cn(SEGMENTO, 'disabled:cursor-default disabled:opacity-60', lleno && 'flex-1', activo ? ACTIVO : INACTIVO)}
          >
            {o.icono}
            {o.etiqueta}
            {o.cuenta !== undefined && <Cuenta n={o.cuenta} aviso={o.aviso} />}
          </button>
        );
      })}
    </div>
  );
}

export interface Seccion {
  href: string;
  etiqueta: string;
  icono?: React.ReactNode;
  cuenta?: number;
}

/** El icono de la sección, o la ruedecita mientras su página carga (la caja no cambia). */
function IconoOCarga({ icono }: { icono?: React.ReactNode }) {
  const { pending } = useLinkStatus();
  if (pending) return <Loader2 aria-hidden className="animate-spin" />;
  return icono ?? null;
}

/**
 * Las secciones de un módulo cuando cada una es una ruta (ABC: Panel, Registros, Alumnos).
 * Va en el layout del módulo, así que no se mueve al cambiar de sección. La activa se saca de
 * la URL: la sección cuya ruta casa con más trozo de la dirección (la ficha de un alumno,
 * `/gestion/nouvinguts/123`, cuenta como de la portada del módulo, `/gestion/nouvinguts`).
 */
export function Secciones({
  secciones,
  etiqueta = 'Secciones del módulo',
  className,
}: {
  secciones: readonly Seccion[];
  etiqueta?: string;
  className?: string;
}) {
  const ruta = usePathname();
  const casa = (href: string) => ruta === href || ruta.startsWith(`${href}/`);
  const mejor = secciones.filter((s) => casa(s.href)).sort((a, b) => b.href.length - a.href.length)[0];
  const activa = (s: Seccion) => s === mejor;
  const difuminado = useDifuminado<HTMLElement>();
  return (
    <nav aria-label={etiqueta} {...difuminado} className={cn(PISTA, 'inline-flex', className)}>
      {secciones.map((s) => {
        const es = activa(s);
        return (
          <Link
            key={s.href}
            href={s.href}
            aria-current={es ? 'page' : undefined}
            className={cn(SEGMENTO, es ? ACTIVO : INACTIVO)}
          >
            <IconoOCarga icono={s.icono} />
            {s.etiqueta}
            {s.cuenta !== undefined && <Cuenta n={s.cuenta} />}
          </Link>
        );
      })}
    </nav>
  );
}

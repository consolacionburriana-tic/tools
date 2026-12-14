'use client';

import { ChevronDown } from 'lucide-react';

/**
 * Un grupo plegable de la vista previa de un import (Altas, Cambios, Desaparecidos…), con su
 * cuenta. Lo usan el asistente de alumnado y el import de profesorado, para que se lean igual.
 */
export function Cubo({
  icono,
  titulo,
  n,
  tono,
  abierto,
  onToggle,
  children,
}: {
  icono: React.ReactNode;
  titulo: string;
  n: number;
  tono: 'emerald' | 'amber' | 'red' | 'zinc';
  abierto: boolean;
  onToggle: () => void;
  children?: React.ReactNode;
}) {
  const tonos = {
    emerald: 'text-emerald-600 dark:text-emerald-400',
    amber: 'text-amber-600 dark:text-amber-400',
    red: 'text-red-600 dark:text-red-400',
    zinc: 'text-zinc-500',
  };
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={n > 0 ? abierto : undefined}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <span className={`flex items-center gap-2 font-medium ${tonos[tono]}`}>
          {icono}
          {titulo}
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
            {n}
          </span>
        </span>
        {n > 0 && (
          <ChevronDown className={`h-4 w-4 text-zinc-400 transition-transform ${abierto ? 'rotate-180' : ''}`} />
        )}
      </button>
      {abierto && n > 0 && <div className="border-t border-zinc-100 px-4 py-3 dark:border-zinc-800">{children}</div>}
    </div>
  );
}

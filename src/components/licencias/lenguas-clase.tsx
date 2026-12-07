'use client';

import { useState } from 'react';
import { Loader2, TriangleAlert } from 'lucide-react';
import { Segmentado } from '@/components/ui/segmentado';

interface Clase {
  curso: string;
  letra: string;
  alumnos: number;
  lengua: string | null;
  mezclada: boolean;
}

const OPCIONES = [
  { valor: 'CAS' as const, etiqueta: 'Castellano' },
  { valor: 'VAL' as const, etiqueta: 'Valencià' },
];

export function LenguasClase({ inicial }: { inicial: Clase[] }) {
  const [clases, setClases] = useState<Clase[]>(inicial);
  const [guardando, setGuardando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function elegir(c: Clase, lengua: 'CAS' | 'VAL') {
    if (c.lengua === lengua && !c.mezclada) return; // tocar la que ya está no vuelve a guardar
    const k = `${c.curso}|${c.letra}`;
    setGuardando(k);
    setError(null);
    const previo = clases;
    setClases((cs) =>
      cs.map((x) => (x.curso === c.curso && x.letra === c.letra ? { ...x, lengua, mezclada: false } : x)),
    );
    try {
      const res = await fetch('/api/licencias/admin/lenguas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ curso: c.curso, letra: c.letra, lengua }),
      });
      if (!res.ok) {
        setClases(previo);
        setError((await res.json())?.error ?? 'No se ha podido guardar');
      }
    } catch {
      setClases(previo);
      setError('No se ha podido guardar');
    } finally {
      setGuardando(null);
    }
  }

  const sinPoner = clases.filter((c) => !c.lengua && !c.mezclada).length;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          En qué idioma va cada clase. Es lo que decide, en los libros que tienen las dos versiones, cuál le toca a
          cada alumno: en el formulario de las familias y en los informes para las editoriales.
        </p>
        <p className="mt-2 text-xs text-zinc-500">
          Se guarda en la ficha de cada alumno de la clase. La sincronización de alumnado ya no lo pisa, así que se
          pone una vez al empezar el curso; si un alumno cambia de clase, vuelve a tocar su clase nueva.
        </p>
      </div>

      {sinPoner > 0 && (
        <p className="flex items-start gap-1.5 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          {sinPoner === 1 ? 'Queda 1 clase sin idioma.' : `Quedan ${sinPoner} clases sin idioma.`} Mientras esté sin
          poner, esos libros salen en castellano.
        </p>
      )}

      {error && (
        <p className="flex items-center gap-1.5 text-sm text-red-600 dark:text-red-400">
          <TriangleAlert className="h-4 w-4" /> {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full min-w-[26rem] text-sm">
          <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-800/50">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Clase</th>
              <th className="px-4 py-2 text-right font-medium">Alumnos</th>
              <th className="px-4 py-2 text-right font-medium">Idioma</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {clases.map((c) => {
              const k = `${c.curso}|${c.letra}`;
              return (
                <tr key={k} className="bg-white dark:bg-zinc-900">
                  <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                    {c.curso} {c.letra || '—'}
                    {c.mezclada && (
                      <span className="ml-2 rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-normal text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                        mezclada
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right text-zinc-500">{c.alumnos}</td>
                  <td className="px-4 py-2.5">
                    {/* Dos valores cortos: el segmentado común (40 px para el dedo). La ruedecita va
                        a la izquierda y con su hueco siempre puesto, para que nada se mueva al tocar. */}
                    <div className="flex items-center justify-end gap-2">
                      <Loader2
                        aria-hidden
                        className={`h-4 w-4 animate-spin text-zinc-400 ${guardando === k ? '' : 'invisible'}`}
                      />
                      <Segmentado
                        etiqueta={`Idioma de ${c.curso} ${c.letra}`}
                        opciones={OPCIONES}
                        valor={c.lengua === 'CAS' || c.lengua === 'VAL' ? c.lengua : null}
                        onChange={(v) => void elegir(c, v)}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

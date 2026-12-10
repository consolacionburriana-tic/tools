'use client';

// El almacén: códigos que llegaron de más y no tienen dueño. «A veces nos pueden sobrar 10
// licencias porque se equivocan los comerciales y yo las guardo porque a lo mejor las puedo
// asignar a alguien en otro momento» (David). Por eso no se tiran: se guardan con su libro y
// su curso, y desde aquí se colocan en cualquier alumno que esté pendiente de ese mismo libro.
//
// Esta pantalla es la ÚNICA que ignora la pestaña de pago/banco, a propósito: «las sobrantes sí
// se pueden mezclar, sobre todo nos sobran gratuitas y se las asignamos a los de pago» (David).
// Un libro del banco es gratis para el alumnado BdL y de pago para el que no lo es, pero el
// código es el mismo producto. Lo que no se cruza nunca es el libro — de eso se encarga
// `puedeColocarse`, aquí y en el servidor.

import { useMemo, useState } from 'react';
import { Package, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { haptic } from '@/lib/haptics';
import { useConfirmar } from '@/components/ui/confirmar';
import { Button } from '@/components/ui/button';
import { Casilla, CasillaFila } from '@/components/ui/casilla';
import { Etiqueta } from '@/components/ui/etiqueta';
import { Selector } from '@/components/ui/selector';
import { Vacio } from '@/components/ui/vacio';
import { plural } from '@/lib/texto';
import { claveLibro } from '@/lib/licencias-exports';
import { cursoLabel } from '@/lib/licencias';
import { ordenNatural, puedeColocarse, type LicenciaFila } from '@/lib/licencias-envios';

interface Props {
  filas: LicenciaFila[];
  onCambio: () => void | Promise<void>;
}

export function EnviosSobrantes({ filas, onCambio }: Props) {
  const { confirmar, dialogo } = useConfirmar();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());

  const alternar = (id: string) =>
    setMarcados((prev) => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return s;
    });

  /** La casilla de la cabecera de cada libro: marca o desmarca ese libro entero. */
  const alternarLibro = (ids: string[], marcar: boolean) =>
    setMarcados((prev) => {
      const s = new Set(prev);
      for (const id of ids) {
        if (marcar) s.add(id);
        else s.delete(id);
      }
      return s;
    });

  const sobrantes = useMemo(() => filas.filter((f) => !f.studentId && f.codigo), [filas]);

  // A quién se le puede colocar cada sobrante: alumnos pendientes de ESE mismo libro, sean de
  // pago o del banco (ver la nota de arriba).
  const huecosPorLibro = useMemo(() => {
    const mapa = new Map<string, LicenciaFila[]>();
    for (const f of filas) {
      if (!f.studentId || f.codigo || f.descartadoAt) continue;
      const k = claveLibro(f.curso, f.cod);
      mapa.set(k, [...(mapa.get(k) ?? []), f]);
    }
    for (const [k, v] of mapa) mapa.set(k, [...v].sort(ordenNatural));
    return mapa;
  }, [filas]);

  const porLibro = useMemo(() => {
    const mapa = new Map<string, { curso: string; cod: string; asignatura: string; items: LicenciaFila[] }>();
    for (const s of sobrantes) {
      const k = claveLibro(s.curso, s.cod);
      const previo = mapa.get(k) ?? { curso: s.curso, cod: s.cod, asignatura: s.asignatura, items: [] };
      previo.items.push(s);
      mapa.set(k, previo);
    }
    return [...mapa.entries()].sort((a, b) => a[1].asignatura.localeCompare(b[1].asignatura, 'es'));
  }, [sobrantes]);

  async function colocar(sobranteId: string, licenciaId: string) {
    if (!licenciaId) return;
    setOcupado(sobranteId);
    try {
      const res = await fetch('/api/licencias/admin/licencias/sobrantes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'colocar', sobranteId, licenciaId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? 'No se ha podido colocar');
        return;
      }
      haptic.success();
      toast.success('Licencia colocada');
      await onCambio();
    } finally {
      setOcupado(null);
    }
  }

  async function borrar(ids: string[]) {
    if (!ids.length) return;
    const si = await confirmar({
      titulo: ids.length === 1 ? '¿Borrar ese código del almacén?' : `¿Borrar ${ids.length} códigos del almacén?`,
      descripcion: 'No se puede deshacer.',
      boton: ids.length === 1 ? 'Borrar código' : `Borrar ${ids.length} códigos`,
    });
    if (!si) return;
    setOcupado('borrando');
    try {
      const res = await fetch('/api/licencias/admin/licencias/sobrantes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'borrar', ids }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error ?? 'No se ha podido borrar');
        return;
      }
      haptic.success();
      const n = data.count ?? ids.length;
      toast.success(`${n} ${n === 1 ? 'sobrante borrado' : 'sobrantes borrados'}`);
      setMarcados(new Set());
      await onCambio();
    } finally {
      setOcupado(null);
    }
  }

  if (sobrantes.length === 0) {
    return (
      <Vacio icono={<Package />} titulo="No hay licencias sobrantes">
        Cuando al pegar códigos sobren, se guardan aquí con su libro para poder colocarlas más adelante.
      </Vacio>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600 dark:text-zinc-300">
        <Package aria-hidden className="mr-1 inline h-4 w-4 text-zinc-400" />
        {plural(sobrantes.length, 'licencia guardada', 'licencias guardadas')} sin dueño, de las dos pestañas. Se pueden colocar en cualquier
        alumno pendiente <strong>de ese mismo libro</strong>, sea de pago o del banco — una gratis que sobra vale
        para uno de pago, porque el código es el mismo producto.
      </p>

      {marcados.size > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <span className="font-medium text-zinc-900 tabular-nums dark:text-zinc-100">
            {plural(marcados.size, 'sobrante marcado', 'sobrantes marcados')}
          </span>
          <Button variant="destructive" size="sm" onClick={() => borrar([...marcados])} cargando={ocupado === 'borrando'}>
            <Trash2 aria-hidden />
            Borrar del almacén
          </Button>
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setMarcados(new Set())}>
            Quitar la selección
          </Button>
        </div>
      )}

      {porLibro.map(([clave, grupo]) => {
        const huecos = huecosPorLibro.get(clave) ?? [];
        const idsDelLibro = grupo.items.map((i) => i.id);
        const todosMarcados = idsDelLibro.every((id) => marcados.has(id));
        const algunoMarcado = idsDelLibro.some((id) => marcados.has(id));
        return (
          <div key={clave} className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800">
            <div className="flex flex-wrap items-center justify-between gap-x-3 bg-zinc-50 px-4 py-1 dark:bg-zinc-800/50">
              <Casilla
                className="items-center font-medium text-zinc-800 dark:text-zinc-100"
                marcada={todosMarcados}
                mixta={algunoMarcado && !todosMarcados}
                onCambio={(marcar) => alternarLibro(idsDelLibro, marcar)}
                etiqueta={`Marcar todos los sobrantes de ${grupo.asignatura} · ${cursoLabel(grupo.curso)}`}
              >
                {grupo.asignatura} · {cursoLabel(grupo.curso)}{' '}
                <span className="font-normal text-zinc-500">{grupo.cod}</span>
              </Casilla>
              <p className="text-xs text-zinc-500 tabular-nums">
                {plural(grupo.items.length, 'sobrante', 'sobrantes')} ·{' '}
                {plural(huecos.length, 'alumno pendiente', 'alumnos pendientes')}
              </p>
            </div>
            <table className="w-full text-sm">
              <tbody>
                {grupo.items.map((s) => (
                  <tr key={s.id} className="border-t dark:border-zinc-800">
                    <td className="px-4 py-2 font-mono text-[13px] wrap-anywhere">
                      {s.codigo}
                      <Etiqueta className="ml-2 font-sans">{s.tipo === 'banco' ? 'gratis' : 'de pago'}</Etiqueta>
                    </td>
                    <td className="px-2 py-2 text-xs text-zinc-500">{s.nota ?? ''}</td>
                    <td className="px-2 py-2 text-right">
                      <Selector
                        defaultValue=""
                        aria-label={`Colocar el código ${s.codigo} en un alumno`}
                        disabled={ocupado === s.id || huecos.length === 0}
                        onChange={(e) => colocar(s.id, e.target.value)}
                        className="ml-auto max-w-64"
                      >
                        <option value="">
                          {huecos.length ? 'Colocar en…' : 'Nadie pendiente de este libro'}
                        </option>
                        {huecos
                          .filter((h) => puedeColocarse(s, h))
                          .map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.alumno} · {cursoLabel(h.curso)}
                              {h.letra ?? ''} · {h.tipo === 'banco' ? 'banco' : 'pago'}
                            </option>
                          ))}
                      </Selector>
                    </td>
                    <td className="w-10 px-3 py-2 text-right">
                      <CasillaFila
                        className="m-0"
                        marcada={marcados.has(s.id)}
                        onCambio={() => alternar(s.id)}
                        etiqueta={`Marcar ${s.codigo} para borrar en bloque`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
      {dialogo}
    </div>
  );
}

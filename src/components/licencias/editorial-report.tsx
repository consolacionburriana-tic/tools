'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BookMarked, Download, Gift, MoreHorizontal, Send } from 'lucide-react';
import { euros } from '@/lib/licencias';
import { plural as pl } from '@/lib/texto';
import { cn } from '@/lib/utils';
import { useConfirmar } from '@/components/ui/confirmar';
import { Aviso } from '@/components/ui/aviso';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EnCurso } from '@/components/ui/progreso';
import { Vacio } from '@/components/ui/vacio';

interface Row {
  cod: string;
  editorial: string;
  isbn: string;
  curso: string;
  asignatura: string;
  nombreLibro: string;
  bancoLibros: boolean;
  precio: string;
  unidades: number;
  unidadesCalculadas: number;
  ajuste?: { unidades: number; nota: string | null };
}

/** Celda de unidades editable: se escribe el número que se quiere pedir de verdad. */
function Unidades({ row, tipo, onCambio }: { row: Row; tipo: 'pago' | 'banco'; onCambio: () => void }) {
  const [valor, setValor] = useState(String(row.unidades));
  const [guardando, setGuardando] = useState(false);
  const retocada = row.ajuste != null;

  async function guardar(unidades: number | null) {
    setGuardando(true);
    try {
      await fetch('/api/licencias/admin/editorial-report/ajuste', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo, curso: row.curso, cod: row.cod, unidades }),
      });
      onCambio();
    } finally {
      setGuardando(false);
    }
  }

  return (
    <span className="inline-flex items-center justify-end gap-1.5">
      {retocada && (
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Volver a lo calculado: ${row.unidadesCalculadas}`}
          onClick={() => {
            setValor(String(row.unidadesCalculadas));
            guardar(null);
          }}
          className="px-2 text-xs text-zinc-500 line-through tabular-nums"
        >
          {row.unidadesCalculadas}
        </Button>
      )}
      <Input
        type="number"
        inputMode="numeric"
        aria-label={`Unidades de ${row.asignatura} · ${row.curso}`}
        min={0}
        value={valor}
        disabled={guardando}
        onChange={(e) => setValor(e.target.value)}
        onBlur={() => {
          const n = parseInt(valor, 10);
          if (!Number.isFinite(n) || n < 0) {
            setValor(String(row.unidades));
            return;
          }
          if (n === row.unidades) return;
          if (n === row.unidadesCalculadas) guardar(null);
          else guardar(n);
        }}
        className={cn(
          'h-10 w-20 px-2 text-right tabular-nums',
          retocada
            ? 'border-amber-300 bg-amber-50 font-semibold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200'
            : 'border-transparent bg-transparent font-medium hover:border-zinc-300 dark:bg-transparent dark:hover:border-zinc-700',
        )}
      />
    </span>
  );
}

function TablaLibros({
  rows,
  gratis,
  tipo,
  onCambio,
}: {
  rows: Row[];
  gratis?: boolean;
  tipo: 'pago' | 'banco';
  onCambio: () => void;
}) {
  const totalUds = rows.reduce((s, r) => s + r.unidades, 0);
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800">
      <table className="w-full text-sm">
        <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-800/50">
          <tr>
            <th className="px-3 py-2 text-left font-medium">Editorial</th>
            <th className="px-3 py-2 text-left font-medium">Libro</th>
            <th className="px-3 py-2 text-left font-medium">Curso</th>
            <th className="px-3 py-2 text-right font-medium">Uds</th>
            <th className="px-3 py-2 text-right font-medium">{gratis ? 'Precio ud.' : 'Precio'}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {rows.map((r) => (
            // La identidad de un libro es curso + código: `3ESO-REL` está en 3ESO y en 3PDC.
            <tr key={`${r.curso}|${r.cod}`} className="bg-white dark:bg-zinc-900">
              <td className="px-3 py-2.5 font-medium text-zinc-800 dark:text-zinc-100">{r.editorial || '—'}</td>
              <td className="px-3 py-2.5 text-zinc-600 dark:text-zinc-300">
                {r.asignatura} <span className="text-xs text-zinc-500">{r.nombreLibro}</span>
              </td>
              <td className="px-3 py-2.5 text-zinc-500">{r.curso}</td>
              <td className="px-3 py-2.5 text-right">
                <Unidades row={r} tipo={tipo} onCambio={onCambio} />
              </td>
              <td className="px-3 py-2.5 text-right text-zinc-500">{euros(parseFloat(r.precio || '0'))}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-zinc-50 dark:bg-zinc-800/50">
            <td colSpan={3} className="px-3 py-2 text-right text-xs text-zinc-500">
              Total unidades
            </td>
            <td className="px-3 py-2 text-right font-bold text-zinc-900 dark:text-zinc-100">{totalUds}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function EditorialReport() {
  const { confirmar, dialogo } = useConfirmar();
  const [rows, setRows] = useState<Row[]>([]);
  const [bancoRows, setBancoRows] = useState<Row[]>([]);
  const [bancoReportAt, setBancoReportAt] = useState<string | null>(null);
  const [sinLengua, setSinLengua] = useState(0);
  const [hayBilingues, setHayBilingues] = useState(false);
  const [pedidosCount, setPedidosCount] = useState(0);
  const [pendingTemplateCount, setPendingTemplateCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [bancoProcessing, setBancoProcessing] = useState(false);
  const [sending, setSending] = useState(false);
  /** Lo que ha pasado con el último botón: hecho en verde, o el error que ha devuelto el servidor. */
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/licencias/admin/editorial-report');
      const data = await res.json();
      setRows(data.rows ?? []);
      setBancoRows(data.bancoRows ?? []);
      setBancoReportAt(data.bancoReportAt ?? null);
      setSinLengua(data.bancoAlumnosSinLengua ?? 0);
      setHayBilingues(!!data.bancoHayBilingues);
      setPedidosCount(data.pedidosCount ?? 0);
      setPendingTemplateCount(data.pendingTemplateCount ?? 0);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial de datos
    load();
  }, []);

  async function descargar(url: string, filename: string, setBusy: (b: boolean) => void, okMsg: string) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(url, { method: 'POST' });
      if (!res.ok) {
        setMsg({ ok: false, texto: await res.text() });
        return;
      }
      const blob = await res.blob();
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(href);
      setMsg({ ok: true, texto: okMsg });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function procesarPago() {
    const si = await confirmar({
      titulo: `¿Generar el CSV y marcar ${pl(pedidosCount, 'pedido', 'pedidos')} como pedidos a la editorial?`,
      descripcion: 'No podrás deshacerlo desde aquí.',
      boton: `Generar y marcar ${pedidosCount}`,
      peligro: false,
    });
    if (!si) return;
    await descargar(
      '/api/licencias/admin/editorial-report/process',
      'Informe-editoriales-PAGO.csv',
      setProcessing,
      pedidosCount === 1 ? 'Marcado 1 pedido como pedido a la editorial.' : `Marcados ${pedidosCount} pedidos como pedidos a la editorial.`,
    );
  }

  async function procesarBanco() {
    const si = await confirmar(
      bancoReportAt
        ? {
            titulo: '¿Descargar otra vez el informe del banco?',
            descripcion: `Ya se descargó el ${new Date(bancoReportAt).toLocaleString('es-ES')}. Sale el censo entero, no solo lo nuevo.`,
            boton: 'Descargar de todas formas',
            peligro: false,
          }
        : {
            titulo: '¿Descargar el censo del banco de libros?',
            descripcion: 'Es para pedírselo a la editorial.',
            boton: 'Descargar censo',
            peligro: false,
          },
    );
    if (!si) return;
    await descargar(
      '/api/licencias/admin/editorial-report/banco',
      'Informe-editoriales-BANCO.csv',
      setBancoProcessing,
      'Informe del banco de libros descargado.',
    );
  }

  async function marcarEnviados() {
    setSending(true);
    setMsg(null);
    try {
      const res = await fetch('/api/licencias/admin/editorial-report/send-template', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ ok: false, texto: data.error ?? 'No se han podido marcar los pedidos.' });
        return;
      }
      setMsg({
        ok: true,
        texto:
          data.count === 1
            ? 'Marcado 1 pedido como pasado a plantillas de envío.'
            : `Marcados ${data.count ?? 0} pedidos como pasados a plantillas de envío.`,
      });
      await load();
    } finally {
      setSending(false);
    }
  }

  const totalPago = rows.reduce((s, r) => s + r.unidades, 0);
  const totalBanco = bancoRows.reduce((s, r) => s + r.unidades, 0);

  if (loading) {
    return <EnCurso texto="Cargando el informe de editoriales…" />;
  }

  return (
    <div className="space-y-8">
      {msg &&
        (msg.ok ? (
          <Aviso tono="ok">{msg.texto}</Aviso>
        ) : (
          <Aviso tono="error" titulo={<span className="wrap-anywhere">{msg.texto || 'No se ha podido.'}</span>} />
        ))}

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Dos pedidos distintos, nunca uno</p>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
          Las licencias <strong>de pago</strong> y las <strong>gratis del banco de libros</strong> se piden por vías
          separadas y no se suman: son dos pedidos, dos envíos y dos facturas.
        </p>
        <p className="mt-2 text-xs text-zinc-500">
          Las <strong>unidades se pueden escribir a mano</strong> en las dos tablas: útil en las optativas de 4ºESO,
          donde el cálculo da el curso entero porque no sabemos quién cursa qué. El número retocado se queda en ámbar
          con el calculado al lado; se pulsa ese para volver atrás. Los pedidos y los CSV salen con lo retocado.
        </p>
      </div>

      {/* 1 · De pago */}
      <section>
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-zinc-700 dark:text-zinc-300">
          <BookMarked aria-hidden className="h-4 w-4 text-zinc-400" /> 1 · Licencias de pago ({totalPago})
        </h2>
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Licencias de pedidos <strong>aún no pedidos a la editorial</strong> (🧾), agrupadas por editorial/libro.
            El informe es <strong>incremental</strong>: al descargarlo, esos pedidos quedan marcados y ya no vuelven a
            salir. Si luego llegan pedidos nuevos, solo saldrán esos.
          </p>
          <div className="mt-3">
            <Button variant="outline" onClick={marcarEnviados} cargando={sending} disabled={pendingTemplateCount === 0}>
              <Send aria-hidden />
              Marcar pasados a plantillas {pendingTemplateCount > 0 ? `(${pendingTemplateCount})` : ''}
            </Button>
          </div>
        </div>
        {rows.length === 0 ? (
          <Vacio className="mt-3" icono={<BookMarked />} titulo="No hay pedidos pendientes de procesar" />
        ) : (
          <div className="mt-3">
            <TablaLibros rows={rows} tipo="pago" onCambio={load} />
          </div>
        )}
      </section>

      <Aviso tono="info">
        Cuando la editorial conteste con los códigos, el paso siguiente es{' '}
        <Link href="/gestion/licencias/envios" className="font-semibold underline">
          Envío de licencias
        </Link>
        : allí se pegan y se le mandan a cada alumno.
      </Aviso>

      {/* 2 · Banco de libros (gratis) */}
      <section>
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-zinc-700 dark:text-zinc-300">
          <Gift aria-hidden className="h-4 w-4 text-zinc-400" /> 2 · Banco de libros · gratis ({totalBanco})
        </h2>
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Censo de lo que hace falta pedir para el banco de libros: cuántas licencias de cada libro y de cada
            curso. No sale de los pedidos (un alumno del banco las tiene aunque no entre nunca en el formulario):
            son <strong>alumnos BdL × libros del banco de su curso</strong>, resueltos por idioma.
          </p>
          <Aviso tono="aviso" className="mt-2">
            Este informe es el <strong>censo completo</strong>, no es incremental: sale todo, cada vez. Descárgalo una
            vez por campaña y vuelve a hacerlo solo si entra alumnado nuevo del banco (pidiendo entonces a la editorial
            únicamente la diferencia).
          </Aviso>
          {hayBilingues && sinLengua > 0 && (
            <Aviso tono="error" className="mt-2">
              Hay {pl(sinLengua, 'alumno', 'alumnos')} sin idioma asignado, y los libros que tienen las dos versiones se reparten
              con ese dato: sin él salen todos <strong>en castellano</strong>. Se pone clase a clase en{' '}
              <Link href="/gestion/licencias/lenguas" className="font-semibold underline">
                Idioma por clase
              </Link>
              .
            </Aviso>
          )}
          {bancoReportAt && (
            <p className="mt-3 text-xs text-zinc-500">
              Último CSV descargado: {new Date(bancoReportAt).toLocaleString('es-ES')}
            </p>
          )}
        </div>
        {bancoRows.length === 0 ? (
          <Vacio className="mt-3" icono={<Gift />} titulo="No hay licencias del banco de libros en esta campaña">
            Revisa que el catálogo tenga libros marcados como banco y que haya alumnado con banco de libros.
          </Vacio>
        ) : (
          <div className="mt-3">
            <TablaLibros rows={bancoRows} gratis tipo="banco" onCambio={load} />
          </div>
        )}
      </section>

      {/* Lo de antes de los Google Sheets, por si hace falta el fichero suelto */}
      <details className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium text-zinc-600 dark:text-zinc-300 [&::-webkit-details-marker]:hidden">
          <MoreHorizontal className="h-4 w-4" /> Otras opciones · descargar el CSV
        </summary>
        <div className="space-y-3 border-t border-zinc-100 px-4 py-3 dark:border-zinc-800">
          <p className="text-xs text-zinc-500">
            Los mismos datos en CSV, con el formato de las hojas del Excel de siempre. El de pago{' '}
            <strong>marca los pedidos</strong> al descargarlo, igual que el paso 3 de arriba: no hace falta usar los
            dos.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={procesarPago} cargando={processing} disabled={rows.length === 0}>
              <Download aria-hidden />
              CSV de pago y marcar {pedidosCount > 0 ? `(${pl(pedidosCount, 'pedido', 'pedidos')})` : ''}
            </Button>
            <Button variant="outline" onClick={procesarBanco} cargando={bancoProcessing} disabled={bancoRows.length === 0}>
              <Download aria-hidden />
              CSV del banco {totalBanco > 0 ? `(${pl(totalBanco, 'licencia', 'licencias')})` : ''}
            </Button>
          </div>
        </div>
      </details>
      {dialogo}
    </div>
  );
}

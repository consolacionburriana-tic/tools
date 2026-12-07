'use client';

// La pantalla del enlace de cobro que se le pasa a secretaría (sin login). Arriba, lo que se sube a
// Educamos y los informes, cada uno con si ya se ha descargado; debajo, la lista para comprobar:
// por alumno (con buscador y cursos) o por licencia. Todo sale de la misma foto (`InformeCobro`).
import { useMemo, useState } from 'react';
import { ChevronDown, Download, FileArchive, FileSpreadsheet, FileText, Search } from 'lucide-react';
import { Aviso } from '@/components/ui/aviso';
import { buttonVariants } from '@/components/ui/button';
import { Cifra, Cifras } from '@/components/ui/cifra';
import { Dato } from '@/components/ui/copiable';
import { Estado } from '@/components/ui/estado';
import { Filtro, Filtros } from '@/components/ui/filtro';
import { Input } from '@/components/ui/input';
import { Rotulo } from '@/components/ui/rotulo';
import { Segmentado } from '@/components/ui/segmentado';
import { Tarjeta, TarjetaCabecera } from '@/components/ui/tarjeta';
import { Vacio } from '@/components/ui/vacio';
import { normalize } from '@/lib/licencias';
import { cn } from '@/lib/utils';
import {
  alumnosDeCurso,
  claseDe,
  comprobaciones,
  cursosDelInforme,
  eurosC,
  fechaHoraCorta,
  fechaLarga,
  ficherosDelInforme,
  nombreCurso,
  porLicencia,
  resumenPorCurso,
  totalesInforme,
  type AlumnoCobro,
  type FicheroCobro,
  type InformeCobro,
} from '@/lib/licencias-cobro';

function FilaFichero({
  fichero,
  detalle,
  href,
  descargadoAt,
  onDescarga,
  principal,
}: {
  fichero: FicheroCobro;
  detalle: string;
  href: string;
  descargadoAt: string | null;
  onDescarga: () => void;
  principal?: boolean;
}) {
  const Icono = fichero.tipo === 'educamos-zip' ? FileArchive : fichero.tipo === 'pdf' ? FileText : FileSpreadsheet;
  const estado = descargadoAt ? (
    <Estado tono="ok">Descargado {fechaHoraCorta(new Date(descargadoAt))}</Estado>
  ) : (
    <Estado tono="neutro">Sin descargar</Estado>
  );
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <Icono aria-hidden className="size-5 shrink-0 text-zinc-400" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-zinc-900 dark:text-zinc-100">{fichero.titulo}</p>
        <p className="text-sm text-zinc-500 tabular-nums dark:text-zinc-400">{detalle}</p>
        <div className="mt-1 sm:hidden">{estado}</div>
      </div>
      <div className="hidden shrink-0 sm:block">{estado}</div>
      <a
        href={href}
        download={fichero.nombre}
        onClick={onDescarga}
        className={cn(buttonVariants({ variant: principal ? 'default' : 'suave', size: 'sm' }), 'shrink-0')}
      >
        <Download aria-hidden /> Descargar
      </a>
    </li>
  );
}

function FichaAlumno({ a }: { a: AlumnoCobro }) {
  return (
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words text-zinc-900 dark:text-zinc-100">
            {a.apellidos}, {a.nombre}
          </p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {claseDe(a)} · {a.licencias.length} {a.licencias.length === 1 ? 'licencia' : 'licencias'}
            {!a.educamosId && <span className="font-medium text-amber-700 dark:text-amber-300"> · sin ID de Educamos</span>}
          </p>
        </div>
        <span className="shrink-0 font-semibold whitespace-nowrap text-zinc-900 tabular-nums dark:text-zinc-100">{eurosC(a.centimos)}</span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-zinc-400 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-3 px-4 pb-4">
        <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {a.licencias.map((l, i) => (
            <li key={`${l.cod}-${i}`} className="flex items-center gap-3 px-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="break-words text-zinc-900 dark:text-zinc-100">{l.asignatura}</p>
                <p className="wrap-anywhere text-zinc-500 dark:text-zinc-400">{[l.editorial, l.cod].filter(Boolean).join(' · ')}</p>
              </div>
              <span className="shrink-0 whitespace-nowrap text-zinc-700 tabular-nums dark:text-zinc-300">{eurosC(l.centimos)}</span>
            </li>
          ))}
          <li className="flex items-center justify-between bg-zinc-50 px-3 py-2 text-sm font-semibold dark:bg-zinc-800/50">
            <span className="text-zinc-700 dark:text-zinc-300">Total</span>
            <span className="text-zinc-900 tabular-nums dark:text-zinc-100">{eurosC(a.centimos)}</span>
          </li>
        </ul>
        {!a.educamosId && (
          <Aviso tono="aviso">Sin ID de Educamos: no va en el fichero, hay que cobrarle a mano.</Aviso>
        )}
        <div className="grid gap-x-6 sm:grid-cols-2 [&>*]:min-w-0">
          {a.educamosId && <Dato etiqueta="ID de Educamos" valor={a.educamosId} mono />}
          <Dato etiqueta="Código de alumno" valor={a.codAlu} mono />
        </div>
      </div>
    </details>
  );
}

export function CobroSecretaria({
  token,
  informe,
  caducaAt,
  descargas,
}: {
  token: string;
  informe: InformeCobro;
  caducaAt: string;
  descargas: Record<string, string | null>;
}) {
  const [bajados, setBajados] = useState(descargas);
  const [vista, setVista] = useState<'alumnos' | 'licencias'>('alumnos');
  const [busca, setBusca] = useState('');
  const [curso, setCurso] = useState<string | null>(null);

  const ficheros = useMemo(() => ficherosDelInforme(informe), [informe]);
  const resumen = useMemo(() => resumenPorCurso(informe), [informe]);
  const totales = useMemo(() => totalesInforme(informe), [informe]);
  const comp = useMemo(() => comprobaciones(informe), [informe]);
  const cursos = useMemo(() => cursosDelInforme(informe), [informe]);
  const licencias = useMemo(() => porLicencia(informe), [informe]);

  const marcar = (ids: string[]) => {
    const ahora = new Date().toISOString();
    setBajados((b) => ({ ...b, ...Object.fromEntries(ids.map((id) => [id, ahora])) }));
  };
  const href = (f: FicheroCobro) => `/api/licencias/cobro/${token}/${encodeURIComponent(f.id)}`;

  const visibles = useMemo(() => {
    const q = normalize(busca);
    const lista = (curso ? [curso] : cursos).flatMap((c) => alumnosDeCurso(informe, c));
    if (!q) return lista;
    return lista.filter((a) =>
      normalize(`${a.apellidos} ${a.nombre} ${a.nombre} ${a.apellidos} ${a.codAlu} ${a.educamosId ?? ''} ${claseDe(a)}`).includes(q),
    );
  }, [busca, curso, cursos, informe]);

  const zip = ficheros.find((f) => f.tipo === 'educamos-zip')!;
  const porCurso = ficheros.filter((f) => f.tipo === 'educamos');
  const informes = ficheros.filter((f) => f.tipo === 'xlsx' || f.tipo === 'pdf');
  const problemas = comp.sinIdEducamos.length + comp.descuadres.length + comp.idsRepetidos.length;

  return (
    <div className="space-y-6">
      <Cifras className="sm:grid-cols-3">
        <Cifra etiqueta="Alumnos" valor={totales.alumnos} />
        <Cifra etiqueta="Licencias" valor={totales.licencias} />
        <Cifra etiqueta="Importe total" valor={eurosC(totales.centimos)} className="col-span-2 sm:col-span-1" />
      </Cifras>

      {problemas > 0 ? (
        <Aviso tono="aviso" titulo="Hay cosas que revisar">
          <ul className="list-disc space-y-1 pl-4">
            {comp.sinIdEducamos.length > 0 && (
              <li>
                Sin ID de Educamos (no van en los ficheros, hay que cobrarles a mano):{' '}
                {comp.sinIdEducamos.map((a) => `${a.apellidos}, ${a.nombre} (${claseDe(a)}, ${eurosC(a.centimos)})`).join('; ')}.
              </li>
            )}
            {comp.descuadres.length > 0 && (
              <li>Pedidos cuyas licencias no suman el total: {comp.descuadres.map((a) => `${a.apellidos}, ${a.nombre}`).join('; ')}.</li>
            )}
            {comp.idsRepetidos.length > 0 && <li>IDs de Educamos repetidos: {comp.idsRepetidos.join(', ')}.</li>}
          </ul>
        </Aviso>
      ) : (
        <Aviso tono="ok">Todo cuadra: todos tienen ID de Educamos, ningún ID se repite y cada pedido suma lo que dicen sus licencias.</Aviso>
      )}

      <Tarjeta as="section" aria-labelledby="sec-educamos">
        <TarjetaCabecera id="sec-educamos" titulo="Para subir a Educamos" descripcion="Un .xlsx por curso, sin cabecera: columna E, ID de Educamos; columna F, importe." />
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          <FilaFichero
            fichero={zip}
            detalle={`${porCurso.length} ficheros · ${eurosC(totales.centimos)}`}
            href={href(zip)}
            descargadoAt={bajados[zip.id] ?? null}
            onDescarga={() => marcar([zip.id, ...porCurso.map((f) => f.id)])}
            principal
          />
          {porCurso.map((f) => {
            const r = resumen.find((x) => x.curso === f.curso);
            const filas = r ? r.alumnos - r.sinId : 0;
            return (
              <FilaFichero
                key={f.id}
                fichero={f}
                detalle={`${filas} ${filas === 1 ? 'fila' : 'filas'} · ${eurosC(r?.centimos ?? 0)}`}
                href={href(f)}
                descargadoAt={bajados[f.id] ?? null}
                onDescarga={() => marcar([f.id])}
              />
            );
          })}
        </ul>
      </Tarjeta>

      <Tarjeta as="section" aria-labelledby="sec-informes">
        <TarjetaCabecera id="sec-informes" titulo="Informes para comprobar" />
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {informes.map((f) => (
            <FilaFichero
              key={f.id}
              fichero={f}
              detalle={f.tipo === 'pdf' ? 'Ficha de cada alumno, curso a curso, con índice' : 'Por alumno, una hoja por curso, por licencia y lo que va a Educamos'}
              href={href(f)}
              descargadoAt={bajados[f.id] ?? null}
              onDescarga={() => marcar([f.id])}
            />
          ))}
        </ul>
      </Tarjeta>

      <section aria-labelledby="sec-lista" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Rotulo id="sec-lista">Comprobar</Rotulo>
          <Segmentado
            etiqueta="Ver por"
            valor={vista}
            onChange={setVista}
            opciones={[
              { valor: 'alumnos', etiqueta: 'Por alumno', cuenta: totales.alumnos },
              { valor: 'licencias', etiqueta: 'Por licencia', cuenta: licencias.length },
            ]}
          />
        </div>

        {vista === 'alumnos' ? (
          <>
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
              <Input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Nombre, apellidos, código o ID de Educamos"
                enterKeyHint="search"
                autoCorrect="off"
                spellCheck={false}
                aria-label="Buscar alumno"
                className="pl-9"
              />
            </div>
            <Filtros etiqueta="Curso">
              <Filtro activo={curso === null} onClick={() => setCurso(null)} cuenta={totales.alumnos}>
                Todos
              </Filtro>
              {resumen.map((r) => (
                <Filtro key={r.curso} activo={curso === r.curso} onClick={() => setCurso(curso === r.curso ? null : r.curso)} cuenta={r.alumnos}>
                  {nombreCurso(r.curso)}
                </Filtro>
              ))}
            </Filtros>
            {visibles.length === 0 ? (
              <Vacio titulo="Nadie coincide con la búsqueda" />
            ) : (
              <Tarjeta>
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {visibles.map((a) => (
                    <FichaAlumno key={a.id} a={a} />
                  ))}
                </div>
                <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-4 py-3 text-sm font-semibold dark:border-zinc-800 dark:bg-zinc-800/50">
                  <span className="text-zinc-700 dark:text-zinc-300">
                    {visibles.length} {visibles.length === 1 ? 'alumno' : 'alumnos'}
                  </span>
                  <span className="text-zinc-900 tabular-nums dark:text-zinc-100">{eurosC(visibles.reduce((n, a) => n + a.centimos, 0))}</span>
                </div>
              </Tarjeta>
            )}
          </>
        ) : (
          <Tarjeta className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="border-b border-zinc-100 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium">Editorial</th>
                  <th className="px-4 py-2.5 text-left font-medium">Licencia</th>
                  <th className="px-4 py-2.5 text-left font-medium">Curso</th>
                  <th className="px-4 py-2.5 text-right font-medium">Precio</th>
                  <th className="px-4 py-2.5 text-right font-medium">Uds</th>
                  <th className="px-4 py-2.5 text-right font-medium">Importe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 tabular-nums dark:divide-zinc-800">
                {licencias.map((l, i) => (
                  <tr key={`${l.curso}-${l.cod}-${l.precioCentimos}`} className={cn(i > 0 && licencias[i - 1].editorial === l.editorial && 'text-zinc-700 dark:text-zinc-300')}>
                    <td className="px-4 py-2 font-medium text-zinc-900 dark:text-zinc-100">
                      {i === 0 || licencias[i - 1].editorial !== l.editorial ? l.editorial || '—' : ''}
                    </td>
                    <td className="px-4 py-2">
                      <span className="text-zinc-900 dark:text-zinc-100">{l.asignatura}</span>
                      <span className="block text-zinc-500 dark:text-zinc-400">{l.cod}</span>
                    </td>
                    <td className="px-4 py-2 text-zinc-700 dark:text-zinc-300">{nombreCurso(l.curso)}</td>
                    <td className="px-4 py-2 text-right text-zinc-700 dark:text-zinc-300">{eurosC(l.precioCentimos)}</td>
                    <td className="px-4 py-2 text-right font-semibold text-zinc-900 dark:text-zinc-100">{l.unidades}</td>
                    <td className="px-4 py-2 text-right text-zinc-900 dark:text-zinc-100">{eurosC(l.centimos)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-zinc-200 bg-zinc-50 font-semibold tabular-nums dark:border-zinc-800 dark:bg-zinc-800/50">
                <tr>
                  <td colSpan={4} className="px-4 py-2.5 text-zinc-700 dark:text-zinc-300">
                    Total
                  </td>
                  <td className="px-4 py-2.5 text-right text-zinc-900 dark:text-zinc-100">{totales.licencias}</td>
                  <td className="px-4 py-2.5 text-right text-zinc-900 dark:text-zinc-100">{eurosC(totales.centimos)}</td>
                </tr>
              </tfoot>
            </table>
          </Tarjeta>
        )}
      </section>

      <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
        Disponible hasta el {fechaLarga(new Date(caducaAt))} · Contiene datos personales del alumnado: no lo reenvíes.
      </p>
    </div>
  );
}

'use client';

// Pegar los códigos que ha mandado la editorial y casarlos con los alumnos, EN ORDEN.
// Es el paso que David hace cada vez que llega un Excel, así que manda la velocidad: abrir,
// pegar, mirar la vista previa, confirmar.

import { useMemo, useRef, useState } from 'react';
import { ArrowRight, FileSpreadsheet } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Aviso } from '@/components/ui/aviso';
import { Button } from '@/components/ui/button';
import { Casilla, CasillaFila } from '@/components/ui/casilla';
import { Estado } from '@/components/ui/estado';
import { Segmentado } from '@/components/ui/segmentado';
import { Textarea } from '@/components/ui/textarea';
import { haptic } from '@/lib/haptics';
import { plural as pl } from '@/lib/texto';
import { analizarPegado, codigosDeColumna, duplicadosEn, emparejar } from '@/lib/licencias-codigos';
import { claveLibro } from '@/lib/licencias-exports';
import { cursoLabel } from '@/lib/licencias';
import { librosDistintos, type LicenciaFila, type TipoLicencia } from '@/lib/licencias-envios';

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  tipo: TipoLicencia;
  /** Las licencias sin código que se ven ahora mismo, EN EL ORDEN DE LA TABLA. */
  candidatas: LicenciaFila[];
  onHecho: () => void | Promise<void>;
}

export function EnviosAsignar({ abierto, onCerrar, tipo, candidatas, onHecho }: Props) {
  const [texto, setTexto] = useState('');
  const [columna, setColumna] = useState<number | null>(null);
  const [excluidos, setExcluidos] = useState<Set<string>>(new Set());
  const [guardarSobrantes, setGuardarSobrantes] = useState(true);
  const [descartarResto, setDescartarResto] = useState(false);
  const [mezclaOk, setMezclaOk] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [leyendo, setLeyendo] = useState(false);
  const inputFichero = useRef<HTMLInputElement>(null);

  const analisis = useMemo(() => analizarPegado(texto), [texto]);
  // La columna la elige el analizador y se puede cambiar a mano; `codigosDeColumna` es la
  // MISMA función en los dos casos, así que el descarte de cabeceras no depende de por dónde
  // se haya llegado (pegado, Excel o columna forzada).
  const columnaUsada = columna ?? analisis.columnaSugerida;
  const codigos = useMemo(
    () => codigosDeColumna(analisis.columnas, columnaUsada),
    [analisis.columnas, columnaUsada],
  );

  const huecos = useMemo(() => candidatas.filter((c) => !excluidos.has(c.id)), [candidatas, excluidos]);
  const duplicados = useMemo(() => duplicadosEn(codigos), [codigos]);
  const resultado = useMemo(() => emparejar(huecos, codigos), [huecos, codigos]);
  const libros = useMemo(() => librosDistintos(huecos), [huecos]);
  const mezcla = libros.length > 1;
  const libroUnico = huecos[0] && !mezcla ? { curso: huecos[0].curso, cod: huecos[0].cod } : null;

  function reset() {
    setTexto('');
    setColumna(null);
    setExcluidos(new Set());
    setMezclaOk(false);
  }

  async function leerExcel(fichero: File) {
    setLeyendo(true);
    try {
      const form = new FormData();
      form.append('fichero', fichero);
      const res = await fetch('/api/licencias/admin/licencias/leer-excel', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? 'No se ha podido leer el fichero');
        return;
      }
      setTexto((data.codigos as string[]).join('\n'));
      setColumna(null);
      toast.success(`${pl(data.codigos.length, 'código leído', 'códigos leídos')} de «${data.hoja}»`);
    } finally {
      setLeyendo(false);
      if (inputFichero.current) inputFichero.current.value = '';
    }
  }

  async function asignar() {
    if (mezcla && !mezclaOk) return;
    setGuardando(true);
    try {
      const res = await fetch('/api/licencias/admin/licencias/asignar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo,
          parejas: resultado.parejas.map((p) => ({ licenciaId: p.hueco.id, codigo: p.codigo })),
          sobrantes:
            guardarSobrantes && libroUnico
              ? resultado.sobrantes.map((codigo) => ({ curso: libroUnico.curso, cod: libroUnico.cod, codigo }))
              : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? 'No se han podido asignar');
        return;
      }
      if (descartarResto && resultado.sinCodigo.length) {
        await fetch('/api/licencias/admin/licencias/descartar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ids: resultado.sinCodigo.map((h) => h.id),
            motivo: 'sin licencia en esta tanda',
          }),
        });
      }
      haptic.success();
      const partes = [pl(data.asignadas, 'asignada', 'asignadas')];
      if (data.sobrantesGuardados) partes.push(`${data.sobrantesGuardados} a sobrantes`);
      if (data.yaExistian?.length) partes.push(`${data.yaExistian.length} ya estaban puestas`);
      toast.success(partes.join(' · '));
      if (data.yaExistian?.length) {
        toast.warning(
          `Códigos que ya estaban en la campaña: ${data.yaExistian
            .slice(0, 3)
            .map((y: { codigo: string; alumno: string }) => `${y.codigo} → ${y.alumno}`)
            .join(', ')}${data.yaExistian.length > 3 ? '…' : ''}`,
          { duration: 10000 },
        );
      }
      reset();
      await onHecho();
      onCerrar();
    } finally {
      setGuardando(false);
    }
  }

  const puedeGuardar =
    resultado.parejas.length > 0 && !guardando && (!mezcla || mezclaOk) && duplicados.length === 0;

  return (
    <Dialog open={abierto} onOpenChange={(o) => (o ? null : onCerrar())}>
      <DialogContent className="max-h-[92dvh] w-full max-w-[min(64rem,calc(100%-2rem))] overflow-y-auto sm:max-w-[min(64rem,calc(100%-2rem))]">
        <DialogHeader>
          <DialogTitle>Pegar códigos de la editorial</DialogTitle>
        </DialogHeader>

        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          Se reparten <strong>en el orden en que se ven</strong> entre {candidatas.length === 1 ? 'el único alumno' : `los ${candidatas.length} alumnos`} sin código
          del filtro de ahora mismo. Quita la marca a quien no le toque (una optativa que no cursa) antes de pegar.
        </p>

        {mezcla && (
          <Aviso tono="aviso" titulo={`Ojo: el filtro mezcla ${libros.length} libros distintos.`}>
            Los códigos de una editorial son de un libro concreto; repartirlos entre varios le da a alguien la
            licencia de otra asignatura. Lo suyo es filtrar por libro y curso antes de pegar.
            <Casilla className="mt-1 pb-0 font-medium text-amber-950 dark:text-amber-100" marcada={mezclaOk} onCambio={setMezclaOk}>
              Sé lo que hago, repartir igualmente
            </Casilla>
          </Aviso>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Izquierda: de dónde salen los códigos */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="codigos-pegados" className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                Pega aquí la columna de códigos
              </label>
              <Button variant="outline" size="sm" cargando={leyendo} onClick={() => inputFichero.current?.click()}>
                <FileSpreadsheet aria-hidden />
                …o suelta el Excel
              </Button>
              <input
                ref={inputFichero}
                type="file"
                accept=".xls,.xlsx,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void leerExcel(f);
                }}
              />
            </div>
            <Textarea
              id="codigos-pegados"
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                setColumna(null);
              }}
              rows={14}
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              placeholder={'XQXN1YG7\nTK3QN5D7\nNBMLR7L7\n…'}
              className="max-h-[60dvh] min-h-72 font-mono"
            />

            {analisis.columnas[0] && analisis.columnas[0].length > 1 && (
              <div className="space-y-1.5">
                <p className="text-sm text-zinc-500">Has pegado varias columnas. ¿Cuál es la del código?</p>
                <Segmentado
                  etiqueta="Columna del código"
                  valor={String(columnaUsada)}
                  onChange={(v) => setColumna(Number(v))}
                  opciones={analisis.columnas[0].map((celda, i) => ({
                    valor: String(i),
                    etiqueta: <span className="font-mono">{celda?.slice(0, 14) || `col ${i + 1}`}</span>,
                  }))}
                />
              </div>
            )}

            {duplicados.length > 0 && (
              <Aviso tono="error" titulo="Hay códigos repetidos en lo que has pegado">
                <span className="block font-mono wrap-anywhere">{duplicados.map((d) => d.codigo).join(', ')}</span>
                Casi siempre es una selección de más en Excel: revísalo antes de guardar.
              </Aviso>
            )}
          </div>

          {/* Derecha: a quién le toca cada uno */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Estado tono="ok">{pl(resultado.parejas.length, 'casada', 'casadas')}</Estado>
              {resultado.sinCodigo.length > 0 && (
                <Estado tono="aviso">
                  {resultado.sinCodigo.length === 1 ? 'falta 1' : `faltan ${resultado.sinCodigo.length}`}
                </Estado>
              )}
              {resultado.sobrantes.length > 0 && (
                <Estado tono="info">
                  {resultado.sobrantes.length === 1 ? 'sobra 1' : `sobran ${resultado.sobrantes.length}`}
                </Estado>
              )}
            </div>

            <div className="max-h-72 overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-[13px]">
                <tbody>
                  {candidatas.map((c) => {
                    const pareja = resultado.parejas.find((p) => p.hueco.id === c.id);
                    const fuera = excluidos.has(c.id);
                    return (
                      <tr key={c.id} className="border-b last:border-0 dark:border-zinc-800">
                        <td className="w-10 py-1 pr-1 pl-3">
                          <CasillaFila
                            marcada={!fuera}
                            etiqueta={`Repartir un código a ${c.alumno}`}
                            onCambio={() =>
                              setExcluidos((prev) => {
                                const s = new Set(prev);
                                if (s.has(c.id)) s.delete(c.id);
                                else s.add(c.id);
                                return s;
                              })
                            }
                          />
                        </td>
                        <td className={`px-1 py-1.5 ${fuera ? 'text-zinc-300 line-through dark:text-zinc-600' : ''}`}>
                          {c.alumno}
                          <span className="ml-1 text-xs text-zinc-500">
                            {cursoLabel(c.curso)}
                            {c.letra ? ` ${c.letra}` : ''}
                            {mezcla ? ` · ${c.asignatura}` : ''}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono text-xs">
                          {pareja ? (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              <ArrowRight className="mr-1 inline h-3 w-3" />
                              {pareja.codigo}
                            </span>
                          ) : (
                            <span className="text-zinc-300 dark:text-zinc-600">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {resultado.sobrantes.length > 0 && (
              <Casilla
                className="text-zinc-600 dark:text-zinc-300"
                marcada={guardarSobrantes && Boolean(libroUnico)}
                disabled={!libroUnico}
                onCambio={setGuardarSobrantes}
              >
                {resultado.sobrantes.length === 1 ? 'Guardar el que sobra' : `Guardar los ${resultado.sobrantes.length} que sobran`}{' '}
                en <strong>Sobrantes</strong>
                {libroUnico ? ` (${huecos[0].asignatura} · ${cursoLabel(libroUnico.curso)})` : ''}
                {!libroUnico && ' — hace falta filtrar por un solo libro para saber de cuál son'}
              </Casilla>
            )}

            {resultado.sinCodigo.length > 0 && (
              <Casilla className="text-zinc-600 dark:text-zinc-300" marcada={descartarResto} onCambio={setDescartarResto}>
                {resultado.sinCodigo.length === 1
                  ? 'Marcar al que se queda sin código como'
                  : `Marcar a los ${resultado.sinCodigo.length} que se quedan sin código como`}{' '}
                <strong>«no le toca»</strong>, para que {resultado.sinCodigo.length === 1 ? 'deje' : 'dejen'} de contar
                como que faltan (se puede deshacer)
              </Casilla>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button onClick={asignar} cargando={guardando} disabled={!puedeGuardar}>
            Asignar {pl(resultado.parejas.length, 'código', 'códigos')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Exportado solo para que la pantalla pueda etiquetar un libro igual que aquí. */
export function etiquetaLibro(f: LicenciaFila): string {
  return `${f.asignatura} · ${cursoLabel(f.curso)} (${claveLibro(f.curso, f.cod)})`;
}

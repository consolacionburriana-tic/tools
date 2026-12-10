'use client';

// Licencias del profesorado (Fase 5b de docs/11-licencias-v2.md). Se usan MUY poco —unas pocas
// por curso—, así que esto no es la hoja de cálculo del alumnado sino lo más corto posible:
// «pego las licencias y pam, esta para este profe, esta para este» (David). Arriba se pega y se
// reparte; abajo queda lo anotado, con el código copiable de un toque y el botón de mandárselo.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ClipboardPaste, Mail, Trash2, UserRound, X } from 'lucide-react';
import { toast } from 'sonner';
import { haptic } from '@/lib/haptics';
import { plural as pl } from '@/lib/texto';
import { useConfirmar } from '@/components/ui/confirmar';
import { Aviso } from '@/components/ui/aviso';
import { Button } from '@/components/ui/button';
import { Campo } from '@/components/ui/campo';
import { Copiable } from '@/components/ui/copiable';
import { Estado } from '@/components/ui/estado';
import { Input } from '@/components/ui/input';
import { EnCurso } from '@/components/ui/progreso';
import { Textarea } from '@/components/ui/textarea';
import { Vacio } from '@/components/ui/vacio';
import {
  analizarPegadoProfes,
  filtrarProfes,
  type ConflictoCodigo,
  type LicenciaProfeFila,
  type ProfeOpcion,
} from '@/lib/licencias-profes';

const URL_API = '/api/licencias/admin/licencias/profes';

async function post(body: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const res = await fetch(URL_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) toast.error((data.error as string) ?? 'No se ha podido');
  return { ok: res.ok, data };
}

/** Un botón con el profe puesto; al tocarlo, un buscador. Sirve igual para iPad que con teclado. */
function SelectorProfe({
  profes,
  valor,
  onElegir,
  disabled,
}: {
  profes: ProfeOpcion[];
  valor: string | null;
  onElegir: (id: string | null) => void;
  disabled?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [termino, setTermino] = useState('');
  const actual = profes.find((p) => p.id === valor);
  const encontrados = useMemo(() => filtrarProfes(profes, termino).slice(0, 8), [profes, termino]);

  const elegir = (id: string | null) => {
    haptic.tap();
    onElegir(id);
    setAbierto(false);
    setTermino('');
  };

  if (!abierto) {
    return (
      <Button
        variant={actual ? 'suave' : 'outline'}
        size="sm"
        partir
        disabled={disabled}
        onClick={() => setAbierto(true)}
        className={actual ? 'font-medium' : 'border-dashed text-zinc-600 dark:text-zinc-300'}
      >
        <UserRound aria-hidden />
        {actual?.nombre ?? 'Elegir profe…'}
      </Button>
    );
  }

  return (
    <div className="relative w-64 max-w-full">
      <div className="flex items-center gap-1">
        <Input
          buscar
          autoFocus
          aria-label="Buscar profe"
          className="h-10"
          value={termino}
          onChange={(e) => setTermino(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setAbierto(false);
            if (e.key === 'Enter' && encontrados[0]) elegir(encontrados[0].id);
          }}
          placeholder="Busca por nombre o correo"
        />
        <Button variant="ghost" size="icon-sm" onClick={() => setAbierto(false)} aria-label="Cerrar el buscador">
          <X aria-hidden />
        </Button>
      </div>
      <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
        {encontrados.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => elegir(p.id)}
              className="block min-h-10 w-full px-3 py-1.5 text-left text-sm outline-none hover:bg-zinc-50 focus-visible:bg-zinc-100 dark:hover:bg-zinc-800 dark:focus-visible:bg-zinc-800"
            >
              {p.nombre}
              {p.email && <span className="block text-xs wrap-anywhere text-zinc-500">{p.email}</span>}
            </button>
          </li>
        ))}
        {encontrados.length === 0 && <li className="px-3 py-1.5 text-sm text-zinc-500">Nadie con ese nombre</li>}
        {valor && (
          <li className="border-t border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => elegir(null)}
              className="block min-h-10 w-full px-3 py-1.5 text-left text-sm text-zinc-600 outline-none hover:bg-zinc-50 focus-visible:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:focus-visible:bg-zinc-800"
            >
              Quitar el profe
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}

function fecha(d: string) {
  return new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function EnviosProfes() {
  const { confirmar, dialogo } = useConfirmar();
  const [filas, setFilas] = useState<LicenciaProfeFila[]>([]);
  const [profes, setProfes] = useState<ProfeOpcion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [texto, setTexto] = useState('');
  const [libro, setLibro] = useState('');
  /** Profe elegido para cada código pegado (sin clave = sin profe todavía). */
  const [reparto, setReparto] = useState<Record<string, string | null>>({});
  const [conflictos, setConflictos] = useState<ConflictoCodigo[]>([]);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const res = await fetch(URL_API);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? 'No se han podido cargar');
        return;
      }
      setFilas(data.filas ?? []);
      setProfes(data.profes ?? []);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const pegado = useMemo(() => analizarPegadoProfes(texto), [texto]);
  const conProfe = pegado.codigos.filter((c) => reparto[c]).length;

  async function guardar() {
    if (pegado.codigos.length === 0) return;
    setOcupado('guardar');
    try {
      const { ok, data } = await post({
        accion: 'guardar',
        items: pegado.codigos.map((codigo) => ({ codigo, eduTeacherId: reparto[codigo] ?? null })),
        libro: libro.trim() || null,
      });
      if (!ok) return;
      const creadas = Number(data.creadas ?? 0);
      const choques = (data.conflictos as ConflictoCodigo[]) ?? [];
      setConflictos(choques);
      if (creadas) {
        haptic.success();
        toast.success(pl(creadas, 'licencia anotada', 'licencias anotadas'));
      }
      if (choques.length) {
        haptic.warning();
        toast.warning(
          choques.length === 1
            ? '1 código ya estaba en la campaña: no se ha tocado'
            : `${choques.length} códigos ya estaban en la campaña: no se han tocado`,
        );
      }
      setTexto('');
      setReparto({});
      await cargar();
    } finally {
      setOcupado(null);
    }
  }

  async function editar(fila: LicenciaProfeFila, eduTeacherId: string | null) {
    setOcupado(fila.id);
    try {
      const { ok } = await post({ accion: 'editar', id: fila.id, eduTeacherId });
      if (ok) await cargar();
    } finally {
      setOcupado(null);
    }
  }

  async function enviar(fila: LicenciaProfeFila) {
    const si = await confirmar(
      fila.enviadoAt
        ? {
            titulo: `¿Mandárselo otra vez a ${fila.email}?`,
            descripcion: `Ya se le mandó el ${fecha(fila.enviadoAt)} a ${fila.enviadoA}.`,
            boton: 'Mandar otra vez',
            peligro: false,
          }
        : {
            titulo: `¿Mandar el código ${fila.codigo} a ${fila.profe}?`,
            descripcion: `Le llega a ${fila.email}.`,
            boton: 'Mandar código',
            peligro: false,
          },
    );
    if (!si) return;
    setOcupado(fila.id);
    try {
      const { ok } = await post({ accion: 'enviar', id: fila.id });
      if (ok) {
        haptic.success();
        toast.success(`Enviada a ${fila.email}`);
        await cargar();
      } else haptic.warning();
    } finally {
      setOcupado(null);
    }
  }

  async function quitar(fila: LicenciaProfeFila) {
    const si = await confirmar({
      titulo: `¿Quitar la licencia ${fila.codigo}${fila.profe ? ` de ${fila.profe}` : ''}?`,
      descripcion: 'No se puede deshacer.',
      boton: 'Quitar licencia',
    });
    if (!si) return;
    setOcupado(fila.id);
    try {
      const { ok } = await post({ accion: 'borrar', ids: [fila.id] });
      if (ok) {
        toast.success('Quitada');
        await cargar();
      }
    } finally {
      setOcupado(null);
    }
  }

  if (cargando) {
    return <EnCurso texto="Cargando las licencias del profesorado…" />;
  }

  return (
    <div className="space-y-4">
      {/* ── Pegar y repartir ── */}
      <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <ClipboardPaste aria-hidden className="h-4 w-4" /> Anotar licencias de profes
          </p>
          <p className="text-sm text-zinc-500">
            Pega los códigos (uno por línea, o la columna del Excel), dile a cada uno de quién es y guarda. Si aún
            no sabes de quién es, guárdalo sin profe y se lo pones luego.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Textarea
            aria-label="Códigos de las licencias"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={4}
            spellCheck={false}
            autoCapitalize="none"
            autoCorrect="off"
            placeholder={'XQXN1YG7\nCGJC-CDAF-S9S4-UWRR'}
            className="font-mono"
          />
          <Campo etiqueta="Libro" id="profes-libro" opcional ayuda="Sale en el correo al profe. Vale para todos los pegados.">
            <Input
              id="profes-libro"
              value={libro}
              onChange={(e) => setLibro(e.target.value)}
              maxLength={120}
              placeholder="Inglés 3ºESO · guía docente"
            />
          </Campo>
        </div>

        {pegado.repetidos.length > 0 && (
          <Aviso tono="aviso" titulo="Venían repetidos y se quedan una vez">
            <span className="block font-mono wrap-anywhere">
              {pegado.repetidos.map((r) => `${r.codigo} (×${r.veces})`).join(', ')}
            </span>
          </Aviso>
        )}

        {pegado.codigos.length > 0 && (
          <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-100 dark:divide-zinc-800 dark:border-zinc-800">
            {pegado.codigos.map((codigo) => (
              <div key={codigo} className="flex flex-wrap items-center gap-2 px-3 py-1.5">
                <code className="min-w-[10rem] font-mono text-sm wrap-anywhere">{codigo}</code>
                <span aria-hidden className="text-zinc-400">→</span>
                <SelectorProfe
                  profes={profes}
                  valor={reparto[codigo] ?? null}
                  onElegir={(id) => setReparto((r) => ({ ...r, [codigo]: id }))}
                />
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto text-sm text-zinc-500 tabular-nums">
            {pegado.codigos.length === 0
              ? 'Nada pegado todavía'
              : `${pl(pegado.codigos.length, 'código', 'códigos')} · ${conProfe} con profe`}
          </p>
          <Button
            disabled={pegado.codigos.length === 0 || ocupado !== null}
            cargando={ocupado === 'guardar'}
            onClick={() => void guardar()}
          >
            <Check aria-hidden />
            Guardar
          </Button>
        </div>

        {conflictos.length > 0 && (
          <Aviso tono="aviso" titulo="Estos no se han guardado porque ya estaban en la campaña:">
            <ul className="mt-1 list-disc pl-4">
              {conflictos.map((c) => (
                <li key={c.codigo} className="wrap-anywhere">
                  <code className="font-mono">{c.codigo}</code> {c.donde}
                </li>
              ))}
            </ul>
          </Aviso>
        )}
      </div>

      {/* ── Lo anotado ── */}
      {filas.length === 0 ? (
        <Vacio icono={<UserRound />} titulo="Todavía no hay ninguna licencia de profe anotada" />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="bg-zinc-50 text-left text-xs text-zinc-500 dark:bg-zinc-800/50">
              <tr>
                <th className="px-3 py-2">Profe</th>
                <th className="px-3 py-2">Libro</th>
                <th className="px-3 py-2">Código</th>
                <th className="px-3 py-2">Estado</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id} className="border-t border-zinc-100 align-middle dark:border-zinc-800">
                  <td className="px-3 py-1.5">
                    <SelectorProfe
                      profes={profes}
                      valor={f.eduTeacherId}
                      disabled={ocupado === f.id}
                      onElegir={(id) => void editar(f, id)}
                    />
                  </td>
                  <td className="px-3 py-1.5 text-xs text-zinc-600 dark:text-zinc-300">{f.libro || '—'}</td>
                  <td className="px-3 py-1.5">
                    <Copiable valor={f.codigo} mono etiqueta="Código" />
                  </td>
                  <td className="px-3 py-1.5 text-xs">
                    {f.enviadoAt ? (
                      <>
                        <Estado tono="ok">Enviada {fecha(f.enviadoAt)}</Estado>
                        {f.enviadoA && <span className="mt-0.5 block wrap-anywhere text-zinc-500">a {f.enviadoA}</span>}
                      </>
                    ) : (
                      <Estado tono="neutro">Sin enviar</Estado>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-1.5 text-right">
                    <span className="inline-flex items-center gap-1">
                      <Button
                        variant="suave"
                        size="sm"
                        disabled={!f.eduTeacherId || !f.email || ocupado !== null}
                        cargando={ocupado === f.id}
                        onClick={() => void enviar(f)}
                      >
                        <Mail aria-hidden />
                        {f.enviadoAt ? 'Reenviar' : 'Enviar al profe'}
                      </Button>
                      <Button
                        variant="destructive"
                        size="icon-sm"
                        disabled={ocupado !== null}
                        onClick={() => void quitar(f)}
                        aria-label={`Quitar la licencia ${f.codigo}`}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </span>
                    {f.eduTeacherId && !f.email && (
                      <span className="mt-0.5 block text-xs text-zinc-500">Este profe no tiene correo</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dialogo}
    </div>
  );
}

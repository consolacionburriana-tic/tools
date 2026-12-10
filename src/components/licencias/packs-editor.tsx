'use client';

import { useEffect, useState } from 'react';
import { Check, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { CURSOS_FORM } from '@/lib/licencias';
import { Button } from '@/components/ui/button';
import { Estado } from '@/components/ui/estado';
import { Filtro, Filtros } from '@/components/ui/filtro';
import { Input } from '@/components/ui/input';
import { Selector } from '@/components/ui/selector';
import { Casilla } from '@/components/ui/casilla';

interface Book {
  cod: string;
  asignatura: string;
  lengua: string | null;
  bancoLibros: boolean;
  precio: string | null;
}
interface Pack {
  name: string;
  selectionMode: string;
  bookCods: string[];
}

const MODES = [
  { value: 'todos', label: 'Todos (recomendado)' },
  { value: 'one', label: 'Elige uno' },
  { value: 'one_or_none', label: 'Elige uno o ninguno' },
  { value: 'free', label: 'Libre' },
];

export function PacksEditor() {
  const [curso, setCurso] = useState('');
  const [books, setBooks] = useState<Book[]>([]);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!curso) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al montar/cambiar el filtro: el spinner tiene que encenderse aquí
    setLoading(true);
    setSaved(false);
    fetch(`/api/licencias/admin/packs?curso=${encodeURIComponent(curso)}`)
      .then((r) => r.json())
      .then((d) => {
        setBooks(d.books ?? []);
        setPacks((d.packs ?? []).map((p: Pack) => ({ name: p.name, selectionMode: p.selectionMode, bookCods: p.bookCods ?? [] })));
      })
      .finally(() => setLoading(false));
  }, [curso]);

  function update(i: number, patch: Partial<Pack>) {
    setPacks((prev) => prev.map((p, j) => (j === i ? { ...p, ...patch } : p)));
    setSaved(false);
  }
  function toggleBook(i: number, cod: string) {
    setPacks((prev) =>
      prev.map((p, j) => {
        if (j !== i) return p;
        const has = p.bookCods.includes(cod);
        return { ...p, bookCods: has ? p.bookCods.filter((c) => c !== cod) : [...p.bookCods, cod] };
      }),
    );
    setSaved(false);
  }
  function addPack() {
    setPacks((prev) => [...prev, { name: `Pack ${prev.length + 1}`, selectionMode: 'todos', bookCods: [] }]);
    setSaved(false);
  }
  function removePack(i: number) {
    setPacks((prev) => prev.filter((_, j) => j !== i));
    setSaved(false);
  }
  async function save() {
    setSaving(true);
    try {
      const res = await fetch('/api/licencias/admin/packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ curso, packs }),
      });
      if (res.ok) setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <p className="mb-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">Curso</p>
      <Filtros etiqueta="Curso">
        {CURSOS_FORM.map((c) => (
          <Filtro key={c.value} activo={curso === c.value} onClick={() => setCurso(c.value)}>
            {c.label}
          </Filtro>
        ))}
      </Filtros>

      {loading && (
        <p className="mt-6 flex items-center gap-2 text-sm text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </p>
      )}

      {curso && !loading && (
        <div className="mt-6 space-y-4">
          {packs.length === 0 && (
            <p className="text-sm text-zinc-500">
              Sin packs para {curso}. Las familias verán la lista de licencias sin agrupar. Crea packs para guiarlas.
            </p>
          )}

          {packs.map((p, i) => (
            <div key={i} className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={p.name}
                  onChange={(e) => update(i, { name: e.target.value })}
                  aria-label="Nombre del pack"
                  className="min-w-0 flex-1 basis-40 font-medium"
                />
                <Selector
                  value={p.selectionMode}
                  onChange={(e) => update(i, { selectionMode: e.target.value })}
                  aria-label="Cómo se elige"
                  className="w-auto min-w-52 flex-1 sm:flex-none"
                >
                  {MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </Selector>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removePack(i)}
                  aria-label={`Quitar el pack «${p.name}»`}
                  className="text-zinc-500 hover:bg-red-50 hover:text-red-700 dark:text-zinc-400 dark:hover:bg-red-500/10 dark:hover:text-red-300"
                >
                  <Trash2 />
                </Button>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {books.map((b) => {
                  const on = p.bookCods.includes(b.cod);
                  return (
                    <Casilla
                      key={b.cod}
                      marcada={on}
                      onCambio={() => toggleBook(i, b.cod)}
                      className={`min-h-11 gap-2 rounded-lg border px-3 ${
                        on ? 'border-blue-400 bg-blue-50 dark:bg-blue-500/10' : 'border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      <span className="flex items-baseline gap-2">
                        <span className="min-w-0 flex-1 break-words text-zinc-700 dark:text-zinc-200">{b.asignatura}</span>
                        <span className="shrink-0 text-xs text-zinc-500">{b.cod}</span>
                      </span>
                    </Casilla>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" onClick={addPack}>
              <Plus aria-hidden /> Añadir pack
            </Button>
            <Button type="button" onClick={save} cargando={saving}>
              {!saving && <Save aria-hidden />} Guardar packs
            </Button>
            {saved && (
              <Estado tono="ok" icono={<Check />}>
                Guardado
              </Estado>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

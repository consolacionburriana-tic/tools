'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BookOpen, CalendarClock, Check, ChevronLeft, ChevronRight, CircleX, Info, Languages, Link2, Loader2, TriangleAlert, type LucideIcon } from 'lucide-react';
import {
  type Candidate,
  type CatalogBook,
  baseCod,
  cursoLabel,
  euros,
} from '@/lib/licencias';
import { stepAnim } from '@/lib/motion';
import { haptic } from '@/lib/haptics';
import { COLEGIO } from '@/lib/colegio';
import { Input } from '@/components/ui/input';

interface Pack {
  name: string;
  selectionMode: string;
  bookCods: string[];
}

type Step = 'identify' | 'licenses' | 'review' | 'done';

interface Props {
  campaignName: string;
  deadline: string | null;
  noteText: string | null;
  processedBeforeStart: boolean;
  /** Token del magic link (`/licencias?t=tok_…`): identifica a la familia sin teclear nada. */
  tokenAcceso?: string | null;
}

interface SubmitResult {
  total: number;
  itemCount: number;
  emailStatus: string;
}

// Identidad estable para la lista vacía: `candidates` es un valor derivado y se usa
// como dependencia de un efecto, así que devolver un `[]` nuevo en cada render haría
// que ese efecto se re-ejecutase indefinidamente.
const SIN_CANDIDATOS: Candidate[] = [];

const isOptativa = (b: CatalogBook) => /optativa/i.test(b.asignatura);
const isValenciano = (lengua: string | null) => /valenc/i.test(lengua ?? '');

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6">
      {children}
    </div>
  );
}

function Back({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-ml-2 inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
    >
      <ChevronLeft className="h-4 w-4" /> Atrás
    </button>
  );
}

function BookCard({ book, on, onToggle }: { book: CatalogBook; on: boolean; onToggle: () => void }) {
  const opt = isOptativa(book);
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
        on
          ? opt
            ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/10'
            : 'border-blue-500 bg-blue-50 dark:bg-blue-500/10'
          : opt
            ? 'border-amber-300/70 dark:border-amber-700/50 bg-amber-50/40 dark:bg-amber-500/[0.04] hover:bg-amber-50 dark:hover:bg-amber-500/10'
            : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/50 hover:bg-zinc-50 dark:hover:bg-zinc-800'
      }`}
    >
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
          on
            ? opt
              ? 'border-amber-600 bg-amber-600 text-white'
              : 'border-blue-600 bg-blue-600 text-white'
            : 'border-zinc-300 dark:border-zinc-600'
        }`}
      >
        {on && <Check className="h-3.5 w-3.5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium break-words text-zinc-900 dark:text-zinc-100">{book.asignatura}</span>
          {opt && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              Optativa
            </span>
          )}
          {isValenciano(book.lengua) && (
            <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs font-medium text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
              Valencià
            </span>
          )}
        </span>
        <span className="block text-xs break-words text-zinc-500">
          {book.editorial}
          {book.nombreLibro ? ` · ${book.nombreLibro}` : ''}
        </span>
      </span>
      <span className="shrink-0 font-semibold whitespace-nowrap text-zinc-700 tabular-nums dark:text-zinc-200">
        {euros(parseFloat(book.precio || '0'))}
      </span>
    </button>
  );
}

/** Una línea de las notas del catálogo, con su icono de lucide delante (antes eran emojis). */
function Punto({ icono: Icono, children }: { icono: LucideIcon; children: React.ReactNode }) {
  return (
    <p className="flex gap-2">
      <Icono aria-hidden className="mt-0.5 size-4 shrink-0 opacity-70" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

export function LicenciasForm({ deadline, noteText, processedBeforeStart, tokenAcceso = null }: Props) {
  const [step, setStep] = useState<Step>('identify');
  // «Reducir movimiento» del sistema: la celebración final sale ya quieta.
  const quieto = useReducedMotion();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [curso, setCurso] = useState<string>(''); // curso del candidato elegido (para el catálogo)
  const [identificador, setIdentificador] = useState('');
  // Acceso por enlace: el token hace de identificador en todas las llamadas. Si el enlace ya
  // no vale (caducado/revocado) se descarta y la familia sigue con su DNI/NIA como siempre.
  const [token, setToken] = useState<string | null>(tokenAcceso);
  const [tokenInvalido, setTokenInvalido] = useState(false);
  const autoElegido = useRef(false);

  const [candidatosRecibidos, setCandidates] = useState<Candidate[]>([]);
  // Identificador cuyo resultado ya tenemos. Comparándolo con lo que hay escrito
  // ahora mismo sale, sin estado extra, si estamos esperando respuesta.
  const [buscadoPara, setBuscadoPara] = useState('');
  const [student, setStudent] = useState<Candidate | null>(null);

  const [catalog, setCatalog] = useState<CatalogBook[]>([]);
  const [bancoLibros, setBancoLibros] = useState(false);
  const [lenguaBase, setLenguaBase] = useState<string | null>(null);
  const [effCurso, setEffCurso] = useState('');
  const [packs, setPacks] = useState<Pack[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [email, setEmail] = useState('');
  // Correo que ya tenemos de la familia, SIEMPRE enmascarado ("da•••@gmail.com"): se
  // enseña para que no lo teclee. Si toca "usar otro correo", aparece el campo de siempre.
  const [correoMascara, setCorreoMascara] = useState<string | null>(null);
  const [editandoCorreo, setEditandoCorreo] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [existingOrderDate, setExistingOrderDate] = useState<string | null>(null);

  const selectedBooks = useMemo(() => catalog.filter((b) => selected.has(b.cod)), [catalog, selected]);
  const total = useMemo(
    () => selectedBooks.reduce((s, b) => s + parseFloat(b.precio || '0'), 0),
    [selectedBooks],
  );
  const anyOptativaSelected = selectedBooks.some(isOptativa);

  const grupos = useMemo(() => {
    if (!packs.length) return [{ name: null as string | null, hint: null as string | null, books: catalog }];
    const hintFor = (m: string) =>
      m === 'one' ? 'Elige una' : m === 'one_or_none' ? 'Elige una o ninguna' : m === 'todos' ? 'Recomendadas todas' : null;
    const used = new Set<string>();
    const gs = packs
      .map((p) => {
        const bases = new Set(p.bookCods.map(baseCod));
        const books = catalog.filter((b) => bases.has(baseCod(b.cod)));
        books.forEach((b) => used.add(b.cod));
        return { name: p.name as string | null, hint: hintFor(p.selectionMode), books };
      })
      .filter((g) => g.books.length > 0);
    const resto = catalog.filter((b) => !used.has(b.cod));
    if (resto.length) gs.push({ name: 'Otras licencias' as string | null, hint: null, books: resto });
    // Las optativas siempre al final, para no despistar sobre las asignaturas troncales.
    const isOptativaGroup = (g: { books: CatalogBook[] }) => g.books.length > 0 && g.books.every(isOptativa);
    return [...gs.filter((g) => !isOptativaGroup(g)), ...gs.filter(isOptativaGroup)];
  }, [packs, catalog]);
  const deadlineLabel = deadline
    ? new Date(deadline + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })
    : null;

  const identificadorActivo = (token ?? identificador).trim();

  // Estado derivado, no duplicado: "estoy buscando" es simplemente "hay algo que
  // buscar y todavía no tengo el resultado DE ESO". Así la ruedecita aparece en el
  // mismo golpe de tecla (sin esperar al debounce de 350ms) y vuelve a aparecer si
  // la familia sigue escribiendo después de recibir unos resultados.
  const searching = identificadorActivo.length >= 5 && buscadoPara !== identificadorActivo;
  // Solo se muestran candidatos que correspondan a lo que hay escrito ahora.
  const candidates = buscadoPara === identificadorActivo ? candidatosRecibidos : SIN_CANDIDATOS;
  // Si ya identificamos a la familia y TODOS sus hijos de esta campaña tienen ya un
  // pedido, no es un pedido "nuevo": están volviendo a consultarlo/editarlo.
  const yaTienenPedido = candidates.length > 0 && candidates.every((c) => c.conPedido);

  useEffect(() => {
    const q = identificadorActivo;
    if (q.length < 5) return;
    const handle = setTimeout(async () => {
      try {
        const res = await fetch('/api/licencias/identify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identificador: q }),
        });
        const data = await res.json();
        const encontrados: Candidate[] = res.ok ? (data.candidates ?? []) : [];
        setCandidates(encontrados);
        setCorreoMascara(res.ok ? (data.correoMascara ?? null) : null);
        if (token && encontrados.length === 0) {
          setTokenInvalido(true);
          setToken(null); // enlace caducado: volvemos al DNI/NIA de siempre
        }
      } catch {
        setCandidates([]);
      } finally {
        setBuscadoPara(q); // ya hay resultado para `q`: se apaga el "Buscando…"
      }
    }, token ? 0 : 350); // por enlace no hay que esperar al "deja de teclear"
    return () => clearTimeout(handle);
  }, [identificadorActivo, token]);

  // Enlace con un solo hijo: entramos directos a sus licencias (un clic menos).
  useEffect(() => {
    if (!token || autoElegido.current) return;
    if (step !== 'identify' || loading || candidates.length !== 1) return;
    autoElegido.current = true;
    void elegirAlumno(candidates[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, candidates, step]);

  async function elegirAlumno(c: Candidate) {
    haptic.tap();
    setError(null);
    setLoading(true);
    setStudent(c);
    setCurso(c.cursoLabel);
    try {
      const [catRes, ordRes] = await Promise.all([
        fetch(`/api/licencias/catalog?studentId=${c.id}&curso=${encodeURIComponent(c.cursoLabel)}`),
        fetch(`/api/licencias/orders?studentId=${c.id}&identificador=${encodeURIComponent(identificadorActivo)}`),
      ]);
      const cat = await catRes.json();
      if (!catRes.ok) throw new Error(cat.error ?? 'Error');
      setCatalog(cat.books);
      setBancoLibros(cat.bancoLibros);
      setLenguaBase(cat.lenguaBase ?? null);
      setEffCurso(cat.curso ?? c.cursoLabel);
      setPacks(cat.packs ?? []);
      const ord = await ordRes.json();
      setSelected(new Set<string>(ord.order ? (ord.cods ?? []) : []));
      // El correo que ya tenemos (de su pedido anterior o de la BBDD) llega enmascarado:
      // se lo enseñamos para que no lo teclee, y el servidor pone el real al guardar.
      if (ord.correoMascara) {
        setCorreoMascara(ord.correoMascara);
        setEditandoCorreo(false);
        setEmail('');
      }
      setExistingOrderDate(ord.order?.confirmedAt ?? null);
      setStep('licenses');
    } catch {
      haptic.warning();
      setError('No se pudo cargar el catálogo. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  }

  function toggle(cod: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(cod)) next.delete(cod);
      else next.add(cod);
      return next;
    });
  }

  async function confirmar() {
    setError(null);
    if (editandoCorreo && email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      haptic.warning();
      setError('Introduce un correo electrónico válido.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/licencias/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identificador: identificadorActivo,
          studentId: student!.id,
          curso: effCurso || curso,
          email: editandoCorreo ? email.trim() : '',
          // Sin tocar nada: que el servidor use el correo que ya tenemos (solo hemos
          // visto la máscara, la dirección real no ha pasado nunca por el navegador).
          mantenerCorreo: !editandoCorreo && !!correoMascara,
          cods: [...selected],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Error');
      setResult({ total: data.total, itemCount: data.itemCount, emailStatus: data.emailStatus });
      haptic.success();
      setStep('done');
    } catch {
      haptic.warning();
      setError(`No se pudo registrar el pedido. Inténtalo de nuevo y, si continúa, escribe a con ${COLEGIO.correoLicencias}`);
    } finally {
      setLoading(false);
    }
  }

  function otroHijo() {
    setStep('identify');
    setCurso('');
    setStudent(null);
    setCatalog([]);
    setSelected(new Set());
    setResult(null);
    setError(null);
    setExistingOrderDate(null);
    // El correo se vuelve a resolver al elegir al siguiente hijo (la máscara de la familia
    // vale igual, pero si habían tecleado otro correo para un hermano no lo arrastramos).
    setEditandoCorreo(false);
    setEmail('');
    // Mantenemos el identificador y la lista de hermanos: es probable que la familia
    // tenga más hijos/as y así no hace falta volver a teclear el DNI/NIE/NIA.
  }

  function entrarConDocumento() {
    setToken(null);
    setTokenInvalido(false);
    setCandidates([]);
    setIdentificador('');
  }

  return (
    <div className="space-y-4">
      <AnimatePresence mode="wait">
        {step === 'identify' && (
          <motion.div key="identify" {...stepAnim}>
            <Card>
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {yaTienenPedido ? 'Consultar estado pedido licencias' : 'Nuevo pedido de licencias'}
              </h2>
              <p className="mt-2 text-sm text-zinc-500">
                {noteText?.trim() || 'Las licencias digitales no son obligatorias. Marca solo las que quieras solicitar.'}
              </p>

              {deadlineLabel && (
                <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/20">
                  <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" />
                  <p className="text-xs leading-snug">
                    Plazo hasta el <strong className="font-semibold">{deadlineLabel}</strong>. No se permitirán
                    pedidos después de esta fecha.
                  </p>
                </div>
              )}

              {tokenInvalido && (
                <div className="mt-4 flex gap-2 rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-200">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Tu enlace no ha podido identificar a ningún alumno (puede haber caducado). No pasa nada: entra
                    con el DNI/NIE del tutor o el NIA del alumno/a.
                  </span>
                </div>
              )}

              {token ? (
                <div className="mt-5 flex gap-2 rounded-xl bg-blue-50 p-3 text-sm text-blue-900 dark:bg-blue-500/10 dark:text-blue-100">
                  <Link2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Has entrado con <strong>tu enlace personal</strong>, no hace falta teclear ningún dato.
                    {candidates.length > 1 && ' Abajo tienes a tus hijos/as: elige por quién empiezas.'}
                  </span>
                </div>
              ) : (
                <>
                  <label htmlFor="lic-identificador" className="mt-5 mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    DNI/NIE de la madre, padre o tutor legal — o NIA del alumno/a
                  </label>
                  {/* DNI/NIE con su letra: el teclado ya sale en mayúsculas y sin autocorrector, que
                      en el iPhone «corregía» el NIA a una palabra. */}
                  <Input
                    id="lic-identificador"
                    value={identificador}
                    onChange={(e) => setIdentificador(e.target.value)}
                    placeholder="12345678A"
                    autoComplete="off"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="search"
                    className="h-12 px-4 tracking-wide"
                  />
                  <p className="mt-2 text-xs text-zinc-500">
                    El NIA es el número de identificación del alumno, sale en el boletín de notas y en Educamos.
                    Con el DNI del familiar deberías poder identificar al alumno, si no es posible, contacta con
                    nosotros.
                  </p>
                </>
              )}

              <div className="mt-3 min-h-[1.25rem]">
                {searching && (
                  <p className="flex items-center gap-2 text-sm text-zinc-500">
                    <Loader2 className="h-4 w-4 animate-spin" /> {token ? 'Entrando…' : 'Buscando…'}
                  </p>
                )}
                {!searching && !token && identificador.trim().length >= 5 && candidates.length === 0 && (
                  <div className="flex items-start gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-300">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                    <span>No encontramos ningún alumno con ese dato. Revisa el DNI/NIA o escríbenos abajo.</span>
                  </div>
                )}
              </div>

              {candidates.length > 0 && (
                <div className="mt-1 space-y-2">
                  <p className="text-xs text-zinc-500">
                    {candidates.length > 1 ? 'Selecciona a tu hijo/a' : 'Confirma al alumno/a'} (nombre abreviado por privacidad):
                  </p>
                  {candidates.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => elegirAlumno(c)}
                      disabled={loading}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/50 px-4 py-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                    >
                      <span className="min-w-0 font-semibold break-words text-zinc-900 dark:text-zinc-100">
                        {c.maskedName}
                        <span className="ml-2 inline-block text-xs font-normal text-zinc-500">{cursoLabel(c.cursoLabel)}</span>
                      </span>
                      {loading ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-zinc-400" />
                      ) : (
                        <ChevronLeft className="h-4 w-4 shrink-0 rotate-180 text-zinc-400" />
                      )}
                    </button>
                  ))}
                </div>
              )}

              {error && <p className="mt-4 text-sm wrap-anywhere text-red-600 dark:text-red-400">{error}</p>}

              {token && (
                <button
                  type="button"
                  onClick={entrarConDocumento}
                  className="mt-2 inline-flex min-h-10 items-center text-left text-xs text-zinc-500 underline hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer"
                >
                  ¿Falta algún hijo/a? Entrar con DNI/NIE o NIA
                </button>
              )}

              <p className="mt-6 text-xs text-zinc-500">
                ¿Dudas o algún error? Escríbenos a{' '}
                <a href={`mailto:${COLEGIO.correoLicencias}`} className="wrap-anywhere underline hover:text-zinc-600 dark:hover:text-zinc-300">
                  {COLEGIO.correoLicencias}
                </a>
              </p>
            </Card>
          </motion.div>
        )}

        {step === 'licenses' && student && (
          <motion.div key="licenses" {...stepAnim}>
            <Card>
              <Back onClick={() => { setError(null); setStep('identify'); }} />
              <h2 className="mt-3 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Licencias para {student.maskedName} {student.apellidos}
              </h2>

              {existingOrderDate && (
                <div className="mt-3 flex items-start gap-2 rounded-xl bg-blue-50 p-3 text-xs text-blue-900 dark:bg-blue-500/10 dark:text-blue-100">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Pedido realizado el{' '}
                    <strong className="font-semibold">
                      {new Date(existingOrderDate).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}
                    </strong>
                    . Ya tienes tus selecciones marcadas abajo: puedes modificarlas y volver a confirmar.
                  </span>
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-3 py-1 text-sm font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                  {cursoLabel(effCurso || curso)}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${
                    bancoLibros
                      ? 'bg-emerald-600 text-white'
                      : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-100'
                  }`}
                >
                  <BookOpen className="h-4 w-4" />
                  {bancoLibros ? 'Banco de Libros' : 'Sin Banco de Libros'}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${
                    isValenciano(lenguaBase)
                      ? 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300'
                      : 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                  }`}
                >
                  <Languages className="h-4 w-4" />
                  Clase en {isValenciano(lenguaBase) ? 'Valencià' : 'Castellano'}
                </span>
                {effCurso.endsWith('PDC') && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 px-3 py-1 text-sm font-medium text-purple-700 dark:bg-purple-500/15 dark:text-purple-300">
                    Programa PDC
                  </span>
                )}
              </div>

              {effCurso.endsWith('PDC') && (
                <p className="mt-1.5 text-xs text-zinc-500">La licencia de inglés no es necesaria en el programa PDC.</p>
              )}

              {bancoLibros && catalog.length === 0 ? (
                <div className="mt-3 flex items-start gap-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" strokeWidth={3} />
                  <p>
                    <strong>¡Todo incluido!</strong> Al estar en el banco de libros, ya tenéis todo lo necesario para
                    este curso: <strong>no hay que pedir ninguna licencia digital más</strong>.
                  </p>
                </div>
              ) : bancoLibros ? (
                <div className="mt-3 space-y-1.5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100">
                  <Punto icono={ChevronRight}>Al estar en el banco de libros, tenéis incluidos los libros <strong>en papel</strong> y <strong>algunas licencias digitales</strong> de esos libros.</Punto>
                  <Punto icono={BookOpen}>Otros libros (inglés, optativas…) <strong>no</strong> están incluidos en el banco de libros, y por eso podéis solicitar aquí sus licencias digitales, junto a algunos que no incluyen licencia digital.</Punto>
                  <Punto icono={CircleX}>Adquirir la licencia digital no incluye el libro en papel.</Punto>
                </div>
              ) : (
                <div className="mt-3 space-y-1.5 rounded-xl bg-blue-50 p-3 text-sm text-blue-900 dark:bg-blue-500/10 dark:text-blue-100">
                  <Punto icono={ChevronRight}>Los alumnos que no forman parte del banco de libros pueden solicitar aquí sus licencias digitales — podéis elegir todas o ninguna.</Punto>
                  <Punto icono={CircleX}>La licencia digital no incluye el libro en papel.</Punto>
                </div>
              )}

              {!(bancoLibros && catalog.length === 0) && (
                <div className="mt-4 space-y-4">
                  {catalog.length === 0 && (
                    <p className="text-sm text-zinc-500">No hay licencias disponibles para este curso, es posible que sea un error. Contacta con {COLEGIO.correoLicencias}</p>
                  )}
                  {grupos.map((g, gi) => (
                    <div key={gi} className="space-y-2">
                      {g.name && (
                        <div className="flex items-center justify-between gap-3 px-1 pt-1">
                          <p className="min-w-0 text-sm font-semibold break-words text-zinc-700 dark:text-zinc-300">{g.name}</p>
                          {g.hint && <span className="shrink-0 text-xs text-zinc-500">{g.hint}</span>}
                        </div>
                      )}
                      {g.books.map((b) => (
                        <BookCard key={b.cod} book={b} on={selected.has(b.cod)} onToggle={() => toggle(b.cod)} />
                      ))}
                    </div>
                  ))}
                </div>
              )}

              <AnimatePresence>
                {anyOptativaSelected && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="mt-3 flex gap-2 rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-200">
                      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        <strong>Asegúrate bien de en qué optativa está el alumno</strong> antes de hacer el pedido.
                        Si hubiera cambios de optativa, los gestionaríamos los primeros días de curso.
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="mt-5 flex items-center justify-between border-t border-zinc-200 dark:border-zinc-800 pt-4">
                <span className="text-sm text-zinc-500 tabular-nums">
                  {selected.size} {selected.size === 1 ? 'licencia' : 'licencias'}
                </span>
                <span className="text-lg font-bold text-zinc-900 tabular-nums dark:text-zinc-100">{euros(total)}</span>
              </div>

              <button
                type="button"
                onClick={() => { setError(null); setStep('review'); }}
                className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                Continuar
              </button>
            </Card>
          </motion.div>
        )}

        {step === 'review' && student && (
          <motion.div key="review" {...stepAnim}>
            <Card>
              <Back onClick={() => { setError(null); setStep('licenses'); }} />
              <h2 className="mt-3 text-lg font-semibold text-zinc-900 dark:text-zinc-100">Revisa y confirma</h2>

              <div className="mt-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 p-4">
                <p className="font-medium text-zinc-900 dark:text-zinc-100">
                  {student.maskedName} {student.apellidos} · {cursoLabel(effCurso || curso)}
                </p>
                <ul className="mt-2 space-y-1 text-sm text-zinc-600 dark:text-zinc-300">
                  {selectedBooks.map((b) => (
                    <li key={b.cod} className="flex justify-between gap-3">
                      <span className="min-w-0 break-words">{b.asignatura}</span>
                      <span className="shrink-0 whitespace-nowrap tabular-nums">{euros(parseFloat(b.precio || '0'))}</span>
                    </li>
                  ))}
                  {selected.size === 0 && <li className="text-zinc-500">Sin licencias seleccionadas</li>}
                </ul>
                <div className="mt-3 flex justify-between border-t border-zinc-200 dark:border-zinc-700 pt-2 font-bold text-zinc-900 dark:text-zinc-100">
                  <span>Total</span>
                  <span className="tabular-nums">{euros(total)}</span>
                </div>
              </div>

              <label htmlFor="lic-email" className="mt-5 mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Correo electrónico para la confirmación <span className="font-normal text-zinc-500">(opcional)</span>
              </label>

              {correoMascara && !editandoCorreo ? (
                <>
                  {/* Ya tenemos su correo: se lo enseñamos enmascarado para que no lo
                      teclee. La dirección completa no viaja al navegador. */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-1 dark:border-zinc-700 dark:bg-zinc-800/50">
                    <span className="min-w-0 wrap-anywhere text-zinc-900 dark:text-zinc-100">{correoMascara}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditandoCorreo(true);
                        setEmail('');
                      }}
                      className="ml-auto min-h-10 text-sm font-medium text-blue-600 underline hover:text-blue-700 dark:text-blue-400"
                    >
                      Usar otro correo
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-zinc-500">
                    Es el correo que tenemos de la familia: te enviaremos ahí la confirmación, sin que tengas que
                    escribirlo. Lo mostramos a medias por protección de datos.
                  </p>
                </>
              ) : (
                <>
                  <Input
                    id="lic-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="done"
                    className="h-12 px-4"
                  />
                  {correoMascara && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditandoCorreo(false);
                        setEmail('');
                      }}
                      className="mt-1 min-h-10 text-left text-sm font-medium wrap-anywhere text-blue-600 underline hover:text-blue-700 dark:text-blue-400"
                    >
                      Usar el que ya tenéis ({correoMascara})
                    </button>
                  )}
                  <p className="mt-1.5 text-xs text-zinc-500">
                    Si no lo indicas, no recibirás un correo de confirmación, pero el pedido quedará registrado
                    igualmente.
                  </p>
                </>
              )}
              <p className="mt-1 text-xs text-zinc-500">
                Las licencias llegarán a los alumnos a <strong className="font-medium">finales de septiembre / inicio de octubre</strong>.
              </p>

              {error && <p className="mt-4 text-sm wrap-anywhere text-red-600 dark:text-red-400">{error}</p>}

              <button
                type="button"
                disabled={loading}
                onClick={confirmar}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />} Confirmar pedido
              </button>
            </Card>
          </motion.div>
        )}

        {step === 'done' && student && result && (
          <motion.div key="done" {...stepAnim}>
            <Card>
              <div className="flex flex-col items-center text-center">
                <div className="relative flex h-24 w-24 items-center justify-center">
                  {!quieto && [0, 0.3].map((delay) => (
                    <motion.span
                      key={delay}
                      className="absolute inset-0 rounded-full bg-emerald-500/25"
                      initial={{ scale: 1, opacity: 0 }}
                      animate={{ scale: [1, 1.9, 1.9], opacity: [0.6, 0, 0] }}
                      transition={{ duration: 2.2, repeat: 2, ease: 'easeOut', delay }}
                    />
                  ))}
                  {!quieto && [-1, 1].flatMap((dx) =>
                    [-1, 1].map((dy) => (
                      <motion.span
                        key={`${dx}-${dy}`}
                        className="absolute h-2 w-2 rounded-full bg-emerald-400"
                        initial={{ x: 0, y: 0, opacity: 0, scale: 0.5 }}
                        animate={{ x: dx * 34, y: dy * 34, opacity: [0, 1, 0], scale: [0.5, 1, 0.5] }}
                        transition={{ duration: 0.9, delay: 0.3, ease: 'easeOut' }}
                      />
                    )),
                  )}
                  <motion.span
                    className="relative flex h-20 w-20 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30"
                    initial={quieto ? false : { scale: 0.6, opacity: 0, rotate: -20 }}
                    animate={{ scale: quieto ? 1 : [0.6, 1.15, 1], opacity: 1, rotate: 0 }}
                    transition={{ duration: 0.55, ease: 'backOut' }}
                  >
                    <motion.span
                      animate={quieto ? undefined : { scale: [1, 1.1, 1] }}
                      transition={{ duration: 2, repeat: 2, ease: 'easeInOut', delay: 0.55 }}
                    >
                      <Check className="h-11 w-11" strokeWidth={3} />
                    </motion.span>
                  </motion.span>
                </div>
                <motion.h2
                  initial={quieto ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15, duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
                  className="mt-5 text-2xl sm:text-3xl font-extrabold tracking-tight text-emerald-600 dark:text-emerald-400"
                >
                  ¡Pedido realizado con éxito!
                </motion.h2>
                <p className="mt-2 text-base font-medium text-zinc-700 dark:text-zinc-200">
                  Todo correcto: hemos registrado tu pedido perfectamente
                </p>
                <p className="mt-1 text-sm text-zinc-500">
                  {result.emailStatus === 'sent'
                    ? 'Te hemos enviado un correo de confirmación.'
                    : 'Pedido guardado correctamente.'}
                </p>
              </div>

              <div className="mt-5 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                <div className="bg-zinc-50 dark:bg-zinc-800/50 px-4 py-3">
                  <p className="font-medium text-zinc-900 dark:text-zinc-100">
                    {student.maskedName} {student.apellidos}
                  </p>
                  <p className="text-xs text-zinc-500">
                    {cursoLabel(effCurso || curso)} · {result.itemCount} {result.itemCount === 1 ? 'licencia' : 'licencias'}
                  </p>
                </div>
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {selectedBooks.map((b) => (
                    <li key={b.cod} className="flex justify-between gap-3 px-4 py-2.5 text-sm">
                      <span className="min-w-0 break-words text-zinc-600 dark:text-zinc-300">{b.asignatura}</span>
                      <span className="shrink-0 whitespace-nowrap text-zinc-500 tabular-nums">{euros(parseFloat(b.precio || '0'))}</span>
                    </li>
                  ))}
                  {selectedBooks.length === 0 && (
                    <li className="px-4 py-2.5 text-sm text-zinc-500">Sin licencias de pago</li>
                  )}
                </ul>
                <div className="flex justify-between border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 px-4 py-3 font-bold text-zinc-900 dark:text-zinc-100">
                  <span>Total</span>
                  <span className="tabular-nums">{euros(result.total)}</span>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <div className="flex gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                  <div>
                    <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100">¿Cuándo llegará?</p>
                    <p className="mt-0.5 text-sm text-zinc-500">
                      {processedBeforeStart
                        ? 'Los pedidos de licencias se procesan con antelación al inicio de curso y llegarán por correo electrónico, directamente al iPad del alumno durante los primeros días de clase.'
                        : 'Los pedidos de licencias que llegan una vez se ha iniciado el curso se procesan en un máximo de 15-20 días y llegarán por correo electrónico, directamente al iPad del alumno en cuanto estén disponibles.'}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                  <div>
                    <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100">¿Tengo que hacer algo más?</p>
                    <p className="mt-0.5 text-sm text-zinc-500">
                      Nada más, hemos recibido tu pedido y lo hemos anotado. Las licencias llegarán directamente al iPad
                      del alumno en los plazos previstos. Se cobrará al final del primer trimestre.
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={otroHijo}
                className="mt-6 inline-flex w-full items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 px-4 py-3 font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Añadir otro hijo/a
              </button>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

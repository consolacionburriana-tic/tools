'use client';

import { useMemo, useState } from 'react';
import { Ban, ChevronDown, Loader2, Plus, RotateCcw, Search, ShieldAlert, SlidersHorizontal, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { haptic } from '@/lib/haptics';
import {
  modulosDe,
  MODULES,
  moduloDesactivado,
  MODULE_LABELS,
  MODULOS_SENSIBLES,
  origenModulo,
  ROLES,
  ROLE_LABELS,
  ROLE_MODULES,
  type Module,
  type Role,
} from '@/lib/permissions';
import { COLEGIO } from '@/lib/colegio';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmarEnLinea } from '@/components/ui/confirmar';
import { Estado } from '@/components/ui/estado';
import { BotonEmular } from '@/components/ui/boton-emular';
import type { GrupoVista } from '@/components/usuarios/grupos-panel';

export interface FilaUsuario {
  email: string;
  nombre: string | null;
  /** Rol explícito en auth_users (null = sin fila) */
  rolExplicito: Role | null;
  /** Es profe activo de la BBDD central (rol automático 'profe' si no hay fila) */
  esProfe: boolean;
  /** Fila en auth_users con active=false → sin acceso pese a estar en el claustro */
  bloqueado: boolean;
  /** Ajustes por persona sobre lo que da el rol */
  modulosExtra: Module[];
  modulosBloqueados: Module[];
}

// Asignación de roles en UN click: cada fila tiene los chips de rol; tocar un chip asigna.
// Tocar el chip ya activo lo quita (vuelve al automático: profe si es del claustro).
export function RolesGrid({
  datos,
  setDatos,
  grupos,
  miEmail,
  puedeEmular = false,
}: {
  datos: FilaUsuario[];
  setDatos: React.Dispatch<React.SetStateAction<FilaUsuario[]>>;
  grupos: GrupoVista[];
  miEmail: string;
  puedeEmular?: boolean;
}) {
  const [busqueda, setBusqueda] = useState('');
  const [guardando, setGuardando] = useState<string | null>(null);
  const [nuevoEmail, setNuevoEmail] = useState('');
  const [abierto, setAbierto] = useState<string | null>(null);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return datos;
    return datos.filter((f) => f.email.includes(q) || (f.nombre ?? '').toLowerCase().includes(q));
  }, [datos, busqueda]);

  async function enviar(email: string, body: Record<string, unknown>, optimista: (f: FilaUsuario) => FilaUsuario) {
    setGuardando(email);
    const previo = datos;
    setDatos((d) => d.map((f) => (f.email === email ? optimista(f) : f)));
    try {
      const res = await fetch('/api/usuarios/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, ...body }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'No se pudo guardar');
      haptic.tap();
      return true;
    } catch (e) {
      setDatos(previo);
      toast.error(e instanceof Error ? e.message : 'Error inesperado');
      haptic.warning();
      return false;
    } finally {
      setGuardando(null);
    }
  }

  function asignar(fila: FilaUsuario, role: Role | null) {
    return enviar(fila.email, { action: 'set', role, nombre: fila.nombre ?? undefined }, (f) => ({
      ...f,
      rolExplicito: role,
      bloqueado: false,
      // El servidor los limpia al cambiar de rol; la vista tiene que reflejarlo ya.
      modulosExtra: [],
      modulosBloqueados: [],
    }));
  }

  /** Los grupos de cada persona, y la unión de los módulos que le dan. */
  const gruposPorEmail = useMemo(() => {
    const mapa = new Map<string, { nombres: string[]; modulos: Module[] }>();
    for (const g of grupos) {
      for (const email of g.miembros) {
        const actual = mapa.get(email) ?? { nombres: [], modulos: [] };
        actual.nombres.push(g.nombre);
        for (const m of g.modulos) if (!actual.modulos.includes(m)) actual.modulos.push(m);
        mapa.set(email, actual);
      }
    }
    return mapa;
  }, [grupos]);

  function accesoDe(f: FilaUsuario) {
    return {
      role: rolEfectivo(f),
      modulosExtra: f.modulosExtra,
      modulosBloqueados: f.modulosBloqueados,
      modulosGrupos: gruposPorEmail.get(f.email.toLowerCase())?.modulos ?? [],
    };
  }

  /** Qué grupos de esta persona dan este módulo (para explicarlo al pasar por encima). */
  function gruposQueDan(f: FilaUsuario, m: Module): string[] {
    return grupos.filter((g) => g.miembros.includes(f.email.toLowerCase()) && g.modulos.includes(m)).map((g) => g.nombre);
  }

  /** Marca/desmarca un módulo para una persona y guarda la lista completa resultante. */
  function alternarModulo(fila: FilaUsuario, modulo: Module) {
    const rol = rolEfectivo(fila);
    const acceso = accesoDe(fila);
    const actuales = modulosDe(acceso);
    const quiere = actuales.includes(modulo) ? actuales.filter((m) => m !== modulo) : [...actuales, modulo];

    // Lo que ya le dan su rol y sus grupos; lo demás es el ajuste a mano (igual que el servidor).
    const base: Module[] = rol ? [...ROLE_MODULES[rol], ...acceso.modulosGrupos] : [];
    const modulosExtra = MODULES.filter((m) => quiere.includes(m) && !base.includes(m));
    const modulosBloqueados = MODULES.filter((m) => !quiere.includes(m) && base.includes(m));

    return enviar(
      fila.email,
      { action: 'modulos', modulos: quiere, nombre: fila.nombre ?? undefined },
      (f) => ({ ...f, rolExplicito: f.rolExplicito ?? rol, modulosExtra, modulosBloqueados }),
    );
  }

  function bloquear(fila: FilaUsuario) {
    return enviar(fila.email, { action: 'block', nombre: fila.nombre ?? undefined }, (f) => ({
      ...f,
      rolExplicito: null,
      bloqueado: true,
    }));
  }

  async function eliminar(fila: FilaUsuario) {
    const ok = await enviar(fila.email, { action: 'delete' }, (f) => f);
    if (ok) setDatos((d) => d.filter((f) => f.email !== fila.email));
  }

  function rolEfectivo(f: FilaUsuario): Role | null {
    if (f.bloqueado) return null;
    return f.rolExplicito ?? (f.esProfe ? 'profe' : null);
  }

  /** ¿Tiene algún módulo tocado a mano respecto a lo que le daría su rol? */
  function ajustada(f: FilaUsuario): boolean {
    return f.modulosExtra.length > 0 || f.modulosBloqueados.length > 0;
  }

  function nModulos(f: FilaUsuario): number {
    return modulosDe(accesoDe(f)).length;
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <Input
          buscar
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre o correo…"
          aria-label="Buscar por nombre o correo"
          className="pl-9"
        />
      </div>

      <ul className="space-y-1.5">
        {visibles.map((f) => {
          const efectivo = rolEfectivo(f);
          const susGrupos = gruposPorEmail.get(f.email.toLowerCase())?.nombres ?? [];
          return (
            <li
              key={f.email}
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium wrap-anywhere text-zinc-900 dark:text-zinc-100">
                    {f.nombre ?? f.email}
                    {f.email === miEmail && <span className="ml-1 text-xs text-zinc-500">(tú)</span>}
                  </p>
                  <p className="text-xs wrap-anywhere text-zinc-500">
                    {f.email}
                    {susGrupos.length > 0 && (
                      <span className="font-medium text-zinc-600 dark:text-zinc-300"> · {susGrupos.join(', ')}</span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {/* La ruedecita tiene su hueco siempre: al guardar no empuja los chips de rol. */}
                  <Loader2
                    aria-hidden
                    className={`h-3.5 w-3.5 animate-spin text-zinc-400 ${guardando === f.email ? '' : 'invisible'}`}
                  />
                  {f.bloqueado ? (
                    <>
                      <Estado tono="error">Sin acceso</Estado>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={guardando === f.email}
                        onClick={() => void asignar(f, f.esProfe ? null : 'profe')}
                      >
                        <RotateCcw aria-hidden /> Reactivar
                      </Button>
                      <ConfirmarEnLinea
                        etiqueta="Eliminar"
                        icono={<Trash2 aria-hidden />}
                        pregunta={
                          <>
                            ¿Eliminar definitivamente a {f.nombre ?? f.email}? Dejará de aparecer y sin acceso; sus
                            registros históricos se conservan.
                          </>
                        }
                        confirmar="Sí, eliminar"
                        disabled={guardando === f.email}
                        onConfirmar={() => eliminar(f)}
                      />
                    </>
                  ) : (
                    <>
                      {ROLES.map((r) => {
                        const activo = efectivo === r;
                        const esAutomatico = activo && f.rolExplicito === null;
                        return (
                          <button
                            key={r}
                            type="button"
                            disabled={guardando === f.email}
                            onClick={() => void asignar(f, f.rolExplicito === r ? null : r)}
                            title={esAutomatico ? 'Automático (profe del claustro)' : undefined}
                            aria-pressed={activo}
                            className={`inline-flex h-10 items-center rounded-full px-3.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
                              activo
                                ? esAutomatico
                                  ? 'bg-blue-100 text-blue-700 ring-1 ring-inset ring-blue-300 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-700'
                                  : 'bg-blue-600 text-white'
                                : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700'
                            }`}
                          >
                            {ROLE_LABELS[r]}
                            {esAutomatico && <span className="sr-only"> (automático, profe del claustro)</span>}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => setAbierto((v) => (v === f.email ? null : f.email))}
                        title="Ajustar módulos de esta persona"
                        aria-label={`Ajustar módulos de esta persona (${nModulos(f)})`}
                        aria-expanded={abierto === f.email}
                        className={`ml-0.5 inline-flex h-10 items-center gap-1 rounded-full px-3.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
                          abierto === f.email
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : ajustada(f)
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                              : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        <SlidersHorizontal aria-hidden className="h-3.5 w-3.5" />
                        {nModulos(f)}
                        <ChevronDown aria-hidden className={`h-3.5 w-3.5 transition-transform ${abierto === f.email ? 'rotate-180' : ''}`} />
                      </button>
                      {puedeEmular && f.email !== miEmail && efectivo && (
                        <span className="ml-0.5">
                          <BotonEmular email={f.email} nombre={f.nombre} />
                        </span>
                      )}
                      {f.email !== miEmail && (
                        <Button
                          variant="secondary"
                          size="icon-sm"
                          className="ml-0.5 rounded-full text-zinc-500 hover:bg-red-100 hover:text-red-700 dark:text-zinc-400 dark:hover:bg-red-500/15 dark:hover:text-red-300"
                          disabled={guardando === f.email}
                          onClick={() => void bloquear(f)}
                          title="Quitar el acceso a esta persona"
                          aria-label="Quitar el acceso a esta persona"
                        >
                          <Ban aria-hidden />
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {abierto === f.email && !f.bloqueado && (
                <div className="mt-2.5 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
                  <p className="mb-2 text-xs text-zinc-500 dark:text-zinc-400">
                    {efectivo ? (
                      <>
                        De serie, <strong>{ROLE_LABELS[efectivo]}</strong> lleva{' '}
                        {ROLE_MODULES[efectivo].length === 0
                          ? 'ningún módulo'
                          : ROLE_MODULES[efectivo]
                              .filter((m) => !moduloDesactivado(m))
                              .map((m) => MODULE_LABELS[m])
                              .join(', ')}
                        .
                        {susGrupos.length > 0 && (
                          <>
                            {' '}
                            Además está en {susGrupos.length === 1 ? 'el grupo' : 'los grupos'}{' '}
                            <strong>{susGrupos.join(', ')}</strong>.
                          </>
                        )}{' '}
                        Aquí puedes añadir o quitar módulos solo a esta persona.
                      </>
                    ) : (
                      'Sin rol no hay acceso a nada: asígnale uno antes de afinar módulos.'
                    )}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {MODULES.filter((m) => !moduloDesactivado(m)).map((m) => {
                      const origen = origenModulo(accesoDe(f), m);
                      const activo = origen === 'rol' || origen === 'grupo' || origen === 'extra';
                      const sensible = MODULOS_SENSIBLES.includes(m);
                      return (
                        <button
                          key={m}
                          type="button"
                          disabled={guardando === f.email || !efectivo}
                          onClick={() => void alternarModulo(f, m)}
                          title={
                            origen === 'extra'
                              ? 'Dado a mano a esta persona'
                              : origen === 'bloqueado'
                                ? 'Quitado a mano a esta persona'
                                : origen === 'rol'
                                  ? `Le viene del rol ${ROLE_LABELS[efectivo!]}`
                                  : origen === 'grupo'
                                    ? `Le viene del grupo ${gruposQueDan(f, m).join(', ')}`
                                    : 'No lo tiene'
                          }
                          aria-pressed={activo}
                          className={`inline-flex h-10 items-center gap-1 rounded-lg px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40 ${
                            activo
                              ? origen === 'extra'
                                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                                : origen === 'grupo'
                                  ? 'bg-blue-100 text-blue-800 ring-1 ring-inset ring-blue-300 dark:bg-blue-500/15 dark:text-blue-200 dark:ring-blue-700'
                                  : 'bg-blue-600 text-white'
                              : origen === 'bloqueado'
                                ? 'bg-red-50 text-red-700 line-through dark:bg-red-500/10 dark:text-red-300'
                                : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400'
                          }`}
                        >
                          {sensible && <ShieldAlert aria-label="Con cuidado" className="h-3.5 w-3.5" />}
                          {MODULE_LABELS[m]}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1">
                      <span aria-hidden className="inline-block h-2 w-2 rounded-sm bg-blue-600" /> del rol
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span aria-hidden className="inline-block h-2 w-2 rounded-sm bg-blue-100 ring-1 ring-blue-300 dark:bg-blue-500/15 dark:ring-blue-700" /> de un grupo
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span aria-hidden className="inline-block h-2 w-2 rounded-sm bg-zinc-900 dark:bg-zinc-100" /> dado a mano
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span aria-hidden className="inline-block h-2 w-2 rounded-sm bg-red-400" /> quitado a mano
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldAlert aria-hidden className="h-3 w-3" /> con cuidado
                    </span>
                  </p>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const email = nuevoEmail.trim().toLowerCase();
          if (!email.includes('@')) return;
          if (datos.some((f) => f.email === email)) {
            toast.info('Ese correo ya está en la lista');
            return;
          }
          setDatos((d) => [
            { email, nombre: null, rolExplicito: null, esProfe: false, bloqueado: false, modulosExtra: [], modulosBloqueados: [] },
            ...d,
          ]);
          setNuevoEmail('');
        }}
      >
        <Input
          value={nuevoEmail}
          onChange={(e) => setNuevoEmail(e.target.value)}
          placeholder={`añadir-correo@${COLEGIO.dominio}`}
          aria-label="Añadir un correo"
          type="email"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
        />
        <Button type="submit" variant="outline">
          <Plus aria-hidden /> Añadir
        </Button>
      </form>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Un click asigna el rol; repetir el click lo quita (los profes del claustro vuelven a su rol automático de
        Profe, en azul claro). El botón de módulos abre el ajuste fino persona a persona: por ejemplo dejar a alguien
        como Tutor/a y darle además Evaluaciones. <strong>Cambiar de rol borra esos ajustes</strong>, porque estaban
        pensados sobre el rol anterior. Añade un correo solo si no sale ya en la lista.
        {puedeEmular && (
          <>
            {' '}
            <strong>Emular</strong> te mete en la plataforma como esa persona, con su rol y sus módulos, para ver lo que ve
            ella; arriba queda un aviso con el botón de salir.
          </>
        )}
      </p>
    </div>
  );
}

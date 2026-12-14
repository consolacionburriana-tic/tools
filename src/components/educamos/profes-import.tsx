'use client';

import { useState } from 'react';
import { Check, Loader2, RefreshCw, Replace, UserCheck, UserMinus, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { haptic } from '@/lib/haptics';
import { plural } from '@/lib/texto';
import {
  ETIQUETA_CAMPO_PROFE,
  mantenerPorDefecto,
  textoValorProfe,
  type PlanProfes,
} from '@/lib/educamos-profes';
import { FileDropzone } from '@/components/educamos/file-dropzone';
import { Cubo } from '@/components/educamos/cubo';
import { Aviso } from '@/components/ui/aviso';
import { Button } from '@/components/ui/button';
import { Casilla } from '@/components/ui/casilla';
import { Estado } from '@/components/ui/estado';

interface Resumen {
  altas: number;
  cambios: number;
  sinCambios: number;
  bajas: number;
  errores: string[];
  sustituciones?: { nuevas: number; actualizadas: number; apagadas: number };
  detalle: PlanProfes;
}

interface Respuesta {
  ok: boolean;
  totalFilas: number;
  resumen: Resumen;
  error?: string;
}

const fecha = (iso: string | null) => textoValorProfe(iso) ?? '—';
const tramo = (desde: string | null, hasta: string | null) =>
  desde && hasta ? `del ${fecha(desde)} al ${fecha(hasta)}` : desde ? `desde el ${fecha(desde)}` : hasta ? `hasta el ${fecha(hasta)}` : 'sin fechas';

function Alias({ alias }: { alias: string | null }) {
  if (!alias) return null;
  return (
    <code className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-xs text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">{alias}</code>
  );
}

// Import de profesorado: vista previa con el diff por profe (dry-run) → decidir quién se queda
// activo → aplicar. Mismo aspecto que el asistente de alumnado.
export function ProfesImport() {
  const [file, setFile] = useState<File | null>(null);
  const [cargando, setCargando] = useState<'preview' | 'aplicar' | null>(null);
  const [previa, setPrevia] = useState<Respuesta | null>(null);
  const [aplicado, setAplicado] = useState<Resumen | null>(null);
  // Ids que el fichero da de baja pero se dejan activos.
  const [mantener, setMantener] = useState<Set<string>>(new Set());
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set(['desactivados', 'altas', 'reactivados', 'cambios', 'coberturas']));

  const toggle = (k: string) =>
    setAbiertos((prev) => {
      const s = new Set(prev);
      if (s.has(k)) s.delete(k);
      else s.add(k);
      return s;
    });

  async function pedirPreview(f: File) {
    setCargando('preview');
    try {
      const fd = new FormData();
      fd.append('file', f);
      fd.append('dryRun', '1');
      const res = await fetch('/api/educamos/admin/sync/profesores', { method: 'POST', body: fd });
      const data: Respuesta = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? 'Error procesando el fichero');
      setPrevia(data);
      setMantener(new Set(mantenerPorDefecto(data.resumen.detalle)));
      haptic.tap();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error inesperado');
      haptic.warning();
    } finally {
      setCargando(null);
    }
  }

  async function aplicar() {
    if (!file) return;
    setCargando('aplicar');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('mantenerActivos', JSON.stringify([...mantener]));
      const res = await fetch('/api/educamos/admin/sync/profesores', { method: 'POST', body: fd });
      const data: Respuesta = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? 'Error procesando el fichero');
      setAplicado(data.resumen);
      setPrevia(null);
      setFile(null);
      toast.success('Profesorado actualizado');
      haptic.success();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error inesperado');
      haptic.warning();
    } finally {
      setCargando(null);
    }
  }

  const plan = previa?.resumen.detalle;
  const desactivar = plan ? plan.desactivados.filter((d) => !mantener.has(d.id)).length : 0;
  const nCoberturas = plan ? plan.coberturas.nuevas.length + plan.coberturas.actualizadas.length + plan.coberturas.apagadas.length : 0;
  const hayAlgo =
    !!plan && plan.altas.length + plan.cambios.length + plan.reactivados.length + desactivar + nCoberturas > 0;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <FileDropzone
          id="fichero-profes"
          file={file}
          titulo="Sube el export de profesorado"
          onFile={(f) => {
            setFile(f);
            setPrevia(null);
            setAplicado(null);
            void pedirPreview(f);
          }}
        />
      </div>

      {cargando === 'preview' && (
        <div className="flex items-center justify-center gap-2 py-8 text-zinc-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Comparando con la base de datos…
        </div>
      )}

      {plan && previa && (
        <>
          <p className="text-xs text-zinc-500">{plural(previa.totalFilas, 'profe en el fichero', 'profes en el fichero')}</p>

          {previa.resumen.errores.length > 0 && (
            <Aviso tono="aviso" titulo="Avisos del fichero">
              <ul className="list-inside list-disc space-y-0.5 wrap-anywhere">
                {previa.resumen.errores.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </Aviso>
          )}

          <Cubo
            icono={<UserMinus className="h-4 w-4" />}
            titulo="Pasan a inactivos"
            n={plan.desactivados.length}
            tono="red"
            abierto={abiertos.has('desactivados')}
            onToggle={() => toggle('desactivados')}
          >
            <p className="mb-2 text-xs text-zinc-500">
              Estaban activos y Educamos les pone fecha de baja. Al quedar inactivos dejan de salir en Sustituciones, Mi horario,
              tutorías y avisos. Quien cubre ahora una baja sale sin marcar: suele ser la baja de un contrato anterior.
            </p>
            <ul className="space-y-0.5">
              {plan.desactivados.map((d) => (
                <li key={d.id}>
                  <Casilla
                    marcada={!mantener.has(d.id)}
                    onCambio={(marcada) =>
                      setMantener((prev) => {
                        const s = new Set(prev);
                        if (marcada) s.delete(d.id);
                        else s.add(d.id);
                        return s;
                      })
                    }
                    detalle={
                      <span className="flex flex-col gap-1">
                        <span>
                          Baja en Educamos: {fecha(d.fechaBaja)}
                          {mantener.has(d.id) && ' · se queda activo/a'}
                        </span>
                        {d.cubre.map((c) => (
                          <Estado key={c.titular} tono="aviso" className="whitespace-normal">
                            Cubre a {c.titular}
                            {c.desde ? ` desde el ${fecha(c.desde)}` : ''}
                          </Estado>
                        ))}
                      </span>
                    }
                  >
                    <span className="flex flex-wrap items-center gap-x-2">
                      Desactivar a {d.nombre} <Alias alias={d.alias} />
                    </span>
                  </Casilla>
                </li>
              ))}
            </ul>
          </Cubo>

          <Cubo
            icono={<UserPlus className="h-4 w-4" />}
            titulo="Altas"
            n={plan.altas.length}
            tono="emerald"
            abierto={abiertos.has('altas')}
            onToggle={() => toggle('altas')}
          >
            <ul className="space-y-1.5 text-sm">
              {plan.altas.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-2">
                  <span className="min-w-0 break-words text-zinc-800 dark:text-zinc-200">
                    {a.nombre}
                    <span className="block text-xs text-zinc-500 wrap-anywhere">
                      {[a.email, a.tutoria ? `tutor/a de ${a.tutoria}` : null, a.activo ? null : `entra inactivo/a (baja el ${fecha(a.fechaBaja)})`]
                        .filter(Boolean)
                        .join(' · ') || 'Sin correo'}
                    </span>
                  </span>
                  <Alias alias={a.alias} />
                </li>
              ))}
            </ul>
          </Cubo>

          <Cubo
            icono={<UserCheck className="h-4 w-4" />}
            titulo="Vuelven a estar activos"
            n={plan.reactivados.length}
            tono="emerald"
            abierto={abiertos.has('reactivados')}
            onToggle={() => toggle('reactivados')}
          >
            <p className="mb-2 text-xs text-zinc-500">Estaban inactivos y Educamos ya no les pone fecha de baja.</p>
            <ul className="space-y-1.5 text-sm">
              {plan.reactivados.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 text-zinc-800 dark:text-zinc-200">
                  <span className="min-w-0 break-words">{r.nombre}</span>
                  <Alias alias={r.alias} />
                </li>
              ))}
            </ul>
          </Cubo>

          <Cubo
            icono={<RefreshCw className="h-4 w-4" />}
            titulo="Cambios"
            n={plan.cambios.length}
            tono="amber"
            abierto={abiertos.has('cambios')}
            onToggle={() => toggle('cambios')}
          >
            <ul className="space-y-3">
              {plan.cambios.map((c) => (
                <li key={c.id} className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/60">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="min-w-0 break-words text-sm font-medium text-zinc-900 dark:text-zinc-100">{c.nombre}</span>
                    <Alias alias={c.alias} />
                  </div>
                  <ul className="space-y-1 text-sm text-zinc-600 dark:text-zinc-300">
                    {c.diffs.map((d) => (
                      <li key={d.campo} className="wrap-anywhere">
                        <span className="font-medium">{ETIQUETA_CAMPO_PROFE[d.campo]}:</span>{' '}
                        {d.campo === 'extra' ? (
                          <span>{d.nuevo}</span>
                        ) : (
                          <>
                            <span className="line-through opacity-60">{d.actual ?? '—'}</span> → <span>{d.nuevo ?? '—'}</span>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </Cubo>

          <Cubo
            icono={<Replace className="h-4 w-4" />}
            titulo="Coberturas por baja"
            n={nCoberturas}
            tono="amber"
            abierto={abiertos.has('coberturas')}
            onToggle={() => toggle('coberturas')}
          >
            <p className="mb-2 text-xs text-zinc-500">
              Lo que Educamos marca como sustituto. Las apuntadas a mano en Profesorado no se tocan.
            </p>
            <ul className="space-y-1.5 text-sm text-zinc-800 dark:text-zinc-200">
              {plan.coberturas.nuevas.map((c) => (
                <li key={`n-${c.sustituto}-${c.titular}`} className="flex flex-wrap items-center gap-2">
                  <Estado tono="ok">Nueva</Estado>
                  <span className="min-w-0 break-words">
                    {c.sustituto} cubre a {c.titular} <span className="text-xs text-zinc-500">{tramo(c.desde, c.hasta)}</span>
                  </span>
                </li>
              ))}
              {plan.coberturas.actualizadas.map((c) => (
                <li key={`a-${c.sustituto}-${c.titular}`} className="flex flex-wrap items-center gap-2">
                  <Estado tono="info">Fechas nuevas</Estado>
                  <span className="min-w-0 break-words">
                    {c.sustituto} cubre a {c.titular} <span className="text-xs text-zinc-500">{tramo(c.desde, c.hasta)}</span>
                  </span>
                </li>
              ))}
              {plan.coberturas.apagadas.map((c) => (
                <li key={`x-${c.sustituto}-${c.titular}`} className="flex flex-wrap items-center gap-2">
                  <Estado tono="neutro">Se apaga</Estado>
                  <span className="min-w-0 break-words">
                    {c.sustituto} ya no cubre a {c.titular}
                  </span>
                </li>
              ))}
            </ul>
          </Cubo>

          <Cubo
            icono={<Users className="h-4 w-4" />}
            titulo="Sin cambios"
            n={plan.sinCambios.length}
            tono="zinc"
            abierto={abiertos.has('sinCambios')}
            onToggle={() => toggle('sinCambios')}
          >
            <ul className="grid grid-cols-1 gap-1 text-sm text-zinc-500 sm:grid-cols-2">
              {plan.sinCambios.map((s) => (
                <li key={s.id}>{s.nombre}</li>
              ))}
            </ul>
          </Cubo>

          {/* Aplicar (sticky para iPad) */}
          <div
            className="sticky bottom-0 -mx-4 border-t border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95"
            style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
          >
            <Button
              type="button"
              size="lg"
              onClick={aplicar}
              cargando={cargando === 'aplicar'}
              disabled={cargando !== null || !hayAlgo}
              className="h-auto min-h-12 w-full flex-wrap py-2"
            >
              {cargando !== 'aplicar' && <Check aria-hidden />}
              Aplicar import
              <span className="text-sm font-normal opacity-80">
                ({plural(plan.altas.length, 'alta', 'altas')} · {plural(plan.cambios.length, 'cambio', 'cambios')} ·{' '}
                {plural(desactivar, 'desactivado', 'desactivados')}
                {plan.reactivados.length > 0 ? ` · ${plural(plan.reactivados.length, 'reactivado', 'reactivados')}` : ''})
              </span>
            </Button>
          </div>
        </>
      )}

      {aplicado && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <p className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-200">
            <Check className="h-5 w-5" /> Profesorado actualizado
          </p>
          <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-300">
            {plural(aplicado.altas, 'alta', 'altas')} · {plural(aplicado.cambios, 'ficha cambiada', 'fichas cambiadas')} ·{' '}
            {plural(aplicado.bajas, 'desactivado', 'desactivados')}
            {aplicado.sustituciones &&
              aplicado.sustituciones.nuevas + aplicado.sustituciones.actualizadas + aplicado.sustituciones.apagadas > 0 &&
              ` · coberturas por baja: ${aplicado.sustituciones.nuevas} nuevas, ${aplicado.sustituciones.actualizadas} con fechas nuevas, ${aplicado.sustituciones.apagadas} apagadas`}
          </p>
          {aplicado.detalle.desactivados.some((d) => !d.mantenido) && (
            <p className="mt-1 text-sm text-emerald-700 wrap-anywhere dark:text-emerald-300">
              Pasan a inactivos: {aplicado.detalle.desactivados.filter((d) => !d.mantenido).map((d) => d.nombre).join(', ')}
            </p>
          )}
          {aplicado.detalle.desactivados.some((d) => d.mantenido) && (
            <p className="mt-1 text-sm text-emerald-700 wrap-anywhere dark:text-emerald-300">
              Se quedan activos aunque Educamos les pone baja: {aplicado.detalle.desactivados.filter((d) => d.mantenido).map((d) => d.nombre).join(', ')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

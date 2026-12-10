'use client';

import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { haptic } from '@/lib/haptics';
import { plural } from '@/lib/texto';
import { FileDropzone } from '@/components/educamos/file-dropzone';
import { Button } from '@/components/ui/button';

interface Resumen {
  altas: number;
  cambios: number;
  sinCambios: number;
  bajas: number;
  errores: string[];
  sustituciones?: { nuevas: number; actualizadas: number; apagadas: number };
}

// «3 coberturas por baja nuevas · 1 con fechas cambiadas»: solo lo que haya, o nada si no hay.
function textoCoberturasBaja(s: Resumen['sustituciones']): string | null {
  if (!s) return null;
  const partes = [
    s.nuevas > 0 ? plural(s.nuevas, 'cobertura por baja nueva', 'coberturas por baja nuevas') : null,
    s.actualizadas > 0 ? `${s.actualizadas} con fechas cambiadas` : null,
    s.apagadas > 0 ? `${plural(s.apagadas, 'apagada', 'apagadas')} (Educamos ya no las marca)` : null,
  ].filter(Boolean);
  return partes.length > 0 ? partes.join(' · ') : null;
}

// Import de profesorado: vista previa (dry-run) → confirmar → aplicado.
export function ProfesImport() {
  const [file, setFile] = useState<File | null>(null);
  const [cargando, setCargando] = useState(false);
  const [previa, setPrevia] = useState<Resumen | null>(null);
  const [aplicado, setAplicado] = useState<Resumen | null>(null);

  async function enviar(f: File, dryRun: boolean) {
    setCargando(true);
    try {
      const fd = new FormData();
      fd.append('file', f);
      if (dryRun) fd.append('dryRun', '1');
      const res = await fetch('/api/educamos/admin/sync/profesores', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? 'Error procesando el fichero');
      if (dryRun) {
        setPrevia(data.resumen);
        haptic.tap();
      } else {
        setAplicado(data.resumen);
        setPrevia(null);
        setFile(null);
        toast.success('Profesorado actualizado');
        haptic.success();
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error inesperado');
      haptic.warning();
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="space-y-3">
      <FileDropzone
        id="fichero-profes"
        file={file}
        titulo="Export de profesorado"
        compacto
        onFile={(f) => {
          setFile(f);
          setPrevia(null);
          setAplicado(null);
          void enviar(f, true);
        }}
      />

      {cargando && (
        <p className="flex items-center gap-2 text-sm text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Procesando…
        </p>
      )}

      {previa && file && (
        <div className="space-y-2 rounded-xl bg-zinc-50 p-3 text-sm dark:bg-zinc-800/60">
          <p className="text-zinc-700 dark:text-zinc-200">
            {plural(previa.altas, 'alta', 'altas')} · {plural(previa.cambios, 'cambio', 'cambios')} · {previa.sinCambios} sin cambios ·{' '}
            {previa.bajas} con baja
          </p>
          {textoCoberturasBaja(previa.sustituciones) && (
            <p className="text-zinc-700 dark:text-zinc-200">Coberturas por baja: {textoCoberturasBaja(previa.sustituciones)}</p>
          )}
          {previa.errores.length > 0 && (
            <ul className="list-inside list-disc text-xs text-amber-700 wrap-anywhere dark:text-amber-300">
              {previa.errores.slice(0, 5).map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
<Button type="button" onClick={() => void enviar(file, false)} disabled={cargando} className="w-full">
            <Check aria-hidden /> Aplicar import
          </Button>
        </div>
      )}

      {aplicado && (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          <Check className="h-4 w-4 shrink-0" aria-hidden /> {plural(aplicado.altas, 'alta', 'altas')} · {plural(aplicado.cambios, 'cambio', 'cambios')} ·{' '}
          {aplicado.bajas} con baja
          {textoCoberturasBaja(aplicado.sustituciones) ? ` · ${textoCoberturasBaja(aplicado.sustituciones)}` : ''}
        </p>
      )}
    </div>
  );
}

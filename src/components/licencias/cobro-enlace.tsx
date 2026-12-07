'use client';

// «Informe para secretaría» en Económica: el enlace abierto con caducidad que se le pasa a
// secretaría (ficheros de Educamos, informe en Excel y PDF, lista por alumno). Generar, ver qué
// han descargado, rehacer los datos con el mismo enlace, ampliar la caducidad y anular.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { CalendarPlus, ExternalLink, FileSpreadsheet, RefreshCw } from 'lucide-react';
import { Aviso } from '@/components/ui/aviso';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmarEnLinea } from '@/components/ui/confirmar';
import { Copiable } from '@/components/ui/copiable';
import { Estado } from '@/components/ui/estado';
import { Tarjeta, TarjetaCabecera, TarjetaCuerpo } from '@/components/ui/tarjeta';
import { haptic } from '@/lib/haptics';
import { eurosC, fechaHoraCorta, fechaLarga, type EstadoEnlace } from '@/lib/licencias-cobro';

export interface EnlaceCobroVista {
  id: string;
  url: string;
  estado: EstadoEnlace;
  generadoAt: string;
  caducaAt: string;
  anuladoAt: string | null;
  ficheros: { id: string; titulo: string; grupo: 'educamos' | 'informe'; descargadoAt: string | null; por: string | null }[];
  /** Solo en el vigente: lo que ha cambiado en los pedidos desde que se generó. */
  cambios: { altas: number; bajas: number; cambiados: number; centimosAntes: number; centimosAhora: number } | null;
}

async function llamar(cuerpo: Record<string, string>): Promise<boolean> {
  const res = await fetch('/api/licencias/admin/cobro', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  if (!res.ok) {
    const { error } = (await res.json().catch(() => ({}))) as { error?: string };
    toast.error(error ?? 'No se ha podido hacer');
    haptic.warning();
    return false;
  }
  return true;
}

function frasesCambios(c: NonNullable<EnlaceCobroVista['cambios']>): string {
  const partes = [
    c.altas ? `${c.altas} ${c.altas === 1 ? 'pedido nuevo' : 'pedidos nuevos'}` : null,
    c.cambiados ? `${c.cambiados} ${c.cambiados === 1 ? 'cambiado' : 'cambiados'}` : null,
    c.bajas ? `${c.bajas} ${c.bajas === 1 ? 'que ya no está' : 'que ya no están'}` : null,
  ].filter(Boolean);
  const importe = c.centimosAntes !== c.centimosAhora ? ` (${eurosC(c.centimosAntes)} → ${eurosC(c.centimosAhora)})` : '';
  return `${partes.join(', ')}${importe}`;
}

export function CobroEnlace({ enlaces, hayPedidos }: { enlaces: EnlaceCobroVista[]; hayPedidos: boolean }) {
  const router = useRouter();
  const [generando, setGenerando] = useState(false);
  const [ampliando, setAmpliando] = useState<string | null>(null);
  const vigente = enlaces.find((e) => e.estado === 'vigente') ?? null;
  const anteriores = enlaces.filter((e) => e !== vigente);

  async function generar() {
    setGenerando(true);
    if (await llamar({ accion: 'generar' })) {
      haptic.success();
      toast.success('Enlace generado');
      router.refresh();
    }
    setGenerando(false);
  }

  async function ampliar(id: string) {
    setAmpliando(id);
    if (await llamar({ accion: 'ampliar', id })) {
      haptic.success();
      toast.success('Ampliado tres meses');
      router.refresh();
    }
    setAmpliando(null);
  }

  return (
    <Tarjeta as="section" aria-labelledby="eco-secretaria">
      <TarjetaCabecera
        id="eco-secretaria"
        icono={<FileSpreadsheet />}
        titulo="Informe para secretaría"
        descripcion={
          vigente
            ? `Generado el ${fechaHoraCorta(new Date(vigente.generadoAt))} · disponible hasta el ${fechaLarga(new Date(vigente.caducaAt))}`
            : 'Ficheros de Educamos, informe en Excel y PDF y la lista por alumno, en un enlace que caduca a los tres meses.'
        }
        accion={vigente ? <Estado tono="ok">Vigente</Estado> : undefined}
      />
      <TarjetaCuerpo className="space-y-4">
        {!vigente && (
          <Button onClick={generar} cargando={generando} disabled={!hayPedidos}>
            Generar informe para secretaría
          </Button>
        )}
        {!vigente && !hayPedidos && <p className="text-sm text-zinc-500 dark:text-zinc-400">Aún no hay pedidos que cobrar.</p>}

        {vigente && (
          <>
            {vigente.cambios && (
              <Aviso
                tono="aviso"
                titulo="Los pedidos han cambiado desde que se generó"
                accion={
                  <ConfirmarEnLinea
                    etiqueta="Actualizar datos"
                    icono={<RefreshCw />}
                    variante="default"
                    peligro={false}
                    pregunta="Mismo enlace; lo ya descargado tendrá que volver a bajarse."
                    confirmar="Sí, actualizar"
                    onConfirmar={async () => {
                      if (await llamar({ accion: 'actualizar', id: vigente.id })) {
                        toast.success('Datos actualizados');
                        router.refresh();
                      }
                    }}
                  />
                }
              >
                {frasesCambios(vigente.cambios)}
              </Aviso>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Copiable valor={vigente.url} mono className="min-w-0 flex-1" />
              <a href={vigente.url} target="_blank" rel="noopener" className={buttonVariants({ variant: 'outline' })}>
                <ExternalLink aria-hidden /> Abrir
              </a>
            </div>

            <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {(['educamos', 'informe'] as const).map((grupo) => (
                <ul key={grupo} className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {vigente.ficheros
                    .filter((f) => f.grupo === grupo)
                    .map((f) => (
                      <li key={f.id} className="flex min-h-10 items-center justify-between gap-3 py-1.5 text-sm">
                        <span className="min-w-0 break-words text-zinc-800 dark:text-zinc-200">
                          {grupo === 'educamos' && f.id !== 'educamos.zip' ? `Educamos · ${f.titulo}` : f.id === 'educamos.zip' ? 'Educamos · todos (.zip)' : f.titulo}
                        </span>
                        {f.descargadoAt ? (
                          <Estado tono="ok" title={f.por ? `Con la sesión de ${f.por}` : 'Con el enlace'}>
                            {fechaHoraCorta(new Date(f.descargadoAt))}
                          </Estado>
                        ) : (
                          <Estado tono="neutro">Sin descargar</Estado>
                        )}
                      </li>
                    ))}
                </ul>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
              {!vigente.cambios && (
                <ConfirmarEnLinea
                  etiqueta="Actualizar datos"
                  icono={<RefreshCw />}
                  variante="outline"
                  peligro={false}
                  pregunta="Mismo enlace; lo ya descargado tendrá que volver a bajarse."
                  confirmar="Sí, actualizar"
                  onConfirmar={async () => {
                    if (await llamar({ accion: 'actualizar', id: vigente.id })) {
                      toast.success('Datos actualizados');
                      router.refresh();
                    }
                  }}
                />
              )}
              <Button variant="outline" size="sm" onClick={() => ampliar(vigente.id)} cargando={ampliando === vigente.id}>
                <CalendarPlus aria-hidden /> Ampliar 3 meses
              </Button>
              <ConfirmarEnLinea
                etiqueta="Anular enlace"
                pregunta="El enlace dejará de abrir y se borran sus datos."
                confirmar="Sí, anular"
                onConfirmar={async () => {
                  if (await llamar({ accion: 'anular', id: vigente.id })) {
                    toast.success('Enlace anulado');
                    router.refresh();
                  }
                }}
              />
            </div>
          </>
        )}

        {anteriores.length > 0 && (
          <details className="group rounded-xl border border-zinc-200 dark:border-zinc-800">
            <summary className="flex min-h-11 cursor-pointer list-none items-center px-3 text-sm font-medium text-zinc-700 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:text-zinc-300 [&::-webkit-details-marker]:hidden">
              Enlaces anteriores ({anteriores.length})
            </summary>
            <ul className="divide-y divide-zinc-100 border-t border-zinc-100 dark:divide-zinc-800 dark:border-zinc-800">
              {anteriores.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span className="text-zinc-700 dark:text-zinc-300">Generado el {fechaHoraCorta(new Date(e.generadoAt))}</span>
                  <span className="flex items-center gap-2">
                    {e.estado === 'anulado' ? (
                      <Estado tono="neutro">Anulado</Estado>
                    ) : (
                      <>
                        <Estado tono="aviso">Caducó el {fechaLarga(new Date(e.caducaAt))}</Estado>
                        {!vigente && (
                          <Button variant="outline" size="sm" onClick={() => ampliar(e.id)} cargando={ampliando === e.id}>
                            <CalendarPlus aria-hidden /> Reabrir 3 meses
                          </Button>
                        )}
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </TarjetaCuerpo>
    </Tarjeta>
  );
}

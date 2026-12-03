import Image from 'next/image';
import type { Metadata } from 'next';
import { CobroSecretaria } from '@/components/licencias/cobro-secretaria';
import { Vacio } from '@/components/ui/vacio';
import { COLEGIO } from '@/lib/colegio';
import { estadoEnlace, fechaHoraLarga, fechaLarga, ficherosDelInforme, ultimasDescargas } from '@/lib/licencias-cobro';
import { informePorToken } from '@/lib/licencias-cobro-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Cobro de licencias',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

// El enlace de cobro de licencias para secretaría. Sin login a propósito (el token es la credencial
// y solo abre este informe); deja de abrir al caducar o al anularse desde Licencias → Económica.
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await informePorToken(token);
  const estado = r ? estadoEnlace(r.informe) : null;
  const datos = r?.datos ?? null;

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <main className="anim-stagger mx-auto w-full max-w-4xl px-4 pt-6 pb-16">
        <div className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="rounded-2xl bg-white px-4 py-3 ring-1 ring-zinc-200/70 dark:ring-zinc-800">
            <Image src="/logobur.png" alt={`${COLEGIO.nombre} · Burriana`} width={250} height={125} priority className="h-auto w-[132px]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl dark:text-zinc-100">Cobro de licencias digitales</h1>
            {r && estado === 'vigente' && datos && (
              <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
                {datos.campania} · generado el {fechaHoraLarga(r.informe.generadoAt)}
              </p>
            )}
          </div>
        </div>

        {!r || estado === 'anulado' || !datos ? (
          <Vacio titulo="Este enlace no existe o se ha anulado">Pide uno nuevo a quien te lo envió.</Vacio>
        ) : estado === 'caducado' ? (
          <Vacio titulo={`Este enlace caducó el ${fechaLarga(r.informe.caducaAt)}`}>Pide uno nuevo a quien te lo envió.</Vacio>
        ) : (
          <CobroSecretaria
            token={token}
            informe={datos}
            caducaAt={r.informe.caducaAt.toISOString()}
            descargas={Object.fromEntries(
              Object.entries(ultimasDescargas(ficherosDelInforme(datos), r.descargas, r.informe.generadoAt)).map(([id, d]) => [
                id,
                d?.at.toISOString() ?? null,
              ]),
            )}
          />
        )}
      </main>
    </div>
  );
}

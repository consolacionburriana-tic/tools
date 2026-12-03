import { getSessionUser } from '@/lib/auth-guards';
import { estadoEnlace, ficheroPorId } from '@/lib/licencias-cobro';
import { generarFichero } from '@/lib/licencias-cobro-ficheros';
import { informePorToken, registrarDescarga } from '@/lib/licencias-cobro-server';

export const dynamic = 'force-dynamic';

// Descarga de un fichero del enlace de cobro de secretaría. Sin login a propósito: el token es la
// credencial y solo abre este informe, mientras no caduque ni se anule. Cada descarga se apunta.
export async function GET(_request: Request, { params }: { params: Promise<{ token: string; fichero: string }> }) {
  const { token, fichero } = await params;
  const r = await informePorToken(token);
  if (!r || !r.datos || estadoEnlace(r.informe) !== 'vigente') {
    return new Response('Este enlace ya no está disponible.', { status: 404 });
  }
  const f = ficheroPorId(r.datos, fichero);
  if (!f) return new Response('No existe ese fichero.', { status: 404 });

  const respuesta = await generarFichero(r.datos, f);
  const user = await getSessionUser().catch(() => null);
  await registrarDescarga(r.informe.id, f.id, user?.email ?? null);
  return respuesta;
}

import { NextResponse } from 'next/server';
import { confirmarPorEnlace, horasDeEnlace } from '@/lib/sustituciones-server';
import { avisarConfirmacion } from '@/lib/sustituciones-confirmacion-server';

export const dynamic = 'force-dynamic';

/**
 * Confirmar con el enlace del correo. La página lo llama sola al abrirse (un solo toque, sin segundo
 * botón) y enseña las horas que devuelve. Es un POST y no un GET para que los revisores de enlaces del
 * correo (que solo abren la URL) no confirmen por nadie.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) return NextResponse.json({ estado: 'no_encontrada', horas: [] }, { status: 404 });
  const estado = await confirmarPorEnlace(token);
  if (estado === 'no_encontrada') return NextResponse.json({ estado, horas: [] }, { status: 404 });
  // A Jefatura, como respuesta al aviso (si lo tiene activado). No rompe la confirmación si falla.
  if (estado === 'confirmada') await avisarConfirmacion(token);
  return NextResponse.json({ estado, horas: await horasDeEnlace(token) });
}

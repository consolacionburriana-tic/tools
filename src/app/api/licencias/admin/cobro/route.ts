import { NextResponse } from 'next/server';
import { z } from 'zod';
import { autorDe, isGuardResponse, requireModule } from '@/lib/auth-guards';
import { getCurrentCampaign } from '@/lib/licencias-server';
import {
  actualizarInformeCobro,
  ampliarInformeCobro,
  anularInformeCobro,
  crearInformeCobro,
} from '@/lib/licencias-cobro-server';

// El enlace de cobro para secretaría: generarlo, rehacer sus datos, ampliar la caducidad o anularlo.
const schema = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('generar') }),
  z.object({ accion: z.enum(['actualizar', 'ampliar', 'anular']), id: z.string().uuid() }),
]);

export async function POST(request: Request) {
  const user = await requireModule('licencias');
  if (isGuardResponse(user)) return user;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
  const p = parsed.data;

  if (p.accion === 'generar') {
    const campaign = await getCurrentCampaign();
    if (!campaign) return NextResponse.json({ error: 'No hay campaña' }, { status: 404 });
    const informe = await crearInformeCobro(campaign.id, autorDe(user));
    return NextResponse.json({ ok: true, id: informe.id });
  }
  if (p.accion === 'actualizar') {
    const informe = await actualizarInformeCobro(p.id, autorDe(user));
    return informe ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Ese enlace ya no existe' }, { status: 404 });
  }
  if (p.accion === 'ampliar') {
    const informe = await ampliarInformeCobro(p.id);
    return informe
      ? NextResponse.json({ ok: true, caducaAt: informe.caducaAt.toISOString() })
      : NextResponse.json({ error: 'Ese enlace ya no existe' }, { status: 404 });
  }
  const ok = await anularInformeCobro(p.id);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Ese enlace ya no existe' }, { status: 404 });
}

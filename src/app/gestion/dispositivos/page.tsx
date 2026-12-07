export const dynamic = 'force-dynamic';

import { cookies } from 'next/headers';
import { panelDispositivos } from '@/lib/dispositivos-server';
import { COOKIE_CLASE, VISTAS, type Vista } from '@/lib/dispositivos';
import { PanelDispositivos } from '@/components/dispositivos/panel';

export const metadata = { title: 'Dispositivos 1:1 · Tools Consolación' };

export default async function DispositivosPage({ searchParams }: { searchParams: Promise<{ vista?: string; alumno?: string }> }) {
  const [panel, { vista, alumno }, galletas] = await Promise.all([panelDispositivos(), searchParams, cookies()]);
  const inicial: Vista = (VISTAS as readonly string[]).includes(vista ?? '') ? (vista as Vista) : 'alumnado';
  // `?alumno=<id>` (desde Nouvinguts o Alumnado) entra con su ficha abierta, si está en el alcance.
  const abierto = alumno && panel.alumnos.some((a) => a.id === alumno) ? alumno : null;
  // La clase que se miraba la última vez: va en una cookie para pintarla ya desde el servidor
  // (en sessionStorage se leía después de pintar y la tabla entera cambiaba al cargar).
  const clase = galletas.get(COOKIE_CLASE)?.value ?? '';
  const claseInicial = panel.alumnos.some((a) => `${a.curso}|${a.letra ?? ''}` === clase) ? clase : '';
  return <PanelDispositivos inicial={panel} vistaInicial={inicial} alumnoInicial={abierto} claseInicial={claseInicial} />;
}

export const dynamic = 'force-dynamic';

import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { Eye, LogOut } from 'lucide-react';
import { count, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { abcBehaviorReports, eduStudents, eduSyncRuns, eduTeachers, licOrders } from '@/db/schema';
import { signOut } from '@/auth';
import { getSessionUser } from '@/lib/auth-guards';
import { canAccess, ROLE_LABELS, type Module } from '@/lib/permissions';
import { COOKIE_EMULACION, COOKIE_EMULACION_AVISO } from '@/lib/emulacion';
import { getCurrentCampaign } from '@/lib/licencias-server';
import { getEstadoAutoasm } from '@/lib/autoasm-entregas';
import { accesoComunActivo } from '@/lib/oratorios-server';
import { misTarjetas } from '@/lib/tableros-server';
import { cuentaNouvinguts } from '@/lib/nouvinguts-server';
import { cuentaSinInformar } from '@/lib/dispositivos-server';
import { avisoMisSustituciones, resumenHoy } from '@/lib/sustituciones-server';
import { puedeVerMisSustituciones } from '@/lib/sustituciones';
import { hoyEnEspana } from '@/lib/oratorios';
import { resumenInventario } from '@/lib/inventario-server';
import { hoyISO, resumenUrgente, textoResumenUrgente } from '@/lib/tableros';
import { esTemporadaLicencias } from '@/lib/licencias';
import { herramientasDe, saludo } from '@/lib/escritorio';
import { BIENVENIDA_ID, cookieBienvenida, debeBienvenida, fraseBienvenida } from '@/lib/bienvenida';
import { marcarVisto, yaVisto } from '@/lib/vistos-server';
import { cookieSolicitud, SOLICITABLES } from '@/lib/solicitud-acceso';
import { CONFIGURACION } from '@/lib/configuracion';
import { Escritorio, type Aviso, type Cifra } from '@/components/home/escritorio';
import { SelectorTema } from '@/components/home/selector-tema';
import { Button, buttonVariants } from '@/components/ui/button';
import { BarraSuperior } from '@/components/ui/cabecera-modulo';
import { plural } from '@/lib/texto';

export const metadata = { title: 'Escritorio · Tools Consolación' };

const ZONA = CONFIGURACION.calendario.zonaHoraria;

// Ficha: docs/03-escritorio-admin.md. Aquí se resuelve qué ve cada uno y se cuenta lo que haga
// falta (todo en una tanda); el reparto en grupos está en `src/lib/escritorio.ts` y la pantalla,
// en `components/home/escritorio.tsx`.
/**
 * Si toca la bienvenida, y si toca la da por vista. Sin la tabla auth_vistos en Neon, como antes:
 * la cookie de este navegador. Quien ya la vio con la cookie la tiene vista también en la tabla.
 */
async function tocaBienvenida(email: string, valorCookie: string | undefined, forzar: boolean, emulando: boolean): Promise<boolean> {
  if (forzar) return true;
  if (emulando) return false;
  const clave = `bienvenida:${BIENVENIDA_ID}`;
  const visto = await yaVisto(email, clave);
  if (visto === null) return debeBienvenida(valorCookie, false);
  if (visto) return false;
  await marcarVisto(email, clave);
  return debeBienvenida(valorCookie, false);
}

export default async function EscritorioPage({ searchParams }: { searchParams: Promise<{ bienvenida?: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect('/gestion/login');
  // Con sesión pero sin rol (alumnado, cuentas que no son del claustro): a la portada de fuera.
  if (!user.role) redirect('/');
  const [galletas, { bienvenida: forzar }] = await Promise.all([cookies(), searchParams]);
  // La bienvenida: una vez por persona tras el estreno, entre desde el dispositivo que entre
  // (auth_vistos), o siempre con `?bienvenida=1`. Emulando no sale: no se gasta la de otro.
  const nombreCookie = cookieBienvenida(user.email);
  const bienvenida = (await tocaBienvenida(user.email, galletas.get(nombreCookie)?.value, forzar === '1', !!user.emulando))
    ? { frase: fraseBienvenida(user.email), cookie: nombreCookie }
    : null;
  // Los accesos que ya pidió desde este navegador: su tarjeta sale como «Solicitud enviada».
  const solicitadas = SOLICITABLES.filter((m) => galletas.has(cookieSolicitud(user.email, m)));
  const puede = (m: Module) => canAccess(user, m);
  const ahora = new Date();
  const temporadaLicencias = puede('licencias') && esTemporadaLicencias(ahora);

  const [alumnos, profes, ultimoSync, pedidos, registrosAbc, estadoAsm, oratoriosComun, misTareas, nouvinguts, sinIpad, inventario, sustHoy, misSust] = await Promise.all([
    puede('educamos') ? db.select({ n: count() }).from(eduStudents).where(eq(eduStudents.active, true)) : null,
    puede('educamos') ? db.select({ n: count() }).from(eduTeachers).where(eq(eduTeachers.active, true)) : null,
    puede('educamos') ? db.select({ at: eduSyncRuns.createdAt }).from(eduSyncRuns).orderBy(desc(eduSyncRuns.createdAt)).limit(1) : null,
    puede('licencias')
      ? getCurrentCampaign().then((c) => (c ? db.select({ n: count() }).from(licOrders).where(eq(licOrders.campaignId, c.id)) : null))
      : null,
    puede('abc') ? db.select({ n: count() }).from(abcBehaviorReports) : null,
    // AUTOASM avisa en el arranque de curso y cuando hay alumnado nuevo sin pasar por Apple School Manager.
    puede('autoasm') ? getEstadoAutoasm(ahora).catch(() => null) : null,
    // Oratorios: el claustro solo lo ve si quien lo lleva ha abierto el acceso común.
    !puede('oratorios') && puede('oratorios-ver') ? accesoComunActivo().catch(() => false) : false,
    puede('tableros') ? misTarjetas(user.email).catch(() => null) : null,
    puede('nouvinguts') ? cuentaNouvinguts().catch(() => null) : null,
    puede('dispositivos') ? cuentaSinInformar().catch(() => null) : null,
    puede('inventario') ? resumenInventario().catch(() => null) : null,
    puede('sustituciones') ? resumenHoy().catch(() => null) : null,
    // «Tus sustituciones» (docs/32, decisión 16): mientras sea prueba de concepto, solo con el módulo.
    puedeVerMisSustituciones(user) ? avisoMisSustituciones(user.email).catch(() => []) : [],
  ]);
  const urgente = misTareas ? resumenUrgente(misTareas, hoyISO(ahora)) : null;
  const textoUrgente = urgente ? textoResumenUrgente(urgente) : '';

  // ── Las cifras: una línea bajo el saludo, solo para quien tiene esos datos ──
  const cifras: Cifra[] = [];
  if (alumnos) cifras.push({ valor: String(alumnos[0].n), etiqueta: 'alumnos' });
  if (profes) cifras.push({ valor: String(profes[0].n), etiqueta: 'profes' });
  if (ultimoSync?.[0]) {
    cifras.push({
      prefijo: 'Educamos al',
      valor: new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: ZONA }).format(ultimoSync[0].at),
      etiqueta: '',
    });
  }
  if (pedidos) cifras.push({ valor: String(pedidos[0].n), etiqueta: 'pedidos de licencias' });
  if (registrosAbc) cifras.push({ valor: String(registrosAbc[0].n), etiqueta: 'registros ABC' });

  // ── Ahora: lo que pide que alguien haga algo hoy ──
  const avisos: Aviso[] = [];
  if (temporadaLicencias) {
    avisos.push({
      clave: 'licencias',
      titulo: 'Campaña de licencias',
      texto:
        ahora.getMonth() === 5
          ? `Pedidos del curso que viene${pedidos ? ` · ${plural(pedidos[0].n, 'pedido', 'pedidos')}` : ''}`
          : `Rezagados, altas y códigos${pedidos ? ` · ${plural(pedidos[0].n, 'pedido', 'pedidos')}` : ''}`,
      href: '/gestion/licencias',
      tono: 'azul',
      icono: 'licencias',
    });
  }
  if (estadoAsm && (estadoAsm.alumnosSinPasar.length > 0 || estadoAsm.esTemporada)) {
    const nuevos = estadoAsm.alumnosSinPasar.length;
    avisos.push({
      clave: 'autoasm',
      titulo: 'Apple School Manager',
      texto: nuevos > 0 ? `${plural(nuevos, 'alumno nuevo', 'alumnos nuevos')} sin cuenta en el iPad` : 'Arranque de curso: falta la primera subida',
      href: '/gestion/autoasm',
      tono: nuevos > 0 ? 'ambar' : 'azul',
      icono: 'autoasm',
    });
  }
  if (urgente && textoUrgente) {
    avisos.push({
      clave: 'tableros',
      titulo: 'Tus tareas',
      texto: textoUrgente,
      href: '/gestion/tableros',
      tono: urgente.vencidas ? 'rojo' : 'azul',
      icono: 'tableros',
    });
  }
  if (nouvinguts) {
    avisos.push({
      clave: 'nouvinguts',
      titulo: 'Nouvinguts',
      texto: `${plural(nouvinguts, 'alumno nuevo', 'alumnos nuevos')} con pasos por hacer`,
      href: '/gestion/nouvinguts',
      tono: 'azul',
      icono: 'nouvinguts',
    });
  }
  if (sinIpad) {
    avisos.push({
      clave: 'dispositivos',
      titulo: 'Dispositivos 1:1',
      texto: `${plural(sinIpad, 'alumno', 'alumnos')} sin informar de su iPad`,
      href: '/gestion/dispositivos',
      tono: 'ambar',
      icono: 'dispositivos',
    });
  }
  // Inventario y aulas: del 10-jul al 30-sep, hasta que se ajusten las clases del curso que viene.
  if (inventario?.ajustarCurso) {
    avisos.push({
      clave: 'inventario',
      titulo: 'Clases de cada aula',
      texto: `Curso ${inventario.ajustarCurso}: ajusta qué clase va en cada aula`,
      href: `/gestion/inventario/clases?curso=${inventario.ajustarCurso}`,
      tono: 'ambar',
      icono: 'inventario',
    });
  }

  if (misSust.length > 0) {
    const hoyIso = hoyEnEspana(ahora);
    const deHoy = misSust.filter((s) => s.fecha === hoyIso);
    const primera = deHoy[0];
    avisos.push({
      clave: 'mis-sustituciones',
      titulo: 'Tus sustituciones',
      texto: primera
        ? `Hoy a las ${primera.horaInicio.replace(/^0/, '')}${primera.grupos ? ` en ${primera.grupos}` : ''}${primera.aula ? `, ${primera.aula}` : ''}${deHoy.length > 1 ? ` y ${plural(deHoy.length - 1, 'hora más', 'horas más')}` : ''}`
        : `${plural(misSust.length, 'hora', 'horas')} en los próximos días`,
      href: '/gestion/mis-sustituciones',
      tono: primera ? 'ambar' : 'azul',
      icono: 'sustituciones',
    });
  }

  const herramientas = herramientasDe(user, {
    oratoriosComun,
    nouvinguts,
    dispositivosSinInformar: sinIpad,
    inventario,
    sustituciones: sustHoy,
    tableros: misTareas
      ? { pendientes: misTareas.length, urgente: textoUrgente ? { texto: textoUrgente, tono: urgente?.vencidas ? 'rojo' : 'azul' } : null }
      : null,
  });

  const pila = (user.nombre ?? '').trim().split(/\s+/)[0] || null;
  const fecha = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONA }).format(ahora);

  return (
    <div className="min-h-dvh bg-zinc-50 dark:bg-zinc-950">
      <BarraSuperior
        ancho="ancho"
        izquierda={
          <div className="flex min-w-0 items-center gap-3">
            <Image src="/logobur.png" alt="" width={36} height={36} className="h-9 w-auto shrink-0 rounded-lg bg-white" />
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-zinc-900 dark:text-zinc-100">Tools Consolación</p>
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                {user.nombre ?? user.email} · {ROLE_LABELS[user.role]}
              </p>
            </div>
          </div>
        }
        derecha={
          <>
            <Link href="/?vista=familia" aria-label="Ver la portada como la ve una familia" className={buttonVariants({ variant: 'outline', size: 'sm', className: 'px-3' })}>
              <Eye aria-hidden /> <span className="hidden md:inline">Ver como familia</span>
            </Link>
            <SelectorTema />
            <form
              action={async () => {
                'use server';
                // Cerrar sesión también cierra una emulación que se hubiera quedado puesta.
                const galletas = await cookies();
                galletas.delete(COOKIE_EMULACION);
                galletas.delete(COOKIE_EMULACION_AVISO);
                await signOut({ redirectTo: '/gestion/login' });
              }}
            >
              <Button type="submit" variant="outline" size="sm" aria-label="Salir" className="px-3">
                <LogOut aria-hidden /> <span className="hidden md:inline">Salir</span>
              </Button>
            </form>
          </>
        }
      />

      <Escritorio
        saludo={pila ? `${saludo(ahora, ZONA)}, ${pila}` : saludo(ahora, ZONA)}
        fecha={fecha}
        cifras={cifras}
        avisos={avisos}
        herramientas={herramientas}
        solicitadas={solicitadas}
        bienvenida={bienvenida}
      />
    </div>
  );
}

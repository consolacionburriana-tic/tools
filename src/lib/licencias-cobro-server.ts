// Informe de cobro de licencias para secretaría · BBDD. La lógica (qué entra, cómo se suma, cuándo
// caduca) es pura y vive en `licencias-cobro.ts`; aquí solo se lee la campaña y se guarda el enlace.
import { randomBytes } from 'node:crypto';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import {
  eduStudents,
  licBooks,
  licCampaigns,
  licCobroDescargas,
  licCobroInformes,
  licOrderItems,
  licOrders,
  licStudents,
  type LicCobroInforme,
} from '@/db/schema';
import { ON_EDU, alumnoVivo } from '@/lib/licencias-alumno-server';
import { indexarLibros } from '@/lib/licencias-exports';
import {
  aCentimos,
  ampliarCaducidad,
  compararAlumnos,
  cursoEducamos,
  esTokenCobro,
  leerInforme,
  MESES_ENLACE,
  sumarMeses,
  type AlumnoCobro,
  type Descarga,
  type InformeCobro,
} from '@/lib/licencias-cobro';

/**
 * La foto de lo que hay que cobrar en una campaña: cada pedido vivo (no archivado) con importe,
 * sus licencias con el precio al que se pidieron y el total que vio la familia. Un solo viaje.
 */
export async function construirInformeCobro(campaignId: string, ahora: Date = new Date()): Promise<InformeCobro> {
  const [[campania], alumnos, libros, pedidos, lineas] = await Promise.all([
    db.select({ name: licCampaigns.name, academicYear: licCampaigns.academicYear }).from(licCampaigns).where(eq(licCampaigns.id, campaignId)),
    db
      .select({
        id: licStudents.id,
        codAlu: licStudents.studentCode,
        educamosId: alumnoVivo.educamosId,
        apellidos: alumnoVivo.apellidos,
        nombre: alumnoVivo.nombre,
        curso: alumnoVivo.curso,
        letra: alumnoVivo.letra,
      })
      .from(licStudents)
      .innerJoin(eduStudents, ON_EDU)
      .where(eq(licStudents.campaignId, campaignId)),
    db
      .select({ cod: licBooks.cod, curso: licBooks.curso, asignatura: licBooks.asignatura, editorial: licBooks.editorial, lengua: licBooks.lengua })
      .from(licBooks)
      .where(eq(licBooks.campaignId, campaignId)),
    db
      .select({ id: licOrders.id, studentId: licOrders.studentId, curso: licOrders.curso, total: licOrders.totalPrice })
      .from(licOrders)
      .where(and(eq(licOrders.campaignId, campaignId), eq(licOrders.archived, false))),
    db
      .select({
        orderId: licOrderItems.orderId,
        cod: licOrderItems.bookCod,
        asignatura: licOrderItems.asignatura,
        precio: licOrderItems.precio,
        createdAt: licOrderItems.createdAt,
      })
      .from(licOrderItems)
      .innerJoin(licOrders, eq(licOrderItems.orderId, licOrders.id))
      .where(and(eq(licOrders.campaignId, campaignId), eq(licOrders.archived, false))),
  ]);
  if (!campania) throw new Error('No existe la campaña');

  const alumnoPorId = new Map(alumnos.map((a) => [a.id, a]));
  const libroDe = indexarLibros(libros);
  const lineasPorPedido = new Map<string, typeof lineas>();
  for (const l of lineas) lineasPorPedido.set(l.orderId, [...(lineasPorPedido.get(l.orderId) ?? []), l]);

  const filas: AlumnoCobro[] = [];
  for (const o of pedidos) {
    const a = alumnoPorId.get(o.studentId);
    const centimos = aCentimos(o.total);
    if (!a || centimos <= 0) continue;
    const cursoPedido = o.curso ?? a.curso ?? '';
    filas.push({
      id: a.id,
      codAlu: a.codAlu,
      educamosId: a.educamosId?.trim() || null,
      curso: cursoEducamos(cursoPedido),
      cursoPedido,
      letra: a.letra,
      apellidos: a.apellidos,
      nombre: a.nombre,
      centimos,
      licencias: (lineasPorPedido.get(o.id) ?? [])
        .sort((x, y) => x.createdAt.getTime() - y.createdAt.getTime() || x.cod.localeCompare(y.cod))
        .map((l) => {
          const libro = libroDe(cursoPedido, l.cod);
          return {
            cod: l.cod,
            asignatura: libro?.asignatura || l.asignatura || l.cod,
            editorial: libro?.editorial ?? '',
            lengua: libro?.lengua ?? '',
            centimos: aCentimos(l.precio),
          };
        }),
    });
  }

  return {
    version: 1,
    campania: campania.name,
    cursoEscolar: campania.academicYear,
    generadoAt: ahora.toISOString(),
    alumnos: filas.sort(compararAlumnos),
  };
}

// ─── El enlace ────────────────────────────────────────────────────────────────

/** `cob_` + 24 bytes aleatorios en base64url (32 caracteres): imposible de adivinar. */
export function nuevoTokenCobro(): string {
  return `cob_${randomBytes(24).toString('base64url')}`;
}

export interface InformeConDescargas {
  informe: LicCobroInforme;
  datos: InformeCobro | null;
  descargas: Descarga[];
}

export async function crearInformeCobro(campaignId: string, generadoPor: string | null): Promise<LicCobroInforme> {
  const ahora = new Date();
  const datos = await construirInformeCobro(campaignId, ahora);
  const [fila] = await db
    .insert(licCobroInformes)
    .values({
      campaignId,
      token: nuevoTokenCobro(),
      datos,
      generadoAt: ahora,
      generadoPor,
      caducaAt: sumarMeses(ahora, MESES_ENLACE),
    })
    .returning();
  return fila;
}

/** Rehace la foto con lo que hay ahora. Mismo enlace; lo descargado antes deja de contar. */
export async function actualizarInformeCobro(id: string, generadoPor: string | null): Promise<LicCobroInforme | null> {
  const [actual] = await db.select().from(licCobroInformes).where(eq(licCobroInformes.id, id));
  if (!actual || actual.anuladoAt) return null;
  const ahora = new Date();
  const datos = await construirInformeCobro(actual.campaignId, ahora);
  const [fila] = await db
    .update(licCobroInformes)
    .set({ datos, generadoAt: ahora, generadoPor })
    .where(eq(licCobroInformes.id, id))
    .returning();
  return fila ?? null;
}

export async function ampliarInformeCobro(id: string): Promise<LicCobroInforme | null> {
  const [actual] = await db.select().from(licCobroInformes).where(eq(licCobroInformes.id, id));
  if (!actual || actual.anuladoAt) return null;
  const [fila] = await db
    .update(licCobroInformes)
    .set({ caducaAt: ampliarCaducidad(actual.caducaAt) })
    .where(eq(licCobroInformes.id, id))
    .returning();
  return fila ?? null;
}

/** Anular cierra el enlace para siempre y borra la foto: lo anulado no guarda datos personales. */
export async function anularInformeCobro(id: string): Promise<boolean> {
  const r = await db
    .update(licCobroInformes)
    .set({ anuladoAt: new Date(), datos: null })
    .where(eq(licCobroInformes.id, id))
    .returning({ id: licCobroInformes.id });
  return r.length > 0;
}

/** Los enlaces de una campaña, el más nuevo primero, con sus descargas. */
export async function informesDeCampania(campaignId: string): Promise<InformeConDescargas[]> {
  const [informes, descargas] = await Promise.all([
    db.select().from(licCobroInformes).where(eq(licCobroInformes.campaignId, campaignId)).orderBy(desc(licCobroInformes.createdAt)),
    db
      .select({ informeId: licCobroDescargas.informeId, fichero: licCobroDescargas.fichero, at: licCobroDescargas.at, por: licCobroDescargas.por })
      .from(licCobroDescargas)
      .where(
        inArray(
          licCobroDescargas.informeId,
          db.select({ id: licCobroInformes.id }).from(licCobroInformes).where(eq(licCobroInformes.campaignId, campaignId)),
        ),
      ),
  ]);
  return informes.map((informe) => ({
    informe,
    datos: leerInforme(informe.datos),
    descargas: descargas.filter((d) => d.informeId === informe.id),
  }));
}

/** El informe de un enlace (vigente o no: quien llama decide qué enseñar). */
export async function informePorToken(token: string): Promise<InformeConDescargas | null> {
  if (!esTokenCobro(token)) return null;
  // Un solo viaje: las descargas por subconsulta sobre el token.
  const [[informe], descargas] = await Promise.all([
    db.select().from(licCobroInformes).where(eq(licCobroInformes.token, token)),
    db
      .select({ fichero: licCobroDescargas.fichero, at: licCobroDescargas.at, por: licCobroDescargas.por })
      .from(licCobroDescargas)
      .where(inArray(licCobroDescargas.informeId, db.select({ id: licCobroInformes.id }).from(licCobroInformes).where(eq(licCobroInformes.token, token)))),
  ]);
  if (!informe) return null;
  return { informe, datos: leerInforme(informe.datos), descargas };
}

export async function registrarDescarga(informeId: string, fichero: string, por: string | null): Promise<void> {
  await db.insert(licCobroDescargas).values({ informeId, fichero, por });
}

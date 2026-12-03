// Informe de cobro de licencias para secretaría · lógica pura (sin BBDD, sin IO).
//
// Qué es: una FOTO de lo que hay que cobrar a cada alumno (sus licencias de pago y el total del
// pedido), tomada al pulsar «Generar informe para secretaría» y servida por un enlace abierto que
// caduca a los tres meses. De esa foto salen, siempre iguales entre sí:
//   · los .xlsx que se suben a Educamos (uno por curso: columna E = ID Educamos, F = importe),
//   · el informe en Excel y en PDF para comprobar a mano,
//   · y la pantalla del enlace, con el buscador por alumno.
//
// El dinero va en CÉNTIMOS enteros: sumar 242 importes en coma flotante acaba en ,0000001.
// La foto se construye en `licencias-cobro-server.ts`; los ficheros, en `licencias-cobro-ficheros.ts`.
import { z } from 'zod';
import { CURSOS_FORM, cursoLabel } from '@/lib/licencias';
import { ordenCurso } from '@/lib/cursos';
import { CONFIGURACION } from '@/lib/configuracion';

// ─── La foto ──────────────────────────────────────────────────────────────────

const licenciaSchema = z.object({
  cod: z.string(),
  asignatura: z.string(),
  editorial: z.string(),
  lengua: z.string(),
  centimos: z.number().int(),
});

const alumnoSchema = z.object({
  id: z.string(),
  codAlu: z.string(),
  educamosId: z.string().nullable(),
  /** Curso con el que se sube a Educamos: los PDC van dentro de su 3º/4º de ESO. */
  curso: z.string(),
  /** Curso del catálogo que pidió (`3PDC`, `4ESO`…): es el que da sentido a los códigos. */
  cursoPedido: z.string(),
  letra: z.string().nullable(),
  apellidos: z.string(),
  nombre: z.string(),
  licencias: z.array(licenciaSchema),
  /** Total del pedido, lo que vio la familia al confirmar. */
  centimos: z.number().int(),
});

export const informeCobroSchema = z.object({
  version: z.literal(1),
  campania: z.string(),
  cursoEscolar: z.string(),
  generadoAt: z.string(),
  alumnos: z.array(alumnoSchema),
});

export type LicenciaCobro = z.infer<typeof licenciaSchema>;
export type AlumnoCobro = z.infer<typeof alumnoSchema>;
export type InformeCobro = z.infer<typeof informeCobroSchema>;

/** Lee la foto guardada en BBDD; null si no está o no tiene la forma esperada. */
export function leerInforme(datos: unknown): InformeCobro | null {
  const r = informeCobroSchema.safeParse(datos);
  return r.success ? r.data : null;
}

// ─── Dinero ───────────────────────────────────────────────────────────────────

/** `'27.60'` / `27.6` → `2760`. Lo que no es número cuenta como 0. */
export function aCentimos(valor: string | number | null | undefined): number {
  const n = typeof valor === 'number' ? valor : parseFloat(valor ?? '');
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** `2760` → `27,60 €`. */
export function eurosC(centimos: number): string {
  return (centimos / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
}

// ─── Cursos y orden ───────────────────────────────────────────────────────────

/** El curso con el que el alumno va a Educamos: `3PDC` → `3ESO`; el resto, tal cual. */
export function cursoEducamos(cursoPedido: string): string {
  return CURSOS_FORM.find((c) => c.value === cursoPedido)?.base ?? cursoPedido;
}

/** `1ESO` → `1º ESO`, `6PRI` → `6º EP`, `3PDC` → `3º ESO PDC`. */
export function nombreCurso(curso: string): string {
  if (curso === '5PRI') return '5º EP';
  return cursoLabel(curso);
}

/** La clase que se enseña: `1º ESO A`, o `3º ESO PDC` para quien pidió el catálogo de PDC. */
export function claseDe(a: Pick<AlumnoCobro, 'curso' | 'cursoPedido' | 'letra'>): string {
  if (a.cursoPedido !== a.curso) return nombreCurso(a.cursoPedido);
  return [nombreCurso(a.curso), a.letra && !/pdc/i.test(a.letra) ? a.letra : null].filter(Boolean).join(' ');
}

export function compararCursos(a: string, b: string): number {
  return ordenCurso(a) - ordenCurso(b) || a.localeCompare(b, 'es');
}

/** Por curso, apellidos y nombre: el orden de las listas de clase y el de los ficheros de Educamos. */
export function compararAlumnos(a: AlumnoCobro, b: AlumnoCobro): number {
  return (
    compararCursos(a.curso, b.curso) ||
    a.apellidos.localeCompare(b.apellidos, 'es', { sensitivity: 'base' }) ||
    a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
  );
}

export function cursosDelInforme(informe: InformeCobro): string[] {
  return [...new Set(informe.alumnos.map((a) => a.curso))].sort(compararCursos);
}

export function alumnosDeCurso(informe: InformeCobro, curso: string): AlumnoCobro[] {
  return informe.alumnos.filter((a) => a.curso === curso).sort(compararAlumnos);
}

// ─── Resúmenes ────────────────────────────────────────────────────────────────

export interface ResumenCurso {
  curso: string;
  alumnos: number;
  licencias: number;
  centimos: number;
  /** Alumnos que NO entran en el fichero de Educamos por no tener ID. */
  sinId: number;
}

export function resumenPorCurso(informe: InformeCobro): ResumenCurso[] {
  return cursosDelInforme(informe).map((curso) => {
    const lista = informe.alumnos.filter((a) => a.curso === curso);
    return {
      curso,
      alumnos: lista.length,
      licencias: lista.reduce((n, a) => n + a.licencias.length, 0),
      centimos: lista.reduce((n, a) => n + a.centimos, 0),
      sinId: lista.filter((a) => !a.educamosId).length,
    };
  });
}

export function totalesInforme(informe: InformeCobro) {
  return {
    alumnos: informe.alumnos.length,
    licencias: informe.alumnos.reduce((n, a) => n + a.licencias.length, 0),
    centimos: informe.alumnos.reduce((n, a) => n + a.centimos, 0),
  };
}

export interface FilaLicencia {
  cod: string;
  curso: string;
  editorial: string;
  asignatura: string;
  lengua: string;
  precioCentimos: number;
  unidades: number;
  centimos: number;
}

/**
 * Unidades por licencia, para cuadrar con lo pedido a las editoriales. La identidad de un libro es
 * curso + código (el mismo código vive en 3ESO y en 3PDC); y si un mismo libro se cobró a dos
 * precios —un cambio de catálogo a mitad de campaña— salen dos filas, porque en una sola el
 * «precio × unidades» no cuadraría.
 */
export function porLicencia(informe: InformeCobro): FilaLicencia[] {
  const filas = new Map<string, FilaLicencia>();
  for (const a of informe.alumnos) {
    for (const l of a.licencias) {
      const clave = `${a.cursoPedido}|${l.cod}|${l.centimos}`;
      const f = filas.get(clave);
      if (f) {
        f.unidades += 1;
        f.centimos += l.centimos;
      } else {
        filas.set(clave, {
          cod: l.cod,
          curso: a.cursoPedido,
          editorial: l.editorial,
          asignatura: l.asignatura,
          lengua: l.lengua,
          precioCentimos: l.centimos,
          unidades: 1,
          centimos: l.centimos,
        });
      }
    }
  }
  return [...filas.values()].sort(
    (x, y) =>
      (x.editorial || '~').localeCompare(y.editorial || '~', 'es') ||
      compararCursos(cursoEducamos(x.curso), cursoEducamos(y.curso)) ||
      x.cod.localeCompare(y.cod, 'es'),
  );
}

// ─── Lo que va a Educamos ─────────────────────────────────────────────────────

export interface FilaEducamos {
  educamosId: string;
  /** En euros (número), como lo espera la columna F. */
  importe: number;
}

/**
 * Las filas del .xlsx de un curso: solo quien tiene algo que pagar y un ID con el que Educamos le
 * pueda encontrar. Quien no tiene ID sale en las comprobaciones, no se pierde en silencio.
 */
export function filasEducamos(informe: InformeCobro, curso: string): FilaEducamos[] {
  return alumnosDeCurso(informe, curso)
    .filter((a) => a.centimos > 0 && a.educamosId)
    .map((a) => ({ educamosId: a.educamosId!, importe: a.centimos / 100 }));
}

export interface Comprobaciones {
  /** Tienen importe pero no ID de Educamos: hay que cobrarles a mano. */
  sinIdEducamos: AlumnoCobro[];
  /** La suma de sus licencias no da el total del pedido. */
  descuadres: AlumnoCobro[];
  /** El mismo ID de Educamos en dos alumnos: se cobraría dos veces a la misma persona. */
  idsRepetidos: string[];
}

export function comprobaciones(informe: InformeCobro): Comprobaciones {
  const vistos = new Map<string, number>();
  for (const a of informe.alumnos) if (a.educamosId) vistos.set(a.educamosId, (vistos.get(a.educamosId) ?? 0) + 1);
  return {
    sinIdEducamos: informe.alumnos.filter((a) => a.centimos > 0 && !a.educamosId).sort(compararAlumnos),
    descuadres: informe.alumnos
      .filter((a) => a.licencias.reduce((n, l) => n + l.centimos, 0) !== a.centimos)
      .sort(compararAlumnos),
    idsRepetidos: [...vistos].filter(([, n]) => n > 1).map(([id]) => id),
  };
}

// ─── Ficheros ─────────────────────────────────────────────────────────────────

export type TipoFichero = 'educamos-zip' | 'educamos' | 'xlsx' | 'pdf';

export interface FicheroCobro {
  /** Lo que va en la URL de descarga y en `lic_cobro_descargas.fichero`. */
  id: string;
  tipo: TipoFichero;
  /** Nombre del fichero descargado. */
  nombre: string;
  titulo: string;
  curso?: string;
}

const sufijoCurso = (cursoEscolar: string) => cursoEscolar.replace(/^(\d{4})\D+\d{2}(\d{2})$/, '$1-$2').replace(/\//g, '-');

export function ficherosDelInforme(informe: InformeCobro): FicheroCobro[] {
  const sufijo = sufijoCurso(informe.cursoEscolar);
  return [
    { id: 'educamos.zip', tipo: 'educamos-zip', nombre: `Educamos-licencias-${sufijo}.zip`, titulo: 'Todos los cursos' },
    ...cursosDelInforme(informe).map((curso) => ({
      id: `educamos-${curso}.xlsx`,
      tipo: 'educamos' as const,
      nombre: nombreFicheroEducamos(curso, informe.cursoEscolar),
      titulo: nombreCurso(curso),
      curso,
    })),
    { id: 'informe.xlsx', tipo: 'xlsx', nombre: `Cobro-licencias-${sufijo}.xlsx`, titulo: 'Informe en Excel' },
    { id: 'informe.pdf', tipo: 'pdf', nombre: `Cobro-licencias-${sufijo}.pdf`, titulo: 'Informe en PDF' },
  ];
}

export function nombreFicheroEducamos(curso: string, cursoEscolar: string): string {
  return `Educamos-${curso}-licencias-${sufijoCurso(cursoEscolar)}.xlsx`;
}

export function ficheroPorId(informe: InformeCobro, id: string): FicheroCobro | null {
  return ficherosDelInforme(informe).find((f) => f.id === id) ?? null;
}

// ─── Descargas ────────────────────────────────────────────────────────────────

export interface Descarga {
  fichero: string;
  at: Date;
  por?: string | null;
}

/**
 * Última descarga de cada fichero desde que se generaron los datos (lo bajado antes de un
 * «Actualizar datos» ya no vale). Bajar el .zip cuenta para todos los cursos que lleva dentro.
 */
export function ultimasDescargas(
  ficheros: FicheroCobro[],
  descargas: Descarga[],
  generadoAt: Date,
): Record<string, Descarga | null> {
  const ultima = (id: string) =>
    descargas
      .filter((d) => d.fichero === id && d.at.getTime() >= generadoAt.getTime())
      .reduce<Descarga | null>((max, d) => (!max || d.at > max.at ? d : max), null);
  const zip = ultima('educamos.zip');
  return Object.fromEntries(
    ficheros.map((f) => {
      const propia = ultima(f.id);
      if (f.tipo !== 'educamos' || !zip) return [f.id, propia];
      return [f.id, !propia || zip.at > propia.at ? zip : propia];
    }),
  );
}

// ─── ¿Ha cambiado algo desde la foto? ─────────────────────────────────────────

export interface Diferencias {
  altas: number;
  bajas: number;
  cambiados: number;
  centimosAntes: number;
  centimosAhora: number;
}

/** Compara la foto con lo que hay ahora, alumno a alumno (importe y licencias). */
export function diferencias(antes: InformeCobro, ahora: InformeCobro): Diferencias {
  const firma = (a: AlumnoCobro) => `${a.centimos}|${a.educamosId ?? ''}|${a.licencias.map((l) => `${l.cod}:${l.centimos}`).sort().join(',')}`;
  const previo = new Map(antes.alumnos.map((a) => [a.id, firma(a)]));
  const actual = new Map(ahora.alumnos.map((a) => [a.id, firma(a)]));
  let altas = 0;
  let cambiados = 0;
  for (const [id, f] of actual) {
    const p = previo.get(id);
    if (p === undefined) altas++;
    else if (p !== f) cambiados++;
  }
  return {
    altas,
    bajas: [...previo.keys()].filter((id) => !actual.has(id)).length,
    cambiados,
    centimosAntes: totalesInforme(antes).centimos,
    centimosAhora: totalesInforme(ahora).centimos,
  };
}

export const hayDiferencias = (d: Diferencias) => d.altas + d.bajas + d.cambiados > 0;

// ─── El enlace ────────────────────────────────────────────────────────────────

/** Lo que dura el enlace al generarlo, y lo que se amplía cada vez. */
export const MESES_ENLACE = 3;

/** Mismo día N meses después; si ese mes no tiene ese día, el último del mes (31-nov → 30-nov). */
export function sumarMeses(fecha: Date, meses: number): Date {
  const r = new Date(fecha);
  const dia = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + meses);
  const ultimo = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(dia, ultimo));
  return r;
}

/** Ampliar suma desde la caducidad si sigue vigente, o desde hoy si ya había caducado. */
export function ampliarCaducidad(caducaAt: Date, ahora: Date = new Date()): Date {
  return sumarMeses(caducaAt > ahora ? caducaAt : ahora, MESES_ENLACE);
}

export type EstadoEnlace = 'vigente' | 'caducado' | 'anulado';

export function estadoEnlace(i: { caducaAt: Date; anuladoAt: Date | null }, ahora: Date = new Date()): EstadoEnlace {
  if (i.anuladoAt) return 'anulado';
  return i.caducaAt > ahora ? 'vigente' : 'caducado';
}

/** `cob_` + 32 caracteres base64url. Se comprueba antes de ir a la BBDD. */
export function esTokenCobro(token: string): boolean {
  return /^cob_[A-Za-z0-9_-]{32}$/.test(token);
}

export const rutaInformeCobro = (token: string) => `/cobro-licencias/${token}`;

// ─── Fechas para pantalla y papel (el servidor va en UTC) ─────────────────────

const ZONA = CONFIGURACION.calendario.zonaHoraria;

/** `3 de diciembre de 2026` */
export function fechaLarga(d: Date): string {
  return d.toLocaleDateString('es-ES', { timeZone: ZONA, day: 'numeric', month: 'long', year: 'numeric' });
}

/** `3 de diciembre de 2026, 13:05` */
export function fechaHoraLarga(d: Date): string {
  return `${fechaLarga(d)}, ${d.toLocaleTimeString('es-ES', { timeZone: ZONA, hour: '2-digit', minute: '2-digit' })}`;
}

/** `03/12/2026 13:05` */
export function fechaHoraCorta(d: Date): string {
  return d.toLocaleString('es-ES', {
    timeZone: ZONA,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

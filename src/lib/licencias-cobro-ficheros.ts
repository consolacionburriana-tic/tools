// Los ficheros del informe de cobro de licencias. Solo PINTAN la foto (`InformeCobro`): así los
// .xlsx de Educamos, el Excel y el PDF no pueden decir cosas distintas. Ver `licencias-cobro.ts`.
//
//  · Educamos: el formato EXACTO de las hojas que secretaría sube cada año (fijado con las de
//    2025): un .xlsx por curso, una hoja con el nombre del curso, SIN cabecera, columnas A-D
//    vacías, E = ID Educamos (texto) y F = importe (número). Se escribe con SheetJS y tabla de
//    cadenas compartidas, como el .xlsx que sale de Google Sheets que Educamos ya se tragaba: a
//    este fichero no se le pone ni un estilo, que lo lee una máquina.
//  · Informe en Excel: con estilos (`xlsx-escribir.ts`): resumen, todos los alumnos, una hoja por
//    curso, unidades por licencia y lo que va a Educamos con el nombre al lado.
//  · Informe en PDF (pdf-lib): portada con índice que se toca, una «ficha» por alumno (sus
//    licencias, el precio de cada una y el total) curso a curso, y las unidades por licencia.
//    Lleva marcadores, así que en cualquier visor se salta de curso en curso desde el lateral.
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import {
  PDFDocument,
  PDFHexString,
  PDFName,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type PDFRef,
} from 'pdf-lib';
import { LOGO_COLE_PNG_BASE64 } from '@/lib/logo-cole';
import { escribirXlsx, type EntradaCelda, type EstiloCelda, type Hoja } from '@/lib/xlsx-escribir';
import { aWinAnsi } from '@/lib/alumnado-informe-formatos';
import {
  alumnosDeCurso,
  claseDe,
  comprobaciones,
  cursoEducamos,
  cursosDelInforme,
  eurosC,
  fechaHoraLarga,
  filasEducamos,
  nombreCurso,
  nombreFicheroEducamos,
  porLicencia,
  resumenPorCurso,
  totalesInforme,
  type FicheroCobro,
  type InformeCobro,
} from '@/lib/licencias-cobro';

// ─── Descarga ─────────────────────────────────────────────────────────────────

const MIME: Record<FicheroCobro['tipo'], string> = {
  'educamos-zip': 'application/zip',
  educamos: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
};

/** El fichero pedido, listo para mandarlo: lo usan el enlace de secretaría y «Económica». */
export async function generarFichero(informe: InformeCobro, f: FicheroCobro): Promise<Response> {
  const cuerpo =
    f.tipo === 'educamos-zip'
      ? await educamosZip(informe)
      : f.tipo === 'educamos'
        ? educamosXlsx(informe, f.curso!)
        : f.tipo === 'xlsx'
          ? await informeCobroXlsx(informe)
          : await informeCobroPdf(informe);
  return new Response(new Uint8Array(cuerpo), {
    headers: {
      'Content-Type': MIME[f.tipo],
      'Content-Disposition': `attachment; filename="${f.nombre}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}

// ─── Educamos ─────────────────────────────────────────────────────────────────

/** El .xlsx de un curso tal cual lo importa Educamos. */
export function educamosXlsx(informe: InformeCobro, curso: string): Buffer {
  const filas = filasEducamos(informe, curso);
  const ws = XLSX.utils.aoa_to_sheet(filas.map((f) => [null, null, null, null, f.educamosId, f.importe]));
  ws['!cols'] = Array.from({ length: 6 }, () => ({ wch: 12.63 }));
  // El rango declarado empieza en E, como en las hojas que ya se subían (A-D no existen).
  if (filas.length > 0) ws['!ref'] = `E1:F${filas.length}`;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, curso);
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', bookSST: true, compression: true }) as Buffer;
}

/** Todos los cursos en un .zip, para bajarlos de una vez. */
export async function educamosZip(informe: InformeCobro): Promise<Buffer> {
  const zip = new JSZip();
  for (const curso of cursosDelInforme(informe)) {
    zip.file(nombreFicheroEducamos(curso, informe.cursoEscolar), educamosXlsx(informe, curso));
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

// ─── Excel ────────────────────────────────────────────────────────────────────

const AZUL = '1D4ED8';
const AZUL_OSCURO = '1E3A8A';
const GRIS = '71717A';
const CEBRA = 'F4F7FB';
const FMT_EUROS = '#,##0.00 "€"';

/** Un tono por curso para reconocerlos de un vistazo (texto y pestaña). Lo demás, en azul. */
const TONO_CURSO: Record<string, string> = {
  '5PRI': 'B45309',
  '6PRI': 'C2410C',
  '1ESO': '1D4ED8',
  '2ESO': '047857',
  '3ESO': '7C3AED',
  '4ESO': 'BE185D',
};
const tonoCurso = (curso: string) => TONO_CURSO[cursoEducamos(curso)] ?? AZUL;

const cab = (extra: EstiloCelda = {}): EstiloCelda => ({
  negrita: true,
  color: 'FFFFFF',
  fondo: AZUL_OSCURO,
  vertical: 'center',
  ...extra,
});

/** Licencias de un alumno en una línea: «Inglés (Cambridge) 27,60 € · Francés (SM) 23,40 €». */
function detalleLicencias(a: InformeCobro['alumnos'][number]): string {
  return a.licencias
    .map((l) => `${l.asignatura || l.cod}${l.editorial ? ` (${l.editorial})` : ''} ${eurosC(l.centimos)}`)
    .join(' · ');
}

function filaAlumno(a: InformeCobro['alumnos'][number], i: number, conCurso: boolean): EntradaCelda[] {
  const base: EstiloCelda = { vertical: 'top', ...(i % 2 === 1 ? { fondo: CEBRA } : {}) };
  return [
    ...(conCurso ? [{ valor: nombreCurso(a.curso), estilo: { ...base, negrita: true, color: tonoCurso(a.curso) } }] : []),
    { valor: claseDe(a), estilo: base },
    { valor: a.codAlu, estilo: { ...base, color: GRIS } },
    { valor: a.apellidos, estilo: { ...base, negrita: true } },
    { valor: a.nombre, estilo: base },
    a.educamosId
      ? { valor: a.educamosId, estilo: { ...base, fuente: 'Consolas', color: '3F3F46' } }
      : { valor: 'SIN ID — cobrar a mano', estilo: { ...base, negrita: true, color: 'B45309', fondo: 'FEF3C7' } },
    { valor: a.licencias.length, estilo: { ...base, horizontal: 'center' } },
    { valor: a.licencias.map((l) => l.cod).join(', '), estilo: { ...base, color: GRIS, ajustarTexto: true } },
    { valor: detalleLicencias(a), estilo: { ...base, ajustarTexto: true } },
    { valor: a.centimos / 100, estilo: { ...base, negrita: true, formato: FMT_EUROS } },
  ];
}

const CABECERA_ALUMNOS = ['Clase', 'Cód. alumno', 'Apellidos', 'Nombre', 'ID Educamos', 'Nº', 'Códigos', 'Licencias', 'Importe'];
const ANCHOS_ALUMNOS = [12, 12, 24, 16, 38, 5, 26, 58, 12];

export async function informeCobroXlsx(informe: InformeCobro): Promise<Buffer> {
  const resumen = resumenPorCurso(informe);
  const totales = totalesInforme(informe);
  const comp = comprobaciones(informe);
  const generado = fechaHoraLarga(new Date(informe.generadoAt));

  // ── Resumen ──
  const filasResumen: EntradaCelda[][] = [
    [{ valor: `Cobro de licencias digitales · ${informe.campania}`, estilo: { negrita: true, tamano: 15, color: AZUL_OSCURO, vertical: 'center' } }],
    [{ valor: `Generado el ${generado}`, estilo: { color: GRIS } }],
    [],
    ['Curso', 'Alumnos', 'Licencias', 'Importe', 'Fichero para Educamos', 'Filas'].map((t, i) => ({
      valor: t,
      estilo: cab(i > 0 && i !== 4 ? { horizontal: 'right' } : {}),
    })),
    ...resumen.map((r, i) => {
      const est: EstiloCelda = i % 2 === 1 ? { fondo: CEBRA } : {};
      return [
        { valor: nombreCurso(r.curso), estilo: { ...est, negrita: true, color: tonoCurso(r.curso) } },
        { valor: r.alumnos, estilo: est },
        { valor: r.licencias, estilo: est },
        { valor: r.centimos / 100, estilo: { ...est, formato: FMT_EUROS } },
        { valor: nombreFicheroEducamos(r.curso, informe.cursoEscolar), estilo: { ...est, color: GRIS } },
        { valor: filasEducamos(informe, r.curso).length, estilo: est },
      ];
    }),
    [
      { valor: 'Total', estilo: { negrita: true, fondo: 'DBEAFE' } },
      { valor: totales.alumnos, estilo: { negrita: true, fondo: 'DBEAFE' } },
      { valor: totales.licencias, estilo: { negrita: true, fondo: 'DBEAFE' } },
      { valor: totales.centimos / 100, estilo: { negrita: true, fondo: 'DBEAFE', formato: FMT_EUROS } },
      { valor: '', estilo: { fondo: 'DBEAFE' } },
      { valor: resumen.reduce((n, r) => n + filasEducamos(informe, r.curso).length, 0), estilo: { negrita: true, fondo: 'DBEAFE' } },
    ],
    [],
    [{ valor: 'Comprobaciones', estilo: { negrita: true, tamano: 12, color: AZUL_OSCURO } }],
    lineaComprobacion(
      comp.sinIdEducamos.length,
      'Todos los alumnos con importe tienen ID de Educamos.',
      `${comp.sinIdEducamos.length} con importe y sin ID de Educamos: no van en los ficheros, hay que cobrarles a mano (${comp.sinIdEducamos.map((a) => `${a.apellidos}, ${a.nombre}`).join('; ')}).`,
    ),
    lineaComprobacion(
      comp.descuadres.length,
      'Cada pedido suma lo mismo que sus licencias.',
      `${comp.descuadres.length} pedidos cuyas licencias no suman el total (${comp.descuadres.map((a) => `${a.apellidos}, ${a.nombre}`).join('; ')}).`,
    ),
    lineaComprobacion(comp.idsRepetidos.length, 'Ningún ID de Educamos se repite.', `${comp.idsRepetidos.length} IDs de Educamos repetidos: ${comp.idsRepetidos.join(', ')}.`),
    [],
    [{ valor: 'Ficheros para Educamos: uno por curso, sin cabecera. Columna E = ID de Educamos, columna F = importe.', estilo: { color: GRIS } }],
  ];

  // ── Todos los alumnos (con SUBTOTAL, que respeta el filtro) ──
  const ordenados = cursosDelInforme(informe).flatMap((c) => alumnosDeCurso(informe, c));
  const filasTodos: EntradaCelda[][] = [
    ['Curso', ...CABECERA_ALUMNOS].map((t, i) => ({ valor: t, estilo: cab(i === 6 ? { horizontal: 'center' } : {}) })),
    ...ordenados.map((a, i) => filaAlumno(a, i, true)),
    filaTotal(ordenados.length + 1, 10, 3, 'Total de lo filtrado', 'SUBTOTAL(9,'),
  ];

  // ── Una hoja por curso ──
  const hojasCurso: Hoja[] = cursosDelInforme(informe).map((curso) => {
    const lista = alumnosDeCurso(informe, curso);
    return {
      nombre: nombreCurso(curso),
      colorPestana: tonoCurso(curso),
      congelar: 'A2',
      altoCabecera: 22,
      columnas: ANCHOS_ALUMNOS.map((ancho) => ({ ancho })),
      autofiltro: `A1:I${lista.length + 1}`,
      filas: [
        CABECERA_ALUMNOS.map((t, i) => ({ valor: t, estilo: cab(i === 5 ? { horizontal: 'center' } : {}) })),
        ...lista.map((a, i) => filaAlumno(a, i, false)),
        filaTotal(lista.length + 1, 9, 2, `Total ${nombreCurso(curso)}`, 'SUM('),
      ],
    };
  });

  // ── Por licencia ──
  const licencias = porLicencia(informe);
  const filasLic: EntradaCelda[][] = [
    ['Editorial', 'Código', 'Curso', 'Asignatura', 'Idioma', 'Precio', 'Uds', 'Importe'].map((t, i) => ({
      valor: t,
      estilo: cab(i >= 5 ? { horizontal: 'right' } : {}),
    })),
    ...licencias.map((l, i) => {
      const est: EstiloCelda = i % 2 === 1 ? { fondo: CEBRA } : {};
      return [
        { valor: l.editorial || '—', estilo: { ...est, negrita: true } },
        { valor: l.cod, estilo: est },
        { valor: nombreCurso(l.curso), estilo: { ...est, color: tonoCurso(l.curso) } },
        { valor: l.asignatura, estilo: est },
        { valor: l.lengua, estilo: { ...est, color: GRIS } },
        { valor: l.precioCentimos / 100, estilo: { ...est, formato: FMT_EUROS } },
        { valor: l.unidades, estilo: { ...est, negrita: true } },
        { valor: l.centimos / 100, estilo: { ...est, formato: FMT_EUROS } },
      ];
    }),
    [
      { valor: 'Total', estilo: { negrita: true, fondo: 'DBEAFE' } },
      ...Array.from({ length: 5 }, () => ({ valor: '', estilo: { fondo: 'DBEAFE' } })),
      { formula: `SUM(G2:G${licencias.length + 1})`, estilo: { negrita: true, fondo: 'DBEAFE' } },
      { formula: `SUM(H2:H${licencias.length + 1})`, estilo: { negrita: true, fondo: 'DBEAFE', formato: FMT_EUROS } },
    ],
  ];

  // ── Lo que va a Educamos, con el nombre al lado para poder comprobar ──
  const filasEdu: EntradaCelda[][] = [
    ['Curso', 'ID Educamos (col. E)', 'Importe (col. F)', 'Alumno', 'Fichero'].map((t) => ({ valor: t, estilo: cab() })),
    ...cursosDelInforme(informe).flatMap((curso) =>
      alumnosDeCurso(informe, curso)
        .filter((a) => a.centimos > 0 && a.educamosId)
        .map((a) => [
          { valor: nombreCurso(curso), estilo: { negrita: true, color: tonoCurso(curso) } },
          { valor: a.educamosId!, estilo: { fuente: 'Consolas' } },
          { valor: a.centimos / 100, estilo: { formato: FMT_EUROS } },
          `${a.apellidos}, ${a.nombre}`,
          { valor: nombreFicheroEducamos(curso, informe.cursoEscolar), estilo: { color: GRIS } },
        ]),
    ),
  ];

  return escribirXlsx({
    fuente: 'Arial',
    hojas: [
      { nombre: 'Resumen', filas: filasResumen, columnas: [{ ancho: 16 }, { ancho: 10 }, { ancho: 10 }, { ancho: 14 }, { ancho: 44 }, { ancho: 8 }], altoCabecera: 26, colorPestana: AZUL_OSCURO },
      {
        nombre: 'Todos los alumnos',
        filas: filasTodos,
        columnas: [{ ancho: 10 }, ...ANCHOS_ALUMNOS.map((ancho) => ({ ancho }))],
        congelar: 'A2',
        autofiltro: `A1:J${ordenados.length + 1}`,
        altoCabecera: 22,
        colorPestana: AZUL,
      },
      ...hojasCurso,
      { nombre: 'Por licencia', filas: filasLic, columnas: [{ ancho: 14 }, { ancho: 18 }, { ancho: 12 }, { ancho: 34 }, { ancho: 12 }, { ancho: 10 }, { ancho: 7 }, { ancho: 12 }], congelar: 'A2', autofiltro: `A1:H${licencias.length + 1}`, altoCabecera: 22, colorPestana: '52525B' },
      { nombre: 'Para Educamos', filas: filasEdu, columnas: [{ ancho: 10 }, { ancho: 40 }, { ancho: 16 }, { ancho: 34 }, { ancho: 40 }], congelar: 'A2', autofiltro: true, altoCabecera: 22, colorPestana: '52525B' },
    ],
  });
}

function lineaComprobacion(problemas: number, ok: string, mal: string): EntradaCelda[] {
  return [
    {
      valor: problemas === 0 ? `✓ ${ok}` : `⚠ ${mal}`,
      estilo: problemas === 0 ? { color: '047857' } : { color: 'B45309', negrita: true },
    },
  ];
}

/** Fila de total: la etiqueta bajo «Apellidos» (`colEtiqueta`) y la suma bajo la última columna. */
function filaTotal(ultimaFila: number, columnas: number, colEtiqueta: number, etiqueta: string, funcion: string): EntradaCelda[] {
  const col = String.fromCharCode(64 + columnas);
  return Array.from({ length: columnas }, (_, i) => {
    const estilo: EstiloCelda = { negrita: true, fondo: 'DBEAFE' };
    if (i === colEtiqueta) return { valor: etiqueta, estilo };
    if (i === columnas - 1) return { formula: `${funcion}${col}2:${col}${ultimaFila})`, estilo: { ...estilo, formato: FMT_EUROS } };
    return { valor: '', estilo };
  });
}

// ─── PDF ──────────────────────────────────────────────────────────────────────

const color = (hex: string) =>
  rgb(parseInt(hex.slice(0, 2), 16) / 255, parseInt(hex.slice(2, 4), 16) / 255, parseInt(hex.slice(4, 6), 16) / 255);

const C = {
  tinta: color('18181B'),
  gris: color('52525B'),
  grisClaro: color('71717A'),
  linea: color('E4E4E7'),
  cebra: color('F8FAFC'),
  azul: color(AZUL),
  azulOscuro: color(AZUL_OSCURO),
  azulFondo: color('EFF6FF'),
  totalFondo: color('DBEAFE'),
  ambar: color('B45309'),
  ambarFondo: color('FEF3C7'),
  verde: color('047857'),
  verdeFondo: color('ECFDF5'),
};

function recortar(texto: string, fuente: PDFFont, tamano: number, ancho: number): string {
  const t0 = aWinAnsi(texto);
  if (fuente.widthOfTextAtSize(t0, tamano) <= ancho) return t0;
  let t = t0;
  while (t.length > 1 && fuente.widthOfTextAtSize(`${t}…`, tamano) > ancho) t = t.slice(0, -1);
  return `${t}…`;
}

/** Parte un texto en líneas que quepan en `ancho`. */
function partir(texto: string, fuente: PDFFont, tamano: number, ancho: number): string[] {
  const lineas: string[] = [];
  let actual = '';
  for (const p of aWinAnsi(texto).split(/\s+/)) {
    const prueba = actual ? `${actual} ${p}` : p;
    if (!actual || fuente.widthOfTextAtSize(prueba, tamano) <= ancho) actual = prueba;
    else {
      lineas.push(actual);
      actual = p;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

interface Lienzo {
  pdf: PDFDocument;
  normal: PDFFont;
  negrita: PDFFont;
  mono: PDFFont;
  logo: PDFImage | null;
}

const ANCHO = 595.28;
const ALTO = 841.89;
const MARGEN = 36;
const UTIL = ANCHO - MARGEN * 2;
const SUELO = MARGEN + 10;

function texto(p: PDFPage, t: string, x: number, y: number, size: number, font: PDFFont, c = C.tinta) {
  p.drawText(aWinAnsi(t), { x, y, size, font, color: c });
}
function textoDcha(p: PDFPage, t: string, xDcha: number, y: number, size: number, font: PDFFont, c = C.tinta) {
  const s = aWinAnsi(t);
  p.drawText(s, { x: xDcha - font.widthOfTextAtSize(s, size), y, size, font, color: c });
}

/** Enlace interno: un rectángulo de la página que lleva a otra. */
function enlazar(l: Lienzo, desde: PDFPage, rect: [number, number, number, number], a: PDFPage) {
  const annot = l.pdf.context.obj({
    Type: 'Annot',
    Subtype: 'Link',
    Rect: rect,
    Border: [0, 0, 0],
    Dest: [a.ref, 'XYZ', null, null, null],
  });
  desde.node.addAnnot(l.pdf.context.register(annot));
}

/** Marcadores del lateral del visor (un nivel). */
function marcadores(l: Lienzo, items: { titulo: string; pagina: PDFPage }[]) {
  if (items.length === 0) return;
  const ctx = l.pdf.context;
  const raiz = ctx.nextRef();
  const refs: PDFRef[] = items.map(() => ctx.nextRef());
  items.forEach((it, i) => {
    ctx.assign(
      refs[i],
      ctx.obj({
        Title: PDFHexString.fromText(it.titulo),
        Parent: raiz,
        Dest: [it.pagina.ref, 'XYZ', null, null, null],
        ...(i > 0 ? { Prev: refs[i - 1] } : {}),
        ...(i < items.length - 1 ? { Next: refs[i + 1] } : {}),
      }),
    );
  });
  ctx.assign(raiz, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: items.length }));
  l.pdf.catalog.set(PDFName.of('Outlines'), raiz);
  l.pdf.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
}

export async function informeCobroPdf(informe: InformeCobro): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(aWinAnsi(`Cobro de licencias digitales · ${informe.campania}`));
  pdf.setCreator('Tools · Colegio Consolación Burriana');
  const l: Lienzo = {
    pdf,
    normal: await pdf.embedFont(StandardFonts.Helvetica),
    negrita: await pdf.embedFont(StandardFonts.HelveticaBold),
    mono: await pdf.embedFont(StandardFonts.Courier),
    // El logo no puede tumbar el informe: si fallara, sale sin él.
    logo: await pdf.embedPng(Buffer.from(LOGO_COLE_PNG_BASE64, 'base64')).catch(() => null),
  };
  const generado = fechaHoraLarga(new Date(informe.generadoAt));
  const paginas: PDFPage[] = [];

  const membrete = (p: PDFPage, seccion: string) => {
    let x = MARGEN;
    const top = ALTO - MARGEN;
    if (l.logo) {
      const h = 22;
      const w = (l.logo.width / l.logo.height) * h;
      p.drawImage(l.logo, { x, y: top - h, width: w, height: h });
      x += w + 10;
    }
    texto(p, `Cobro de licencias · ${informe.campania}`, x, top - 14, 9, l.negrita, C.gris);
    textoDcha(p, seccion, ANCHO - MARGEN, top - 14, 9, l.negrita, C.azul);
    p.drawLine({ start: { x: MARGEN, y: top - 28 }, end: { x: ANCHO - MARGEN, y: top - 28 }, thickness: 0.8, color: C.azul });
    return top - 40;
  };
  const nueva = (seccion: string) => {
    const p = pdf.addPage([ANCHO, ALTO]);
    paginas.push(p);
    return { p, y: membrete(p, seccion) };
  };

  // La portada se pinta al final, cuando ya se sabe en qué página empieza cada curso.
  const portada = pdf.addPage([ANCHO, ALTO]);
  paginas.push(portada);

  // ── Una sección por curso: la ficha de cada alumno ──
  const COL_ALUMNO = 198;
  const COL_TOTAL = 66;
  const COL_LIC = UTIL - COL_ALUMNO - COL_TOTAL;
  const COL_PRECIO = 50;
  const xLic = MARGEN + COL_ALUMNO;
  const xTotal = ANCHO - MARGEN;
  const inicioCurso = new Map<string, PDFPage>();

  const cabeceraTabla = (p: PDFPage, y: number) => {
    p.drawRectangle({ x: MARGEN, y: y - 16, width: UTIL, height: 16, color: C.azulFondo });
    texto(p, 'ALUMNO/A', MARGEN + 6, y - 11, 7, l.negrita, C.azul);
    texto(p, 'LICENCIAS', xLic + 6, y - 11, 7, l.negrita, C.azul);
    textoDcha(p, 'PRECIO', xLic + COL_LIC - 6, y - 11, 7, l.negrita, C.azul);
    textoDcha(p, 'TOTAL', xTotal - 6, y - 11, 7, l.negrita, C.azul);
    return y - 16;
  };

  for (const r of resumenPorCurso(informe)) {
    const nombre = nombreCurso(r.curso);
    let { p, y } = nueva(nombre);
    inicioCurso.set(r.curso, p);
    texto(p, nombre, MARGEN, y - 20, 20, l.negrita, C.tinta);
    textoDcha(
      p,
      `${r.alumnos} ${r.alumnos === 1 ? 'alumno' : 'alumnos'} · ${r.licencias} licencias · ${eurosC(r.centimos)}`,
      ANCHO - MARGEN,
      y - 18,
      9.5,
      l.negrita,
      C.gris,
    );
    y = cabeceraTabla(p, y - 32);

    alumnosDeCurso(informe, r.curso).forEach((a, i) => {
      const lineasLic = Math.max(1, a.licencias.length);
      const alto = 7 + Math.max(27, 8 + (lineasLic - 1) * 11) + 7;
      if (y - alto < SUELO + 24) {
        ({ p, y } = nueva(`${nombre} (sigue)`));
        y = cabeceraTabla(p, y);
      }
      if (i % 2 === 1) p.drawRectangle({ x: MARGEN, y: y - alto, width: UTIL, height: alto, color: C.cebra });
      const b1 = y - 7 - 8;
      // Columna del alumno: nombre, clase y código, ID de Educamos.
      texto(p, recortar(`${a.apellidos}, ${a.nombre}`, l.negrita, 9, COL_ALUMNO - 12), MARGEN + 6, b1, 9, l.negrita);
      texto(p, recortar(`${claseDe(a)} · ${a.codAlu}`, l.normal, 7.5, COL_ALUMNO - 12), MARGEN + 6, b1 - 10.5, 7.5, l.normal, C.gris);
      if (a.educamosId) texto(p, recortar(a.educamosId, l.mono, 6.5, COL_ALUMNO - 12), MARGEN + 6, b1 - 19.5, 6.5, l.mono, C.grisClaro);
      else texto(p, 'Sin ID de Educamos: cobrar a mano', MARGEN + 6, b1 - 19.5, 6.5, l.negrita, C.ambar);
      // Columna de licencias: asignatura, editorial y código; el precio a la derecha.
      a.licencias.forEach((lic, j) => {
        const bl = b1 - j * 11;
        const asig = recortar(lic.asignatura || lic.cod, l.normal, 8, COL_LIC - COL_PRECIO - 20);
        texto(p, asig, xLic + 6, bl, 8, l.normal);
        const resto = [lic.editorial, lic.cod].filter(Boolean).join(' · ');
        const xResto = xLic + 6 + l.normal.widthOfTextAtSize(asig, 8) + 5;
        const hueco = xLic + COL_LIC - COL_PRECIO - 6 - xResto;
        if (hueco > 20) texto(p, recortar(resto, l.normal, 6.5, hueco), xResto, bl, 6.5, l.normal, C.grisClaro);
        textoDcha(p, eurosC(lic.centimos), xLic + COL_LIC - 6, bl, 8, l.normal, C.gris);
      });
      textoDcha(p, eurosC(a.centimos), xTotal - 6, b1, 10, l.negrita);
      p.drawLine({ start: { x: MARGEN, y: y - alto }, end: { x: ANCHO - MARGEN, y: y - alto }, thickness: 0.4, color: C.linea });
      y -= alto;
    });

    if (y - 22 < SUELO) ({ p, y } = nueva(`${nombre} (sigue)`));
    p.drawRectangle({ x: MARGEN, y: y - 22, width: UTIL, height: 22, color: C.totalFondo });
    texto(p, `Total ${nombre}`, MARGEN + 6, y - 14.5, 9.5, l.negrita, C.azulOscuro);
    texto(p, `${r.alumnos} alumnos · ${r.licencias} licencias`, xLic + 6, y - 14.5, 8.5, l.normal, C.azulOscuro);
    textoDcha(p, eurosC(r.centimos), xTotal - 6, y - 14.5, 10.5, l.negrita, C.azulOscuro);
  }

  // ── Unidades por licencia, por editorial ──
  const filasLic = porLicencia(informe);
  let paginaLicencias: PDFPage | null = null;
  if (filasLic.length > 0) {
    let { p, y } = nueva('Por licencia');
    paginaLicencias = p;
    texto(p, 'Por licencia y editorial', MARGEN, y - 20, 20, l.negrita);
    y -= 34;
    const cols = [
      { t: 'CÓDIGO', w: 92 },
      { t: 'CURSO', w: 58 },
      { t: 'ASIGNATURA', w: 180 },
      { t: 'PRECIO', w: 60, dcha: true },
      { t: 'UDS', w: 44, dcha: true },
      { t: 'IMPORTE', w: UTIL - 92 - 58 - 180 - 60 - 44, dcha: true },
    ];
    const xs = cols.reduce<number[]>((acc, c, i) => [...acc, i === 0 ? MARGEN : acc[i - 1] + cols[i - 1].w], []);
    const cabLic = (pg: PDFPage, yy: number) => {
      pg.drawRectangle({ x: MARGEN, y: yy - 16, width: UTIL, height: 16, color: C.azulFondo });
      cols.forEach((c, i) =>
        c.dcha
          ? textoDcha(pg, c.t, xs[i] + c.w - 6, yy - 11, 7, l.negrita, C.azul)
          : texto(pg, c.t, xs[i] + 6, yy - 11, 7, l.negrita, C.azul),
      );
      return yy - 16;
    };
    y = cabLic(p, y);
    const editoriales = [...new Set(filasLic.map((f) => f.editorial))];
    for (const ed of editoriales) {
      const suyas = filasLic.filter((f) => f.editorial === ed);
      if (y - 18 - 15 * Math.min(3, suyas.length) < SUELO) {
        ({ p, y } = nueva('Por licencia (sigue)'));
        y = cabLic(p, y);
      }
      texto(p, ed || 'Sin editorial', MARGEN + 6, y - 13, 9.5, l.negrita, C.azulOscuro);
      y -= 18;
      suyas.forEach((f, i) => {
        if (y - 15 < SUELO) {
          ({ p, y } = nueva('Por licencia (sigue)'));
          y = cabLic(p, y);
        }
        if (i % 2 === 1) p.drawRectangle({ x: MARGEN, y: y - 15, width: UTIL, height: 15, color: C.cebra });
        const b = y - 10.5;
        const valores = [f.cod, nombreCurso(f.curso), f.asignatura, eurosC(f.precioCentimos), String(f.unidades), eurosC(f.centimos)];
        cols.forEach((c, k) => {
          const fuente = k === 4 ? l.negrita : l.normal;
          const v = recortar(valores[k], fuente, 8, c.w - 12);
          if (c.dcha) textoDcha(p, v, xs[k] + c.w - 6, b, 8, fuente);
          else texto(p, v, xs[k] + 6, b, 8, fuente);
        });
        y -= 15;
      });
      if (y - 18 < SUELO) ({ p, y } = nueva('Por licencia (sigue)'));
      const uds = suyas.reduce((n, f) => n + f.unidades, 0);
      const imp = suyas.reduce((n, f) => n + f.centimos, 0);
      p.drawLine({ start: { x: MARGEN, y }, end: { x: ANCHO - MARGEN, y }, thickness: 0.6, color: C.linea });
      texto(p, `Total ${ed || 'sin editorial'}`, xs[2] + 6, y - 12, 8, l.negrita, C.gris);
      textoDcha(p, String(uds), xs[4] + cols[4].w - 6, y - 12, 8, l.negrita, C.gris);
      textoDcha(p, eurosC(imp), xs[5] + cols[5].w - 6, y - 12, 8, l.negrita, C.gris);
      y -= 22;
    }
    const tot = totalesInforme(informe);
    if (y - 22 < SUELO) ({ p, y } = nueva('Por licencia (sigue)'));
    p.drawRectangle({ x: MARGEN, y: y - 22, width: UTIL, height: 22, color: C.totalFondo });
    texto(p, 'Total', MARGEN + 6, y - 14.5, 10, l.negrita, C.azulOscuro);
    textoDcha(p, String(tot.licencias), xs[4] + cols[4].w - 6, y - 14.5, 10, l.negrita, C.azulOscuro);
    textoDcha(p, eurosC(tot.centimos), xs[5] + cols[5].w - 6, y - 14.5, 10, l.negrita, C.azulOscuro);
  }

  // ── Portada, con el índice que se toca ──
  {
    const p = portada;
    let y = ALTO - MARGEN;
    if (l.logo) {
      const h = 56;
      const w = (l.logo.width / l.logo.height) * h;
      p.drawImage(l.logo, { x: MARGEN, y: y - h, width: w, height: h });
    }
    y -= 92;
    texto(p, 'Cobro de licencias digitales', MARGEN, y, 26, l.negrita);
    y -= 22;
    texto(p, informe.campania, MARGEN, y, 13, l.negrita, C.azul);
    y -= 16;
    texto(p, `Generado el ${generado}`, MARGEN, y, 9.5, l.normal, C.grisClaro);
    y -= 26;

    const tot = totalesInforme(informe);
    const cifras = [
      { t: 'ALUMNOS', v: String(tot.alumnos) },
      { t: 'LICENCIAS', v: String(tot.licencias) },
      { t: 'IMPORTE TOTAL', v: eurosC(tot.centimos) },
    ];
    const wCaja = (UTIL - 20) / 3;
    cifras.forEach((c, i) => {
      const x = MARGEN + i * (wCaja + 10);
      p.drawRectangle({ x, y: y - 58, width: wCaja, height: 58, color: C.azulFondo });
      texto(p, c.t, x + 12, y - 18, 7.5, l.negrita, C.azul);
      texto(p, c.v, x + 12, y - 44, 20, l.negrita, C.azulOscuro);
    });
    y -= 82;

    texto(p, 'Por curso', MARGEN, y, 12, l.negrita);
    texto(p, 'Toca un curso para ir a sus fichas', MARGEN + 70, y, 8, l.normal, C.grisClaro);
    y -= 10;
    const cx = [MARGEN, MARGEN + 150, MARGEN + 240, MARGEN + 330, ANCHO - MARGEN];
    p.drawRectangle({ x: MARGEN, y: y - 18, width: UTIL, height: 18, color: C.azulFondo });
    texto(p, 'CURSO', cx[0] + 8, y - 12, 7, l.negrita, C.azul);
    textoDcha(p, 'ALUMNOS', cx[1] + 60, y - 12, 7, l.negrita, C.azul);
    textoDcha(p, 'LICENCIAS', cx[2] + 60, y - 12, 7, l.negrita, C.azul);
    textoDcha(p, 'IMPORTE', cx[3] + 80, y - 12, 7, l.negrita, C.azul);
    textoDcha(p, 'PÁGINA', cx[4] - 8, y - 12, 7, l.negrita, C.azul);
    y -= 18;
    const filaIndice = (etiqueta: string, alumnos: string, lic: string, imp: string, destino: PDFPage | null | undefined, i: number) => {
      if (i % 2 === 1) p.drawRectangle({ x: MARGEN, y: y - 24, width: UTIL, height: 24, color: C.cebra });
      const b = y - 15.5;
      texto(p, etiqueta, cx[0] + 8, b, 10.5, l.negrita);
      textoDcha(p, alumnos, cx[1] + 60, b, 10, l.normal);
      textoDcha(p, lic, cx[2] + 60, b, 10, l.normal);
      textoDcha(p, imp, cx[3] + 80, b, 10, l.negrita);
      if (destino) {
        textoDcha(p, `pág. ${paginas.indexOf(destino) + 1}  ›`, cx[4] - 8, b, 9.5, l.negrita, C.azul);
        enlazar(l, p, [MARGEN, y - 24, ANCHO - MARGEN, y], destino);
      }
      p.drawLine({ start: { x: MARGEN, y: y - 24 }, end: { x: ANCHO - MARGEN, y: y - 24 }, thickness: 0.4, color: C.linea });
      y -= 24;
    };
    resumenPorCurso(informe).forEach((r, i) =>
      filaIndice(nombreCurso(r.curso), String(r.alumnos), String(r.licencias), eurosC(r.centimos), inicioCurso.get(r.curso), i),
    );
    p.drawRectangle({ x: MARGEN, y: y - 24, width: UTIL, height: 24, color: C.totalFondo });
    texto(p, 'Total', cx[0] + 8, y - 15.5, 10.5, l.negrita, C.azulOscuro);
    textoDcha(p, String(tot.alumnos), cx[1] + 60, y - 15.5, 10, l.negrita, C.azulOscuro);
    textoDcha(p, String(tot.licencias), cx[2] + 60, y - 15.5, 10, l.negrita, C.azulOscuro);
    textoDcha(p, eurosC(tot.centimos), cx[3] + 80, y - 15.5, 10, l.negrita, C.azulOscuro);
    y -= 34;
    if (paginaLicencias) {
      texto(p, 'Por licencia y editorial', MARGEN + 8, y - 4, 10.5, l.negrita);
      texto(p, 'Unidades e importe de cada licencia, para cuadrar con los pedidos', MARGEN + 140, y - 4, 8, l.normal, C.grisClaro);
      textoDcha(p, `pág. ${paginas.indexOf(paginaLicencias) + 1}  ›`, cx[4] - 8, y - 4, 9.5, l.negrita, C.azul);
      enlazar(l, p, [MARGEN, y - 12, ANCHO - MARGEN, y + 10], paginaLicencias);
      y -= 34;
    }

    // Comprobaciones.
    const comp = comprobaciones(informe);
    const problemas: string[] = [];
    if (comp.sinIdEducamos.length > 0) {
      problemas.push(
        `${comp.sinIdEducamos.length} con importe y sin ID de Educamos (no van en los ficheros, hay que cobrarles a mano): ${comp.sinIdEducamos
          .map((a) => `${a.apellidos}, ${a.nombre} (${claseDe(a)})`)
          .join('; ')}.`,
      );
    }
    if (comp.descuadres.length > 0) {
      problemas.push(`${comp.descuadres.length} pedidos cuyas licencias no suman el total: ${comp.descuadres.map((a) => `${a.apellidos}, ${a.nombre}`).join('; ')}.`);
    }
    if (comp.idsRepetidos.length > 0) problemas.push(`IDs de Educamos repetidos: ${comp.idsRepetidos.join(', ')}.`);
    const lineas = problemas.length === 0
      ? ['Todo cuadra: cada alumno con importe tiene su ID de Educamos, ningún ID se repite y cada pedido suma lo mismo que sus licencias.']
      : problemas;
    const partidas = lineas.flatMap((t) => partir(t, l.normal, 8.5, UTIL - 24));
    const altoCaja = 30 + partidas.length * 11.5;
    p.drawRectangle({ x: MARGEN, y: y - altoCaja, width: UTIL, height: altoCaja, color: problemas.length ? C.ambarFondo : C.verdeFondo });
    texto(p, 'Comprobaciones', MARGEN + 12, y - 16, 9.5, l.negrita, problemas.length ? C.ambar : C.verde);
    partidas.forEach((t, i) => p.drawText(t, { x: MARGEN + 12, y: y - 30 - i * 11.5, size: 8.5, font: l.normal, color: C.tinta }));
    y -= altoCaja + 18;

    texto(p, 'Ficheros para Educamos', MARGEN, y, 10, l.negrita);
    y -= 14;
    for (const t of partir(
      'Uno por curso (un .xlsx con el nombre del curso), sin cabecera: la columna E lleva el ID de Educamos y la F el importe. Solo entran los alumnos con importe y con ID.',
      l.normal,
      8.5,
      UTIL,
    )) {
      p.drawText(t, { x: MARGEN, y, size: 8.5, font: l.normal, color: C.gris });
      y -= 11.5;
    }
  }

  // Pie: fecha, aviso de datos personales y número de página.
  paginas.forEach((p, i) => {
    textoDcha(p, `${i + 1} / ${paginas.length}`, ANCHO - MARGEN, MARGEN - 14, 7.5, l.normal, C.grisClaro);
    texto(p, `Generado el ${generado} · Contiene datos personales del alumnado: no dejar a la vista`, MARGEN, MARGEN - 14, 7.5, l.normal, C.grisClaro);
  });

  marcadores(l, [
    { titulo: 'Portada', pagina: portada },
    ...resumenPorCurso(informe).flatMap((r) => {
      const pg = inicioCurso.get(r.curso);
      return pg ? [{ titulo: `${nombreCurso(r.curso)} · ${eurosC(r.centimos)}`, pagina: pg }] : [];
    }),
    ...(paginaLicencias ? [{ titulo: 'Por licencia y editorial', pagina: paginaLicencias }] : []),
  ]);

  return pdf.save();
}

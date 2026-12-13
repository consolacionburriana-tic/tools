// Adaptador de importación de horarios (helpers puros, sin IO). Ficha: docs/07-horarios.md
//
// ─── Qué formato se importa y por qué ────────────────────────────────────────
//
// El colegio tiene hoy CUATRO ficheros de horarios y no dicen lo mismo:
//
//   1. "Horario general del colegio" (.xlsx)  — una matriz profe × franja de TODO el
//      centro, pero la celda solo trae el GRUPO ('2PRIA'): ni materia ni aula. A cambio,
//      sus tres primeras filas son LAS TRES REJILLAS reales (infantil, primaria, ESO) con
//      sus horas día a día. Se usa para eso —sembrar rejillas— y como red de seguridad
//      para comprobar cobertura, no como fuente de los horarios.
//   2. "Horarios Primaria Sept/Junio" (.xlsx) — export de Educamos "HORARIO DE CLASE" y
//      "HORARIO DE PROFESOR", una hoja por clase y por profe. Celda 'MATERIA - PROFE'.
//      Es el periodo corto de septiembre/junio (4 sesiones + recreo).
//   3. "Horarios Inf. y Prim." (.docx)        — el MISMO export de Educamos, pero del
//      periodo ordinario y **con aula**: 'EFI1 - SDOM0 - Poli2'. Es el más completo.
//   4. El mismo, en .pdf                      — para imprimir. No se parsea.
//
// **El adaptador apunta al bloque "HORARIO DE CLASE" de Educamos** (2 y 3), porque es el
// único formato que trae materia, profe y aula, y porque su estructura lógica es IDÉNTICA
// en .xlsx y en .docx: un título, una fila de días, filas 'De HH:MM a HH:MM' y, al final,
// las leyendas. Por eso este fichero no lee ficheros: recibe una **cuadrícula de texto**
// (`string[][]`) que produce quien sepa abrir cada formato (SheetJS para xlsx, extracción
// de tablas para docx) y la normaliza. Un formato nuevo = un lector nuevo, no un
// importador nuevo.
//
// ─── La leyenda es la que desambigua ─────────────────────────────────────────
//
// Una celda es 'MATERIA - PROFE' o 'MATERIA - PROFE - AULA', y por regex no hay forma
// honesta de saber si 'POLI' es un profe o un aula. Pero cada bloque trae al final sus
// propias leyendas ('Profesores:', 'Aulas:', 'Materias:'), así que se resuelve MIRÁNDOLAS,
// no adivinando. Lo que no esté en ninguna leyenda se reporta como incidencia en vez de
// colarse mal.

import { compararClases, parseBachillerato } from '@/lib/cursos';
import { type TipoTramo } from '@/lib/horarios';

/** Una celda ya interpretada: lo que se convertirá en asignación + sesión. */
export interface SesionImportada {
  dia: number; // 1 = lunes … 5 = viernes
  orden: number; // posición del tramo dentro del día (incluye recreos y comedor)
  horaInicio: string;
  horaFin: string;
  tipoTramo: TipoTramo;
  /** Grupos a los que va. En un horario de clase es siempre el del título del bloque. */
  grupos: { curso: string; letra: string | null }[];
  materiaCodigo: string | null;
  profeCodigos: string[];
  aulaCodigo: string | null;
  actividadCodigo: string; // 'clase' | 'apoyo_pt' | 'apoyo_al'
  /**
   * A qué se dedica esa hora concreta dentro de la materia. Hoy solo lo usan los **ámbitos
   * de PDC** (la materia oficial es 'Ámbito Científico' y cada hora va a Matemáticas, a
   * Biología o a Física y Química) y el auxiliar de conversación en inglés. Ver
   * `NOMBRES_DETALLE`.
   */
  detalle: string | null;
  /** El texto original de la celda. Se guarda siempre: es lo que se enseña al revisar. */
  crudo: string;
}

/** Lo que sale de UNA celda: puede haber más de una cosa a la misma hora. */
export type CeldaSesion = Pick<
  SesionImportada,
  'materiaCodigo' | 'profeCodigos' | 'aulaCodigo' | 'actividadCodigo' | 'detalle' | 'crudo'
>;

export interface Leyendas {
  materias: Map<string, string>;
  profes: Map<string, string>;
  aulas: Map<string, string>;
}

export interface Incidencia {
  tipo:
    | 'codigo_desconocido'
    | 'celda_ilegible'
    | 'sin_tramos'
    | 'grupo_ilegible'
    | 'dato_personal'
    /** Algo escrito a mano en la hoja de un profe que no se sabe qué es: entra como 'otros'. */
    | 'actividad_desconocida'
    /** La hoja de un profe cuyo nombre no casa con nadie: sus horas no se importan. */
    | 'profe_desconocido'
    /** Una clase que el profe se apunta en su hoja y que no está en la hoja de la clase. */
    | 'solo_en_hoja_profe';
  detalle: string;
  crudo?: string;
  /** El importador ya lo ha resuelto solo (un '0' de maquetación): no hay nada que revisar, no se enseña como aviso. */
  resuelta?: boolean;
  /** El código que seguramente quería decir ('ING' para 'NG'), si hay uno y solo uno. */
  sugerencia?: string;
}

export interface TramoImportado {
  orden: number;
  horaInicio: string;
  horaFin: string;
  tipo: TipoTramo;
}

export interface ResultadoBloque {
  clase: { codigo: string; curso: string; letra: string | null; nombre: string } | null;
  /** Las filas de horas del bloque, recreos y comedor incluidos: ES la rejilla de la clase. */
  tramos: TramoImportado[];
  sesiones: SesionImportada[];
  leyendas: Leyendas;
  incidencias: Incidencia[];
  /** Texto suelto que no encaja en la cuadrícula ("Taller …: lunes 16:15, 1 sesión mensual"). */
  notas: string[];
}

const DIAS_CABECERA = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'];

function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();
}

/** 'De 09:00 a 09:45' → { horaInicio: '09:00', horaFin: '09:45' }. */
export function parsearRangoHoras(texto: string): { horaInicio: string; horaFin: string } | null {
  const m = /(\d{1,2})[:.](\d{2})\s*(?:a|-|–|hasta)\s*(\d{1,2})[:.](\d{2})/i.exec(texto ?? '');
  if (!m) return null;
  const dos = (n: string) => n.padStart(2, '0');
  return { horaInicio: `${dos(m[1])}:${m[2]}`, horaFin: `${dos(m[3])}:${m[4]}` };
}

/** ¿Dura un cuarto de hora o menos? El almuerzo de infantil son diez minutos. */
export function esFranjaCorta(horaInicio: string, horaFin: string): boolean {
  const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const d = min(horaFin) - min(horaInicio);
  return d > 0 && d <= 15;
}

/**
 * '2PRIA' → curso '2PRI', letra 'A' · '3INFB' → '3INF' + 'B' · '1ESOA' → '1ESO' + 'A'.
 * Los códigos del centro son <nivel><etapa><letra>, con la letra opcional.
 *
 * **PDC**: el fichero de la ESO los titula `3º PPDC` (con `º` y con espacio, que ningún
 * otro código lleva). Se traducen a `3ESO` + letra `PDC`, que es como los tiene el resto
 * del repo desde `cursoBaseEso()` — Licencias ya se llevó el susto de dar de baja a los
 * PDC en bloque por no hacer esta traducción.
 */
export function parsearCodigoGrupo(codigo: string): { curso: string; letra: string | null } | null {
  const c = (codigo ?? '').trim().toUpperCase().replace(/\s+/g, '');
  const pdc = /^(\d+)[ºO]?P?PDC$/.exec(c);
  if (pdc) return { curso: `${pdc[1]}ESO`, letra: 'PDC' };
  const bach = parseBachillerato(c.replace(/^(\d)O(?=B)/, '$1'));
  if (bach) return bach;
  const m = /^(\d+\s*[ºO]?\s*(?:INF|PRI|ESO|CFGM|CFGS))\s*([A-Z])?$/.exec(c);
  if (!m) return null;
  return { curso: m[1].replace(/[ºO](?=[A-Z])/, ''), letra: m[2] ?? null };
}

/**
 * '1PRIA: 1º EP-A' → el código, el grupo y el nombre bonito.
 *
 * El código admite `º` y espacios porque los bloques de PDC se titulan `3º PPDC: 3º ESO-PDC`
 * y con la clase de caracteres estricta se caían del import enteros (dos clases de menos,
 * sin ningún aviso: el bloque simplemente no tenía título y se descartaba).
 */
export function parsearTituloClase(
  texto: string,
): { codigo: string; curso: string; letra: string | null; nombre: string } | null {
  const m = /^\s*([0-9A-ZÑº°\s]{3,12}?)\s*:\s*(.+?)\s*$/i.exec(texto ?? '');
  if (!m) return null;
  const grupo = parsearCodigoGrupo(m[1]);
  if (!grupo) return null;
  return { codigo: m[1].toUpperCase().replace(/\s+/g, ' '), curso: grupo.curso, letra: grupo.letra, nombre: m[2] };
}

/**
 * Las leyendas del pie del bloque: 'MVER0: MARÍA VICTORIA VERNIA JULIÁN'.
 * Llegan como una lista de líneas ya aplanadas, con los encabezados incluidos.
 */
export function parsearLeyendas(lineas: readonly string[]): Leyendas {
  const leyendas: Leyendas = { materias: new Map(), profes: new Map(), aulas: new Map() };
  let actual: keyof Leyendas | null = null;
  for (const linea of lineas) {
    const t = (linea ?? '').trim();
    if (!t) continue;
    const cabecera = norm(t).replace(/:$/, '');
    if (cabecera === 'materias') { actual = 'materias'; continue; }
    if (cabecera === 'profesores' || cabecera === 'profesorado') { actual = 'profes'; continue; }
    if (cabecera === 'aulas' || cabecera === 'espacios') { actual = 'aulas'; continue; }
    // 'Reuniones:' es otra leyenda (la de las hojas de profe, ver `parsearLeyendaReuniones`):
    // sin cortar aquí, sus líneas se leían como entradas de la sección anterior.
    if (cabecera === 'reuniones') { actual = null; continue; }
    if (!actual) continue;
    const m = /^([^:]{1,20}):\s*(.+)$/.exec(t);
    if (!m) continue;
    // En el horario de PROFESOR la materia lleva el grupo pegado ('LCO5: Valencià … - 5PRIA').
    const valor = actual === 'materias' ? m[2].replace(/\s*-\s*[0-9A-ZÑ]{3,8}\s*$/i, '').trim() : m[2].trim();
    leyendas[actual].set(m[1].trim().toUpperCase(), valor);
  }
  return leyendas;
}

/** Una entrada de la leyenda `Reuniones:` de una hoja de profe: qué es y quién va. */
export interface ReunionLeyenda {
  nombre: string;
  miembros: string[];
}

/**
 * La leyenda `Reuniones:` que Educamos pone al pie de la hoja de cada profe:
 *
 *   Reuniones:
 *   PAST: Pastoral (PBOR0, MRUB0, CSEO0, MBAL0, MDAU0)
 *   INNOV: Innovación (MAGU0, CPAR0, SPEN0, PDOM0)
 *   COM: Comunicación (MGUE0, NCRO0)
 *
 * Es la fuente buena de lo que significan las abreviaturas que cada uno escribe a mano
 * ('PAST', 'INNOV', 'COM', 'ORIE'), y de quién más va. Se lee antes que adivinar.
 */
export function parsearLeyendaReuniones(lineas: readonly string[]): Map<string, ReunionLeyenda> {
  const reuniones = new Map<string, ReunionLeyenda>();
  let dentro = false;
  for (const linea of lineas) {
    const t = (linea ?? '').trim();
    if (!t) continue;
    const cabecera = norm(t).replace(/:$/, '');
    if (/:$/.test(t) && !/^[^:]+:\s*\S/.test(t)) { dentro = cabecera === 'reuniones'; continue; }
    if (!dentro) continue;
    const m = /^([^:]{1,20}):\s*(.+)$/.exec(t);
    if (!m) continue;
    const entrada = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(m[2].trim());
    const nombre = (entrada ? entrada[1] : m[2]).trim();
    if (!nombre) continue;
    const miembros = entrada ? entrada[2].split(/[,;\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean) : [];
    reuniones.set(claveTexto(m[1]), { nombre, miembros });
  }
  return reuniones;
}

/**
 * Raíz del código de una materia: `EFI1`, `EFI3` y `EFI5` son **la misma** Educación Física
 * en tres cursos. El número final es el curso, no parte de la identidad.
 *
 * OJO: se quitan solo los dígitos del FINAL. `LCO3` (Valencià) y `LC03` (Lectura, con un
 * cero) conviven en el fichero real y son materias distintas; recortar por otro sitio las
 * fusionaría y sería un error de verdad.
 */
export function raizMateria(codigo: string): string {
  return (codigo ?? '').trim().toUpperCase().replace(/\d+$/, '') || (codigo ?? '').trim().toUpperCase();
}

/** Nombre normalizado para comparar ('Educació Física' ≠ 'Educación Física', pero 'English' = 'ENGLISH'). */
export function normalizarNombreMateria(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const RE_RECREO = /^(recreo|patio|esbarjo)$/i;
const RE_COMEDOR = /^(comedor|menjador)$/i;

/**
 * Nombres del **detalle de una hora**: lo que la celda dice ADEMÁS de la materia, en una
 * segunda línea con un solo código.
 *
 * El caso gordo son los **ámbitos de PDC** y qué asignatura de verdad se da en cada hora.
 *
 * En Diversificación las asignaturas oficiales no son las de siempre: son *ámbitos*, y cada
 * uno junta varias materias que se reparten las horas de la semana.
 *
 *   Ámbito Científico (`ACT` en 3º, `AC` en 4º) → Matemáticas, Biología y Geología, Física y Química
 *   Ámbito Lingüístico y social (`ALS`, `AL2`) → Lengua Castellana, Valencià, Geografía e Historia
 *   Ámbito Práctico (`APR1`, `AP`)             → Tecnología, Digitalización, Plástica (antes FOL)
 *
 * Por eso una celda de PDC viene en dos líneas: `'ACT - MPER0'` y debajo `'MATE'`. La
 * primera es la materia oficial y su profe; la segunda dice **a qué se dedica esa hora**.
 * Sin esto el importador leía dos clases simultáneas donde solo hay una.
 *
 * El mapa es solo para PONERLE NOMBRE al código (`MATE` → 'Matemáticas'): un código que no
 * esté aquí se guarda tal cual, así que si un año cambia el reparto del ámbito práctico
 * —que es el que se mueve— sigue entrando, solo que con su abreviatura. Nada depende de
 * que esta tabla esté completa.
 */
export const NOMBRES_DETALLE: Record<string, string> = {
  AUX: 'Con auxiliar de conversación',
  MATE: 'Matemáticas', MAT: 'Matemáticas',
  BG: 'Biología y Geología', BIO: 'Biología y Geología',
  FQ: 'Física y Química', FYQ: 'Física y Química', FIS: 'Física y Química',
  LEN: 'Lengua Castellana', CAS: 'Lengua Castellana',
  VAL: 'Valencià', LCO: 'Valencià',
  GEH: 'Geografía e Historia', GH: 'Geografía e Historia',
  TECNO: 'Tecnología', TEC: 'Tecnología', TYD: 'Tecnología',
  DIG: 'Digitalización',
  EPV: 'Plástica y Visual', PLA: 'Plástica y Visual', EX: 'Plástica y Visual',
  FOL: 'Formación y Orientación Laboral', FOP: 'Formación y Orientación Laboral',
  // Escrito a mano en las hojas de primaria: 'C. M. 4ºB' es Coneixement del Medi.
  CM: 'Coneixement del Medi',
};

/**
 * El código de profe de la leyenda que corresponde a este texto, o `null`.
 *
 * Acepta que le falte el dígito del final: el fichero real trae `'ACT - MPAR'` cuando en su
 * propia leyenda el profe es `MPAR0`. Solo se rescata si **hay un único candidato**; si
 * conviven `MPAR0` y `MPAR1` no se elige a ninguno, que eso ya sería adivinar quién da la
 * clase.
 */
function esProfeConocido(texto: string, leyendas: Leyendas): string | null {
  const cod = (texto ?? '').trim().toUpperCase();
  if (leyendas.profes.has(cod)) return cod;
  if (!/^[A-ZÑ]{2,}$/.test(cod)) return null;
  const candidatos = [...leyendas.profes.keys()].filter((k) => k.replace(/\d+$/, '') === cod);
  return candidatos.length === 1 ? candidatos[0] : null;
}

/** Distancia de edición (con trasposición de dos letras seguidas, que es la errata típica). */
function distancia(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const coste = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + coste);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * El código de la leyenda que seguramente quería decir uno que no está: `NG` → `ING`.
 *
 * Una sola letra de diferencia (de más, de menos, cambiada o dos traspuestas) y **un único
 * candidato**. Es una SUGERENCIA para quien revisa, no una corrección: con dos candidatos a
 * la misma distancia no se dice nada, que ahí ya sería adivinar. Los códigos de una sola
 * letra no se sugieren nunca: todo está a una letra de distancia de ellos.
 */
export function sugerirCodigo(codigo: string, candidatos: Iterable<string>): string | null {
  const c = (codigo ?? '').trim().toUpperCase();
  if (c.length < 2) return null;
  const cerca = [...new Set([...candidatos].map((k) => k.toUpperCase()))].filter((k) => k !== c && distancia(c, k) === 1);
  return cerca.length === 1 ? cerca[0] : null;
}

/**
 * Los códigos de una parte de la celda cuando TODOS son profe o aula de la leyenda; `null` si
 * alguno no lo es. Educamos separa casi siempre con un salto de línea, pero alguna celda trae
 * dos profes en la misma línea ('MAT4 - MGUE0 YCAR0'): leída como un solo código no estaba
 * en ninguna leyenda y la celda se quedaba sin profes.
 */
function codigosConocidos(parte: string, leyendas: Leyendas): { profe: string | null; aula: string | null }[] | null {
  const tokens = (parte ?? '').trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;
  const out: { profe: string | null; aula: string | null }[] = [];
  for (const tok of tokens) {
    const profe = esProfeConocido(tok, leyendas);
    if (profe) { out.push({ profe, aula: null }); continue; }
    if (leyendas.aulas.has(tok.toUpperCase())) { out.push({ profe: null, aula: tok.toUpperCase() }); continue; }
    return null;
  }
  return out;
}

/** ¿Esta línea es basura de maquetación? Un número suelto, un guion, un punto. */
function esRuido(linea: string): boolean {
  return /^[\d\s.,;:_·\-–]+$/.test(linea);
}

/**
 * Interpreta una celda del horario de una CLASE.
 *
 * Formas reales vistas en los ficheros del colegio:
 *   'LEN1 - MVER0'              materia + profe
 *   'EFI1 - SDOM0 - Poli2'      materia + profe + aula
 *   'MAT1 - RMOG0\nMVER0'       DOS profes en la misma hora (salto de línea)
 *   'Recreo' / 'Comedor'        el tramo no es de clase
 *   'PT- MAPI' · 'AL 5º y 6º'   apoyo de PT/AL, en texto libre (ver nota abajo)
 *
 * `leyendas` es la del propio bloque y es lo que decide si un código suelto es profe o
 * aula. Sin leyenda no se inventa: se devuelve como incidencia.
 */
/**
 * Interpreta una celda del horario de una CLASE. Devuelve una LISTA porque una misma hora
 * puede llevar varias cosas.
 *
 * Formas reales vistas en los ficheros del colegio:
 *   'LEN1 - MVER0'                materia + profe
 *   'EFI1 - SDOM0 - Poli2'        materia + profe + aula
 *   'MAT1 - RMOG0\nMVER0'         DOS profes en la misma hora (la 2ª línea continúa)
 *   'MAT1 - MVER0\nPT- MAPI'      una clase Y un apoyo a la vez → DOS sesiones
 *   'Recreo' / 'Comedor'          el tramo no es de clase
 *   'PT- MAPI' · 'AL 5º y 6º'     apoyo de PT/AL, en texto libre
 *
 * `leyendas` es la del propio bloque y es lo que decide si un código suelto es profe o
 * aula. Sin leyenda no se inventa: se devuelve como incidencia.
 */
export function parsearCeldaClase(
  crudo: string,
  leyendas: Leyendas,
): { sesiones: CeldaSesion[]; incidencias: Incidencia[] } {
  const texto = (crudo ?? '').trim();
  const incidencias: Incidencia[] = [];
  if (!texto) return { sesiones: [], incidencias };
  if (RE_RECREO.test(texto) || RE_COMEDOR.test(texto)) return { sesiones: [], incidencias };

  const sesiones: CeldaSesion[] = [];
  const lineas = texto.split(/[\n\r]+/).map((l) => l.trim()).filter(Boolean);

  for (const linea of lineas) {
    // Una línea que es solo un número o un guion es basura de maquetación del .docx (el
    // fichero de la ESO trae un '0' suelto encima de una celda). Ni se importa ni se pierde:
    // el crudo de la celda entera sigue guardado.
    if (esRuido(linea)) {
      incidencias.push({
        tipo: 'celda_ilegible',
        detalle: `Un '${linea}' suelto en la celda (maquetación del Word): se ignora y el resto de la celda entra normal`,
        crudo: linea,
        resuelta: true,
      });
      continue;
    }

    const apoyo = /^(PT|AL)\b[\s.\-–]*(.*)$/i.exec(linea);
    if (apoyo) {
      const resto = apoyo[2].trim();
      const codigoProfe = resto.toUpperCase();
      const esProfe = leyendas.profes.has(codigoProfe);
      // Estas celdas son texto libre y sucio ('PT. 1ºB', 'AL 4 AÑOS B', 'AL Aitana'). Se
      // reconoce la ACTIVIDAD y se conserva el crudo, pero no se saca de ahí ni el grupo
      // ni el alumno: a quién afecta un apoyo se mete a mano (`hor_apoyos`).
      if (resto && !esProfe && /[a-záéíóúñ]/.test(resto) && resto.split(/\s+/).length <= 2 && !/^\d/.test(resto)) {
        incidencias.push({
          tipo: 'dato_personal',
          detalle: 'La celda de apoyo parece llevar el nombre de un alumno; no se importa como dato, solo como texto de la sesión',
          crudo: linea,
        });
      }
      sesiones.push({
        materiaCodigo: null,
        profeCodigos: esProfe ? [codigoProfe] : [],
        aulaCodigo: null,
        actividadCodigo: apoyo[1].toUpperCase() === 'PT' ? 'apoyo_pt' : 'apoyo_al',
        detalle: null,
        crudo: linea,
      });
      continue;
    }

    // 'Otros' es la actividad genérica de Educamos: ni materia ni leyenda (no la tiene nunca).
    // Entra tal cual, como una hora sin materia, y no es un código que falte en la leyenda.
    // Es el almuerzo de infantil (10:35-10:45, ver `normalizarBloqueClase`).
    if (/^(?:otros|almuerzo|esmorzar)$/i.test(linea)) {
      sesiones.push({ materiaCodigo: null, profeCodigos: [], aulaCodigo: null, actividadCodigo: 'otros', detalle: null, crudo: linea });
      continue;
    }

    const partes = linea.split(/\s*[-–]\s*/).map((p) => p.trim()).filter(Boolean);
    if (partes.length === 0) continue;
    const primera = partes[0].toUpperCase();

    const ultima = sesiones[sesiones.length - 1] as CeldaSesion | undefined;

    // Una línea que es SOLO códigos de profe o aula continúa la entrada anterior: es el
    // segundo profe que entra a la misma hora ('MAT1 - RMOG0' + salto + 'MVER0').
    const continuacion = ultima ? partes.map((p) => codigosConocidos(p, leyendas)) : [];
    if (ultima && continuacion.every((c) => c !== null)) {
      for (const c of continuacion.flat()) {
        if (c!.profe) ultima.profeCodigos.push(c!.profe);
        else if (c!.aula) ultima.aulaCodigo = c!.aula;
      }
      ultima.crudo = `${ultima.crudo}\n${linea}`;
      continue;
    }

    // Una línea de UN solo código que no es materia, ni profe, ni aula: es **el detalle de
    // esa hora**, no otra clase. Así vienen los ámbitos de PDC ('ACT - MPER0' + salto +
    // 'MATE') y el auxiliar de conversación ('ING2 - EMIR0' + salto + 'AUX'), y leerlo como
    // una entrada nueva metía una clase fantasma en el hueco. Ver `NOMBRES_DETALLE`.
    //
    // Se cuelga de la última entrada CON MATERIA, no de la anterior sin más: en
    // 'ING6 - CRAL0' + 'AL' + 'AUX' el auxiliar es de la clase de inglés, no del apoyo de AL
    // que se ha colado entre medias.
    //
    // Vale también cuando el código suelto SÍ es una materia de la leyenda: en 4º PDC la
    // celda 'AP - NSAB0' + 'DIG' es una hora del Ámbito Práctico dedicada a Digitalización
    // (que en 4º A y B es una materia de verdad, y por eso está en la leyenda común). Una
    // materia sin profe colgando de otra no es una clase aparte: es la hora de esa otra.
    const conMateria = [...sesiones].reverse().find((x) => x.materiaCodigo && !x.detalle);
    if (conMateria && partes.length === 1) {
      conMateria.detalle = NOMBRES_DETALLE[primera] ?? leyendas.materias.get(primera) ?? partes[0];
      conMateria.crudo = `${conMateria.crudo}\n${linea}`;
      continue;
    }

    if (!leyendas.materias.has(primera)) {
      const sugerencia = sugerirCodigo(primera, leyendas.materias.keys());
      incidencias.push({
        tipo: 'codigo_desconocido',
        detalle: sugerencia
          ? `Materia '${partes[0]}' no está en la leyenda. ¿Quizá '${sugerencia}' (${leyendas.materias.get(sugerencia)})?`
          : `Materia '${partes[0]}' no está en la leyenda del bloque`,
        crudo: linea,
        ...(sugerencia ? { sugerencia } : {}),
      });
    }
    const sesion: CeldaSesion = {
      materiaCodigo: primera,
      profeCodigos: [],
      aulaCodigo: null,
      actividadCodigo: 'clase',
      detalle: null,
      crudo: linea,
    };
    for (const p of partes.slice(1)) {
      const conocidos = codigosConocidos(p, leyendas);
      if (conocidos) {
        for (const c of conocidos) {
          if (c.profe) sesion.profeCodigos.push(c.profe);
          else if (c.aula) sesion.aulaCodigo = c.aula;
        }
      } else {
        const sugerencia = sugerirCodigo(p, [...leyendas.profes.keys(), ...leyendas.aulas.keys()]);
        incidencias.push({
          tipo: 'codigo_desconocido',
          detalle: sugerencia
            ? `'${p}' no está ni en profesores ni en aulas de la leyenda. ¿Quizá '${sugerencia}'?`
            : `'${p}' no está ni en profesores ni en aulas de la leyenda`,
          crudo: linea,
          ...(sugerencia ? { sugerencia } : {}),
        });
      }
    }
    sesiones.push(sesion);
  }

  return { sesiones, incidencias };
}

/** Celda del horario de un PROFESOR: 'LCO5: 5PRIA' → materia + grupo. */
export function parsearCeldaProfe(
  crudo: string,
): { materiaCodigo: string; curso: string; letra: string | null } | null {
  const texto = (crudo ?? '').trim();
  if (!texto || RE_RECREO.test(texto) || RE_COMEDOR.test(texto)) return null;
  const m = /^([0-9A-ZÑ]{2,8})\s*[:\-–]\s*([0-9A-ZÑ]{3,10})$/i.exec(texto);
  if (!m) return null;
  const grupo = parsearCodigoGrupo(m[2]);
  if (!grupo) return null;
  return { materiaCodigo: m[1].toUpperCase(), curso: grupo.curso, letra: grupo.letra };
}

/** Qué clase de tramo es, mirando la fila entera (si todo el día pone 'Recreo', es recreo). */
function tipoDeFila(celdas: readonly string[]): TipoTramo {
  const conTexto = celdas.map((c) => (c ?? '').trim()).filter(Boolean);
  if (conTexto.length && conTexto.every((c) => RE_RECREO.test(c))) return 'recreo';
  if (conTexto.length && conTexto.every((c) => RE_COMEDOR.test(c))) return 'comedor';
  return 'sesion';
}

/** Fila de días: la que más nombres de día contiene, y en qué columna cae cada uno. */
function localizarFilaDias(limpias: readonly (readonly string[])[]): { filaDias: number; columnaDia: number[] } {
  let filaDias = -1;
  let columnaDia: number[] = [];
  limpias.forEach((f, i) => {
    const cols = DIAS_CABECERA.map((d) => f.findIndex((c) => norm(c) === d));
    const encontrados = cols.filter((c) => c >= 0).length;
    if (encontrados > columnaDia.filter((c) => c >= 0).length) { filaDias = i; columnaDia = cols; }
  });
  return { filaDias, columnaDia };
}

/**
 * Junta las leyendas de varios bloques en una sola.
 *
 * Hace falta porque los bloques de PDC del fichero real de la ESO traen la cuadrícula pero
 * **no** todas sus materias en la leyenda (`MATE`, `BG`, `FQ`, `TECNO`…, que son las horas
 * que hacen con su grupo de referencia). Sin esto, esas celdas se quedaban en el texto
 * crudo: ni nombre de materia, ni color junto a las mismas Matemáticas del grupo de al
 * lado. El mismo código en el mismo fichero es la misma materia; la leyenda del propio
 * bloque sigue mandando cuando existe.
 */
export function unirLeyendas(todas: readonly Leyendas[]): Leyendas {
  const union: Leyendas = { materias: new Map(), profes: new Map(), aulas: new Map() };
  for (const l of todas) {
    for (const clave of ['materias', 'profes', 'aulas'] as const) {
      for (const [k, v] of l[clave]) if (!union[clave].has(k)) union[clave].set(k, v);
    }
  }
  return union;
}

/**
 * Normaliza un bloque "HORARIO DE CLASE" completo a la lista canónica de sesiones.
 *
 * `filas` es la cuadrícula del bloque tal cual la devuelve el lector del formato, sin
 * limpiar: se localizan solas la fila de días (la que tiene 'Lunes'…) y las filas de
 * horas. Lo que quede por debajo de la última fila de horas se trata como leyendas y
 * notas — ahí es donde vive el texto suelto tipo "1 sesión mensual", que no cabe en
 * ninguna cuadrícula y se conserva como nota en vez de inventarse una recurrencia.
 */
export function normalizarBloqueClase(
  filas: readonly (readonly string[])[],
  comunes?: Leyendas,
): ResultadoBloque {
  const incidencias: Incidencia[] = [];
  const limpias = filas.map((f) => f.map((c) => (c ?? '').toString()));

  let clase: ResultadoBloque['clase'] = null;
  for (const f of limpias) {
    for (const c of f) {
      const t = parsearTituloClase(c);
      if (t) { clase = t; break; }
    }
    if (clase) break;
  }

  const { filaDias, columnaDia } = localizarFilaDias(limpias);

  const sesiones: SesionImportada[] = [];
  const tramos: TramoImportado[] = [];
  let ultimaFilaHoras = filaDias;
  let orden = 0;

  if (filaDias >= 0 && clase) {
    // Leyendas primero: hacen falta para interpretar las celdas.
    const pie: string[] = [];
    for (let i = filaDias + 1; i < limpias.length; i++) {
      if (parsearRangoHoras(limpias[i][0] ?? '')) continue;
      pie.push(...limpias[i].filter((c) => c.trim()));
    }
    // La del propio bloque manda; la del resto del fichero rellena lo que le falte.
    const leyendas = comunes ? unirLeyendas([parsearLeyendas(pie), comunes]) : parsearLeyendas(pie);

    for (let i = filaDias + 1; i < limpias.length; i++) {
      const fila = limpias[i];
      const rango = parsearRangoHoras(fila[0] ?? '');
      if (!rango) continue;
      ultimaFilaHoras = i;
      orden++;
      const celdasDelDia = columnaDia.map((col) => (col >= 0 ? (fila[col] ?? '') : ''));
      const tipoTramo = tipoDeFila(celdasDelDia);
      tramos.push({ orden, horaInicio: rango.horaInicio, horaFin: rango.horaFin, tipo: tipoTramo });

      celdasDelDia.forEach((celda, idx) => {
        if (columnaDia[idx] < 0) return;
        const { sesiones: enLaCelda, incidencias: incs } = parsearCeldaClase(celda, leyendas);
        incidencias.push(...incs);
        for (const s of enLaCelda) {
          // Un 'Otros' de diez minutos es el almuerzo (las hojas de los profes lo llaman así).
          if (s.actividadCodigo === 'otros' && /^otros$/i.test(s.crudo) && esFranjaCorta(rango.horaInicio, rango.horaFin)) {
            s.crudo = 'Almuerzo';
          }
          sesiones.push({
            dia: idx + 1,
            orden,
            horaInicio: rango.horaInicio,
            horaFin: rango.horaFin,
            tipoTramo,
            grupos: [{ curso: clase!.curso, letra: clase!.letra }],
            ...s,
          });
        }
      });
    }

    const notas = limpias
      .slice(ultimaFilaHoras + 1)
      .flatMap((f) => f.filter((c) => c.trim()))
      // Fuera: entradas de leyenda ('LEN1: Lengua…'), sus cabeceras, y cualquier cosa que
      // tenga pinta de celda suelta ('LEN1 - MVER0'), que a veces se cuela al aplanar.
      .filter((t) => !/^[^:]{1,20}:\s*.+$/.test(t) && !/^(materias|profesores|aulas|espacios):?$/i.test(norm(t)))
      .filter((t) => !/^[0-9A-ZÑ]{2,8}\s*[-–]\s*[0-9A-ZÑ]{2,8}/i.test(t))
      .filter((t) => !/^HORARIO\b/i.test(t)) // un titular del Word ('HORARIO PARA…'), no una nota
      .filter((t) => t.length > 8);

    if (orden === 0) incidencias.push({ tipo: 'sin_tramos', detalle: `El bloque de ${clase.codigo} no tiene ninguna fila de horas` });
    return { clase, tramos, sesiones, leyendas, incidencias, notas };
  }

  if (!clase) incidencias.push({ tipo: 'grupo_ilegible', detalle: 'No se ha encontrado el título de clase del bloque (p. ej. "1PRIA: 1º EP-A")' });
  if (filaDias < 0) incidencias.push({ tipo: 'sin_tramos', detalle: 'No se ha encontrado la fila de días del bloque' });
  return { clase, tramos, sesiones, leyendas: { materias: new Map(), profes: new Map(), aulas: new Map() }, incidencias, notas: [] };
}

// ─── Rejillas desde el "Horario general del colegio" ──────────────────────────

export interface RejillaImportada {
  nombre: string;
  tramos: { diaSemana: number; orden: number; horaInicio: string; horaFin: string }[];
}

/**
 * Las filas de cabecera del "Horario general" son, literalmente, las rejillas del centro:
 * una fila por etapa y, en cada una, las horas de los cinco días seguidas.
 *
 *   'Primaria 2026-2027' | 09:00\n09:45 | 09:45\n10:30 | … (lunes) | … (martes) | …
 *
 * Los días NO ocupan el mismo número de columnas en todas las etapas (en ESO el lunes
 * tiene 9 sesiones y el martes 7), así que el corte por día no se puede hacer contando
 * columnas: se hace **detectando el reinicio de la hora** — cuando una hora de inicio es
 * anterior a la anterior, ha empezado un día nuevo. Es lo único que aguanta las tres
 * rejillas reales del colegio con el mismo código.
 */
export function parsearRejillaDeFila(fila: readonly string[]): RejillaImportada | null {
  const nombre = (fila[0] ?? '').toString().trim();
  if (!nombre) return null;
  const horas = fila
    .slice(1)
    .map((c) => (c ?? '').toString().trim())
    .map((c) => {
      const m = /^(\d{1,2})[:.](\d{2})\s*[\n\r/-]\s*(\d{1,2})[:.](\d{2})$/.exec(c);
      return m ? { horaInicio: `${m[1].padStart(2, '0')}:${m[2]}`, horaFin: `${m[3].padStart(2, '0')}:${m[4]}` } : null;
    });

  const tramos: RejillaImportada['tramos'] = [];
  let dia = 0;
  let orden = 0;
  let anterior = '';
  for (const h of horas) {
    if (!h) continue;
    if (h.horaInicio <= anterior) { dia++; orden = 0; } // se ha reiniciado la hora: día nuevo
    else if (dia === 0) dia = 1;
    if (dia === 0) dia = 1;
    orden++;
    anterior = h.horaInicio;
    if (dia > 5) break;
    tramos.push({ diaSemana: dia, orden, horaInicio: h.horaInicio, horaFin: h.horaFin });
  }
  return tramos.length ? { nombre, tramos } : null;
}

// ─── De sesiones sueltas a asignaciones ───────────────────────────────────────

/** Una asignación lista para escribir: qué, quién, a quién y en qué huecos de la semana. */
export interface AsignacionAgrupada {
  id: string;
  actividadCodigo: string;
  materiaCodigo: string | null;
  materiaId: string | null;
  detalle: string | null;
  aulaCodigo: string | null;
  profeCodigos: string[];
  crudo: string;
  /** El curso del que se saca el tramo. Todos los grupos comparten curso, y por eso rejilla. */
  curso: string;
  grupos: { curso: string; letra: string | null }[];
  sesiones: { dia: number; orden: number }[];
}

/**
 * Convierte las sesiones sueltas de todos los bloques en la lista de asignaciones.
 *
 * Es la parte con criterio del import, y por eso vive aquí (sin BBDD) y no en el volcado:
 * se puede probar contra el fichero real del colegio sin Neon delante.
 *
 * Dos agrupaciones, en este orden:
 *
 * 1. **Sesiones reales.** Misma materia, mismo profe, misma hora y mismo curso en dos clases
 *    distintas = UNA sesión con dos grupos, no dos clases simultáneas. Es la optativa que
 *    comparten 4º A y 4º B. La regla se apoya en un hecho físico, no en una heurística: *un
 *    profe no puede estar en dos sitios a la vez*. Y por eso el profe forma parte de la
 *    clave: cuando María Tirado da inglés en 3º PDC, en 3º ESO A lo está dando María Remolar
 *    a la misma hora — profes distintos, dos clases distintas, no se tocan.
 *    Las celdas sin profe reconocido (un 'PT-' suelto) no se funden nunca: no identifican a
 *    nadie, y fundirlas sería juntar cosas por parecido.
 * 2. **Asignaciones.** Las N sesiones semanales de lo mismo (actividad + materia + detalle +
 *    profes + aula + grupos) son UNA asignación puesta N veces, que es lo que hace falta
 *    para que "quitarle Mates a este profe" sea un solo cambio.
 *
 * `materiaIdDe` traduce el código del fichero al id de la materia ya unificada. Cuando
 * devuelve `null` para un código que el fichero usa pero no define, se intenta el rescate
 * por hueco: si a esa hora ese mismo profe da una materia conocida en otra clase, es esa.
 * Solo con **un único candidato**; en la duda no se inventa.
 */
export function agruparSesiones(
  bloques: readonly ResultadoBloque[],
  materiaIdDe: (codigo: string) => string | null,
): AsignacionAgrupada[] {
  const utiles = bloques.filter((b) => b.clase && b.sesiones.length > 0);

  const materiaPorHueco = new Map<string, Set<string>>();
  for (const b of utiles) {
    for (const s of b.sesiones) {
      const id = s.materiaCodigo ? materiaIdDe(s.materiaCodigo) : null;
      if (!id) continue;
      for (const p of s.profeCodigos) {
        const k = `${s.dia}|${s.orden}|${p.toUpperCase()}`;
        materiaPorHueco.set(k, (materiaPorHueco.get(k) ?? new Set()).add(id));
      }
    }
  }
  const rescatar = (s: { dia: number; orden: number; profeCodigos: string[] }): string | null => {
    const candidatas = new Set<string>();
    for (const p of s.profeCodigos) {
      for (const id of materiaPorHueco.get(`${s.dia}|${s.orden}|${p.toUpperCase()}`) ?? []) candidatas.add(id);
    }
    return candidatas.size === 1 ? [...candidatas][0] : null;
  };

  interface Real {
    curso: string;
    dia: number;
    orden: number;
    actividadCodigo: string;
    materiaCodigo: string | null;
    materiaId: string | null;
    detalle: string | null;
    aulaCodigo: string | null;
    profeCodigos: string[];
    crudo: string;
    grupos: Map<string, { curso: string; letra: string | null }>;
  }

  const reales = new Map<string, Real>();
  for (const b of utiles) {
    const clase = b.clase!;
    const claveClase = `${clase.curso}|${clase.letra ?? ''}`;
    for (const s of b.sesiones) {
      const materiaId = s.materiaCodigo ? (materiaIdDe(s.materiaCodigo) ?? rescatar(s)) : null;
      // El ORDEN de la celda se conserva: el primero es el titular ('MAT1 - MPER0' + 'ESEB0'
      // → Montserrat titular y Emilia de apoyo) y de ahí sale `principal`. Ordenado
      // alfabéticamente, Emilia pasaba a ser la titular de unas Matemáticas que no da.
      // Para COMPARAR sí se ordena: el mismo par de profes es la misma clase en otro orden.
      const profeCodigos = [...new Set(s.profeCodigos.map((p) => p.toUpperCase()))];
      const firmaProfes = [...profeCodigos].sort().join('+');
      const clave = profeCodigos.length
        ? ['·', clase.curso, s.dia, s.orden, s.actividadCodigo, materiaId ?? s.materiaCodigo ?? '', s.detalle ?? '', firmaProfes].join('|')
        : ['×', claveClase, s.dia, s.orden, s.actividadCodigo, s.crudo].join('|');
      const previa = reales.get(clave);
      if (previa) {
        previa.grupos.set(claveClase, { curso: clase.curso, letra: clase.letra });
        previa.aulaCodigo ??= s.aulaCodigo;
        continue;
      }
      reales.set(clave, {
        curso: clase.curso,
        dia: s.dia,
        orden: s.orden,
        actividadCodigo: s.actividadCodigo,
        materiaCodigo: s.materiaCodigo,
        materiaId,
        detalle: s.detalle,
        aulaCodigo: s.aulaCodigo,
        profeCodigos,
        crudo: s.crudo,
        grupos: new Map([[claveClase, { curso: clase.curso, letra: clase.letra }]]),
      });
    }
  }

  const asignaciones = new Map<string, AsignacionAgrupada>();
  for (const r of reales.values()) {
    const grupos = [...r.grupos.values()].sort(compararClases);
    const clave = [
      r.actividadCodigo,
      r.materiaId ?? r.materiaCodigo ?? '',
      // Las horas de Matemáticas del Ámbito Científico son una asignación y las de Biología
      // otra, aunque las dé el mismo profe: son cosas distintas dentro de la misma materia.
      r.detalle ?? '',
      [...r.profeCodigos].sort().join('+'),
      r.aulaCodigo ?? '',
      grupos.map((g) => `${g.curso}|${g.letra ?? ''}`).join(','),
      // Sin materia el texto de la celda ES la identidad ('PT- MAPI' y 'AL 5º y 6º' no son
      // lo mismo aunque las dos sean apoyo sin profe reconocido).
      r.materiaId ? '' : r.crudo,
    ].join('#');
    const previa = asignaciones.get(clave);
    if (previa) {
      previa.sesiones.push({ dia: r.dia, orden: r.orden });
      continue;
    }
    asignaciones.set(clave, {
      id: crypto.randomUUID(),
      actividadCodigo: r.actividadCodigo,
      materiaCodigo: r.materiaCodigo,
      materiaId: r.materiaId,
      detalle: r.detalle,
      aulaCodigo: r.aulaCodigo,
      profeCodigos: r.profeCodigos,
      crudo: r.crudo,
      curso: r.curso,
      grupos,
      sesiones: [{ dia: r.dia, orden: r.orden }],
    });
  }
  return [...asignaciones.values()];
}

// ─── Las hojas de PROFESOR: lo que cada uno escribe a mano ───────────────────
//
// El fichero de Educamos trae, detrás de los horarios de clase, uno por profe. Casi todo lo
// que dicen es lo mismo visto del revés ('FIS: 2ESOA') y eso sigue saliendo de las hojas de
// clase. Pero hay dos cosas que SOLO están aquí, escritas a mano por cada uno:
//
//  1. **Las horas que no son clase**: reuniones (TIC los lunes, innovación los miércoles,
//     pastoral los jueves, COCOPE, Erasmus), atención a familias y a alumnado,
//     departamento, jefatura, oratorio, coordinación de pastoral, la web…
//  2. **Clases en las que entra alguien que la hoja de la clase no nombra**: Emilia
//     Sebastiá se apunta 'MATE 1ºB' a la misma hora que 1º B tiene Matemáticas con su
//     profe, así que es un segundo profe en esa clase.
//
// Como lo escriben a mano, el mismo concepto llega de mil formas ('AT. PADRES', 'AT.PADRES',
// 'ATE. PADRES', 'At padres', 'Atención familias'), y por eso se reconoce por PATRONES sobre
// el texto normalizado, nunca comparando literales. Lo que no se reconoce **no se pierde**:
// entra como 'Otros' con su texto y sale en la vista previa para que alguien lo mire.

/** Nombres de las actividades, igual que en la semilla de `hor_actividades`. */
const NOMBRE_ACTIVIDAD: Record<string, string> = {
  clase: 'Clase', tutoria: 'Tutoría', apoyo_pt: 'Apoyo PT', apoyo_al: 'Audición y lenguaje',
  guardia: 'Guardia', departamento: 'Departamento', coordinacion: 'Coordinación', reunion: 'Reunión',
  atencion_padres: 'Atención a familias', atencion_alumnos: 'Atención a alumnado', oratorio: 'Oratorio',
  libre_disposicion: 'Libre disposición', otros: 'Otros', auxiliar: 'Auxiliar / apoyo en aula',
};

/** Una hora no lectiva (o lectiva sin grupo) reconocida en la hoja de un profe. */
export interface HoraReconocida {
  actividadCodigo: string;
  /** Lo que se enseña además del nombre de la actividad ('TIC', 'Jefatura de estudios'). */
  etiqueta: string | null;
  /** La línea llevaba nombres de alumnos ('AL Aitana 2º ESO A'): ya se han quitado de la etiqueta. */
  datoPersonal?: boolean;
}

/** Texto normalizado para reconocer: sin tildes, en mayúsculas, sin puntuación ni asteriscos. */
function claveTexto(t: string): string {
  return (t ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9º]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** El texto tal cual, sin el asterisco y sin espacios sobrantes: para enseñarlo. */
function textoLimpio(t: string): string {
  return (t ?? '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Reuniones con nombre propio: el texto normalizado → cómo se enseña. Si la celda dice algo
 * más ('COCOPE ESO'), se enseña lo que dice la celda.
 */
const REUNIONES: Record<string, string> = {
  TIC: 'TIC',
  INNOVACION: 'Innovación', INNOVA: 'Innovación', INNOVACIO: 'Innovación',
  PASTORAL: 'Pastoral',
  COCOPE: 'COCOPE', CCP: 'CCP',
  ERASMUS: 'Erasmus',
  CLAUSTRO: 'Claustro', CLAUSTRE: 'Claustre',
  'EQUIPO DIRECTIVO': 'Equipo directivo', ED: 'Equipo directivo',
  CALIDAD: 'Calidad', CONVIVENCIA: 'Convivencia', IGUALDAD: 'Igualdad', BIBLIOTECA: 'Biblioteca',
  PLURILINGUISMO: 'Plurilingüismo', ETWINNING: 'eTwinning',
  EVALUACION: 'Evaluación', 'SESION EVALUACION': 'Sesión de evaluación',
  REUNION: 'Reunión', REUNIO: 'Reunió', NIVEL: 'Reunión de nivel', CICLO: 'Reunión de ciclo', ETAPA: 'Reunión de etapa',
  // Primaria e infantil (2026-27). La de COORDINACIÓN es la de todo el profesorado los martes a las
  // 12:30 (23 hojas la traen igual): es UNA reunión con todos, no 23 horas sueltas de «coordinación».
  // 'Cargo' sería otra cosa, y esa lleva siempre algo detrás ('Coordinación TIC', 'C. PASTORAL').
  COORDINACION: 'Coordinación', COORDINACIO: 'Coordinació', CICLOS: 'Reunión de ciclo',
  PAST: 'Pastoral', INNOV: 'Innovación', 'EQ DIRECTIVO': 'Equipo directivo',
  COMUNICACION: 'Comunicación',
};

/** Actividades con nombre propio que no son reunión ni cargo: el texto normalizado → qué son. */
const OTRAS_ACTIVIDADES: Record<string, { actividadCodigo: string; etiqueta: string }> = {
  // El Huerto será otra sección de Oratorios, Godly Play y Talleres (David, 2-nov-2026): cuenta como ellos.
  HUERTO: { actividadCodigo: 'oratorio', etiqueta: 'Huerto' },
  // Godly Play cuenta como las horas de oratorio: es de lo que sale «Desde mi horario» en Oratorios.
  GODLY: { actividadCodigo: 'oratorio', etiqueta: 'Godly Play' },
  'GODLY PLAY': { actividadCodigo: 'oratorio', etiqueta: 'Godly Play' },
  EUCARISTIA: { actividadCodigo: 'otros', etiqueta: 'Eucaristía' },
  ALMUERZO: { actividadCodigo: 'otros', etiqueta: 'Almuerzo' },
  ESMORZAR: { actividadCodigo: 'otros', etiqueta: 'Esmorzar' },
  OTROS: { actividadCodigo: 'otros', etiqueta: 'Otros' },
  // Escrito a mano por Lucía en la hoja de una profe de baja (dic-2026): estar en el centro a esa hora.
  // Entra igual que antes ('Otros' con ese texto) pero sin avisar: se sabe qué es (docs/07-horarios.md).
  PERMANENCIA: { actividadCodigo: 'otros', etiqueta: 'Permanencia' },
};

/**
 * Las palabras que pueden ir detrás de 'PT' o 'AL' sin ser el nombre de un alumno: el grupo y
 * poco más. Todo lo demás (un nombre de pila, 'Aitana', 'ROBERTO') se quita de la etiqueta.
 */
const PALABRAS_DE_GRUPO = new Set([
  'PT', 'AL', 'Y', 'I', 'E', 'ESO', 'PDC', 'PPDC', 'PRI', 'PRIM', 'PRIMARIA', 'INF', 'INFANTIL', 'EP', 'EI',
  'ANOS', 'ANO', 'ANYS', 'ANY', 'TODOS', 'GRUPO', 'GRUPOS', 'CLASE', 'CICLO', 'CICLOS', 'BACH',
]);

/** 'AL Aitana 2º ESO A' → 'AL 2º ESO A' (y se avisa). El resto de apoyos queda como estaba. */
function limpiarEtiquetaApoyo(texto: string): { etiqueta: string; quitado: boolean } {
  const tokens = texto.split(/\s+/).filter(Boolean);
  const buenos = tokens.filter((t) => /\d|\/|^[A-Za-z]$/.test(t) || PALABRAS_DE_GRUPO.has(claveTexto(t).replace(/\s+/g, '')));
  return buenos.length === tokens.length ? { etiqueta: texto, quitado: false } : { etiqueta: buenos.join(' '), quitado: true };
}

/** Cargos y coordinaciones: el texto normalizado → cómo se enseña. */
const COORDINACIONES: Record<string, string> = {
  JE: 'Jefatura de estudios', 'J E': 'Jefatura de estudios', JEFATURA: 'Jefatura de estudios',
  'JEFATURA DE ESTUDIOS': 'Jefatura de estudios', 'JEFATURA ESTUDIOS': 'Jefatura de estudios', 'JEF ESTUDIOS': 'Jefatura de estudios',
  DIRECCION: 'Dirección', DIR: 'Dirección', SECRETARIA: 'Secretaría',
  WEB: 'Web', 'PAGINA WEB': 'Web',
  ORIENTACION: 'Orientación', ORIENTACIO: 'Orientació',
  'C PASTORAL': 'Coordinación de pastoral', 'COORD PASTORAL': 'Coordinación de pastoral',
  'COORDINACION PASTORAL': 'Coordinación de pastoral', 'COORDINACION DE PASTORAL': 'Coordinación de pastoral',
};

const RE_PREFIJO_ATENCION = String.raw`(?:AT|ATE|ATN|ATT|ATEN|ATENC|ATENCIO|ATENCION|A)?\s*(?:A|AL|DE|LAS|LOS)?\s*`;
const RE_PADRES = new RegExp(`^${RE_PREFIJO_ATENCION}(?:PADRES|PARES|FAMILIAS?|FAMILIES|PAPAS)$`);
const RE_ALUMNOS = new RegExp(`^${RE_PREFIJO_ATENCION}(?:ALUMNOS|ALUMNADO|ALUMNES|ALUMNAT|ALUMNAS)$`);

/**
 * Qué es una línea escrita a mano en la hoja de un profe, o `null` si no se sabe.
 *
 * Se mira el texto **normalizado** (sin tildes, mayúsculas, la puntuación como espacio), así
 * que 'AT. PADRES', 'AT.PADRES', 'ATE. PADRES', 'At padres' y 'ATENCIÓN FAMILIAS' son lo
 * mismo. Los asteriscos se ignoran aquí (los trata quien mira la celda entera).
 */
export function reconocerHoraProfe(linea: string, reuniones?: ReadonlyMap<string, ReunionLeyenda>): HoraReconocida | null {
  const k = claveTexto(linea);
  if (!k) return null;
  const pegado = k.replace(/\s+/g, '');
  const limpio = textoLimpio(linea);

  if (RE_PADRES.test(k) || RE_PADRES.test(pegado)) return { actividadCodigo: 'atencion_padres', etiqueta: null };
  if (RE_ALUMNOS.test(k) || RE_ALUMNOS.test(pegado)) return { actividadCodigo: 'atencion_alumnos', etiqueta: null };

  const dpto = /^(?:DPTO|DPT|DEPTO|DEPT|DEP|DEPARTAMENTO|DEPARTAMENT)(?:\s+(.*))?$/.exec(k);
  if (dpto) return { actividadCodigo: 'departamento', etiqueta: dpto[1] ? limpio : null };

  if (/^(?:GUARDIA|GUARDIAS|GUAR|GUARD|VIGILANCIA)(?:\s|$)/.test(k)) {
    return { actividadCodigo: 'guardia', etiqueta: /\s/.test(k) ? limpio : null };
  }
  if (/^ORATORI/.test(k)) return { actividadCodigo: 'oratorio', etiqueta: null };
  if (/^(?:NO LECTIVA|NO LECTIVO|NO LECT|HORA NO LECTIVA)$/.test(k)) return { actividadCodigo: 'libre_disposicion', etiqueta: 'No lectiva' };
  if (/^(?:LIBRE|LIBRE DISPOSICION|HORA LIBRE|PREPARACION|PREPARACION DE CLASES)$/.test(k)) return { actividadCodigo: 'libre_disposicion', etiqueta: null };

  if (COORDINACIONES[k]) return { actividadCodigo: 'coordinacion', etiqueta: COORDINACIONES[k] };
  const coord = /^(?:COORD|COORDINACION|COORDINADORA?|C)\s+(.+)$/.exec(k);
  if (coord && !/^\d/.test(coord[1])) {
    const de = REUNIONES[coord[1]] ?? COORDINACIONES[coord[1]] ?? textoLimpio(limpio.replace(/^\s*(?:coord(?:inaci[oó]n|inadora?)?|c)\s*[.:\-]?\s*/i, ''));
    return { actividadCodigo: 'coordinacion', etiqueta: `Coordinación ${de}` };
  }

  if (REUNIONES[k]) return { actividadCodigo: 'reunion', etiqueta: REUNIONES[k] };
  const primera = k.split(' ')[0];
  if (REUNIONES[primera] && primera.length > 2) return { actividadCodigo: 'reunion', etiqueta: limpio };

  if (/^(?:REFUERZO|DESDOBLE|APOYO|REFORC|REFORÇ)(?:\s|$)/.test(k)) return { actividadCodigo: 'otros', etiqueta: limpio };
  if (/^(?:TUT|TUTORIA|TUTORIAS)$/.test(k)) return { actividadCodigo: 'tutoria', etiqueta: null };
  if (/^(?:TUT|TUTORIA|TUTORIAS) (?:INDIVIDUAL|INDIVIDUALES|FAMILIAS|PADRES)$/.test(k)) return { actividadCodigo: 'tutoria', etiqueta: limpio };
  if (/^(?:PT|AL)(?:\s|$)/.test(k)) {
    // 'AL Aitana 2º ESO A', 'AL ROBERTO 3ºPDC NATALIA 2º ESO A': hay hojas que llevan el nombre
    // del alumno dentro. Eso no se guarda ni en la etiqueta ni en las notas.
    const { etiqueta, quitado } = limpiarEtiquetaApoyo(limpio);
    return { actividadCodigo: k.startsWith('PT') ? 'apoyo_pt' : 'apoyo_al', etiqueta, ...(quitado ? { datoPersonal: true } : {}) };
  }

  // ── Lo que solo salió en primaria e infantil (2026-27). Todo va detrás de lo anterior: solo
  // actúa sobre textos que antes caían en «no se sabe qué es», así que no cambia nada de lo que
  // ya se reconocía (la ESO incluida).
  if (/^(?:TUT|TUTORIA|TUTORIAS) INDIV$/.test(k)) return { actividadCodigo: 'tutoria', etiqueta: 'Tutoría individual' };
  const taller = /^T PENS COMP(?: |$)/.exec(k);
  if (taller) {
    // 'T. PENS. COMP. 3ºA' = el Taller de Pensamiento Computacional de José Miguel con ese grupo.
    // Es una hora suya, no una clase de nadie (decisión 5 de docs/07-horarios.md).
    const con = limpio.replace(/^\s*T\.?\s*PENS\.?\s*COMP\.?\s*/i, '').trim();
    return { actividadCodigo: 'otros', etiqueta: con ? `Taller de Pensamiento Computacional · ${con}` : 'Taller de Pensamiento Computacional' };
  }
  if (/^PATIO(?: |$)/.test(k)) return { actividadCodigo: 'guardia', etiqueta: limpio };
  const otra = OTRAS_ACTIVIDADES[k];
  if (otra) return { ...otra };
  // ETE = Equipo de Titularidad de los colegios de la fundación (David, 2-nov-2026): 'R. ETE' y
  // 'REUNIONES E.T.E' son lo mismo.
  if (/^(?:R|REUNION|REUNIONES) (?:E T E|ETE)$/.test(k)) return { actividadCodigo: 'reunion', etiqueta: 'Reunión ETE' };
  // 'R. ESO', 'R. ORIENTACIÓN': la R es «reunión».
  const reunionR = /^R (.+)$/.exec(k);
  if (reunionR && !/^\d/.test(reunionR[1])) {
    const de = limpio.replace(/^\s*R\.?\s*/i, '').trim();
    return { actividadCodigo: 'reunion', etiqueta: `Reunión ${/^[A-ZÁÉÍÓÚÑ]{4,}$/.test(de) ? de[0] + de.slice(1).toLowerCase() : de}` };
  }
  // La leyenda 'Reuniones:' del pie de la hoja define las abreviaturas: 'PAST', 'INNOV', 'COM',
  // 'ORIE'. Se mira por el código y por el nombre ('COMUNICACIÓN' es el nombre de 'COM').
  if (reuniones) {
    const porCodigo = reuniones.get(k);
    if (porCodigo) return { actividadCodigo: 'reunion', etiqueta: porCodigo.nombre };
    for (const r of reuniones.values()) if (claveTexto(r.nombre) === k) return { actividadCodigo: 'reunion', etiqueta: r.nombre };
  }
  return null;
}

/** Una línea de clase en la hoja de un profe: 'FIS: 2ESOA', 'MAT B: 4ESOA' o, a mano, 'MATE 1ºB'. */
export interface ClaseEnHojaProfe {
  materiaTexto: string;
  curso: string;
  /** Una letra, 'PDC', o `null` si no lleva o son varias a la vez ('3PRIA y B', '3º ESO A+PDC'). */
  letra: string | null;
  /** Escrita a mano (no con el formato de Educamos): es la que puede traer información nueva. */
  aMano: boolean;
  /** 'COD. LCO5: 5PRIA': entra como segundo profe (codocencia). La materia ya va sin el 'COD.'. */
  codocencia?: boolean;
}

const ETAPA_ESCRITA: Record<string, string> = { ESO: 'ESO', EP: 'PRI', PRI: 'PRI', PRIM: 'PRI', INF: 'INF', EI: 'INF', BACH: 'BACH', BAT: 'BACH' };

/**
 * El grupo que va al final de una línea escrita a mano, de todas las maneras en que se escribe:
 *   'MATE 1ºB' · 'TUT: 4 ESO' · 'FIS 2º A'           (la de siempre)
 *   'REL 2º B ESO' · '4º A ESO'                       (la letra antes que la etapa)
 *   '3º ESO A+PDC' · '4º ESO B + PDC' · 'REL 3º A+ PDC ESO'   (dos grupos a la vez: sin letra)
 *   'Cod. 4 años B' · 'INFANTIL 3 AÑOS'               (infantil)
 * Devuelve lo que va delante (la materia, si hay) y el grupo, o `null` si no parece un grupo.
 */
function leerGrupoLibre(t: string, etapaPorDefecto: string): { materia: string; curso: string; letra: string | null } | null {
  const infantil = /^(.*?)\s*\b(\d)\s*A[ÑN]OS?\s*([A-D])?$/i.exec(t) ?? /^(.*?)\s*\b(\d)\s*ANYS?\s*([A-D])?$/i.exec(t);
  if (infantil) return { materia: infantil[1], curso: `${infantil[2]}INF`, letra: infantil[3]?.toUpperCase() ?? null };

  // El último dígito del texto con una cola que solo sean letras: la etapa, la letra, 'PDC' y '+'.
  const m = /^(.*?)\s*(\d)\s*([ºo°])?\s*([A-Za-z+ ]*)$/i.exec(t);
  if (!m) return null;
  const marcas = (m[4].toUpperCase().match(/[A-ZÑ]+|\+/g) ?? []) as string[];
  const etapa = marcas.find((x) => x in ETAPA_ESCRITA);
  const pdc = marcas.some((x) => x === 'PDC' || x === 'PPDC');
  const letras = marcas.filter((x) => /^[A-D]$/.test(x));
  const sobra = marcas.filter((x) => !(x in ETAPA_ESCRITA) && !/^[A-D]$/.test(x) && x !== 'PDC' && x !== 'PPDC' && x !== '+' && x !== 'Y');
  if (sobra.length) return null;
  // Sin nada que delate un grupo ('REUNIÓN 1') no es una clase.
  if (!m[3] && !etapa && letras.length === 0 && !pdc) return null;
  const letra = pdc ? (letras.length === 0 ? 'PDC' : null) : letras.length === 1 ? letras[0] : null;
  return {
    materia: m[1],
    curso: `${m[2]}${etapa ? ETAPA_ESCRITA[etapa] : pdc ? 'ESO' : etapaPorDefecto}`,
    letra,
  };
}

/**
 * ¿Es esta línea una clase con su grupo? Dos formatos:
 *   'FIS: 2ESOA' · 'MAT B: 4ESOA' · 'NG: 4º PPDC'   (el de Educamos)
 *   'MATE 1ºB' · 'TUT 4ºA' · 'TUT: 4 ESO' · 'TECNO 3ºB*'   (a mano)
 * El de Educamos admite el aula detrás ('MYD1: 1PRIB - MUS', 'EFI4: 4PRIB -') y dos grupos
 * juntos ('LEN3: 3PRIA y B'). A mano solo se acepta si el grupo lleva algo que lo delate (º,
 * la etapa o la letra): sin eso 'REUNIÓN 1' sería una clase de 1º.
 */
export function parsearClaseHojaProfe(linea: string, etapaPorDefecto = 'ESO'): ClaseEnHojaProfe | null {
  const t = textoLimpio(linea);
  // Educamos escribe el grupo pegado ('4ESOB'); el único con espacio es el PDC ('4º PPDC').
  const educamos = /^(.{1,14}?)\s*:\s*(\d(?:INF|PRI|ESO|BACH|CFGM|CFGS)[A-Z]?|\d\s*º?\s*P?PDC)(\s*(?:y|i|\+|\/|,)\s*[A-D])?(?:\s*[-–][^:]{0,14})?$/i.exec(t);
  if (educamos) {
    const grupo = parsearCodigoGrupo(educamos[2]);
    if (grupo) {
      const cod = /^COD\.?\s*/i.exec(educamos[1].trim());
      return {
        materiaTexto: educamos[1].trim().replace(/^COD\.?\s*/i, ''),
        curso: grupo.curso,
        letra: educamos[3] ? null : grupo.letra,
        aMano: false,
        ...(cod ? { codocencia: true } : {}),
      };
    }
  }
  const libre = leerGrupoLibre(t, etapaPorDefecto);
  if (!libre) return null;
  const materia = libre.materia.replace(/[:\s]+$/, '').trim();
  const cod = /^COD\.?(?:\s|$)/i.test(materia);
  const sinCod = cod ? materia.replace(/^COD\.?\s*/i, '') : materia;
  // 'INFANTIL 3 AÑOS' / '5ºB' sueltos: el grupo sin materia. Ver el uso en `prepararImportacion`.
  const materiaTexto = /^(?:INFANTIL|INF\.?|EI)$/i.test(sinCod) ? '' : sinCod;
  return { materiaTexto, curso: libre.curso, letra: libre.letra, aMano: true, ...(cod ? { codocencia: true } : {}) };
}

/** La hoja de un profe, ya en celdas: una por día y franja con algo escrito. */
export interface HojaProfe {
  nombre: string;
  celdas: { dia: number; horaInicio: string; horaFin: string; texto: string }[];
  /** La leyenda 'Reuniones:' del pie de esta hoja ('PAST: Pastoral (…)'). */
  reuniones: Map<string, ReunionLeyenda>;
  /** Su 'Profesores:' (casi siempre solo ella misma: 'CPAR0: CRISTINA PARRA FERNÁNDEZ'). */
  profes: Map<string, string>;
}

export function normalizarBloqueProfe(filas: readonly (readonly string[])[], titulo?: string): HojaProfe | null {
  const limpias = filas.map((f) => f.map((c) => (c ?? '').toString()));
  const { filaDias, columnaDia } = localizarFilaDias(limpias);
  if (filaDias < 0) return null;
  const nombre = (titulo ?? limpias.flat().find((c) => c.trim() && !/^(horario de|colegio)/i.test(c.trim())) ?? '').trim();
  const celdas: HojaProfe['celdas'] = [];
  let ultimaFilaHoras = filaDias;
  for (let i = filaDias + 1; i < limpias.length; i++) {
    const rango = parsearRangoHoras(limpias[i][0] ?? '');
    if (!rango) continue;
    ultimaFilaHoras = i;
    columnaDia.forEach((col, idx) => {
      const texto = col >= 0 ? (limpias[i][col] ?? '').trim() : '';
      if (texto) celdas.push({ dia: idx + 1, ...rango, texto });
    });
  }
  // Lo que hay debajo de la última fila de horas son las leyendas de la hoja.
  const pie = limpias.slice(ultimaFilaHoras + 1).flatMap((f) => f.filter((c) => c.trim()));
  return { nombre, celdas, reuniones: parsearLeyendaReuniones(pie), profes: parsearLeyendas(pie).profes };
}

/** Un profe del claustro tal y como lo conoce la BBDD, para casar las hojas por nombre. */
export interface ProfeConocido {
  alias: string;
  nombre: string;
}

function tokensNombre(n: string): string[] {
  return claveTexto((n ?? '').replace(/\(.*?\)/g, ' ')).split(' ').filter((t) => t.length > 1);
}

/**
 * El código del profe de una hoja ('LUCÍA VIVES PEÑA' → 'LVIV0').
 *
 * Primero contra las leyendas del propio fichero ('LVIV0: LUCÍA VIVES PEÑA'); si no está
 * (Emilia Sebastiá no sale en ninguna, porque ninguna hoja de clase la nombra), contra el
 * claustro de la BBDD. Casa si todas las palabras del nombre de la hoja están en el nombre
 * completo y **hay un único candidato**: 'EMILIA SEBASTIÁ' casa con 'EMILIA SEBASTIA
 * LLORENS', pero 'MARÍA PERIS' no se asigna a nadie si hay dos Peris que se llaman María.
 */
export function casarProfePorNombre(
  nombre: string,
  leyendaProfes: ReadonlyMap<string, string>,
  conocidos: readonly ProfeConocido[] = [],
): string | null {
  const casarUno = (texto: string): string | null => {
    const buscados = tokensNombre(texto);
    if (buscados.length === 0) return null;
    const casa = (completo: string) => {
      const suyos = new Set(tokensNombre(completo));
      return buscados.every((t) => suyos.has(t));
    };
    for (const lista of [[...leyendaProfes.entries()], conocidos.map((p) => [p.alias, p.nombre] as const)]) {
      const exactos = lista.filter(([, n]) => tokensNombre(n).join(' ') === buscados.join(' '));
      if (exactos.length === 1) return exactos[0][0].toUpperCase();
      const candidatos = [...new Set(lista.filter(([, n]) => casa(n)).map(([c]) => c.toUpperCase()))];
      if (candidatos.length === 1) return candidatos[0];
    }
    return null;
  };
  const entero = casarUno(nombre);
  if (entero || !nombre.includes('/')) return entero;
  // 'CRISTINA PARRA FERNÁNDEZ/SANDRA ALBALATE': una hoja de dos personas (una plaza compartida o
  // una sustitución). Sale a nombre de la que casa con las leyendas del fichero; si casan las
  // dos con alguien distinto no se elige, que eso ya sería adivinar de quién son las horas.
  const delFichero = nombre.split('/').map((parte) => casarUnoEn(parte, [...leyendaProfes.entries()])).filter((c): c is string => !!c);
  return new Set(delFichero).size === 1 ? delFichero[0] : null;
}

/** El único código de una lista de leyenda cuyo nombre contiene todas las palabras de `texto`. */
function casarUnoEn(texto: string, lista: readonly (readonly [string, string])[]): string | null {
  const buscados = tokensNombre(texto);
  if (buscados.length === 0) return null;
  const candidatos = [...new Set(lista.filter(([, n]) => { const s = new Set(tokensNombre(n)); return buscados.every((t) => s.has(t)); }).map(([c]) => c.toUpperCase()))];
  return candidatos.length === 1 ? candidatos[0] : null;
}

/** ¿El texto escrito a mano ('MATE', 'TECNO', 'FIS') es esta materia ('MAT1', 'TYD3', 'FIS3')? */
function casaMateria(texto: string, codigo: string, leyendas: Leyendas): boolean {
  const t = claveTexto(texto).replace(/\s+/g, '');
  const c = codigo.toUpperCase().replace(/\s+/g, '');
  if (!t) return false;
  const raiz = raizMateria(c);
  if (t === c || raizMateria(t) === raiz) return true;
  if (raiz.length >= 2 && t.startsWith(raiz)) return true;
  const nombre = normalizarNombreMateria(leyendas.materias.get(c) ?? '');
  if (!nombre) return false;
  const delDetalle = NOMBRES_DETALLE[t] ? normalizarNombreMateria(NOMBRES_DETALLE[t]) : null;
  if ((!!delDetalle && nombre.startsWith(delDetalle)) || (t.length >= 3 && nombre.replace(/\s+/g, '').startsWith(t.toLowerCase()))) return true;
  // A mano se escribe el idioma, no el nombre oficial: 'FRANCÉS' es «Segunda lengua extranjera:
  // Francés», 'INGLÉS' es «Lengua extranjera: Inglés», 'VALENCIÀ' es «Lengua cooficial».
  const minuscula = t.toLowerCase();
  if (/^(?:valencia|valenciano|valencian|catala)$/.test(minuscula)) return /cooficial|valencian/.test(nombre);
  if (/^(?:lengua|llengua|castellano|castellana)$/.test(minuscula)) return nombre.startsWith('lengua castellana');
  return minuscula.length >= 4 && nombre.split(' ').includes(minuscula);
}

/**
 * Una clase que un profe se apunta en su hoja. Si la hoja de esa clase ya le nombra a esa
 * hora, nada. Si no le nombra pero a esa hora hay UNA clase que casa con lo que ha escrito,
 * entra como segundo profe en ella (así entra Emilia en las Matemáticas de 1º B). Si no hay
 * ninguna que case, o hay varias y no se sabe cuál, se devuelve para que se trate como aviso.
 */
/** Lo que `reconciliarClase` necesita saber de las hojas de los demás profes, y a quién avisa. */
interface ContextoReconciliar {
  /**
   * ¿Se apunta `profe` esa clase en SU hoja a esa hora? `null` si su hoja no está en el fichero
   * (entonces no se sabe y no se le quita nada).
   */
  loLleva?: (profe: string, dia: number, horaInicio: string, curso: string, letra: string | null) => boolean | null;
  /** Un profe pasa a ocupar el sitio de otro: lo dice su hoja y el otro ya no lo lleva en la suya. */
  alSustituir?: (info: { anterior: string; grupos: string[]; materia: string; dia: number; horaInicio: string }) => void;
}

function reconciliarClase(
  bloques: readonly ResultadoBloque[],
  profe: string,
  dia: number,
  horaInicio: string,
  clase: ClaseEnHojaProfe,
  ctx: ContextoReconciliar = {},
): 'ya_estaba' | 'añadido' | 'sustituido' | 'sin_clase' | 'ambiguo' {
  const suyos = bloques.filter(
    (b) => b.clase && b.clase.curso === clase.curso && (clase.letra === null || (b.clase.letra ?? null) === clase.letra),
  );
  if (suyos.length === 0) return 'sin_clase';
  const enHueco = suyos.flatMap((b) =>
    b.sesiones.filter((s) => s.dia === dia && s.horaInicio === horaInicio).map((s) => ({ b, s })),
  );
  if (enHueco.some(({ s }) => s.profeCodigos.includes(profe))) {
    // «COD.» en SU hoja manda sobre el orden de la celda de la clase: Educamos escribe 'TUT3 - SDOM0CSEO0'
    // con Santi primero aunque él sea el codocente (su hoja dice 'COD. TUT3: 3PRIB'), y el primero de la
    // celda es el titular (y el `principal`, el que «tiene clase» para Sustituciones). Se pasa al final.
    // Solo si la materia casa y hay otro profe: sin eso no hay a quién ceder el puesto.
    if (clase.codocencia) {
      for (const { b, s } of enHueco) {
        if (s.profeCodigos.length < 2 || s.profeCodigos[0] !== profe || s.actividadCodigo !== 'clase' || !s.materiaCodigo) continue;
        if (clase.materiaTexto && !casaMateria(clase.materiaTexto, s.materiaCodigo, b.leyendas)) continue;
        s.profeCodigos.splice(0, 1);
        s.profeCodigos.push(profe);
      }
    }
    return 'ya_estaba';
  }
  const clases = enHueco.filter(({ s }) => s.actividadCodigo === 'clase' && s.materiaCodigo);
  if (clases.length === 0) return 'sin_clase';
  // Un grupo suelto sin materia ('5ºB', 'INFANTIL 3 AÑOS') no dice en qué clase entra: no se cruza.
  if (!clase.materiaTexto && !clase.codocencia) return 'sin_clase';
  // La materia TIENE que casar. Coger «la única clase que hay a esa hora» metía a Emilia en
  // una Lengua de 2º A porque su hoja dice 'FIS 2ºA' a una hora en que 2º A tiene Lengua: eso
  // es una contradicción entre las dos hojas, y se avisa en vez de elegir por ella.
  // Sin materia ('COD. 3º', codocencia en «3º») vale cualquier clase, pero solo si es UNA.
  const elegidas = clases.filter(({ b, s }) => !clase.materiaTexto || casaMateria(clase.materiaTexto, s.materiaCodigo!, b.leyendas));
  if (elegidas.length === 0) return 'sin_clase';
  // 'FRANCÉS 4º' sin letra, escrito a mano, es el francés de TODO 4º (A, B y PDC comparten la misma
  // celda de optativas): vale si en cada grupo hay una sola clase que case. Con letra, o si en un
  // grupo casan varias, no se sabe cuál es y se avisa.
  const gruposElegidos = new Set(elegidas.map(({ b }) => b));
  const variosGrupos = clase.aMano && !clase.codocencia && clase.letra === null && gruposElegidos.size === elegidas.length;
  if (elegidas.length !== 1 && !variosGrupos) return 'ambiguo';

  // A mano y la clase ya tiene un único profe que en SU hoja ya no la lleva (Lucía mueve a quien
  // sustituye en la hoja del profe y no toca la de la clase): el de la hoja pasa a ser el titular.
  // Si el otro no tiene hoja en el fichero, o la sigue llevando, o hay varios, se añade como segundo.
  const sustituibles =
    clase.aMano && !clase.codocencia && ctx.loLleva
      ? elegidas.filter(({ b, s }) => s.profeCodigos.length === 1 && s.profeCodigos[0] !== profe && ctx.loLleva!(s.profeCodigos[0], dia, horaInicio, b.clase!.curso, b.clase!.letra ?? null) === false)
      : [];
  if (sustituibles.length === elegidas.length) {
    for (const { b, s } of sustituibles) {
      const anterior = s.profeCodigos[0];
      s.profeCodigos = [profe];
      ctx.alSustituir?.({ anterior, grupos: [`${b.clase!.curso} ${b.clase!.letra ?? ''}`.trim()], materia: s.materiaCodigo!, dia, horaInicio });
    }
    return 'sustituido';
  }
  for (const { s } of elegidas) s.profeCodigos.push(profe);
  return 'añadido';
}

/** A qué horas de ese día la clase tiene lo que el profe se ha apuntado a mano: para sugerirlo en el aviso. */
function horasQueCasan(bloques: readonly ResultadoBloque[], dia: number, clase: ClaseEnHojaProfe): string[] {
  if (!clase.materiaTexto) return [];
  const horas = new Set<string>();
  for (const b of bloques) {
    if (!b.clase || b.clase.curso !== clase.curso || (clase.letra !== null && (b.clase.letra ?? null) !== clase.letra)) continue;
    for (const s of b.sesiones) {
      if (s.dia === dia && s.actividadCodigo === 'clase' && s.materiaCodigo && casaMateria(clase.materiaTexto, s.materiaCodigo, b.leyendas)) {
        horas.add(`${s.horaInicio} (${b.clase.curso} ${b.clase.letra ?? ''}`.trim() + ')');
      }
    }
  }
  return [...horas];
}

/**
 * **El inglés del PDC.** Educamos junta en la misma celda a la profe del grupo de referencia
 * y a la del PDC, y la pone igual en los dos grupos: 4º ESO B y 4º PDC dicen los dos
 * 'ING - MREM0' + 'MTIR0'. Pero no son dos profes dando una clase: el grupo se parte, y
 * **al PDC le da clase la segunda** (María Tirado), y al grupo de referencia, la primera.
 * David lo confirmó: pasa siempre que en el PDC salen dos profes.
 *
 * Solo se reparte cuando la MISMA celda (mismos profes, misma hora) está también en un grupo
 * del mismo curso: es esa repetición lo que delata el truco de Educamos. Si un día el PDC
 * tiene de verdad dos profes en una clase suya, no se toca.
 *
 * Si la materia del PDC no está en la leyenda (el 'NG - MREM0' al que Educamos se comió la
 * I), se toma la del grupo de referencia, que es la misma celda.
 */
export function repartirProfesPdc(bloques: readonly ResultadoBloque[]): string[] {
  const avisos = new Map<string, string>();
  for (const pdc of bloques) {
    if (!pdc.clase || pdc.clase.letra !== 'PDC') continue;
    const referencia = bloques.filter((b) => b.clase && b !== pdc && b.clase.curso === pdc.clase!.curso && b.clase.letra !== 'PDC');
    for (const s of pdc.sesiones) {
      if (s.actividadCodigo !== 'clase' || s.profeCodigos.length < 2) continue;
      const mismos = (x: SesionImportada) =>
        x.dia === s.dia &&
        x.orden === s.orden &&
        x.actividadCodigo === 'clase' &&
        x.profeCodigos.length === s.profeCodigos.length &&
        x.profeCodigos.every((p) => s.profeCodigos.includes(p)) &&
        (x.materiaCodigo === s.materiaCodigo || !s.materiaCodigo || !pdc.leyendas.materias.has(s.materiaCodigo) ||
          raizMateria(x.materiaCodigo ?? '') === raizMateria(s.materiaCodigo));
      const gemelas = referencia.flatMap((b) => b.sesiones.filter(mismos).map((x) => ({ b, x })));
      if (gemelas.length === 0) continue;

      const comoVenia = s.profeCodigos.join(' y ');
      const delPdc = s.profeCodigos[s.profeCodigos.length - 1];
      const deReferencia = s.profeCodigos.filter((p) => p !== delPdc);
      if (s.materiaCodigo && !pdc.leyendas.materias.has(s.materiaCodigo) && gemelas[0].x.materiaCodigo) {
        // El aviso de «Materia 'NG' no está en la leyenda» ya no tiene sentido: la materia se ha
        // rescatado de la celda gemela. Se quita para que no salga en amarillo algo ya resuelto.
        const antigua = s.materiaCodigo;
        pdc.incidencias = pdc.incidencias.filter((i) => !(i.tipo === 'codigo_desconocido' && i.detalle.startsWith(`Materia '${antigua}' `)));
        s.materiaCodigo = gemelas[0].x.materiaCodigo;
      }
      s.profeCodigos = [delPdc];
      for (const { x } of gemelas) x.profeCodigos = [...deReferencia];

      const grupos = [...new Set(gemelas.map(({ b }) => b.clase!.codigo))].join(', ');
      avisos.set(
        `${pdc.clase.codigo}|${s.materiaCodigo}|${delPdc}|${grupos}`,
        `${s.materiaCodigo} de ${pdc.clase.codigo}: Educamos pone a ${comoVenia} en ${pdc.clase.codigo} y en ${grupos}. Se ha repartido: ${delPdc} da clase al PDC y ${deReferencia.join(' y ')} a ${grupos}.`,
      );
    }
  }
  return [...avisos.values()];
}

/** Una hora de un profe que no es una clase de grupo. */
export interface HoraDeProfe {
  profeCodigo: string;
  dia: number;
  horaInicio: string;
  horaFin: string;
  actividadCodigo: string;
  etiqueta: string | null;
  crudo: string;
}

/** Lo que se vuelca: una actividad con sus profes y sus huecos de la semana. */
export interface ActividadProfeAgrupada {
  actividadCodigo: string;
  etiqueta: string | null;
  profeCodigos: string[];
  crudo: string;
  sesiones: { dia: number; horaInicio: string; horaFin: string }[];
}

/**
 * Junta las horas sueltas de los profes en asignaciones, como `agruparSesiones` con las clases.
 *
 * Las **reuniones** se juntan además entre profes: la de TIC del lunes a segunda la tienen
 * Amparo, Bárbara y David a la vez, y eso es UNA reunión con tres personas, no tres
 * reuniones (el modelo lo dice así desde el principio). Lo demás no se junta nunca: que dos
 * profes tengan atención a familias a la misma hora no hace que atiendan a las mismas.
 */
export function agruparHorasDeProfe(horas: readonly HoraDeProfe[]): ActividadProfeAgrupada[] {
  // 1. Por hueco: quién está en cada reunión.
  const porHueco = new Map<string, { h: HoraDeProfe; profes: Set<string> }>();
  for (const h of horas) {
    const comun = h.actividadCodigo === 'reunion';
    const clave = [h.actividadCodigo, h.etiqueta ?? '', h.dia, h.horaInicio, h.horaFin, comun ? '' : h.profeCodigo].join('|');
    const previa = porHueco.get(clave);
    if (previa) previa.profes.add(h.profeCodigo);
    else porHueco.set(clave, { h, profes: new Set([h.profeCodigo]) });
  }
  // 2. Por actividad + profes: las N veces a la semana de lo mismo son una asignación.
  const asignaciones = new Map<string, ActividadProfeAgrupada>();
  for (const { h, profes } of porHueco.values()) {
    const profeCodigos = [...profes].sort();
    const clave = [h.actividadCodigo, h.etiqueta ?? '', profeCodigos.join('+')].join('#');
    const previa = asignaciones.get(clave);
    const hueco = { dia: h.dia, horaInicio: h.horaInicio, horaFin: h.horaFin };
    if (previa) {
      if (!previa.sesiones.some((s) => s.dia === hueco.dia && s.horaInicio === hueco.horaInicio)) previa.sesiones.push(hueco);
      continue;
    }
    asignaciones.set(clave, { actividadCodigo: h.actividadCodigo, etiqueta: h.etiqueta, profeCodigos, crudo: h.crudo, sesiones: [hueco] });
  }
  return [...asignaciones.values()];
}

/** Lo que sale de un fichero entero, listo para la vista previa y para el volcado. */
export interface Preparacion {
  /** Las clases, con lo que han aportado las hojas de profe ya metido dentro. */
  clases: ResultadoBloque[];
  /** Las horas que no son clase de grupo, ya agrupadas. */
  horasProfe: ActividadProfeAgrupada[];
  hojasProfe: { nombre: string; codigo: string | null; horas: number }[];
  /** Avisos que vienen de las hojas de profe (los de clase siguen dentro de cada bloque). */
  incidencias: Incidencia[];
  /** Lo que el importador ha arreglado solo y conviene que alguien sepa. */
  ajustes: string[];
  /**
   * Horas de profe que no caen en ninguna franja de las clases del fichero (la jornada de dirección,
   * antes de las 9:00). Entran igualmente, en una franja propia del centro; se dice antes de importar.
   */
  fueraDeFranja: string[];
}

/** Lo mínimo de un bloque leído (para no depender del lector, que trae SheetJS). */
export interface BloqueEntrada {
  tipo: 'clase' | 'profe';
  titulo: string;
  filas: readonly (readonly string[])[];
}

/**
 * Todo el criterio del import, sin BBDD: clases, hojas de profe y el cruce entre ellas.
 *
 * El orden importa:
 *  1. Clases, en dos pasadas (la segunda con las leyendas de todo el fichero de respaldo).
 *  2. Hojas de profe: lo que no es clase se reconoce como hora del profe, y las clases que
 *     se apunta a mano y la hoja de la clase no nombra le meten como segundo profe.
 *  3. El reparto del inglés del PDC, DESPUÉS del cruce: si fuera antes, el cruce vería que
 *     la hoja de María Remolar dice 'ING: 4º PPDC', no la encontraría ya en el PDC y la
 *     volvería a meter.
 *
 * `conocidos` es el claustro de la BBDD, para casar por nombre las hojas de quien no sale en
 * ninguna leyenda. Sin él, esas hojas se avisan y no se importan.
 */
/** '(08:55-9:50)' → la hora REAL de lo que hay en la celda, cuando no es la de la fila. */
function horaAnotada(linea: string): { horaInicio: string; horaFin: string } | null {
  const m = /^\(\s*(\d{1,2})[:.](\d{2})\s*[-–a]\s*(\d{1,2})[:.](\d{2})\s*\)$/i.exec(linea.trim());
  if (!m) return null;
  const dos = (n: string) => n.padStart(2, '0');
  return { horaInicio: `${dos(m[1])}:${m[2]}`, horaFin: `${dos(m[3])}:${m[4]}` };
}

export function prepararImportacion(bloques: readonly BloqueEntrada[], conocidos: readonly ProfeConocido[] = []): Preparacion {
  const deClase = bloques.filter((b) => b.tipo === 'clase');
  const comunes = unirLeyendas(deClase.map((b) => normalizarBloqueClase(b.filas).leyendas));
  const clases = deClase.map((b) => normalizarBloqueClase(b.filas, comunes)).filter((r) => r.clase && r.sesiones.length > 0);

  // Lo que el lector ya resolvió solo (un '0' de maquetación del Word) no es un aviso: se cuenta.
  let ruido = 0;
  for (const c of clases) {
    const quedan = c.incidencias.filter((i) => !i.resuelta);
    ruido += c.incidencias.length - quedan.length;
    c.incidencias = quedan;
  }

  const etapas = clases.map((c) => /(INF|PRI|ESO|BACH)$/.exec(c.clase!.curso)?.[1]).filter(Boolean) as string[];
  const etapaPorDefecto = etapas.sort((a, b) => etapas.filter((x) => x === b).length - etapas.filter((x) => x === a).length)[0] ?? 'ESO';
  const etapasDelFichero = new Set(etapas);
  const etapaDe = (curso: string) => /(INF|PRI|ESO|BACH)$/.exec(curso)?.[1] ?? '';
  const franjasDelFichero = new Set(clases.flatMap((c) => c.tramos.map((t) => `${t.horaInicio}-${t.horaFin}`)));
  // 'PATIO ESO', 'R. ESO', 'COCOPE ESO DPTO'…: lo que dice que es de una etapa que no viene en este fichero.
  const RE_OTRA_ETAPA = [
    ['ESO', /\b(?:ESO|PDC|PPDC)\b/i],
    ['BACH', /\b(?:BACH|BACHILLERATO)\b/i],
  ] as const;
  const deOtraEtapaTexto = (texto: string): boolean => RE_OTRA_ETAPA.some(([etapa, re]) => !etapasDelFichero.has(etapa) && re.test(texto));

  const hojas = bloques
    .filter((x) => x.tipo === 'profe')
    .map((b) => ({ b, hoja: normalizarBloqueProfe(b.filas, b.titulo) }))
    .filter((x): x is { b: BloqueEntrada; hoja: HojaProfe } => !!x.hoja && x.hoja.celdas.length > 0);

  // Lo que dicen las leyendas de todas las hojas juntas: el profe de cada una ('Profesores:') y
  // las abreviaturas de reuniones ('Reuniones:'). Cada hoja solo trae las suyas, pero el
  // significado de 'PAST' es el mismo para todos.
  const profesParaCasar = new Map(comunes.profes);
  const reunionesFichero = new Map<string, ReunionLeyenda>();
  for (const { hoja } of hojas) {
    for (const [c, n] of hoja.profes) if (!profesParaCasar.has(c)) profesParaCasar.set(c, n);
    for (const [c, r] of hoja.reuniones) if (!reunionesFichero.has(c)) reunionesFichero.set(c, r);
  }

  // La hoja de cada profe por su código: sirve para saber si alguien SIGUE llevando en la suya una
  // clase que la hoja de la clase le atribuye (ver `reconciliarClase`).
  const celdasPorProfe = new Map<string, HojaProfe['celdas']>();
  for (const { hoja } of hojas) {
    const c = casarProfePorNombre(hoja.nombre, profesParaCasar, conocidos);
    if (c) celdasPorProfe.set(c, hoja.celdas);
  }
  const sustituidos = new Map<string, { grupos: Set<string>; horas: Set<string> }>(); // 'nuevo|anterior|materia'
  const ctxReconciliar: ContextoReconciliar = {
    loLleva: (profe, dia, horaInicio, curso, letra) => {
      const celdas = celdasPorProfe.get(profe);
      if (!celdas) return null;
      return celdas
        .filter((c) => c.dia === dia && c.horaInicio === horaInicio)
        .flatMap((c) => c.texto.split(/[\n\r]+/))
        .some((l) => {
          const x = parsearClaseHojaProfe(l, etapaPorDefecto);
          return !!x && x.curso === curso && (x.letra === null || x.letra === letra);
        });
    },
    alSustituir: () => undefined,
  };

  const incidencias: Incidencia[] = [];
  const ajustes: string[] = [];
  const horas: HoraDeProfe[] = [];
  const hojasProfe: Preparacion['hojasProfe'] = [];
  const añadidos = new Map<string, number>();
  const deOtraEtapa = new Map<string, Set<string>>(); // profe → cursos de otra etapa que lleva en su hoja
  const comoPt = new Map<string, number>(); // 'hoja|grupos' → horas por semana en que entra como PT

  // El departamento de Orientación (PT, AL, orientadora) tiene su propia leyenda de reunión
  // ('ORIE: Dpto. Orientación (MAGU0, PBOR0, YCAR0)'): quien sale en ella es de apoyo. Sirve para
  // saber de quién es el '5ºB' o el 'INFANTIL 3 AÑOS' suelto que escribe: de la PT.
  const esDeOrientacion = (codigo: string) =>
    [...reunionesFichero.values()].some((r) => /orientaci/i.test(r.nombre) && r.miembros.includes(codigo.toUpperCase()));
  /** Las celdas 'PT' sin nombre de ese grupo a esa hora: la PT de la hoja es quien las da. */
  const vincularPt = (codigo: string, hueco: { dia: number; horaInicio: string; horaFin: string }, clase: ClaseEnHojaProfe): string[] => {
    const celdas = clases
      .filter((b) => b.clase && b.clase.curso === clase.curso && (clase.letra === null || (b.clase.letra ?? null) === clase.letra))
      .flatMap((b) =>
        b.sesiones
          .filter((x) =>
            x.dia === hueco.dia && x.actividadCodigo === 'apoyo_pt' && x.profeCodigos.length === 0 && /^PT\.?$/i.test(x.crudo.trim()) &&
            x.horaInicio < hueco.horaFin && hueco.horaInicio < x.horaFin)
          .map((x) => ({ b, x })),
      );
    for (const { x } of celdas) x.profeCodigos.push(codigo);
    return [...new Set(celdas.map(({ b }) => `${b.clase!.curso} ${b.clase!.letra ?? ''}`.trim()))];
  };

  for (const { hoja } of hojas) {
    const codigo = casarProfePorNombre(hoja.nombre, profesParaCasar, conocidos);
    if (!codigo) {
      incidencias.push({
        tipo: 'profe_desconocido',
        detalle: `La hoja de '${hoja.nombre}' no casa con nadie del profesorado: sus horas no se importan`,
        crudo: hoja.nombre,
      });
      hojasProfe.push({ nombre: hoja.nombre, codigo: null, horas: 0 });
      continue;
    }
    if (hoja.nombre.includes('/')) {
      ajustes.push(`La hoja de '${hoja.nombre}' es de dos personas: se ha tomado como de ${codigo}, que es la que sale en las leyendas del fichero.`);
    }
    const reuniones = new Map([...reunionesFichero, ...hoja.reuniones]);
    let suyas = 0;
    const ctx: ContextoReconciliar = {
      ...ctxReconciliar,
      alSustituir: ({ anterior, grupos, materia, dia, horaInicio }) => {
        const k = `${hoja.nombre}|${profesParaCasar.get(anterior) ?? anterior}|${materia}`;
        const x = sustituidos.get(k) ?? { grupos: new Set<string>(), horas: new Set<string>() };
        grupos.forEach((g) => x.grupos.add(g));
        x.horas.add(`${dia}|${horaInicio}`);
        sustituidos.set(k, x);
      },
    };

    for (const celda of hoja.celdas) {
      // Una barra al final de línea sigue en la siguiente ('R. ORIENTACIÓN/' + 'TUT. INDIV.').
      const crudas = celda.texto.replace(/\/\s*[\n\r]+\s*/g, '/').split(/[\n\r]+/).map((l) => l.trim()).filter(Boolean);
      // Un '(08:55-9:50)' en la celda es la hora real de lo que hay en ella: la hoja del profe
      // está en la rejilla de primaria, pero lo suyo de la ESO (o de infantil) cae a otras horas
      // y lo apuntan así. Es la hora que vale, no la de la fila.
      let hueco = { dia: celda.dia, horaInicio: celda.horaInicio, horaFin: celda.horaFin };
      let anotada = false;
      const lineas: string[] = [];
      for (const l of crudas) {
        const real = horaAnotada(l);
        if (real) { hueco = { ...hueco, ...real }; anotada = true; }
        else if (!esRuido(l)) lineas.push(l);
      }
      // 'Cod. VALENCIÀ' en una línea y '1ºA' en la siguiente es UNA cosa: «codocencia en Valencià de
      // 1º A». Se unen solo si la primera no es nada reconocible por sí sola y la segunda es un grupo
      // a secas, así que 'AL' + '5ºA' o una clase + su detalle siguen como estaban.
      for (let i = 0; i + 1 < lineas.length; i++) {
        const sig = parsearClaseHojaProfe(lineas[i + 1], etapaPorDefecto);
        if (!sig || sig.materiaTexto || sig.codocencia) continue;
        if (parsearClaseHojaProfe(lineas[i], etapaPorDefecto) || reconocerHoraProfe(lineas[i], reunionesFichero) || deOtraEtapaTexto(lineas[i])) continue;
        if (RE_RECREO.test(lineas[i]) || RE_COMEDOR.test(lineas[i]) || !/\p{L}/u.test(lineas[i])) continue;
        lineas.splice(i, 2, `${lineas[i]} ${lineas[i + 1]}`);
      }
      if (lineas.length === 0 || lineas.every((l) => RE_RECREO.test(l) || RE_COMEDOR.test(l))) continue;
      // Con la hora real entre paréntesis y esa hora no es ninguna franja de este fichero, es de
      // otra etapa (lo de ESO que lleva en su hoja un profe que también da en primaria).
      if (anotada && !franjasDelFichero.has(`${hueco.horaInicio}-${hueco.horaFin}`)) {
        for (const l of lineas) {
          if (RE_RECREO.test(l) || RE_COMEDOR.test(l)) continue;
          deOtraEtapa.set(hoja.nombre, (deOtraEtapa.get(hoja.nombre) ?? new Set()).add(textoLimpio(l)));
        }
        continue;
      }

      type Leida =
        | { tipo: 'clase'; linea: string; estrella: boolean; clase: ClaseEnHojaProfe }
        | { tipo: 'hora'; linea: string; estrella: boolean; hora: HoraReconocida }
        | { tipo: 'detalle' | 'rara' | 'otra_etapa'; linea: string; estrella: boolean };

      /** ' (ese día esa clase lo tiene a las 12:10 (2ESO A): ¿era esa hora?)' si hay una hora que casa. */
      const sugerirHoras = (dia: number, clase: ClaseEnHojaProfe): string => {
        const h = horasQueCasan(clases, dia, clase);
        return h.length ? ` (ese día esa clase lo tiene a las ${h.join(' y ')}: ¿era esa hora?)` : '';
      };

      /** Qué es UNA línea (o un trozo de ella): clase con su grupo, hora que no es clase, o nada. */
      const clasificar = (linea: string, estrella: boolean): Leida | null => {
        const hora = reconocerHoraProfe(linea, reuniones);
        if (deOtraEtapaTexto(linea)) return { tipo: 'otra_etapa', linea, estrella };
        // 'PT 1ºB', 'AL 4 AÑOS B' y el Taller de Pensamiento Computacional llevan un grupo detrás,
        // pero son horas del profe, no una clase de ese grupo que cruzar con su hoja.
        const esApoyoOTaller = !!hora && (hora.actividadCodigo === 'apoyo_pt' || hora.actividadCodigo === 'apoyo_al' || !!hora.etiqueta?.startsWith('Taller de Pensamiento'));
        if (esApoyoOTaller) return { tipo: 'hora', linea, estrella, hora: hora! };
        const clase = parsearClaseHojaProfe(linea, etapaPorDefecto);
        if (clase) return { tipo: 'clase', linea, estrella, clase };
        if (hora) return { tipo: 'hora', linea, estrella, hora };
        // 'INFANTIL' a secas: lo suyo es con infantil en general.
        if (/^(?:INFANTIL|PRIMARIA)$/i.test(textoLimpio(linea))) {
          return { tipo: 'hora', linea, estrella, hora: { actividadCodigo: 'otros', etiqueta: textoLimpio(linea) } };
        }
        return null;
      };

      const leidas: Leida[] = [];
      const apuntar = (x: Leida) => {
        if (x.tipo !== 'otra_etapa') { leidas.push(x); return; }
        deOtraEtapa.set(hoja.nombre, (deOtraEtapa.get(hoja.nombre) ?? new Set()).add(textoLimpio(x.linea)));
      };
      for (const linea of lineas) {
        if (RE_RECREO.test(linea) || RE_COMEDOR.test(linea)) continue;
        const estrella = /\*/.test(linea);
        // Las alternativas con barra ('AT. PADRES/R. ESO', 'Lu: 5INFB/GODLY') son dos cosas que
        // se turnan en la misma hora, igual que las del asterisco. Solo se parten si TODAS las
        // partes se reconocen: 'DPTO/C.' o 'AL 5ºA/5ºB-6ºB' siguen siendo lo que eran.
        if (linea.includes('/')) {
          const entera = clasificar(linea, estrella);
          const partes = linea.split('/').map((x) => x.trim()).filter(Boolean);
          const leidasPartes = partes.map((x) => clasificar(x, true));
          // 'AL 5ºA/5ºB-6ºB' es UN apoyo con varios grupos, no dos cosas que se turnan; y un grupo
          // suelto ('5ºB-6ºB') no es una cosa por sí mismo.
          const sueltas = leidasPartes.some((x) => x?.tipo === 'clase' && !x.clase.materiaTexto && !x.clase.codocencia);
          const esApoyo = entera?.tipo === 'hora' && (entera.hora.actividadCodigo === 'apoyo_pt' || entera.hora.actividadCodigo === 'apoyo_al');
          if (partes.length > 1 && !esApoyo && !sueltas && leidasPartes.every((x) => x !== null)) { (leidasPartes as Leida[]).forEach(apuntar); continue; }
        }
        const una = clasificar(linea, estrella);
        if (una) { apuntar(una); continue; }
        // 'AC: 4º PPDC' + 'MATE': la segunda línea es la hora del ámbito, no otra cosa.
        const anterior = leidas[leidas.length - 1];
        if (anterior?.tipo === 'clase' && !/\s/.test(linea.trim())) { leidas.push({ tipo: 'detalle', linea, estrella }); continue; }
        leidas.push({ tipo: 'rara', linea, estrella });
      }

      // ── Celdas con asterisco: dos cosas que se turnan en la misma hora ──────────
      // 'TECNO 3ºB*' + 'ORATORIO', 'COCOPE*' + 'DPTO', 'TYD1: 1ESOB*' + 'TIC'. Se guardan
      // como UNA hora con las dos cosas ('Oratorio | TECNO 3ºB'), que es como David se lo
      // había apuntado a mano; meterlas como dos sería un profe en dos sitios a la vez.
      const conEstrella = leidas.length > 1 && leidas.some((l) => l.estrella);
      if (conEstrella) {
        const nombreDe = (l: Leida) =>
          l.tipo === 'hora' ? (l.hora.etiqueta ?? NOMBRE_ACTIVIDAD[l.hora.actividadCodigo] ?? textoLimpio(l.linea)) : textoLimpio(l.linea);
        const sinEstrella = leidas.filter((l) => !l.estrella && l.tipo !== 'detalle');
        const ordenadas = [...sinEstrella, ...leidas.filter((l) => l.estrella)];
        const principal = (sinEstrella.find((l) => l.tipo === 'hora') ?? leidas.find((l) => l.tipo === 'hora')) as
          | Extract<Leida, { tipo: 'hora' }>
          | undefined;
        // Las clases SIN asterisco de esa celda siguen siendo clases normales.
        for (const l of sinEstrella) {
          if (l.tipo === 'clase') reconciliarClase(clases, codigo, hueco.dia, hueco.horaInicio, l.clase, ctx);
        }
        const partes = ordenadas.filter((l) => !(l.tipo === 'clase' && !l.estrella)).map(nombreDe);
        horas.push({
          profeCodigo: codigo,
          ...hueco,
          actividadCodigo: principal?.hora.actividadCodigo ?? 'otros',
          etiqueta: [...new Set(partes)].join(' | '),
          crudo: lineas.join('\n'),
        });
        suyas++;
        continue;
      }

      for (const l of leidas) {
        if (l.tipo === 'detalle' || l.tipo === 'otra_etapa') continue;
        if (l.tipo === 'clase') {
          const r = reconciliarClase(clases, codigo, hueco.dia, hueco.horaInicio, l.clase, ctx);
          // Una clase de otra etapa (el REL de 2º ESO en la hoja de quien también da en primaria):
          // viene en el fichero de SU etapa, que ya está importado. Aquí no hay con qué cruzarla y
          // tampoco se importa como hora suelta: saldría duplicada y a una hora que no es.
          if (r === 'sin_clase' && !etapasDelFichero.has(etapaDe(l.clase.curso))) {
            const k = hoja.nombre;
            deOtraEtapa.set(k, (deOtraEtapa.get(k) ?? new Set()).add(`${l.clase.curso}${l.clase.letra ? ` ${l.clase.letra}` : ''}`));
            continue;
          }
          if (r === 'sustituido') {
            // Ya contado en `sustituidos`: no hay aviso, entra en la lista de lo corregido solo.
          } else if (r === 'añadido') {
            const k = `${hoja.nombre}|${l.clase.curso}${l.clase.letra ? ` ${l.clase.letra}` : ''}|${textoLimpio(l.clase.materiaTexto) || 'codocencia'}`;
            añadidos.set(k, (añadidos.get(k) ?? 0) + 1);
          } else if (!l.clase.materiaTexto && !l.clase.codocencia) {
            // '5ºB' o 'INFANTIL 3 AÑOS' sueltos, sin materia. Si quien lo escribe es de Orientación
            // (la PT de infantil), es la celda 'PT' sin nombre de ese grupo a esa hora: se la da a ella.
            // Si no, se guarda como hora del profe con su texto, sin avisar: no hay nada dudoso.
            if (r === 'ya_estaba') continue;
            const grupos = esDeOrientacion(codigo) ? vincularPt(codigo, hueco, l.clase) : [];
            if (grupos.length) {
              const k = `${hoja.nombre}|${grupos.join(' y ')}`;
              comoPt.set(k, (comoPt.get(k) ?? 0) + 1);
              continue;
            }
            horas.push({ profeCodigo: codigo, ...hueco, actividadCodigo: 'otros', etiqueta: textoLimpio(l.linea), crudo: l.linea });
            suyas++;
          } else if (l.clase.aMano && r !== 'ya_estaba') {
            // A mano y sin clase donde encajarla: no se inventa una clase, se guarda como
            // hora del profe con su texto y se avisa.
            incidencias.push({
              tipo: 'solo_en_hoja_profe',
              detalle:
                r === 'ambiguo'
                  ? `${hoja.nombre} se apunta '${textoLimpio(l.linea)}', pero a esa hora hay varias clases que podrían ser: entra como hora suya, sin grupo`
                  : `${hoja.nombre} se apunta '${textoLimpio(l.linea)}', y la hoja de esa clase no tiene nada que case a esa hora${sugerirHoras(hueco.dia, l.clase)}: entra como hora suya, sin grupo`,
              crudo: textoLimpio(l.linea),
            });
            horas.push({ profeCodigo: codigo, ...hueco, actividadCodigo: 'otros', etiqueta: textoLimpio(l.linea), crudo: l.linea });
            suyas++;
          }
          continue;
        }
        if (l.tipo === 'hora') {
          // Un 'Otros' de diez minutos es el almuerzo (como en las hojas de las clases).
          const almuerzo = l.hora.actividadCodigo === 'otros' && l.hora.etiqueta === 'Otros' && esFranjaCorta(hueco.horaInicio, hueco.horaFin);
          if (l.hora.datoPersonal) {
            incidencias.push({
              tipo: 'dato_personal',
              detalle: `${hoja.nombre} lleva nombres de alumnos en '${textoLimpio(l.linea)}': se han quitado, la hora entra como '${l.hora.etiqueta}'`,
              crudo: l.hora.etiqueta ?? undefined,
            });
          }
          horas.push({
            profeCodigo: codigo,
            ...hueco,
            actividadCodigo: l.hora.actividadCodigo,
            etiqueta: almuerzo ? 'Almuerzo' : l.hora.etiqueta,
            // Si había nombres de alumnos, tampoco van a las notas: el «crudo» es lo que se enseña ahí.
            crudo: l.hora.datoPersonal ? (l.hora.etiqueta ?? '') : l.linea,
          });
          suyas++;
          continue;
        }
        incidencias.push({
          tipo: 'actividad_desconocida',
          detalle: `'${textoLimpio(l.linea)}' en la hoja de ${hoja.nombre}: no se sabe qué es, entra como 'Otros' con ese texto`,
          crudo: textoLimpio(l.linea),
        });
        horas.push({ profeCodigo: codigo, ...hueco, actividadCodigo: 'otros', etiqueta: textoLimpio(l.linea), crudo: l.linea });
        suyas++;
      }
    }
    hojasProfe.push({ nombre: hoja.nombre, codigo, horas: suyas });
  }

  for (const [k, n] of añadidos) {
    const [nombre, grupo, materia] = k.split('|');
    ajustes.push(
      materia === 'codocencia'
        ? `${nombre} entra como segundo profe en ${grupo} (codocencia, ${n} h/semana): lo dice su hoja y la de la clase no la nombraba.`
        : `${nombre} entra como segundo profe en ${materia} de ${grupo} (${n} h/semana): lo dice su hoja y la de la clase no la nombraba.`,
    );
  }
  for (const [k, { grupos, horas: hs }] of sustituidos) {
    const [nombre, anterior, materia] = k.split('|');
    ajustes.push(
      `${nombre} pasa a dar ${materia} de ${[...grupos].join(', ')} (${hs.size} h/semana): lo dice su hoja. La hoja de la clase sigue poniendo a ${anterior}, que ya no lo lleva en la suya, así que se le ha puesto a ${nombre} en su lugar.`,
    );
  }
  for (const [k, n] of comoPt) {
    const [nombre, grupos] = k.split('|');
    ajustes.push(`${nombre} entra como PT en ${grupos} (${n} h/semana): lo dice su hoja y la celda 'PT' de la clase no la nombraba.`);
  }
  if (ruido) ajustes.push(`${ruido} texto(s) suelto(s) de maquetación del Word (un '0' encima de una celda) se han ignorado; el resto de la celda entra normal.`);
  ajustes.push(...repartirProfesPdc(clases));
  for (const [nombre, cosas] of deOtraEtapa) {
    ajustes.push(`${nombre} lleva en su hoja cosas de otra etapa (${[...cosas].sort().join(', ')}): no son de este fichero, vienen con el de su etapa y no se tocan.`);
  }
  const conTurno = horas.filter((h) => h.etiqueta?.includes(' | ')).length;
  if (conTurno) {
    ajustes.push(`${conTurno} celda(s) con dos cosas en la misma hora (con asterisco o con barra, p. ej. 'COCOPE*' y 'DPTO') entran como una sola hora con las dos: 'Departamento | COCOPE'.`);
  }

  const horasProfe = agruparHorasDeProfe(horas);
  return { clases, horasProfe, hojasProfe, incidencias, ajustes, fueraDeFranja: horasFueraDeFranja(horasProfe, clases) };
}

/**
 * Las horas de profe que no caen en ninguna franja de las clases del fichero: el volcado las
 * coloca por día + hora de inicio y de fin, y la jornada del equipo directivo (08:00-09:00,
 * 13:30-14:30) o lo que lleva su hora de ESO entre paréntesis no coincide con ninguna. Entran
 * igualmente, en una franja propia del centro (no son de ninguna etapa); aquí se cuenta ANTES de
 * importar para que se vea qué va a pasar.
 */
export function horasFueraDeFranja(horas: readonly ActividadProfeAgrupada[], clases: readonly ResultadoBloque[]): string[] {
  const franjas = new Set(clases.flatMap((c) => c.tramos.map((t) => `${t.horaInicio}-${t.horaFin}`)));
  const porProfe = new Map<string, Map<string, number>>();
  for (const a of horas) {
    const que = a.etiqueta ?? NOMBRE_ACTIVIDAD[a.actividadCodigo] ?? a.actividadCodigo;
    for (const s of a.sesiones) {
      if (franjas.has(`${s.horaInicio}-${s.horaFin}`)) continue;
      for (const p of a.profeCodigos) {
        const m = porProfe.get(p) ?? new Map<string, number>();
        m.set(`${que} ${s.horaInicio}-${s.horaFin}`, (m.get(`${que} ${s.horaInicio}-${s.horaFin}`) ?? 0) + 1);
        porProfe.set(p, m);
      }
    }
  }
  return [...porProfe.entries()].map(([p, m]) => {
    const total = [...m.values()].reduce((n, x) => n + x, 0);
    const lista = [...m.entries()].slice(0, 4).map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join('; ');
    return `${p}: ${total} hora(s) fuera de las franjas de las clases (${lista}${m.size > 4 ? '…' : ''})`;
  });
}

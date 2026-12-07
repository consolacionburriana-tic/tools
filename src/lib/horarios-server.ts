// Queries de horarios (Drizzle). Ficha: docs/07-horarios.md
//
// De momento vive aquí el VOLCADO de una importación. La regla que lo gobierna todo es que
// sea **idempotente y reejecutable**: importar dos veces el mismo fichero tiene que dejar
// la base igual que importarlo una vez. Se consigue borrando y reescribiendo el periodo
// entero por etapa en una transacción, en vez de intentar casar fila a fila: un horario es
// una foto completa de un curso, no un diario de cambios, y "lo que trae el fichero" es
// siempre la verdad.

import { and, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { db } from '@/db';
import { diaSemana, hoyEnEspana } from '@/lib/oratorios';
import {
  eduTeachers,
  horActividades,
  horAlias,
  horAsignacionGrupos,
  horAsignacionProfes,
  horAsignaciones,
  horEspacios,
  horMaterias,
  horPeriodos,
  horRejillaAmbitos,
  horRejillas,
  horSesiones,
  horTramos,
  invAulas,
  invOcupacion,
} from '@/db/schema';
import { compararClases, nombreClase } from '@/lib/cursos';
import { type AulaDeNorma, type AulasDeNormas } from '@/lib/horarios';
import { CONFIGURACION } from '@/lib/configuracion';
import { codigoAulaPropia, ubicacionEspacio } from '@/lib/inventario';
import {
  aulasEsoPorNormas,
  etapaDeCursoHorario,
  nombreCorto,
  nombreProfe,
  elegirPeriodoVigente,
  fusionarSimultaneas,
  rejillaDeGrupo,
  reubicarManuales,
  resumirGrupos,
  type CeldaHorario,
  type Franja,
} from '@/lib/horarios';
import {
  agruparSesiones,
  normalizarNombreMateria,
  raizMateria,
  type ActividadProfeAgrupada,
  type Incidencia,
  type ProfeConocido,
  type ResultadoBloque,
} from '@/lib/horarios-import';

export interface ResumenImportacion {
  periodo: string;
  rejillas: number;
  tramos: number;
  materias: number;
  espacios: number;
  asignaciones: number;
  sesiones: number;
  profesVinculados: number;
  /** Horas de las hojas de profe (reuniones, atención a familias…) que han entrado. */
  horasProfe: number;
  profesNoEncontrados: string[];
  incidencias: Incidencia[];
  notas: string[];
}

export interface OpcionesImportacion {
  academicYear: string;
  periodoNombre: string;
  fechaInicio: string;
  fechaFin: string;
  prioridad?: number;
  esOrdinario?: boolean;
  /**
   * Reuniones de etapa de todo el profesorado que se añaden al importar (no suelen venir en
   * el fichero). Ver `CONFIGURACION.horarios.reunionesEtapa` y la pregunta de la pantalla.
   */
  reunionesEtapa?: ReunionEtapa[];
}

export interface ReunionEtapa {
  etapa: string;
  dias: readonly number[];
  horaInicio: string;
  horaFin: string;
  etiqueta: string;
}

/** Filas en trozos: Postgres traga miles por INSERT, pero no conviene abusar del tamaño. */
function trozos<T>(filas: readonly T[], tam = 400): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < filas.length; i += tam) out.push(filas.slice(i, i + tam));
  return out;
}

/** Firma de una rejilla: dos cursos con los mismos tramos comparten rejilla. */
function firmaTramos(tramos: readonly { orden: number; horaInicio: string; horaFin: string; tipo: string }[]): string {
  return tramos.map((t) => `${t.orden}:${t.horaInicio}-${t.horaFin}:${t.tipo}`).join('|');
}

/**
 * Vuelca los bloques ya normalizados de un fichero a la BBDD.
 *
 * Tres cosas que no son obvias y han costado un susto cada una:
 *
 * 1. **Solo se sustituye lo que trae el fichero.** El horario de la ESO se importa aparte
 *    del de infantil y primaria, así que borrar "el periodo entero" dejaba a primaria sin
 *    horario en cuanto se subía el de secundaria. Se borran los grupos y las etapas que
 *    vienen en ESTE fichero, y nada más.
 * 2. **Una rejilla por conjunto de cursos con los mismos tramos**, no una por etapa: en la
 *    ESO, 1º y 2º acaban a las 14:00 y 3º y 4º tienen una franja más. Con una sola rejilla
 *    por etapa, 1º ESO salía con una fila fantasma a las 14:10.
 * 3. **Las sesiones se funden entre clases.** Si la misma materia, con el mismo profe, cae
 *    a la misma hora en 4º ESO A y en 4º ESO B, eso es una optativa conjunta: UNA
 *    asignación con dos grupos ('4ESO'), no dos clases simultáneas.
 *
 * Todo se escribe en INSERTs por lotes con ids generados aquí. Antes iba asignación por
 * asignación (cuatro viajes a Neon cada una) y con las 10 clases de la ESO se pasaba de los
 * 60 s de la función: la petición moría, el navegador recibía un HTML de timeout y el
 * `res.json()` del cliente reventaba con un error que no decía nada.
 */
export async function importarBloques(
  bloques: readonly ResultadoBloque[],
  opciones: OpcionesImportacion,
  horasProfe: readonly ActividadProfeAgrupada[] = [],
): Promise<ResumenImportacion> {
  const resumen: ResumenImportacion = {
    periodo: opciones.periodoNombre,
    rejillas: 0, tramos: 0, materias: 0, espacios: 0,
    asignaciones: 0, sesiones: 0, profesVinculados: 0, horasProfe: 0,
    profesNoEncontrados: [], incidencias: [], notas: [],
  };

  const utiles = bloques.filter((b) => b.clase && b.sesiones.length > 0);
  if (utiles.length === 0) return resumen;
  for (const b of utiles) {
    resumen.incidencias.push(...b.incidencias);
    resumen.notas.push(...b.notas);
  }

  // ── Periodo (uno por nombre + curso académico) ──────────────────────────────
  const [periodo] = await db
    .select()
    .from(horPeriodos)
    .where(and(eq(horPeriodos.academicYear, opciones.academicYear), eq(horPeriodos.nombre, opciones.periodoNombre)))
    .limit(1);
  const periodoId =
    periodo?.id ??
    (
      await db
        .insert(horPeriodos)
        .values({
          academicYear: opciones.academicYear,
          nombre: opciones.periodoNombre,
          fechaInicio: opciones.fechaInicio,
          fechaFin: opciones.fechaFin,
          prioridad: opciones.prioridad ?? 0,
          esOrdinario: opciones.esOrdinario ?? false,
        })
        .returning()
    )[0].id;

  // ── Catálogos: profes por alias, actividades, materias y espacios ───────────
  // El alias de `edu_teachers` ES el código del export ('MVER0'), verificado contra los
  // ficheros reales: no hace falta tabla de traducción para el profesorado.
  const profes = await db.select({ id: eduTeachers.id, alias: eduTeachers.alias }).from(eduTeachers);
  const profePorAlias = new Map(profes.filter((p) => p.alias).map((p) => [p.alias!.toUpperCase(), p.id]));

  const actividades = await db.select().from(horActividades);
  const actividadPorCodigo = new Map(actividades.map((a) => [a.codigo, a.id]));
  const idClase = actividadPorCodigo.get('clase');
  if (!idClase) throw new Error("Falta la actividad 'clase' en hor_actividades: ¿se ejecutó la semilla?");

  const materiaPorCodigo = await asegurarMaterias(utiles);
  const espacioPorCodigo = await asegurarEspacios(utiles);
  resumen.materias = materiaPorCodigo.size;
  resumen.espacios = espacioPorCodigo.size;

  // ── Rejillas: una por conjunto de cursos con los mismos tramos ──────────────
  // La plantilla de cada CURSO es su bloque con más filas de horas: dos clases del mismo
  // curso comparten rejilla, y si una trae menos filas es que ese día se le acababa antes.
  const plantillaPorCurso = new Map<string, ResultadoBloque['tramos']>();
  for (const b of utiles) {
    const previa = plantillaPorCurso.get(b.clase!.curso);
    if (!previa || b.tramos.length > previa.length) plantillaPorCurso.set(b.clase!.curso, b.tramos);
  }

  const cursosPorEtapa = new Map<string, string[]>();
  for (const curso of plantillaPorCurso.keys()) {
    const etapa = etapaDeCursoHorario(curso) ?? 'OTRA';
    cursosPorEtapa.set(etapa, [...(cursosPorEtapa.get(etapa) ?? []), curso]);
  }

  // Lo que cada persona ha anotado a mano en su horario cuelga de los tramos que se van a
  // borrar: se apunta ahora y se vuelve a colocar cuando existan los nuevos.
  // La rejilla «del centro» de ESTE fichero (las franjas fuera de las de cada etapa, ver más abajo)
  // se rehace igual que las de las etapas: por nombre, y con el nombre de las etapas del fichero
  // para que importar la ESO no se lleve las franjas del centro que trajo primaria.
  const nombreCentro = `${opciones.periodoNombre} · Centro · ${[...cursosPorEtapa.keys()].sort().join('+')}`;
  const manualesPrevias = [
    ...(await sesionesManualesEnEtapas(periodoId, [...cursosPorEtapa.keys()])),
    ...(await sesionesManualesEnRejilla(periodoId, nombreCentro)),
  ];
  await borrarRejillasDeEtapas(periodoId, [...cursosPorEtapa.keys()]);
  await borrarRejillaPorNombre(periodoId, nombreCentro);
  // Lo importado que se ha quedado sin ninguna sesión al caer las rejillas: las horas de
  // profe del import anterior (no tienen grupo, así que `borrarAsignaciones` no las ve).
  await borrarImportadasSinSesiones(periodoId);

  const tramoId = new Map<string, string>(); // `${curso}|${dia}|${orden}` → id
  const filasRejilla: (typeof horRejillas.$inferInsert)[] = [];
  const filasAmbito: (typeof horRejillaAmbitos.$inferInsert)[] = [];
  const filasTramo: (typeof horTramos.$inferInsert)[] = [];
  const etapaDeTramo = new Map<string, string>(); // id de tramo → etapa, para recolocar lo manual

  for (const [etapa, cursos] of cursosPorEtapa) {
    const porFirma = new Map<string, string[]>();
    for (const curso of cursos) {
      const f = firmaTramos(plantillaPorCurso.get(curso)!);
      porFirma.set(f, [...(porFirma.get(f) ?? []), curso]);
    }
    const varias = porFirma.size > 1;

    for (const suyos of porFirma.values()) {
      const cursosOrden = [...suyos].sort((a, b) => compararClases({ curso: a, letra: null }, { curso: b, letra: null }));
      const rejillaId = crypto.randomUUID();
      filasRejilla.push({
        id: rejillaId,
        periodoId,
        nombre: varias ? `${opciones.periodoNombre} · ${etapa} · ${cursosOrden.join('/')}` : `${opciones.periodoNombre} · ${etapa}`,
      });
      // Con una sola rejilla el ámbito es la etapa (el caso normal); cuando hay varias, cada
      // una se ata a sus cursos, que es más específico y gana en `rejillaDeGrupo()`.
      if (varias) for (const curso of cursosOrden) filasAmbito.push({ rejillaId, etapa, curso });
      else filasAmbito.push({ rejillaId, etapa });

      const plantilla = plantillaPorCurso.get(cursosOrden[0])!;
      for (const dia of [1, 2, 3, 4, 5]) {
        for (const t of plantilla) {
          const id = crypto.randomUUID();
          filasTramo.push({
            id,
            rejillaId,
            diaSemana: dia,
            orden: t.orden,
            etiqueta: t.tipo === 'sesion' ? `${t.orden}ª` : t.tipo === 'recreo' ? 'Patio' : 'Comedor',
            horaInicio: t.horaInicio,
            horaFin: t.horaFin,
            tipo: t.tipo,
          });
          etapaDeTramo.set(id, etapa);
          for (const curso of cursosOrden) tramoId.set(`${curso}|${dia}|${t.orden}`, id);
        }
      }
    }
  }

  // ── Huecos para las reuniones de etapa ───────────────────────────────────────
  // La de la ESO es los lunes de 16:00 a 17:00, cuando ya no hay clase: esa franja no está en
  // ninguna rejilla. Si no existe, se añade a la rejilla más larga de la etapa como una franja
  // más, solo ese día. En el horario de una clase no se ve (se pinta con sus sesiones), y en el
  // del profe sale como una fila con su reunión.
  const tramoReunion = new Map<string, { id: string; orden: number }>(); // `${etapa}|${dia}` → tramo
  for (const r of opciones.reunionesEtapa ?? []) {
    const deEtapa = filasTramo.filter((t) => etapaDeTramo.get(t.id!) === r.etapa);
    if (deEtapa.length === 0) continue;
    const porRejilla = new Map<string, number>();
    for (const t of deEtapa) porRejilla.set(t.rejillaId, (porRejilla.get(t.rejillaId) ?? 0) + 1);
    const rejillaLarga = [...porRejilla.entries()].sort((a, b) => b[1] - a[1])[0][0];
    for (const dia of r.dias) {
      const existente = deEtapa.find((t) => t.diaSemana === dia && t.horaInicio === r.horaInicio && t.horaFin === r.horaFin);
      if (existente) { tramoReunion.set(`${r.etapa}|${dia}`, { id: existente.id!, orden: existente.orden }); continue; }
      const orden = Math.max(0, ...deEtapa.filter((t) => t.rejillaId === rejillaLarga && t.diaSemana === dia).map((t) => t.orden)) + 1;
      const id = crypto.randomUUID();
      filasTramo.push({ id, rejillaId: rejillaLarga, diaSemana: dia, orden, etiqueta: 'Reunión', horaInicio: r.horaInicio, horaFin: r.horaFin, tipo: 'sesion' });
      etapaDeTramo.set(id, r.etapa);
      tramoReunion.set(`${r.etapa}|${dia}`, { id, orden });
    }
  }

  // ── Franjas del centro: las horas de profe que no caen en ninguna rejilla ─────────────
  // La jornada del equipo directivo (08:00-09:00, 13:30-14:30) no es de ninguna etapa y no
  // coincide con ninguna franja de primaria. En vez de perderlas, van a una rejilla propia de
  // ámbito «todo el centro» —la menos específica: nunca le gana a la de una etapa—, con una
  // franja por cada día y hora suelta. Va aparte y no dentro de la rejilla de primaria porque
  // el horario de un profe pinta TODAS las franjas de sus rejillas: en la de primaria, cada
  // profe vería una fila vacía a las 8:00. Así solo la ve quien tiene algo en ella.
  const franjasConocidas = new Set(filasTramo.map((t) => `${t.diaSemana}|${t.horaInicio}|${t.horaFin}`));
  const sueltas = new Map<string, { dia: number; horaInicio: string; horaFin: string }>();
  for (const act of horasProfe) {
    for (const h of act.sesiones) {
      const k = `${h.dia}|${h.horaInicio}|${h.horaFin}`;
      if (!franjasConocidas.has(k) && !sueltas.has(k)) sueltas.set(k, { dia: h.dia, horaInicio: h.horaInicio, horaFin: h.horaFin });
    }
  }
  const tramosDelCentro = new Set<string>();
  if (sueltas.size > 0) {
    const rejillaCentroId = crypto.randomUUID();
    filasRejilla.push({
      id: rejillaCentroId,
      periodoId,
      nombre: nombreCentro,
      notas: 'Franjas que no son de ninguna etapa (la jornada de dirección…): salen de las horas de profe del fichero que no caen en ninguna rejilla.',
    });
    filasAmbito.push({ rejillaId: rejillaCentroId }); // todo el centro: el ámbito menos específico
    const ordenPorDia = new Map<number, number>();
    for (const f of [...sueltas.values()].sort((a, b) => a.dia - b.dia || a.horaInicio.localeCompare(b.horaInicio) || a.horaFin.localeCompare(b.horaFin))) {
      const orden = (ordenPorDia.get(f.dia) ?? 0) + 1;
      ordenPorDia.set(f.dia, orden);
      const id = crypto.randomUUID();
      // Tipo 'sesion': las filas que no lo son se pintan como separador (patio, comedor) y la
      // hora no se vería. No lleva etapa: nada la recoloca ni la cuenta como de primaria.
      filasTramo.push({ id, rejillaId: rejillaCentroId, diaSemana: f.dia, orden, etiqueta: 'Fuera de rejilla', horaInicio: f.horaInicio, horaFin: f.horaFin, tipo: 'sesion' });
      tramosDelCentro.add(id);
    }
    resumen.notas.push(`${sueltas.size} franja(s) propias del centro para horas de profesorado que no caen en ninguna rejilla (la jornada de dirección, p. ej.).`);
  }

  for (const t of trozos(filasRejilla)) await db.insert(horRejillas).values(t);
  for (const t of trozos(filasAmbito)) await db.insert(horRejillaAmbitos).values(t);
  for (const t of trozos(filasTramo)) await db.insert(horTramos).values(t);
  resumen.rejillas = filasRejilla.length;
  resumen.tramos = filasTramo.length;

  // ── Sesiones y asignaciones: la parte con criterio, y sin BBDD ──────────────
  // Vive en `horarios-import.ts` para poder probarla contra el fichero real sin Neon
  // delante: es donde se decide qué se funde con qué, y equivocarse ahí sale caro.
  const asignaciones = agruparSesiones(utiles, (codigo) => materiaPorCodigo.get(codigo) ?? null);

  await borrarAsignaciones(
    periodoId,
    [...new Set(asignaciones.flatMap((a) => a.grupos.map((g) => `${g.curso}|${g.letra ?? ''}`)))],
  );

  const filasAsig: (typeof horAsignaciones.$inferInsert)[] = [];
  const filasGrupo: (typeof horAsignacionGrupos.$inferInsert)[] = [];
  const filasProfe: (typeof horAsignacionProfes.$inferInsert)[] = [];
  const filasSesion: (typeof horSesiones.$inferInsert)[] = [];

  // El export de la ESO no trae aula: se deduce con las normas del centro (tecnología, informática,
  // pabellón, aula propia). Solo donde el fichero NO dice aula: si la trae, manda ella.
  const nombreDeMateria = new Map<string, string>(); // código del fichero → nombre, para las normas
  for (const b of utiles) for (const [c, n] of b.leyendas.materias) if (!nombreDeMateria.has(c)) nombreDeMateria.set(c, n);
  const aulaDeNorma = new Map<string, AulasDeNormas>(); // id de asignación → aulas
  for (const a of asignaciones) {
    if (a.aulaCodigo) continue;
    const aulas = aulasEsoPorNormas({
      grupos: a.grupos,
      actividadCodigo: a.actividadCodigo,
      materiaNombre: a.materiaCodigo ? (nombreDeMateria.get(a.materiaCodigo) ?? null) : null,
      materiaAbreviatura: a.materiaCodigo ? raizMateria(a.materiaCodigo) : null,
      detalle: a.detalle,
    });
    if (aulas && (aulas.aula || aulas.porDia.size)) aulaDeNorma.set(a.id, aulas);
  }
  const aulasUsadas = new Map<string, AulaDeNorma>();
  for (const x of aulaDeNorma.values()) {
    if (x.aula) aulasUsadas.set(x.aula.codigo, x.aula);
    for (const au of x.porDia.values()) aulasUsadas.set(au.codigo, au);
  }
  await renombrarEspaciosDeNormas(true);
  const espacioDeNorma = await asegurarEspaciosDeNormas([...aulasUsadas.values()]);
  if (aulaDeNorma.size) resumen.notas.push(`${aulaDeNorma.size} asignación(es) de ESO con aula deducida por las normas del centro (tecnología, informática, pabellón, música, laboratorio, optativas, aula propia).`);

  for (const a of asignaciones) {
    const r = a;
    const porNorma = aulaDeNorma.get(a.id);
    filasAsig.push({
      id: a.id,
      periodoId,
      academicYear: opciones.academicYear,
      actividadId: actividadPorCodigo.get(r.actividadCodigo) ?? idClase,
      materiaId: r.materiaId,
      // La etiqueta es «lo que dice la celda además de —o en vez de— la materia»:
      //  · con materia, el detalle de la hora ('Matemáticas' dentro del Ámbito Científico);
      //  · sin materia, el texto crudo, incluido el caso de una materia que no estaba en la
      //    leyenda ('Otros', 'AUX'): sin esto la celda caía en el nombre de la actividad y
      //    ponía 'Clase', perdiendo lo único que decía el fichero.
      etiqueta: r.materiaId ? r.detalle : r.crudo.slice(0, 120),
      espacioId: r.aulaCodigo ? (espacioPorCodigo.get(r.aulaCodigo) ?? null) : (porNorma?.aula ? (espacioDeNorma.get(porNorma.aula.codigo) ?? null) : null),
      aula: r.aulaCodigo ?? porNorma?.aula?.codigo ?? null,
      origen: 'importado',
    });
    for (const g of a.grupos) filasGrupo.push({ asignacionId: a.id, curso: g.curso, letra: g.letra });
    r.profeCodigos.forEach((alias, i) => {
      const id = profePorAlias.get(alias);
      if (!id) {
        if (!resumen.profesNoEncontrados.includes(alias)) resumen.profesNoEncontrados.push(alias);
        return;
      }
      filasProfe.push({ asignacionId: a.id, eduTeacherId: id, rol: rolDeActividad(r.actividadCodigo, i), principal: i === 0 });
    });
    for (const s of a.sesiones) {
      const id = tramoId.get(`${r.curso}|${s.dia}|${s.orden}`);
      // Las normas que cambian según el día (Mates B de 4º A) ponen el aula a la sesión, que pisa la de la asignación.
      const delDia = porNorma?.porDia.get(s.dia);
      if (id) {
        filasSesion.push({
          asignacionId: a.id, tramoId: id, diaSemana: s.dia, orden: s.orden,
          ...(delDia ? { espacioId: espacioDeNorma.get(delDia.codigo) ?? null, aula: delDia.codigo } : {}),
        });
      }
    }
  }

  // ── Horas de las hojas de profe: reuniones, atención a familias, departamento… ──
  // No tienen grupo, así que su tramo se busca por día y hora entre las rejillas nuevas,
  // prefiriendo la del curso donde más clases da ese profe (en la ESO, 1º-2º y 3º-4º tienen
  // rejillas distintas y la franja de las 14:10 solo existe en la segunda).
  //
  // Si el profe ya tenía algo ANOTADO A MANO a esa hora, gana lo suyo y lo importado no
  // entra: es lo que él mismo se ha puesto, y si no, le saldrían dos cosas en el mismo hueco.
  const clasesPorProfeYCurso = new Map<string, number>();
  for (const a of asignaciones) {
    for (const p of a.profeCodigos) clasesPorProfeYCurso.set(`${p}|${a.curso}`, (clasesPorProfeYCurso.get(`${p}|${a.curso}`) ?? 0) + a.sesiones.length);
  }
  const tramosNuevos = [
    ...[...tramoId.entries()].map(([k, id]) => {
      const [curso] = k.split('|');
      const t = filasTramo.find((f) => f.id === id)!;
      return { curso, id, dia: t.diaSemana, orden: t.orden, horaInicio: t.horaInicio, horaFin: t.horaFin };
    }),
    // Los del centro van los últimos: si una hora cae en una franja de una etapa, gana la etapa.
    ...filasTramo
      .filter((t) => tramosDelCentro.has(t.id!))
      .map((t) => ({ curso: '', id: t.id!, dia: t.diaSemana, orden: t.orden, horaInicio: t.horaInicio, horaFin: t.horaFin })),
  ];
  const manualOcupa = new Set(manualesPrevias.filter((m) => m.profeId).map((m) => `${m.profeId}|${m.dia}|${m.horaInicio}|${m.horaFin}`));
  let omitidasPorManual = 0;
  let sinHueco = 0;
  for (const act of horasProfe) {
    const ids = act.profeCodigos.map((alias) => {
      const id = profePorAlias.get(alias.toUpperCase());
      if (!id && !resumen.profesNoEncontrados.includes(alias)) resumen.profesNoEncontrados.push(alias);
      return id ? { alias: alias.toUpperCase(), id } : null;
    }).filter((x): x is { alias: string; id: string } => !!x);
    // Una asignación por conjunto de profes que de verdad están libres en cada hueco.
    const porProfes = new Map<string, { profes: typeof ids; huecos: typeof act.sesiones }>();
    for (const h of act.sesiones) {
      const libres = ids.filter((p) => !manualOcupa.has(`${p.id}|${h.dia}|${h.horaInicio}|${h.horaFin}`));
      omitidasPorManual += ids.length - libres.length;
      if (libres.length === 0) continue;
      const k = libres.map((p) => p.id).join('+');
      const previa = porProfes.get(k);
      if (previa) previa.huecos.push(h);
      else porProfes.set(k, { profes: libres, huecos: [h] });
    }
    for (const { profes: suyos, huecos } of porProfes.values()) {
      const preferido = (curso: string) => suyos.reduce((n, p) => n + (clasesPorProfeYCurso.get(`${p.alias}|${curso}`) ?? 0), 0);
      const id = crypto.randomUUID();
      const sesiones: (typeof horSesiones.$inferInsert)[] = [];
      for (const h of huecos) {
        const candidatos = tramosNuevos
          .filter((t) => t.dia === h.dia && t.horaInicio === h.horaInicio && t.horaFin === h.horaFin)
          .sort((a, b) => preferido(b.curso) - preferido(a.curso));
        const t = candidatos[0];
        if (!t) { sinHueco++; continue; }
        if (sesiones.some((s) => s.tramoId === t.id)) continue;
        sesiones.push({ asignacionId: id, tramoId: t.id, diaSemana: t.dia, orden: t.orden });
      }
      if (sesiones.length === 0) continue;
      filasAsig.push({
        id,
        periodoId,
        academicYear: opciones.academicYear,
        actividadId: actividadPorCodigo.get(act.actividadCodigo) ?? actividadPorCodigo.get('otros') ?? idClase,
        materiaId: null,
        etiqueta: act.etiqueta?.slice(0, 120) ?? null,
        notas: act.crudo !== act.etiqueta ? `En la hoja del profe: ${act.crudo.replace(/\n/g, ' · ')}` : null,
        origen: 'importado',
      });
      // En una reunión no hay titular: todos van igual, y `principal` es solo el primero.
      suyos.forEach((p, i) => filasProfe.push({ asignacionId: id, eduTeacherId: p.id, rol: 'titular', principal: i === 0 }));
      filasSesion.push(...sesiones);
      resumen.horasProfe += sesiones.length;
    }
  }
  // ── Reunión de etapa: todo el profesorado de la etapa que viene en el fichero ──────────
  // Quien ya tenga algo a esa hora (lo trae su hoja o se lo anotó a mano) no se mete dos veces.
  const solapa = (a: { horaInicio: string; horaFin: string }, b: { horaInicio: string; horaFin: string }) =>
    a.horaInicio < b.horaFin && b.horaInicio < a.horaFin;
  for (const r of opciones.reunionesEtapa ?? []) {
    const huecos = r.dias.map((dia) => ({ dia, tramo: tramoReunion.get(`${r.etapa}|${dia}`) })).filter((h) => h.tramo);
    if (huecos.length === 0) continue;
    const aliases = new Set<string>();
    for (const a of asignaciones) if (etapaDeCursoHorario(a.curso) === r.etapa) a.profeCodigos.forEach((p) => aliases.add(p.toUpperCase()));
    if (cursosPorEtapa.size === 1) for (const h of horasProfe) h.profeCodigos.forEach((p) => aliases.add(p.toUpperCase()));
    const ocupado = (alias: string, id: string, dia: number) =>
      [...manualesPrevias].some((m) => m.profeId === id && m.dia === dia && solapa(m, r)) ||
      horasProfe.some((h) => h.profeCodigos.some((p) => p.toUpperCase() === alias) && h.sesiones.some((s) => s.dia === dia && solapa(s, r)));
    const porProfes = new Map<string, { ids: string[]; huecos: typeof huecos }>();
    for (const h of huecos) {
      const ids = [...aliases]
        .map((alias) => ({ alias, id: profePorAlias.get(alias) }))
        .filter((p): p is { alias: string; id: string } => !!p.id && !ocupado(p.alias, p.id, h.dia))
        .map((p) => p.id);
      if (ids.length === 0) continue;
      const k = ids.join('+');
      const previa = porProfes.get(k);
      if (previa) previa.huecos.push(h);
      else porProfes.set(k, { ids, huecos: [h] });
    }
    for (const { ids, huecos: suyos } of porProfes.values()) {
      const id = crypto.randomUUID();
      filasAsig.push({
        id, periodoId, academicYear: opciones.academicYear,
        actividadId: actividadPorCodigo.get('reunion') ?? actividadPorCodigo.get('otros') ?? idClase,
        materiaId: null, etiqueta: r.etiqueta, origen: 'importado',
        notas: 'Añadida al importar (reunión de etapa de todo el profesorado)',
      });
      ids.forEach((p, i) => filasProfe.push({ asignacionId: id, eduTeacherId: p, rol: 'titular', principal: i === 0 }));
      for (const h of suyos) filasSesion.push({ asignacionId: id, tramoId: h.tramo!.id, diaSemana: h.dia, orden: h.tramo!.orden });
      resumen.horasProfe += suyos.length;
      resumen.notas.push(`${r.etiqueta} (${r.etapa}): ${ids.length} profes, ${suyos.length} hueco(s) a la semana de ${r.horaInicio} a ${r.horaFin}.`);
    }
  }

  if (omitidasPorManual) {
    resumen.notas.push(`${omitidasPorManual} hora(s) de las hojas de profesor no se han importado porque esa persona ya tenía algo anotado a mano a esa hora (se respeta lo suyo).`);
  }
  if (sinHueco) resumen.notas.push(`${sinHueco} hora(s) de las hojas de profesor caen en una franja que no existe en ninguna rejilla y no se han importado.`);

  for (const t of trozos(filasAsig)) await db.insert(horAsignaciones).values(t);
  for (const t of trozos(filasGrupo)) await db.insert(horAsignacionGrupos).values(t);
  for (const t of trozos(filasProfe)) await db.insert(horAsignacionProfes).values(t);
  for (const t of trozos(filasSesion)) await db.insert(horSesiones).values(t);

  // Las anotaciones manuales vuelven a su sitio; las que ya no tengan hueco se quitan y se
  // CUENTAN, que perder en silencio lo que alguien se apuntó es lo peor que puede pasar aquí.
  const { colocadas, perdidas } = reubicarManuales(
    [...new Map(manualesPrevias.map((m) => [m.sesionId, m])).values()],
    filasTramo.map((t) => ({
      id: t.id!, diaSemana: t.diaSemana, orden: t.orden, horaInicio: t.horaInicio, horaFin: t.horaFin, tipo: t.tipo, etapa: etapaDeTramo.get(t.id!),
    })),
  );
  for (const c of trozos(colocadas)) {
    await db.insert(horSesiones).values(
      c.map((x) => ({ asignacionId: x.previa.asignacionId, tramoId: x.tramoId, diaSemana: x.previa.dia, orden: x.orden })),
    );
  }
  if (perdidas.length) {
    const ids = [...new Set(perdidas.map((x) => x.asignacionId))];
    await db.delete(horAsignacionProfes).where(inArray(horAsignacionProfes.asignacionId, ids));
    await db.delete(horAsignaciones).where(inArray(horAsignaciones.id, ids));
    resumen.notas.push(
      `${perdidas.length} anotación(es) manual(es) de profesorado se han quitado porque la franja donde estaban ya no existe en la rejilla nueva.`,
    );
  }
  if (colocadas.length) resumen.notas.push(`${colocadas.length} anotación(es) manual(es) de profesorado se han conservado.`);

  resumen.asignaciones = filasAsig.length;
  resumen.profesVinculados = filasProfe.length;
  resumen.sesiones = filasSesion.length - resumen.horasProfe;

  await limpiarMateriasHuerfanas();

  return resumen;
}

/**
 * Pone al día el nombre y el tipo de las salas especiales que ya existen con lo que dice la
 * configuración (`aulasEso.aulas`): «Aula de tecnología» pasó a ser «Taller de tecnología». Devuelve
 * cuántas cambian; con `aplicar: false` solo cuenta.
 */
async function renombrarEspaciosDeNormas(aplicar: boolean): Promise<number> {
  const aulas = CONFIGURACION.horarios.aulasEso.aulas;
  const existentes = await db
    .select({ id: horEspacios.id, codigo: horEspacios.codigo, nombre: horEspacios.nombre, tipo: horEspacios.tipo })
    .from(horEspacios)
    .where(inArray(horEspacios.codigo, Object.keys(aulas)));
  let n = 0;
  for (const e of existentes) {
    const quiere = aulas[e.codigo];
    if (!quiere || (e.nombre === quiere.nombre && e.tipo === quiere.tipo)) continue;
    n++;
    if (aplicar) await db.update(horEspacios).set({ nombre: quiere.nombre, tipo: quiere.tipo, updatedAt: new Date() }).where(eq(horEspacios.id, e.id));
  }
  return n;
}

/** Crea los espacios que falten (por código) y devuelve el mapa código → id. */
async function asegurarEspaciosDeNormas(aulas: readonly AulaDeNorma[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  if (aulas.length === 0) return mapa;
  const codigos = aulas.map((a) => a.codigo);
  const existentes = await db.select({ id: horEspacios.id, codigo: horEspacios.codigo }).from(horEspacios).where(inArray(horEspacios.codigo, codigos));
  for (const e of existentes) mapa.set(e.codigo, e.id);
  const faltan = aulas.filter((a) => !mapa.has(a.codigo));
  if (faltan.length) {
    const creados = await db
      .insert(horEspacios)
      .values(faltan.map((a) => ({ codigo: a.codigo, nombre: a.nombre, tipo: a.tipo, admiteSolapes: a.admiteSolapes })))
      .onConflictDoNothing()
      .returning({ id: horEspacios.id, codigo: horEspacios.codigo });
    for (const e of creados) mapa.set(e.codigo, e.id);
    // Si otra importación los creó a la vez, `onConflictDoNothing` no los devuelve: se leen.
    const sinId = faltan.filter((a) => !mapa.has(a.codigo)).map((a) => a.codigo);
    if (sinId.length) {
      for (const e of await db.select({ id: horEspacios.id, codigo: horEspacios.codigo }).from(horEspacios).where(inArray(horEspacios.codigo, sinId))) mapa.set(e.codigo, e.id);
    }
  }
  return mapa;
}

export interface ResumenAulasEso {
  /** Asignaciones de ESO importadas que se han mirado. */
  miradas: number;
  /** Cuántas tienen (o tendrán) cada aula, por aula, contando las sesiones que cambian según el día. */
  porAula: { codigo: string; nombre: string; asignaciones: number }[];
  /** Las que se quedan sin aula (varios grupos sin norma, horas que no son clase). */
  sinAula: number;
  /** Cuáles son, para revisarlas: 'Música (3ESOA, 3ESOPDC)'. */
  sinAulaLista: string[];
  /** Cuántas filas cambian respecto a lo que hay (asignaciones + sesiones): 0 = ya estaba todo. */
  cambios: number;
  aplicadas: boolean;
}

/**
 * Pone aula a las clases de ESO que ya están importadas, con las normas del centro, **sin
 * reimportar**: el export de la ESO no trae aula y reimportar rehace todo el horario.
 *
 * Calcula el aula que toca a cada asignación de ESO importada y la deja así, también si ya tenía
 * otra: **el aula de la ESO solo sale de las normas** (el fichero no la trae y aún no se puede
 * editar a mano), así que repetirlo cuando cambian las normas las pone al día. Solo toca lo que
 * difiere de lo que hay, es idempotente, y no toca lo creado a mano (origen `manual`). Con
 * `aplicar: false` solo cuenta.
 */
export async function aplicarAulasEso(periodoId: string, aplicar: boolean): Promise<ResumenAulasEso> {
  const espacioActual = alias(horEspacios, 'esp_actual');
  const filas = await db
    .select({
      id: horAsignaciones.id,
      actividad: horActividades.codigo,
      detalle: horAsignaciones.etiqueta,
      materia: horMaterias.nombre,
      abreviatura: horMaterias.abreviatura,
      espacioId: horAsignaciones.espacioId,
      espacioCodigo: espacioActual.codigo,
    })
    .from(horAsignaciones)
    .innerJoin(horActividades, eq(horActividades.id, horAsignaciones.actividadId))
    .leftJoin(horMaterias, eq(horMaterias.id, horAsignaciones.materiaId))
    .leftJoin(espacioActual, eq(espacioActual.id, horAsignaciones.espacioId))
    .where(
      and(
        eq(horAsignaciones.periodoId, periodoId),
        eq(horAsignaciones.origen, 'importado'),
        inArray(horAsignaciones.id, db.select({ id: horAsignacionGrupos.asignacionId }).from(horAsignacionGrupos)),
      ),
    );
  const ids = filas.map((f) => f.id);
  const [grupos, sesiones] = ids.length
    ? await Promise.all([
        db
          .select({ asignacionId: horAsignacionGrupos.asignacionId, curso: horAsignacionGrupos.curso, letra: horAsignacionGrupos.letra })
          .from(horAsignacionGrupos)
          .where(inArray(horAsignacionGrupos.asignacionId, ids)),
        db
          .select({ id: horSesiones.id, asignacionId: horSesiones.asignacionId, dia: horSesiones.diaSemana, espacioId: horSesiones.espacioId })
          .from(horSesiones)
          .where(inArray(horSesiones.asignacionId, ids)),
      ])
    : [[], []];
  const gruposDe = new Map<string, { curso: string; letra: string | null }[]>();
  for (const g of grupos) gruposDe.set(g.asignacionId, [...(gruposDe.get(g.asignacionId) ?? []), { curso: g.curso, letra: g.letra }]);
  const sesionesDe = new Map<string, typeof sesiones>();
  for (const x of sesiones) sesionesDe.set(x.asignacionId, [...(sesionesDe.get(x.asignacionId) ?? []), x]);

  const esDeEso = filas.filter((f) => (gruposDe.get(f.id) ?? []).some((g) => etapaDeCursoHorario(g.curso) === 'ESO'));
  const decididas = esDeEso.map((f) => ({
    f,
    aulas: aulasEsoPorNormas({
      grupos: gruposDe.get(f.id) ?? [],
      actividadCodigo: f.actividad,
      materiaNombre: f.materia,
      materiaAbreviatura: f.abreviatura,
      // Con materia, la etiqueta es el detalle de la hora (el ámbito de PDC); sin ella es el texto crudo.
      detalle: f.materia ? f.detalle : null,
    }),
  }));

  const usadas = new Map<string, AulaDeNorma>();
  for (const { aulas } of decididas) {
    if (aulas?.aula) usadas.set(aulas.aula.codigo, aulas.aula);
    for (const a of aulas?.porDia.values() ?? []) usadas.set(a.codigo, a);
  }
  // Para contar sin escribir hace falta saber el id de los espacios que ya existen (y los que faltan se
  // crean solo al aplicar): sin id se compara por código.
  const espacios = aplicar
    ? await asegurarEspaciosDeNormas([...usadas.values()])
    : new Map(
        (usadas.size
          ? await db.select({ id: horEspacios.id, codigo: horEspacios.codigo }).from(horEspacios).where(inArray(horEspacios.codigo, [...usadas.keys()]))
          : []
        ).map((e) => [e.codigo, e.id] as const),
      );
  const idDe = (codigo: string | null | undefined) => (codigo ? (espacios.get(codigo) ?? `pendiente:${codigo}`) : null);

  const cuenta = new Map<string, number>();
  const sinAulaLista: string[] = [];
  let sinAula = 0;
  let cambios = await renombrarEspaciosDeNormas(aplicar);
  for (const { f, aulas } of decididas) {
    const deseada = aulas?.aula ?? null;
    if (!deseada && !(aulas?.porDia.size)) {
      sinAula++;
      sinAulaLista.push(`${f.materia ?? f.detalle ?? f.actividad} (${(gruposDe.get(f.id) ?? []).map((g) => `${g.curso}${g.letra ?? ''}`).join(', ')})`);
    }
    if (deseada) cuenta.set(deseada.codigo, (cuenta.get(deseada.codigo) ?? 0) + 1);

    // Asignación: el aula de las normas, o ninguna si ya no hay norma que la dé.
    if ((f.espacioId ?? null) !== idDe(deseada?.codigo)) {
      cambios++;
      if (aplicar) {
        await db
          .update(horAsignaciones)
          .set({ espacioId: deseada ? (espacios.get(deseada.codigo) ?? null) : null, aula: deseada?.codigo ?? null, updatedAt: new Date() })
          .where(eq(horAsignaciones.id, f.id));
      }
    }
    // Sesiones: solo las de las normas por día llevan aula propia; las demás, la de la asignación.
    for (const x of sesionesDe.get(f.id) ?? []) {
      const delDia = aulas?.porDia.get(x.dia) ?? null;
      if (delDia) cuenta.set(delDia.codigo, (cuenta.get(delDia.codigo) ?? 0) + 1);
      if ((x.espacioId ?? null) === idDe(delDia?.codigo)) continue;
      cambios++;
      if (aplicar) {
        await db
          .update(horSesiones)
          .set({ espacioId: delDia ? (espacios.get(delDia.codigo) ?? null) : null, aula: delDia?.codigo ?? null })
          .where(eq(horSesiones.id, x.id));
      }
    }
  }

  return {
    miradas: esDeEso.length,
    porAula: [...cuenta.entries()]
      .map(([codigo, n]) => ({ codigo, nombre: usadas.get(codigo)?.nombre ?? codigo, asignaciones: n }))
      .sort((a, b) => b.asignaciones - a.asignaciones),
    sinAula,
    sinAulaLista,
    cambios,
    aplicadas: aplicar,
  };
}

/**
 * Borra las materias que no usa nadie. Aparecen al reimportar después de cambiar cómo se
 * unifican: la vieja "Educación Física" se queda a cero cuando sus asignaciones pasan a
 * "Educació Física". Solo se van las que no tienen NI asignaciones NI alias apuntándolas,
 * así que una materia arreglada a mano nunca se pierde.
 */
async function limpiarMateriasHuerfanas(): Promise<void> {
  const materias = await db.select({ id: horMaterias.id }).from(horMaterias);
  if (materias.length === 0) return;
  const usadas = new Set(
    (await db.selectDistinct({ id: horAsignaciones.materiaId }).from(horAsignaciones))
      .map((a) => a.id)
      .filter((id): id is string => !!id),
  );
  const conAlias = new Set(
    (await db.selectDistinct({ id: horAlias.materiaId }).from(horAlias))
      .map((a) => a.id)
      .filter((id): id is string => !!id),
  );
  const sobran = materias.map((m) => m.id).filter((id) => !usadas.has(id) && !conAlias.has(id));
  if (sobran.length) await db.delete(horMaterias).where(inArray(horMaterias.id, sobran));
}

function rolDeActividad(actividad: string, indice: number): string {
  if (actividad === 'apoyo_pt') return 'pt';
  if (actividad === 'apoyo_al') return 'al';
  return indice === 0 ? 'titular' : 'apoyo';
}

/**
 * Crea las materias que falten y devuelve el mapa **código del fichero → id**.
 *
 * El fichero trae un código por curso (`EFI1`, `EFI3`, `EFI5`) y, peor, el mismo nombre en
 * dos idiomas según la clase (`Educación Física` y `Educació Física`, `Religión` y
 * `Religió`, `Tutoría` y `TutorIa`). Sin unificar salen veinte materias donde hay trece.
 * Se juntan con tres señales, en este orden:
 *
 *  1. **La tabla `hor_alias`** (tipo 'materia'), que es el arreglo A MANO y manda sobre
 *     todo: es donde se resuelven los casos que ninguna regla pilla, como `CEA`
 *     ("Crecimiento en Armonía") y `CEH` ("Creixement en harmonia").
 *  2. **La raíz del código**: `EFI1` y `EFI3` son la misma materia.
 *  3. **El nombre normalizado**: `ENG` e `ING` tienen códigos distintos y los dos son
 *     "English".
 *
 * Del grupo resultante se queda el nombre MÁS REPETIDO (a empate, el primero alfabético):
 * es una elección arbitraria entre castellano y valencià, pero determinista, y se puede
 * cambiar luego sin reimportar.
 */
async function asegurarMaterias(bloques: readonly ResultadoBloque[]): Promise<Map<string, string>> {
  // Todos los códigos vistos, con su nombre y su etapa.
  const vistos = new Map<string, { nombre: string; etapa: string | null; veces: number }>();
  for (const b of bloques) {
    const etapa = etapaDeCursoHorario(b.clase?.curso) ?? null;
    for (const [codigo, nombre] of b.leyendas.materias) {
      const previo = vistos.get(codigo);
      if (previo) previo.veces++;
      else vistos.set(codigo, { nombre, etapa, veces: 1 });
    }
  }

  // Union-find sobre los códigos: misma raíz o mismo nombre normalizado → mismo grupo.
  const padre = new Map<string, string>();
  const raiz = (x: string): string => {
    const p = padre.get(x);
    if (!p || p === x) return x;
    const r = raiz(p);
    padre.set(x, r);
    return r;
  };
  const unir = (a: string, b: string) => {
    const ra = raiz(a);
    const rb = raiz(b);
    if (ra !== rb) padre.set(ra, rb);
  };
  for (const c of vistos.keys()) padre.set(c, c);
  const porRaizCodigo = new Map<string, string>();
  const porNombre = new Map<string, string>();
  for (const [codigo, { nombre }] of vistos) {
    const rc = raizMateria(codigo);
    const primeroRaiz = porRaizCodigo.get(rc);
    if (primeroRaiz) unir(codigo, primeroRaiz);
    else porRaizCodigo.set(rc, codigo);
    const nn = normalizarNombreMateria(nombre);
    const primeroNombre = porNombre.get(nn);
    if (primeroNombre) unir(codigo, primeroNombre);
    else porNombre.set(nn, codigo);
  }

  // hor_alias manda: si dos códigos ya apuntan a la misma materia, van juntos.
  const alias = await db.select().from(horAlias).where(eq(horAlias.tipo, 'materia'));
  const materiaPorAlias = new Map<string, string>();
  const codigosPorMateria = new Map<string, string[]>();
  for (const a of alias) {
    if (!a.materiaId) continue;
    materiaPorAlias.set(a.codigoExterno.toUpperCase(), a.materiaId);
    codigosPorMateria.set(a.materiaId, [...(codigosPorMateria.get(a.materiaId) ?? []), a.codigoExterno.toUpperCase()]);
  }
  for (const codigos of codigosPorMateria.values()) {
    const presentes = codigos.filter((c) => vistos.has(c));
    for (let i = 1; i < presentes.length; i++) unir(presentes[0], presentes[i]);
  }

  // Un nombre y una etapa por grupo.
  const grupos = new Map<string, { codigos: string[]; nombre: string; etapa: string | null }>();
  for (const [codigo, info] of vistos) {
    const g = raiz(codigo);
    const actual = grupos.get(g);
    if (!actual) grupos.set(g, { codigos: [codigo], nombre: info.nombre, etapa: info.etapa });
    else actual.codigos.push(codigo);
  }
  for (const [g, datos] of grupos) {
    const cuenta = new Map<string, number>();
    for (const c of datos.codigos) {
      const n = vistos.get(c)!;
      cuenta.set(n.nombre, (cuenta.get(n.nombre) ?? 0) + n.veces);
    }
    datos.nombre = [...cuenta.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))[0][0];
    grupos.set(g, datos);
  }

  const existentes = await db.select().from(horMaterias);
  const porNombreExistente = new Map(existentes.map((m) => [normalizarNombreMateria(m.nombre), m.id]));

  const mapa = new Map<string, string>();
  for (const [, datos] of grupos) {
    // Si algún código del grupo ya tiene alias a una materia, esa es la buena.
    const porAlias = datos.codigos.map((c) => materiaPorAlias.get(c)).find(Boolean);
    let id = porAlias ?? porNombreExistente.get(normalizarNombreMateria(datos.nombre));
    if (!id) {
      const [creada] = await db
        .insert(horMaterias)
        .values({ nombre: datos.nombre, abreviatura: raizMateria(datos.codigos[0]), etapa: datos.etapa })
        .returning();
      id = creada.id;
      porNombreExistente.set(normalizarNombreMateria(datos.nombre), id);
    }
    for (const c of datos.codigos) mapa.set(c, id);
  }
  return mapa;
}

/**
 * Crea los espacios que falten y devuelve el mapa **código del fichero → id**.
 *
 * Mismo problema que con las materias, y misma solución: el fichero llama `POLI` y `Poli2`
 * a **un solo sitio**, el polideportivo. Interesa que sea uno solo, porque saber que a
 * tercera hay dos grupos en el polideportivo es información útil — y no es un choque: allí
 * caben varios (`admiteSolapes`). Se unifican con dos señales:
 *
 *  1. **`hor_alias`** (tipo 'espacio'), el arreglo a mano, que manda sobre todo.
 *  2. **La raíz del código**: `POLI` y `POLI2` comparten raíz una vez quitados los dígitos
 *     del final, igual que `EFI1`/`EFI3` en materias.
 *
 * Cuando llegue secundaria traerá más espacios (laboratorios, aulas de informática…) y
 * entrarán solos; los que haya que juntar o marcar como compartidos se resuelven con una
 * fila de alias o tocando `admite_solapes`, sin cambiar código.
 */
async function asegurarEspacios(bloques: readonly ResultadoBloque[]): Promise<Map<string, string>> {
  const vistos = new Map<string, string>();
  for (const b of bloques) for (const [codigo, nombre] of b.leyendas.aulas) if (!vistos.has(codigo)) vistos.set(codigo, nombre);
  if (vistos.size === 0) return new Map();

  const alias = await db.select().from(horAlias).where(eq(horAlias.tipo, 'espacio'));
  const espaciosPorAlias = new Map<string, string>();
  for (const a of alias) if (a.espacioId) espaciosPorAlias.set(a.codigoExterno.toUpperCase(), a.espacioId);

  const existentes = await db.select().from(horEspacios);
  const porCodigo = new Map(existentes.map((e) => [e.codigo.toUpperCase(), e.id] as const));
  const porRaiz = new Map(existentes.map((e) => [raizMateria(e.codigo), e.id] as const));

  const mapa = new Map<string, string>();
  for (const [codigo, nombre] of vistos) {
    const cod = codigo.toUpperCase();
    const raiz = raizMateria(cod);
    let id = espaciosPorAlias.get(cod) ?? porCodigo.get(cod) ?? porRaiz.get(raiz);
    if (!id) {
      // Se guarda con la RAÍZ como código ('POLI'), no con el que trajo el fichero
      // ('Poli2'), para que el siguiente import lo encuentre venga como venga.
      const [creado] = await db
        .insert(horEspacios)
        .values({ codigo: raiz, nombre: nombre.replace(/\s*\d+\s*$/, '').trim() || nombre })
        .returning();
      id = creado.id;
      porCodigo.set(raiz, id);
      porRaiz.set(raiz, id);
    }
    mapa.set(codigo, id);
  }
  return mapa;
}

/**
 * Las sesiones que una persona ha puesto a mano (origen 'manual') sobre las rejillas de estas
 * etapas, con el día y la hora de su tramo. Es lo único que sobrevive a reimportar: la rejilla
 * se rehace entera y los tramos nuevos tienen otros ids.
 */
async function sesionesManualesEnEtapas(periodoId: string, etapas: readonly string[]) {
  if (etapas.length === 0) return [];
  const filas = await db
    .selectDistinct({
      sesionId: horSesiones.id,
      asignacionId: horSesiones.asignacionId,
      dia: horTramos.diaSemana,
      horaInicio: horTramos.horaInicio,
      horaFin: horTramos.horaFin,
      tipo: horTramos.tipo,
      etapa: horRejillaAmbitos.etapa,
      profeId: horAsignacionProfes.eduTeacherId,
    })
    .from(horSesiones)
    .innerJoin(horAsignaciones, eq(horAsignaciones.id, horSesiones.asignacionId))
    .leftJoin(horAsignacionProfes, eq(horAsignacionProfes.asignacionId, horAsignaciones.id))
    .innerJoin(horTramos, eq(horTramos.id, horSesiones.tramoId))
    .innerJoin(horRejillas, eq(horRejillas.id, horTramos.rejillaId))
    .innerJoin(horRejillaAmbitos, eq(horRejillaAmbitos.rejillaId, horRejillas.id))
    .where(
      and(
        eq(horAsignaciones.periodoId, periodoId),
        eq(horAsignaciones.origen, 'manual'),
        inArray(horRejillaAmbitos.etapa, [...etapas]),
      ),
    );
  // Una fila por sesión y profe: quien recoloca deduplica por `sesionId`, y quien mira si un
  // profe ya tiene algo a esa hora necesita a todos.
  return filas.map((f) => ({
    sesionId: f.sesionId, asignacionId: f.asignacionId, dia: f.dia, horaInicio: f.horaInicio, horaFin: f.horaFin,
    tipo: f.tipo, etapa: f.etapa ?? undefined, profeId: f.profeId,
  }));
}

/** Lo mismo que `sesionesManualesEnEtapas`, para una rejilla concreta por nombre (la del centro). */
async function sesionesManualesEnRejilla(periodoId: string, nombreRejilla: string) {
  const filas = await db
    .selectDistinct({
      sesionId: horSesiones.id,
      asignacionId: horSesiones.asignacionId,
      dia: horTramos.diaSemana,
      horaInicio: horTramos.horaInicio,
      horaFin: horTramos.horaFin,
      tipo: horTramos.tipo,
      profeId: horAsignacionProfes.eduTeacherId,
    })
    .from(horSesiones)
    .innerJoin(horAsignaciones, eq(horAsignaciones.id, horSesiones.asignacionId))
    .leftJoin(horAsignacionProfes, eq(horAsignacionProfes.asignacionId, horAsignaciones.id))
    .innerJoin(horTramos, eq(horTramos.id, horSesiones.tramoId))
    .innerJoin(horRejillas, eq(horRejillas.id, horTramos.rejillaId))
    .where(
      and(
        eq(horAsignaciones.periodoId, periodoId),
        eq(horAsignaciones.origen, 'manual'),
        eq(horRejillas.periodoId, periodoId),
        eq(horRejillas.nombre, nombreRejilla),
      ),
    );
  return filas.map((f) => ({ ...f, etapa: undefined as string | undefined }));
}

/** Borra una rejilla (y sus tramos, ámbitos y las sesiones que colgaban de ellos) por su nombre. */
async function borrarRejillaPorNombre(periodoId: string, nombre: string): Promise<void> {
  const previas = await db
    .select({ id: horRejillas.id })
    .from(horRejillas)
    .where(and(eq(horRejillas.periodoId, periodoId), eq(horRejillas.nombre, nombre)));
  if (previas.length === 0) return;
  const ids = previas.map((r) => r.id);
  const tramos = await db.select({ id: horTramos.id }).from(horTramos).where(inArray(horTramos.rejillaId, ids));
  if (tramos.length) {
    await db.delete(horSesiones).where(inArray(horSesiones.tramoId, tramos.map((t) => t.id)));
    await db.delete(horTramos).where(inArray(horTramos.rejillaId, ids));
  }
  await db.delete(horRejillaAmbitos).where(inArray(horRejillaAmbitos.rejillaId, ids));
  await db.delete(horRejillas).where(inArray(horRejillas.id, ids));
}

/**
 * Borra las rejillas de un periodo que son de LAS ETAPAS que trae el fichero.
 *
 * Por etapa y no por nombre: la rejilla de la ESO se llamaba de una forma cuando había una
 * sola por etapa y de otra desde que 1º/2º y 3º/4º tienen tramos distintos, y una rejilla
 * vieja que sobreviva al import deja tramos huérfanos por medio. Lo de otras etapas ni se
 * mira: importar secundaria no puede tocar el horario de primaria.
 */
async function borrarRejillasDeEtapas(periodoId: string, etapas: readonly string[]): Promise<void> {
  if (etapas.length === 0) return;
  const previas = await db
    .selectDistinct({ id: horRejillas.id })
    .from(horRejillas)
    .innerJoin(horRejillaAmbitos, eq(horRejillaAmbitos.rejillaId, horRejillas.id))
    .where(and(eq(horRejillas.periodoId, periodoId), inArray(horRejillaAmbitos.etapa, [...etapas])));
  if (previas.length === 0) return;
  const ids = previas.map((r) => r.id);
  const tramos = await db.select({ id: horTramos.id }).from(horTramos).where(inArray(horTramos.rejillaId, ids));
  if (tramos.length) {
    await db.delete(horSesiones).where(inArray(horSesiones.tramoId, tramos.map((t) => t.id)));
    await db.delete(horTramos).where(inArray(horTramos.rejillaId, ids));
  }
  await db.delete(horRejillaAmbitos).where(inArray(horRejillaAmbitos.rejillaId, ids));
  await db.delete(horRejillas).where(inArray(horRejillas.id, ids));
}

/**
 * Borra lo importado de un periodo que se ha quedado **sin ninguna sesión**. Pasa justo
 * después de borrar las rejillas de las etapas del fichero: las horas de profe del import
 * anterior (reuniones, atención a familias…) no tienen grupo, así que el borrado por grupos
 * no las encuentra, pero sí se quedan sin sesiones. Lo de otras etapas sigue teniendo las
 * suyas y no se toca; lo manual tampoco, nunca.
 */
async function borrarImportadasSinSesiones(periodoId: string): Promise<void> {
  const importadas = await db
    .select({ id: horAsignaciones.id, sesion: horSesiones.id })
    .from(horAsignaciones)
    .leftJoin(horSesiones, eq(horSesiones.asignacionId, horAsignaciones.id))
    .where(and(eq(horAsignaciones.periodoId, periodoId), eq(horAsignaciones.origen, 'importado')));
  const conSesion = new Set(importadas.filter((a) => a.sesion).map((a) => a.id));
  const ids = [...new Set(importadas.map((a) => a.id))].filter((id) => !conSesion.has(id));
  for (const t of trozos(ids)) {
    await db.delete(horAsignacionProfes).where(inArray(horAsignacionProfes.asignacionId, t));
    await db.delete(horAsignacionGrupos).where(inArray(horAsignacionGrupos.asignacionId, t));
    await db.delete(horAsignaciones).where(inArray(horAsignaciones.id, t));
  }
}

/** El claustro con su código, para casar por nombre las hojas de profe que no salen en ninguna leyenda. */
export async function getProfesParaCasar(): Promise<ProfeConocido[]> {
  const filas = await db
    .select({ alias: eduTeachers.alias, nombre: eduTeachers.nombre, apellido1: eduTeachers.apellido1, apellido2: eduTeachers.apellido2 })
    .from(eduTeachers);
  return filas
    .filter((p) => p.alias)
    .map((p) => ({ alias: p.alias!, nombre: [p.nombre, p.apellido1, p.apellido2].filter(Boolean).join(' ') }));
}

/**
 * Borra lo IMPORTADO de **los grupos que trae el fichero** dentro de un periodo. Lo creado a
 * mano se respeta (origen 'manual') y lo de los demás grupos, también: cada etapa se importa
 * de su propio fichero, y borrar el periodo entero era lo que hacía desaparecer el horario de
 * primaria en cuanto se subía el de la ESO.
 */
async function borrarAsignaciones(periodoId: string, clavesGrupo: readonly string[]): Promise<void> {
  if (clavesGrupo.length === 0) return;
  const enFichero = new Set(clavesGrupo);
  const candidatas = await db
    .select({ id: horAsignaciones.id, curso: horAsignacionGrupos.curso, letra: horAsignacionGrupos.letra })
    .from(horAsignaciones)
    .innerJoin(horAsignacionGrupos, eq(horAsignacionGrupos.asignacionId, horAsignaciones.id))
    .where(and(eq(horAsignaciones.periodoId, periodoId), eq(horAsignaciones.origen, 'importado')));
  const ids = [
    ...new Set(candidatas.filter((a) => enFichero.has(`${a.curso}|${a.letra ?? ''}`)).map((a) => a.id)),
  ];
  if (ids.length === 0) return;
  await db.delete(horSesiones).where(inArray(horSesiones.asignacionId, ids));
  await db.delete(horAsignacionProfes).where(inArray(horAsignacionProfes.asignacionId, ids));
  await db.delete(horAsignacionGrupos).where(inArray(horAsignacionGrupos.asignacionId, ids));
  await db.delete(horAsignaciones).where(inArray(horAsignaciones.id, ids));
}

// ─── Consultas del navegador ──────────────────────────────────────────────────

export interface PeriodoListado {
  id: string;
  nombre: string;
  academicYear: string;
  fechaInicio: string;
  fechaFin: string;
  prioridad: number;
  esOrdinario: boolean;
}

export async function getPeriodos(): Promise<PeriodoListado[]> {
  const filas = await db.select().from(horPeriodos).where(eq(horPeriodos.active, true));
  return filas
    .map((p) => ({
      id: p.id,
      nombre: p.nombre,
      academicYear: p.academicYear,
      fechaInicio: p.fechaInicio,
      fechaFin: p.fechaFin,
      prioridad: p.prioridad,
      esOrdinario: p.esOrdinario,
    }))
    .sort((a, b) => b.academicYear.localeCompare(a.academicYear) || a.prioridad - b.prioridad);
}

/** El periodo que manda una fecha; si no hay ninguno, el ordinario más reciente. */
export async function getPeriodoVigente(iso = new Date().toISOString().slice(0, 10)): Promise<PeriodoListado | null> {
  return elegirPeriodoVigente(await getPeriodos(), iso);
}

export interface OpcionesNavegador {
  clases: { curso: string; letra: string | null; etiqueta: string; etapa: string | null }[];
  profes: { id: string; nombre: string; alias: string | null; etapa: string | null }[];
  /** `ubicacion`: dónde está, sacado de Inventario y aulas («Puerta 30 · C3», «P2»), si se sabe. */
  espacios: { id: string; codigo: string; nombre: string; ubicacion?: string | null }[];
}

/**
 * Dónde está cada espacio de Horarios, según Inventario y aulas: las salas por su código (`INFO` →
 * «P2») y el aula propia de cada grupo por la clase que la ocupa el curso del periodo (`A-1ESOA` →
 * «Puerta 30 · C3»). Código de Horarios → texto.
 */
async function ubicacionesDeInventario(periodoId: string): Promise<Map<string, string>> {
  const [salas, clases] = await Promise.all([
    db
      .select({ codigo: invAulas.espacioCodigo, numero: invAulas.numero, piso: invAulas.piso })
      .from(invAulas)
      .where(and(eq(invAulas.activa, true), isNotNull(invAulas.espacioCodigo))),
    db
      .select({ curso: invOcupacion.curso, letra: invOcupacion.letra, numero: invAulas.numero, piso: invAulas.piso })
      .from(invOcupacion)
      .innerJoin(invAulas, eq(invAulas.id, invOcupacion.aulaId))
      .innerJoin(horPeriodos, eq(horPeriodos.academicYear, invOcupacion.academicYear))
      .where(and(eq(horPeriodos.id, periodoId), isNotNull(invOcupacion.curso))),
  ]);
  const mapa = new Map<string, string>();
  for (const c of clases) {
    const u = ubicacionEspacio(c);
    if (u) mapa.set(codigoAulaPropia(c.curso!, c.letra), u);
  }
  for (const s of salas) {
    const u = ubicacionEspacio(s);
    if (u && s.codigo) mapa.set(s.codigo.toUpperCase(), u);
  }
  return mapa;
}

/** Lo que se puede elegir en el navegador, sacado de lo que REALMENTE tiene horario. */
export async function getOpcionesNavegador(periodoId: string): Promise<OpcionesNavegador> {
  // Las consultas son independientes y se lanzan juntas para que el navegador no espere
  // viajes encadenados a Neon. También se incluyen salas especiales sin sesiones.
  const [filas, conProfes, conEspaciosAsig, conEspaciosSes, salasEspeciales, ubicaciones] = await Promise.all([
    db
      .select({
        curso: horAsignacionGrupos.curso,
        letra: horAsignacionGrupos.letra,
      })
      .from(horAsignacionGrupos)
      .innerJoin(horAsignaciones, eq(horAsignaciones.id, horAsignacionGrupos.asignacionId))
      .where(eq(horAsignaciones.periodoId, periodoId)),
    db
      .selectDistinct({
        id: eduTeachers.id,
        nombre: eduTeachers.nombre,
        apellido1: eduTeachers.apellido1,
        apellido2: eduTeachers.apellido2,
        nombreMostrado: eduTeachers.nombreMostrado,
        alias: eduTeachers.alias,
        etapa: eduTeachers.etapa,
      })
      .from(horAsignacionProfes)
      .innerJoin(horAsignaciones, eq(horAsignaciones.id, horAsignacionProfes.asignacionId))
      .innerJoin(eduTeachers, eq(eduTeachers.id, horAsignacionProfes.eduTeacherId))
      .where(eq(horAsignaciones.periodoId, periodoId)),
    // Espacios con algo en este periodo: los de las asignaciones y los que pisan algunas sesiones
    // (Mates B de 4º A va a un aula distinta cada día). Dos consultas en la misma tanda.
    db
      .selectDistinct({ id: horEspacios.id, codigo: horEspacios.codigo, nombre: horEspacios.nombre })
      .from(horEspacios)
      .innerJoin(horAsignaciones, eq(horAsignaciones.espacioId, horEspacios.id))
      .where(eq(horAsignaciones.periodoId, periodoId)),
    db
      .selectDistinct({ id: horEspacios.id, codigo: horEspacios.codigo, nombre: horEspacios.nombre })
      .from(horEspacios)
      .innerJoin(horSesiones, eq(horSesiones.espacioId, horEspacios.id))
      .innerJoin(horAsignaciones, eq(horAsignaciones.id, horSesiones.asignacionId))
      .where(eq(horAsignaciones.periodoId, periodoId)),
    // Las salas especiales también se pueden consultar antes de que tengan sesiones asignadas.
    db
      .select({ id: horEspacios.id, codigo: horEspacios.codigo, nombre: horEspacios.nombre })
      .from(horEspacios)
      .where(and(eq(horEspacios.active, true), inArray(horEspacios.codigo, Object.keys(CONFIGURACION.horarios.aulasEso.aulas)))),
    // Dónde está cada aula, según Inventario y aulas (docs/33-inventario.md).
    ubicacionesDeInventario(periodoId).catch(() => new Map<string, string>()),
  ]);

  const vistas = new Map<string, { curso: string; letra: string | null }>();
  for (const f of filas) vistas.set(`${f.curso}|${f.letra ?? ''}`, { curso: f.curso, letra: f.letra });
  const clases = [...vistas.values()]
    .sort(compararClases)
    .map((c) => ({ ...c, etiqueta: nombreClase(c.curso, c.letra), etapa: etapaDeCursoHorario(c.curso) }));

  const profes = conProfes
    .map((p) => ({
      id: p.id,
      // Un solo apellido: en un selector 'Alejandro Sánchez' identifica igual que
      // 'ALEJANDRO SÁNCHEZ GIL' y cabe el triple de gente en pantalla.
      nombre: nombreProfe(p.nombre, p.apellido1, p.nombreMostrado),
      alias: p.alias,
      etapa: p.etapa,
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  const espacios = [...new Map([...salasEspeciales, ...conEspaciosAsig, ...conEspaciosSes].map((e) => [e.id, e])).values()].map((e) => ({
    ...e,
    ubicacion: ubicaciones.get(e.codigo) ?? null,
  }));
  return { clases, profes, espacios: espacios.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) };
}

/** Las clases que tienen horario en un periodo. Es el censo que necesita `resumirGrupos()`. */
export async function getClasesDelPeriodo(periodoId: string): Promise<{ curso: string; letra: string | null }[]> {
  const filas = await db
    .selectDistinct({ curso: horAsignacionGrupos.curso, letra: horAsignacionGrupos.letra })
    .from(horAsignacionGrupos)
    .innerJoin(horAsignaciones, eq(horAsignaciones.id, horAsignacionGrupos.asignacionId))
    .where(eq(horAsignaciones.periodoId, periodoId));
  return filas;
}

export type VistaHorario = 'clase' | 'profe' | 'aula';

/** Si el espacio es el aula propia de un grupo (`A-1ESOA`), su curso, letra y código; si no, `null`. */
async function aulaPropiaDe(espacioId: string): Promise<{ curso: string; letra: string | null; codigo: string } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(espacioId)) return null;
  const [e] = await db.select({ codigo: horEspacios.codigo }).from(horEspacios).where(eq(horEspacios.id, espacioId)).limit(1);
  const m = e ? /^A-(\d)(ESO|PRI|INF|BACH)(A|B|PDC)?$/.exec(e.codigo) : null;
  return m ? { curso: `${m[1]}${m[2]}`, letra: m[3] ?? null, codigo: e.codigo } : null;
}

/**
 * Todas las celdas de un horario, ya listas para `construirCuadricula()`.
 *
 * Se hace en UNA consulta ancha con los joins y se agrupa en memoria en vez de ir sesión a
 * sesión: son unos cientos de filas por periodo y así el navegador responde de un tirón
 * (Neon cobra por consulta, no por fila).
 */
export async function getCeldas(
  periodoId: string,
  vista: VistaHorario,
  clave: string,
): Promise<CeldaHorario[]> {
  // Las columnas van en una constante y cada vista arma su cadena completa: compartir un
  // builder "base" y encadenarle joins distintos rompe la inferencia de tipos de Drizzle.
  const espacioSesion = alias(horEspacios, 'esp_sesion');
  const columnas = {
    sesionId: horSesiones.id,
    dia: horSesiones.diaSemana,
    tramoId: horTramos.id,
    horaInicio: horTramos.horaInicio,
    horaFin: horTramos.horaFin,
    tipoTramo: horTramos.tipo,
    asignacionId: horAsignaciones.id,
    materiaId: horMaterias.id,
    materia: horMaterias.nombre,
    materiaAbreviatura: horMaterias.abreviatura,
    etiqueta: horAsignaciones.etiqueta,
    notas: horAsignaciones.notas,
    actividad: horActividades.codigo,
    actividadNombre: horActividades.nombre,
    lectivaActividad: horActividades.lectiva,
    lectivaAsignacion: horAsignaciones.lectiva,
    // El aula de la sesión, si la tiene, pisa a la de la asignación (Mates B de 4º A: un aula cada día).
    espacio: sql<string | null>`coalesce(${espacioSesion.nombre}, ${horEspacios.nombre})`,
    aulaTexto: sql<string | null>`coalesce(${horSesiones.aula}, ${horAsignaciones.aula})`,
    origen: horAsignaciones.origen,
  };

  interface FilaAncha {
    sesionId: string; dia: number; tramoId: string; horaInicio: string; horaFin: string;
    tipoTramo: string | null; asignacionId: string; materiaId: string | null; materia: string | null;
    materiaAbreviatura: string | null;
    etiqueta: string | null; notas: string | null; actividad: string; actividadNombre: string;
    lectivaActividad: boolean; lectivaAsignacion: boolean | null;
    espacio: string | null; aulaTexto: string | null; origen: string;
  }

  const conJoins = () =>
    db
      .select(columnas)
      .from(horSesiones)
      .innerJoin(horTramos, eq(horTramos.id, horSesiones.tramoId))
      .innerJoin(horAsignaciones, eq(horAsignaciones.id, horSesiones.asignacionId))
      .innerJoin(horActividades, eq(horActividades.id, horAsignaciones.actividadId))
      .leftJoin(horMaterias, eq(horMaterias.id, horAsignaciones.materiaId))
      .leftJoin(horEspacios, eq(horEspacios.id, horAsignaciones.espacioId))
      .leftJoin(espacioSesion, eq(espacioSesion.id, horSesiones.espacioId));

  let filas: FilaAncha[];
  if (vista === 'clase') {
    const [curso, letra] = clave.split('|');
    filas = await conJoins()
      .innerJoin(horAsignacionGrupos, eq(horAsignacionGrupos.asignacionId, horAsignaciones.id))
      .where(
        and(
          eq(horAsignaciones.periodoId, periodoId),
          eq(horAsignacionGrupos.curso, curso),
          letra ? eq(horAsignacionGrupos.letra, letra) : isNull(horAsignacionGrupos.letra),
        ),
      );
  } else if (vista === 'profe') {
    filas = await conJoins()
      .innerJoin(horAsignacionProfes, eq(horAsignacionProfes.asignacionId, horAsignaciones.id))
      .where(and(eq(horAsignaciones.periodoId, periodoId), eq(horAsignacionProfes.eduTeacherId, clave)));
  } else {
    // Las sesiones de ese aula: las que lo tienen puesto ellas, o las de una asignación que lo tiene y no lo pisan.
    filas = await conJoins().where(
      and(
        eq(horAsignaciones.periodoId, periodoId),
        or(eq(horSesiones.espacioId, clave), and(isNull(horSesiones.espacioId), eq(horAsignaciones.espacioId, clave))),
      ),
    );
  }

  // En el aula PROPIA de un grupo (`A-1ESOA`) se ven además las clases que pueden ser «indistintamente» en
  // ella o en una sala especial (tecnología, plástica, FQ): la sala es la principal y aquí salen marcadas.
  // Se buscan las de ese grupo que están en otra parte y se quedan las que las normas dejan en su aula.
  const alternativas = new Map<string, string>(); // sesionId → nombre de la sala principal
  let filasAlt: FilaAncha[] = [];
  const propia = vista === 'aula' ? await aulaPropiaDe(clave) : null;
  if (propia) {
    const candidatas = await conJoins()
      .innerJoin(horAsignacionGrupos, eq(horAsignacionGrupos.asignacionId, horAsignaciones.id))
      .where(
        and(
          eq(horAsignaciones.periodoId, periodoId),
          eq(horAsignacionGrupos.curso, propia.curso),
          propia.letra ? eq(horAsignacionGrupos.letra, propia.letra) : isNull(horAsignacionGrupos.letra),
          sql`coalesce(${horSesiones.espacioId}, ${horAsignaciones.espacioId}) is distinct from ${clave}::uuid`,
        ),
      );
    filasAlt = candidatas;
  }

  if (filas.length === 0 && filasAlt.length === 0) return [];

  // Profes y grupos de cada asignación, en dos consultas más (no en el join ancho: un
  // producto cartesiano de profes × grupos duplicaría las sesiones).
  const asignacionIds = [...new Set([...filas, ...filasAlt].map((f) => f.asignacionId))];
  // Profes y grupos solo dependen de `asignacionIds`, no el uno del otro: encadenados
  // eran dos viajes a Neon (~250 ms) para pintar la misma cuadrícula.
  const [profesFilas, gruposFilas] = await Promise.all([
    db
      .select({
        asignacionId: horAsignacionProfes.asignacionId,
        id: eduTeachers.id,
        nombre: eduTeachers.nombre,
        apellido1: eduTeachers.apellido1,
        nombreMostrado: eduTeachers.nombreMostrado,
        rol: horAsignacionProfes.rol,
        principal: horAsignacionProfes.principal,
      })
      .from(horAsignacionProfes)
      .innerJoin(eduTeachers, eq(eduTeachers.id, horAsignacionProfes.eduTeacherId))
      .where(inArray(horAsignacionProfes.asignacionId, asignacionIds)),
    db
      .select({ asignacionId: horAsignacionGrupos.asignacionId, curso: horAsignacionGrupos.curso, letra: horAsignacionGrupos.letra, subgrupo: horAsignacionGrupos.subgrupo })
      .from(horAsignacionGrupos)
      .where(inArray(horAsignacionGrupos.asignacionId, asignacionIds)),
  ]);

  const profesPor = new Map<string, CeldaHorario['profes']>();
  for (const p of profesFilas) {
    const lista = profesPor.get(p.asignacionId) ?? [];
    lista.push({
      id: p.id,
      nombre: nombreProfe(p.nombre, p.apellido1, p.nombreMostrado),
      corto: nombreCorto(p.nombre, p.apellido1, p.nombreMostrado),
      rol: p.rol,
      principal: p.principal,
    });
    profesPor.set(p.asignacionId, lista);
  }
  for (const lista of profesPor.values()) lista.sort((a, b) => Number(b.principal) - Number(a.principal));

  const crudosPor = new Map<string, { curso: string; letra: string | null; subgrupo: string | null }[]>();
  for (const g of gruposFilas) {
    crudosPor.set(g.asignacionId, [...(crudosPor.get(g.asignacionId) ?? []), { curso: g.curso, letra: g.letra, subgrupo: g.subgrupo }]);
  }

  if (filasAlt.length) {
    const normas = CONFIGURACION.horarios.aulasEso;
    for (const f of filasAlt) {
      const n = aulasEsoPorNormas(
        {
          grupos: crudosPor.get(f.asignacionId) ?? [],
          actividadCodigo: f.actividad,
          materiaNombre: f.materia,
          materiaAbreviatura: f.materiaAbreviatura,
          detalle: f.materia ? f.etiqueta : null,
        },
        normas,
      );
      if (n?.tambienEn?.codigo === propia?.codigo && f.espacio) {
        alternativas.set(f.sesionId, f.espacio);
        filas.push(f);
      }
    }
    if (filas.length === 0) return [];
  }

  // A la misma hora, la misma materia con el mismo profe para 4ESO A y para 4ESO B es UNA
  // clase (una optativa, una agrupación), no dos tarjetas apiladas que parecen un choque. Se
  // junta aquí, con los grupos todavía en crudo, para que el nombre ('4ESO A, B') y el
  // subtítulo se calculen ya sobre el conjunto. Lo que de verdad choca se sigue viendo apilado.
  const sesiones = fusionarSimultaneas(
    filas.map((f) => ({
      fila: f,
      dia: f.dia,
      horaInicio: f.horaInicio,
      horaFin: f.horaFin,
      actividad: f.actividad,
      materiaId: f.materiaId,
      titulo: f.materia ?? f.etiqueta ?? f.actividadNombre,
      detalle: f.materia ? f.etiqueta : null,
      espacio: f.espacio ?? f.aulaTexto,
      profes: profesPor.get(f.asignacionId) ?? [],
      grupos: [...(crudosPor.get(f.asignacionId) ?? [])].sort(compararClases),
    })),
  );

  // Los grupos se nombran con sus letras ('3ESO A, B, PDC'), no colapsados al curso ('3ESO'):
  // se ve de un vistazo QUÉ grupos se han juntado. `resumirGrupos()` sabe colapsar si se le pasa
  // el censo de clases (`getClasesDelPeriodo()`), pero aquí no se pasa a propósito (David,
  // 4-oct-2026), y de paso nos ahorramos un viaje a Neon.
  return sesiones.map((s) => {
    const f = s.fila;
    const grupos = resumirGrupos(s.grupos);
    // El subtítulo es lo que NO se está mirando: en el horario de una clase interesa quién
    // la da; en el de un profe, a quién se la da; en el de un aula, las dos cosas.
    const enCorto = s.profes.map((p) => p.corto).join(', ');
    const subtitulo =
      vista === 'clase'
        ? (enCorto || null)
        : vista === 'profe'
          ? (grupos.join(', ') || null)
          : [grupos.join(', '), enCorto].filter(Boolean).join(' · ') || null;
    return {
      sesionId: f.sesionId,
      dia: f.dia,
      tramoId: f.tramoId,
      horaInicio: f.horaInicio,
      horaFin: f.horaFin,
      tipoTramo: (f.tipoTramo ?? 'sesion') as CeldaHorario['tipoTramo'],
      titulo: s.titulo,
      subtitulo,
      // Con materia, la etiqueta es el detalle de la hora ('Matemáticas' dentro del Ámbito
      // Científico); sin materia ya se ha usado como título y aquí sobraría.
      detalle: alternativas.has(f.sesionId) ? `Puede ser aquí o en ${alternativas.get(f.sesionId)}` : s.detalle,
      materiaId: f.materiaId,
      abreviatura: f.materiaAbreviatura,
      actividad: f.actividad,
      actividadNombre: f.actividadNombre,
      lectiva: f.lectivaAsignacion ?? f.lectivaActividad,
      espacio: s.espacio,
      profes: s.profes,
      grupos,
      notas: f.notas,
      asignacionId: f.asignacionId,
      origen: f.origen,
      etiqueta: f.etiqueta,
    };
  });
}

/**
 * Las franjas de la rejilla en la que vive un profe, ocupadas o no.
 *
 * `getCeldas()` solo devuelve sesiones, así que el horario de un profe se quedaba sin el recreo
 * y sin las horas en las que no da clase: una mañana con huecos parecía más corta de lo que es.
 * La rejilla de un profe es la de los tramos donde TIENE sesiones (no la de «su etapa»: así
 * funciona también con quien da clase a 1º y a 4º, que acaban a horas distintas) y todo se
 * resuelve en UNA consulta con subconsulta, sin viaje previo.
 */
export async function getFranjasDeProfe(periodoId: string, profeId: string): Promise<Franja[]> {
  const rejillasDelProfe = db
    .selectDistinct({ id: horTramos.rejillaId })
    .from(horSesiones)
    .innerJoin(horTramos, eq(horTramos.id, horSesiones.tramoId))
    .innerJoin(horAsignaciones, eq(horAsignaciones.id, horSesiones.asignacionId))
    .innerJoin(horAsignacionProfes, eq(horAsignacionProfes.asignacionId, horAsignaciones.id))
    .where(and(eq(horAsignaciones.periodoId, periodoId), eq(horAsignacionProfes.eduTeacherId, profeId)));
  const filas = await db
    .select({ tramoId: horTramos.id, dia: horTramos.diaSemana, horaInicio: horTramos.horaInicio, horaFin: horTramos.horaFin, tipo: horTramos.tipo })
    .from(horTramos)
    .where(inArray(horTramos.rejillaId, rejillasDelProfe));
  return filas.map((t) => ({ ...t, tipo: (t.tipo ?? 'sesion') as Franja['tipo'] }));
}

/**
 * Los recreos y comedores de la rejilla de un grupo, para que el hueco se vea aunque esté
 * vacío.
 *
 * Se resuelve por **ámbito**, no por etapa a secas: en la ESO, 1º y 2º tienen una rejilla y
 * 3º y 4º otra con una franja más, y coger las dos ponía a 1º un patio fantasma a las 14:00.
 */
export async function getTramosNoLectivos(
  periodoId: string,
  grupo: { curso: string | null; letra?: string | null },
): Promise<CeldaHorario[]> {
  if (!grupo.curso) return [];
  const ambitos = await db
    .select({ rejillaId: horRejillaAmbitos.rejillaId, etapa: horRejillaAmbitos.etapa, curso: horRejillaAmbitos.curso, letra: horRejillaAmbitos.letra })
    .from(horRejillaAmbitos)
    .innerJoin(horRejillas, eq(horRejillas.id, horRejillaAmbitos.rejillaId))
    .where(eq(horRejillas.periodoId, periodoId));
  const rejillaId = rejillaDeGrupo(ambitos, grupo);
  if (!rejillaId) return [];

  const filas = await db
    .select({ id: horTramos.id, dia: horTramos.diaSemana, horaInicio: horTramos.horaInicio, horaFin: horTramos.horaFin, tipo: horTramos.tipo })
    .from(horTramos)
    .where(eq(horTramos.rejillaId, rejillaId));
  return filas
    .filter((t) => t.tipo !== 'sesion')
    .map((t) => ({
      sesionId: `tramo-${t.id}-${t.dia}`,
      dia: t.dia,
      tramoId: t.id,
      horaInicio: t.horaInicio,
      horaFin: t.horaFin,
      tipoTramo: t.tipo as CeldaHorario['tipoTramo'],
      titulo: t.tipo === 'recreo' ? 'Patio' : 'Comedor',
      subtitulo: null,
      detalle: null,
      materiaId: null,
      abreviatura: null,
      actividad: t.tipo,
      actividadNombre: t.tipo === 'recreo' ? 'Patio' : 'Comedor',
      lectiva: false,
      espacio: null,
      profes: [],
      grupos: [],
      notas: null,
    }));
}

/** El día de hoy en España para la rejilla (1 lunes … 5 viernes), o null en fin de semana. */
export function diaLectivoDeHoy(): number | null {
  const d = diaSemana(hoyEnEspana());
  return d <= 5 ? d : null;
}

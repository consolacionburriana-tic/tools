// Vista previa del import de profesorado — lógica PURA y tipos (sin IO ni SheetJS: lo importa
// también el cliente). Tests en `__tests__/educamos-profes.test.ts`. La consulta y el batch viven
// en `aplicarSyncProfesores` (`educamos-server.ts`).

/** Lo que el import de profes compara y escribe de cada ficha (lo laboral no se importa). */
export const CAMPOS_PROFE_SYNC = [
  'alias',
  'educamosPersonaId',
  'nombre',
  'apellido1',
  'apellido2',
  'dni',
  'sexo',
  'fechaNacimiento',
  'email',
  'emailOtro',
  'movilPersonal',
  'fechaAlta',
  'fechaBaja',
  'esTutor',
  'claseTutor',
  'etapa',
] as const;
export type CampoProfeSync = (typeof CAMPOS_PROFE_SYNC)[number];
export type CamposProfeSync = Record<CampoProfeSync, string | boolean | null>;

export const ETIQUETA_CAMPO_PROFE: Record<CampoProfeSync | 'extra', string> = {
  alias: 'Alias',
  educamosPersonaId: 'ID Educamos',
  nombre: 'Nombre',
  apellido1: 'Primer apellido',
  apellido2: 'Segundo apellido',
  dni: 'DNI',
  sexo: 'Sexo',
  fechaNacimiento: 'Fecha de nacimiento',
  email: 'Correo',
  emailOtro: 'Otro correo',
  movilPersonal: 'Móvil',
  fechaAlta: 'Fecha de alta',
  fechaBaja: 'Fecha de baja',
  esTutor: 'Tutor/a',
  claseTutor: 'Clase de tutoría',
  etapa: 'Etapa',
  extra: 'Datos adicionales',
};

// esTutor/claseTutor y fechaBaja pueden «vaciarse» de un curso a otro: se pisan siempre.
// El resto, un vacío del fichero no borra lo que hay.
const PISA_SIEMPRE = new Set<CampoProfeSync>(['esTutor', 'claseTutor', 'fechaBaja']);

/** Qué campos cambian si se aplica `nuevo` sobre `actual`. */
export function camposQueCambian(
  actual: Partial<Record<CampoProfeSync, unknown>>,
  nuevo: CamposProfeSync,
): Partial<CamposProfeSync> {
  const set: Partial<CamposProfeSync> = {};
  for (const k of CAMPOS_PROFE_SYNC) {
    const v = nuevo[k];
    if ((v !== null || PISA_SIEMPRE.has(k)) && v !== (actual[k] ?? null)) set[k] = v;
  }
  return set;
}

const ES_FECHA = /^\d{4}-\d{2}-\d{2}/;

/** Un valor de la ficha tal como se lee en la vista previa (fechas en dd/mm/aaaa, sí/no). */
export function textoValorProfe(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  const s = String(v);
  if (ES_FECHA.test(s)) {
    const [a, m, d] = s.slice(0, 10).split('-');
    return `${d}/${m}/${a}`;
  }
  return s;
}

/** Las claves de `extra` (columnas sueltas del export) que añade o cambia el fichero. */
export function clavesExtraQueCambian(
  actual: Record<string, string> | null | undefined,
  nuevo: Record<string, string>,
): string[] {
  return Object.keys(nuevo).filter((k) => (actual ?? {})[k] !== nuevo[k]);
}

// ─── Lo que viaja a la vista previa ───────────────────────────────────────────

export interface DiffCampoProfe {
  campo: CampoProfeSync | 'extra';
  actual: string | null;
  nuevo: string | null;
}

export interface ProfeEnPlan {
  id: string;
  nombre: string;
  alias: string | null;
}

export interface PlanProfes {
  altas: (ProfeEnPlan & { email: string | null; activo: boolean; fechaBaja: string | null; tutoria: string | null })[];
  /** Ficha que ya estaba y cambia algún dato (sin contar el paso a activo o inactivo, que va aparte). */
  cambios: (ProfeEnPlan & { diffs: DiffCampoProfe[] })[];
  /**
   * Estaban activos y el fichero les pone fecha de baja. `cubre`: a quién cubre ahora por una
   * baja (vigente en `edu_sustituciones`). Si cubre a alguien, por defecto NO se desactiva.
   */
  desactivados: (ProfeEnPlan & {
    fechaBaja: string | null;
    cubre: { titular: string; desde: string | null }[];
    /** Se deja activo por decisión de quien importa (solo al aplicar con `mantenerActivos`). */
    mantenido: boolean;
  })[];
  /** Estaban inactivos y el fichero ya no les pone fecha de baja. */
  reactivados: ProfeEnPlan[];
  sinCambios: ProfeEnPlan[];
  coberturas: {
    nuevas: { sustituto: string; titular: string; desde: string | null; hasta: string | null }[];
    actualizadas: { sustituto: string; titular: string; desde: string | null; hasta: string | null }[];
    apagadas: { sustituto: string; titular: string }[];
  };
}

/** Quién se queda activo por defecto: quien cubre ahora una baja (Educamos suele traer la baja de un contrato anterior). */
export const mantenerPorDefecto = (plan: Pick<PlanProfes, 'desactivados'>): string[] =>
  plan.desactivados.filter((d) => d.cubre.length > 0).map((d) => d.id);

const porNombre = (a: { nombre: string }, b: { nombre: string }) => a.nombre.localeCompare(b.nombre, 'es');

/** Ordena cada lista por nombre, para que la vista previa se lea igual cada vez. */
export function ordenarPlanProfes(plan: PlanProfes): PlanProfes {
  return {
    altas: [...plan.altas].sort(porNombre),
    cambios: [...plan.cambios].sort(porNombre),
    desactivados: [...plan.desactivados].sort(porNombre),
    reactivados: [...plan.reactivados].sort(porNombre),
    sinCambios: [...plan.sinCambios].sort(porNombre),
    coberturas: plan.coberturas,
  };
}

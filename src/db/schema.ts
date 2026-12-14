import { sql } from 'drizzle-orm';
import { type AnyPgColumn, boolean, date, doublePrecision, index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
// Solo el tipo (se borra al compilar) y ruta relativa: drizzle-kit no resuelve el alias '@/'.
import type { Etapa } from '../lib/cursos';

// ─── Recurso global (compartido entre todas las tools) ────────────────────────
export const teachers = pgTable('teachers', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  email: text('email').notNull().unique(),
  stage: text('stage').notNull(), // EI | EP | ESO | PAS | Direccion | Orientacion
  active: boolean('active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ─── Tool: Registro ABC (prefijo abc_) ────────────────────────────────────────
// Config del alumnado en el ABC: enlaza con la BBDD central por NIA y guarda los avisos.
// Aquí NO se guarda el nombre: solo el NIA (vínculo) y las siglas (lo único que se pinta).
// El formulario NO tiene buscador: enseña exactamente estas filas (las activas), porque el
// módulo es para el puñado de alumnos con muchas necesidades que se dan de alta a mano.
export const abcStudents = pgTable('abc_students', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  eduStudentId: uuid('edu_student_id').references(() => eduStudents.id),
  nia: text('nia'), // clave humana del vínculo con edu_students (sobrevive a resyncs)
  siglas: text('siglas'), // 'R.H.' — dos iniciales, sacadas de edu_students al crear la fila
  // El alumno que viene ya elegido al abrir el formulario (como mucho uno a la vez)
  porDefecto: boolean('por_defecto').notNull().default(false),
  // Legado pre-vínculo (2026-08-31): ya no se escriben; el nombre vive en edu_students.
  fullName: text('full_name'),
  displayName: text('display_name'),
  className: text('class_name'),
  destacado: boolean('destacado').default(true).notNull(), // legado: hoy manda `active`
  active: boolean('active').default(true).notNull(), // sale (o no) en el formulario
  // Hasta 20 emails que reciben notificación cuando se guarda un registro de este alumno
  emailRecipients: jsonb('email_recipients').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('abc_students_nia_uq').on(t.nia),
  uniqueIndex('abc_students_edu_student_uq').on(t.eduStudentId),
]);

export const abcBehaviorReports = pgTable('abc_behavior_reports', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  studentId: uuid('student_id').notNull().references(() => abcStudents.id),
  teacherId: uuid('teacher_id').references(() => teachers.id), // legado (pre-login)
  eduTeacherId: uuid('edu_teacher_id').references(() => eduTeachers.id), // quién registró (por sesión)
  otherTeacherName: text('other_teacher_name'),
  reportDate: date('report_date').notNull(),
  dayOfWeek: integer('day_of_week').notNull(),
  context: text('context').notNull(),
  contextNote: text('context_note'),
  timeSlot: text('time_slot').notNull(),
  presentPeople: jsonb('present_people').$type<string[]>().notNull().default([]),
  presentNames: text('present_names'),
  behaviors: jsonb('behaviors').$type<string[]>().notNull().default([]),
  involvedWith: text('involved_with'),
  situationDescription: text('situation_description'),
  antecedents: text('antecedents'),
  consequences: text('consequences'),
  redirectActions: text('redirect_actions'),
  effectivenessRating: numeric('effectiveness_rating', { precision: 2, scale: 1 }),
  reasons: jsonb('reasons').$type<string[]>().default([]),
  reasonOther: text('reason_other'),
  comments: text('comments'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ─── Types ────────────────────────────────────────────────────────────────────
export type Teacher = typeof teachers.$inferSelect;
export type NewTeacher = typeof teachers.$inferInsert;
export type AbcStudent = typeof abcStudents.$inferSelect;
export type NewAbcStudent = typeof abcStudents.$inferInsert;
export type AbcBehaviorReport = typeof abcBehaviorReports.$inferSelect;
export type NewAbcBehaviorReport = typeof abcBehaviorReports.$inferInsert;

// Aliases para no romper imports existentes en el resto del código
export const students = abcStudents;
export const behaviorReports = abcBehaviorReports;
export type Student = AbcStudent;
export type NewStudent = NewAbcStudent;
export type BehaviorReport = AbcBehaviorReport;
export type NewBehaviorReport = NewAbcBehaviorReport;

// ─── Tool: Licencias digitales (prefijo lic_) ─────────────────────────────────
export const licCampaigns = pgTable('lic_campaigns', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text('name').notNull(),
  academicYear: text('academic_year').notNull(),
  status: text('status').notNull().default('draft'), // draft | open | closed
  orderDeadline: date('order_deadline'),
  noteText: text('note_text'),
  // Último informe de licencias gratis del banco de libros descargado (censo completo, sin
  // ciclo por pedido): solo para avisar y no pedirlas dos veces. Ver licencias-banco-report.sql
  bancoReportAt: timestamp('banco_report_at'),
  // La campaña se abre antes de que la central pase el alumnado de curso: cada alumno se lee un
  // curso por delante (2ºESO→3ºESO, 4ºESO fuera). Ver licencias-campana-promociona.sql.
  promociona: boolean('promociona').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Quién participa en la campaña. NO es una copia del alumno: nombre, curso, letra, correo, banco de
// libros… se leen EN VIVO de `edu_students` (`src/lib/licencias-alumno-server.ts`). Aquí solo
// queda lo que es de la campaña y no del alumno. Ver docs/06-fuente-unica-alumnado.md.
export const licStudents = pgTable('lic_students', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  campaignId: uuid('campaign_id').notNull().references(() => licCampaigns.id),
  // Etiqueta heredada del Excel original (p.ej. 11SOLJOA). YA NO ES CLAVE DE NADA: se genera a
  // partir del nombre, así que cambia sola en cuanto cambia la regla (acentos, apellidos con
  // espacios) y eso daba bajas+altas fantasma de la misma persona. Se conserva porque sale en
  // exportaciones y en el Excel del colegio.
  studentCode: text('student_code').notNull(),
  /** La identidad del alumno: FK a la BBDD central. Es la clave con la que se empareja. */
  eduStudentId: uuid('edu_student_id').notNull().references(() => eduStudents.id),
  // El idioma de la clase (CAS/VAL) es de la campaña, no del alumno: cambia cada curso y la
  // central no lo tiene (`modelo_linguistico` está a NULL). Se pone en «Idioma por clase».
  lenguaBase: text('lengua_base'),
  active: boolean('active').notNull().default(true), // participa en la campaña
  // Marcado a mano desde "Quién falta" para alumnos que en realidad no tienen que hacer pedido
  // (p.ej. PDC). Deja de contar como pendiente aunque no haya lic_orders para él.
  manualCompletedAt: timestamp('manual_completed_at'),
  manualCompletedReason: text('manual_completed_reason'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  // Un alumno, una fila por campaña. Antes la única era (campaign_id, student_code), y como el
  // código se recalcula del nombre, un alumno que cambiaba de código entraba como alta nueva y
  // el viejo se desactivaba — llevándose por delante el pedido que lo referenciaba.
  uniqueIndex('lic_students_campaign_edu_uq').on(t.campaignId, t.eduStudentId),
  index('lic_students_campaign_code_idx').on(t.campaignId, t.studentCode),
]);

export const licBooks = pgTable('lic_books', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  campaignId: uuid('campaign_id').notNull().references(() => licCampaigns.id),
  cod: text('cod').notNull(),
  editorial: text('editorial'),
  curso: text('curso').notNull(),
  lengua: text('lengua'),
  asignatura: text('asignatura'),
  nombreLibro: text('nombre_libro'),
  isbn: text('isbn'),
  bancoLibros: boolean('banco_libros').notNull().default(false),
  precio: numeric('precio', { precision: 6, scale: 2 }),
  plataforma: text('plataforma'),
  textoFormulario: text('texto_formulario'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('lic_books_campaign_curso_cod_uq').on(t.campaignId, t.curso, t.cod),
]);

export const licPacks = pgTable('lic_packs', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  campaignId: uuid('campaign_id').notNull().references(() => licCampaigns.id),
  curso: text('curso').notNull(),
  name: text('name').notNull(),
  selectionMode: text('selection_mode').notNull().default('free'), // all | one | one_or_none | free
  bookCods: jsonb('book_cods').$type<string[]>().notNull().default([]),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const licOrders = pgTable('lic_orders', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  campaignId: uuid('campaign_id').notNull().references(() => licCampaigns.id),
  studentId: uuid('student_id').notNull().references(() => licStudents.id),
  curso: text('curso'), // curso de catálogo seleccionado (3ESO vs 3PDC, etc.)
  email: text('email'), // correo de contacto de la familia
  bancoLibros: boolean('banco_libros').notNull().default(false),
  status: text('status').notNull().default('confirmado'), // confirmado | exportado | enviado | pagado
  totalPrice: numeric('total_price', { precision: 8, scale: 2 }).notNull().default('0'),
  editToken: text('edit_token').notNull().unique(),
  emailConfirmedAt: timestamp('email_confirmed_at'),
  confirmedAt: timestamp('confirmed_at'),
  // Estado tipo Excel (Q🧾/R📤/S💰): pedido a la editorial, pasado a plantillas de envío, pagado
  editorialProcessedAt: timestamp('editorial_processed_at'),
  sentToTemplateAt: timestamp('sent_to_template_at'),
  paidAt: timestamp('paid_at'),
  archived: boolean('archived').notNull().default(false), // soft-delete: se guarda como backup, no cuenta en stats
  archivedReason: text('archived_reason'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('lic_orders_campaign_student_uq').on(t.campaignId, t.studentId),
]);

export const licOrderItems = pgTable('lic_order_items', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  orderId: uuid('order_id').notNull().references(() => licOrders.id, { onDelete: 'cascade' }),
  bookCod: text('book_cod').notNull(),
  asignatura: text('asignatura'),
  idiomaResuelto: text('idioma_resuelto'),
  precio: numeric('precio', { precision: 6, scale: 2 }),
  isBancoLibros: boolean('is_banco_libros').notNull().default(false),
  activationCode: text('activation_code'),
  emailStatus: text('email_status').notNull().default('pendiente'),
  emailSentAt: timestamp('email_sent_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ─── BBDD central Educamos (prefijo edu_) ─────────────────────────────────────
export const eduStudents = pgTable('edu_students', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  codigo: text('codigo').unique(), // 14PONROS — clave humana, la de Licencias
  educamosPersonaId: text('educamos_persona_id').unique(), // GUID 'ID PERSONA' del export
  nia: text('nia'),
  dni: text('dni'),
  matricula: text('matricula'),
  nombre: text('nombre'),
  apellido1: text('apellido1'),
  apellido2: text('apellido2'),
  sexo: text('sexo'),
  fechaNacimiento: date('fecha_nacimiento'),
  curso: text('curso'), // derivado de CLASE ('2ESOB' → '2ESO')
  letra: text('letra'), // '2ESOB' → 'B'; PDC = letra
  claseCodigo: text('clase_codigo'),
  tutorPersonal: text('tutor_personal'), // nombre del tutor/a de clase
  modeloLinguistico: text('modelo_linguistico'),
  deficit: text('deficit'),
  email: text('email'),
  emailGoogle: text('email_google'),
  movil1: text('movil1'),
  movil2: text('movil2'),
  telEmergencia: text('tel_emergencia'),
  familiaId: text('familia_id'), // GUID ID FAMILIA
  bancoLibros: boolean('banco_libros').notNull().default(true),
  ampa: boolean('ampa').notNull().default(false),
  // ─ Protección de datos ─ Las cuatro autorizaciones que firma la familia al matricular.
  // Son TRI-ESTADO: `true` autoriza, `false` NO autoriza y `null` = no consta. El punto de
  // partida es «sí a todo» (decisión de David, 17-sep-2026: se marcan los noes según
  // llegan), y por eso las altas nuevas entran en `true`; el `null` se queda para lo que
  // alguien desmarque a mano. Educamos no exporta estos campos —el papel se queda en
  // secretaría—, así que se llevan desde la ficha de Alumnado.
  pdImagen: boolean('pd_imagen').default(true), // imagen y voz: fotos y vídeos del colegio
  pdRedes: boolean('pd_redes').default(true), // publicarlas en web y redes del colegio
  pdAmpa: boolean('pd_ampa').default(true), // que el AMPA publique fotos suyas
  pdOng: boolean('pd_ong').default(true), // cesión a la ONG (MCM) para sus materiales
  // Desestimación del correo del alumno: la familia NO quiere que el colegio le dé cuenta de
  // correo. Lo normal es que no se desestime (false, en verde); el `true` sale en rojo.
  // (`pd_firmada` se quitó el 23-sep-2026, David: ver `proteccion-datos-v2.sql`.)
  pdDesestimaCorreo: boolean('pd_desestima_correo').notNull().default(false),
  pdNotas: text('pd_notas'), // matices del papel («solo fotos de grupo»)
  pdActualizadoAt: timestamp('pd_actualizado_at'),
  pdActualizadoPor: text('pd_actualizado_por'), // correo de quien lo tocó por última vez
  // ─ Servicios ─ (Jose Miguel, 16-oct-2026; docs/21-alumnado.md, decisión 17). Se queda a
  // comer · va a las actividades complementarias (solo Infantil y Primaria: en la ESO no hay).
  // Como `banco_libros` y `ampa`: un dato por alumno, sin histórico, que marca secretaría.
  comedor: boolean('comedor').notNull().default(false),
  complementarias: boolean('complementarias').notNull().default(false),
  active: boolean('active').notNull().default(true),
  extra: jsonb('extra').$type<Record<string, string>>(), // resto del export (SIN bloque pagadores)
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  lastSyncedAt: timestamp('last_synced_at'),
}, (t) => [
  index('edu_students_curso_letra_idx').on(t.curso, t.letra),
]);

export const eduGuardians = pgTable('edu_guardians', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  educamosPersonaId: text('educamos_persona_id').unique(), // GUID 'IDPERSONA TUTORn' — clave de dedupe
  nombre: text('nombre'),
  apellido1: text('apellido1'),
  apellido2: text('apellido2'),
  dni: text('dni'),
  sexo: text('sexo'),
  email: text('email'),
  emailGoogle: text('email_google'),
  telCasa: text('tel_casa'),
  telPersonal: text('tel_personal'),
  movilTrabajo: text('movil_trabajo'),
  direccion: text('direccion'),
  cp: text('cp'),
  localidad: text('localidad'),
  provincia: text('provincia'),
  extra: jsonb('extra').$type<Record<string, string>>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const eduStudentGuardians = pgTable('edu_student_guardians', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  studentId: uuid('student_id').notNull().references(() => eduStudents.id),
  guardianId: uuid('guardian_id').notNull().references(() => eduGuardians.id),
  orden: integer('orden'), // 1 = TUTOR1, 2 = TUTOR2
  parentesco: text('parentesco'), // 'PADRE' | 'MADRE' | ...
  recibeInformacion: boolean('recibe_informacion'),
  guardaCustodia: boolean('guarda_custodia'),
}, (t) => [
  uniqueIndex('edu_student_guardians_uq').on(t.studentId, t.guardianId),
]);

export const eduTeachers = pgTable('edu_teachers', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  alias: text('alias').unique(), // código humano del profe (columna ALIAS del export)
  educamosPersonaId: text('educamos_persona_id').unique(), // GUID 'ID PERSONA'
  nombre: text('nombre'),
  apellido1: text('apellido1'),
  apellido2: text('apellido2'),
  // El nombre por el que se le llama de verdad ("given name"): «Pepe» donde el export dice
  // «JOSE MANUEL», «Mª Carmen» donde dice «MARIA DEL CARMEN». Se escribe A MANO una vez en
  // /gestion/profes y manda en TODAS las salidas (ASM, cuaderno, correos, paneles). El sync
  // de Educamos no lo toca nunca (no está en `campos` de `aplicarSyncProfesores`). null =
  // úsese la heurística de `nombreDePila()`.
  nombreMostrado: text('nombre_mostrado'),
  dni: text('dni'),
  sexo: text('sexo'),
  fechaNacimiento: date('fecha_nacimiento'),
  email: text('email'), // correo @consolacionburriana.com — casa con el login Google
  emailOtro: text('email_otro'), // el otro correo del export, si lo hay
  movilPersonal: text('movil_personal'),
  fechaAlta: date('fecha_alta'),
  fechaBaja: date('fecha_baja'),
  esTutor: boolean('es_tutor').notNull().default(false),
  claseTutor: text('clase_tutor'), // p. ej. '3º INFA'
  // Etapa a la que pertenece el profe: 'EI' | 'EP' | 'ESO' | 'BACH' (o null si sin asignar).
  // En tutores se deriva de claseTutor; en no-tutores se asigna a mano (no está en Educamos).
  etapa: text('etapa'),
  // Multiselección a mano (desde /gestion/profes): hay quien da clase en dos etapas. El
  // alcance por etapa (Alumnado, Banco de libros) une esto con `etapa`, sus tutorías y su
  // horario. Nunca lo toca el sync de Educamos.
  etapas: jsonb('etapas').$type<Etapa[]>(),
  active: boolean('active').notNull().default(true), // false si tiene fecha de baja
  extra: jsonb('extra').$type<Record<string, string>>(), // resto del export (SIN pagadores/bancos/SS/retribuciones)
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  lastSyncedAt: timestamp('last_synced_at'),
});

// Tutorías gestionadas a mano desde /gestion/profes (muchos-a-muchos: una clase puede
// tener varios tutores, un profe puede tutorizar varias clases). Se siembra una vez desde
// eduTeachers.esTutor/claseTutor pero a partir de ahí esta tabla es la fuente de verdad;
// el sync de Educamos ya NO la toca.
export const eduTutorias = pgTable('edu_tutorias', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  curso: text('curso').notNull(),
  letra: text('letra'),
  eduTeacherId: uuid('edu_teacher_id').notNull().references(() => eduTeachers.id),
  academicYear: text('academic_year').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('edu_tutorias_uq').on(t.curso, t.letra, t.eduTeacherId, t.academicYear),
]);

export type EduTutoria = typeof eduTutorias.$inferSelect;
export type NewEduTutoria = typeof eduTutorias.$inferInsert;

// Coberturas por baja: «Ángela Guillamón cubre la baja de Alejandro Sánchez». Son las
// «sustituciones» largas que marca Educamos; en la app y en el código se llaman así desde el
// 13-nov-2026 para dejar «Sustituciones» al módulo de las ausencias del día (docs/32). La TABLA
// sigue siendo `edu_sustituciones`: renombrarla es una migración sobre datos reales y no aporta
// nada (David no lo ha pedido). Mientras
// la cobertura está VIGENTE (activa y dentro de sus fechas), el sustituto hereda lo del
// titular: sus tutorías (avisos, alcance de Alumnado y Puntualidad, destinatarios del ABC) y
// el horario para el alcance por etapa. Dos orígenes: `educamos` (las columnas PROF.
// SUSTITUTO + PROF. TITULAR del export de profes, con la vigencia sacada de FECHA ALTA y
// FECHA BAJA) y `manual` (desde /gestion/profes). El sync solo toca las de origen `educamos`
// y NUNCA reactiva una que se haya apagado a mano. docs/02-integracion-educamos.md.
// Bajas del profesorado (docs/32, «Bajas», 23-nov-2026). Vigente un día si `desde <= día` y no hay
// alta real o el día es anterior (el alta es el primer día de vuelta); el alta PREVISTA no la cierra.
// Mientras dura, la persona no recibe sustituciones. Con sustituto, la cobertura cuelga de aquí
// (`edu_sustituciones.baja_id`). El motivo es dato de salud: solo dentro del módulo.
export const eduBajas = pgTable('edu_bajas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  profeId: uuid('profe_id').notNull().references(() => eduTeachers.id),
  desde: date('desde').notNull(),
  altaPrevista: date('alta_prevista'),
  altaReal: date('alta_real'),
  motivo: text('motivo').notNull(), // CONFIGURACION.bajas.motivos
  ampliable: boolean('ampliable').notNull().default(false),
  nota: text('nota'),
  createdByEmail: text('created_by_email'),
  updatedByEmail: text('updated_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [index('edu_bajas_profe_idx').on(t.profeId)]);

export type EduBaja = typeof eduBajas.$inferSelect;

export const eduCoberturasBaja = pgTable('edu_sustituciones', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  sustitutoId: uuid('sustituto_id').notNull().references(() => eduTeachers.id),
  titularId: uuid('titular_id').notNull().references(() => eduTeachers.id),
  // La baja de la que cuelga (sus fechas las pone la baja). Null: de Educamos o a mano, sin baja anotada.
  bajaId: uuid('baja_id').references(() => eduBajas.id, { onDelete: 'set null' }),
  desde: date('desde'), // null = desde siempre
  hasta: date('hasta'), // null = sin fecha de fin (inclusive)
  activa: boolean('activa').notNull().default(true), // el interruptor a mano
  origen: text('origen').notNull().default('manual'), // 'educamos' | 'manual'
  nota: text('nota'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('edu_sustituciones_par_uq').on(t.sustitutoId, t.titularId),
  index('edu_sustituciones_titular_idx').on(t.titularId),
  index('edu_sustituciones_baja_idx').on(t.bajaId),
]);

export type EduCoberturaBaja = typeof eduCoberturasBaja.$inferSelect;
export type NewEduCoberturaBaja = typeof eduCoberturasBaja.$inferInsert;

// Tutor PERSONAL de un alumno concreto. Cuando una clase tiene dos (o tres) tutores, la
// tutoría del grupo es de todos, pero cada alumno "es" de uno solo: es a esa persona a
// quien se avisa de lo que le pasa a ese alumno en particular. Una fila por alumno y curso
// académico (sin fila = sin tutor personal asignado todavía, que es lo normal en cuanto
// llega alumnado nuevo: no se autoasigna nunca, ver /gestion/profes).
export const eduTutorPersonal = pgTable('edu_tutor_personal', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  eduStudentId: uuid('edu_student_id').notNull().references(() => eduStudents.id, { onDelete: 'cascade' }),
  eduTeacherId: uuid('edu_teacher_id').notNull().references(() => eduTeachers.id),
  academicYear: text('academic_year').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('edu_tutor_personal_uq').on(t.eduStudentId, t.academicYear),
]);

export type EduTutorPersonal = typeof eduTutorPersonal.$inferSelect;

// "Este reparto de alumnos entre los tutores de la clase ya está revisado para este curso".
// Sin fila = la pantalla avisa de que falta confirmarlo. Se guarda por clase y curso
// académico; `letra` va notNull con '' (no nullable como en edu_tutorias) a propósito:
// un índice único con NULL no deduplica, y aquí hacemos upsert sobre él.
export const eduRepartoConfirmado = pgTable('edu_reparto_confirmado', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  curso: text('curso').notNull(),
  letra: text('letra').notNull().default(''),
  academicYear: text('academic_year').notNull(),
  confirmadoAt: timestamp('confirmado_at').defaultNow().notNull(),
  confirmadoPor: text('confirmado_por'), // email de la sesión que lo confirmó
}, (t) => [
  uniqueIndex('edu_reparto_confirmado_uq').on(t.curso, t.letra, t.academicYear),
]);

export type EduRepartoConfirmado = typeof eduRepartoConfirmado.$inferSelect;

export const eduSyncRuns = pgTable('edu_sync_runs', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  // Qué se sincronizó. Las filas antiguas (anteriores a esta columna) son todas de
  // alumnado salvo las que llevan `opciones.tipo = 'profesores'`, de ahí el default.
  tipo: text('tipo').notNull().default('alumnado'), // 'alumnado' | 'profesorado'
  filename: text('filename'),
  formato: text('formato'), // 'csv' | 'xls' | 'xlsx'
  quienEmail: text('quien_email'), // quién lo lanzó (email de la sesión)
  resumen: jsonb('resumen').$type<{
    altas: number;
    cambios: number;
    desactivados: number;
    conflictosResueltos: number;
    errores: string[];
    sinCambios?: number;
    tutores?: number;
    vinculos?: number;
    // Solo en el sync de profesorado: sustituciones que salieron de PROF. SUSTITUTO/TITULAR.
    sustituciones?: { nuevas: number; actualizadas: number; apagadas: number };
    // Solo en el sync de profesorado (desde el 14-dic-2026): a quién dejó inactivo, y a quién
    // daba de baja el fichero pero se decidió dejar activo en la vista previa.
    desactivadosNombres?: string[];
    mantenidosActivos?: string[];
  }>(),
  opciones: jsonb('opciones').$type<Record<string, unknown>>(), // { respetarCursoDe: 'bbdd'|'excel', ... }
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('edu_sync_runs_created_idx').on(t.createdAt),
]);

// ─── Acceso de familias (prefijo fam_) ────────────────────────────────────────
// Tokens de acceso para familias (magic links por email): un token = un correo de
// familia + los hijos que ese correo puede gestionar. Multiuso hasta que caduque o
// se revoque (una familia entra varias veces: un hijo, luego otro, luego a editar).
// Búsqueda/canje en `familias-server.ts`; generación y envío en `fam-tokens-server.ts`.
export const famAccessTokens = pgTable('fam_access_tokens', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  token: text('token').unique().notNull(), // formato tok_<aleatorio>
  guardianId: uuid('guardian_id').references(() => eduGuardians.id), // acceso a todos sus hijos…
  studentId: uuid('student_id').references(() => eduStudents.id), // …o a un alumno concreto
  // …o a una lista explícita de hermanos, que es el caso normal de los magic links: un
  // mismo correo puede estar dado de alta como tutor DISTINTO en cada hijo (o incluso con
  // parentescos distintos), así que el token combina a mano a todos los hijos de ese
  // correo. Tiene prioridad sobre guardianId/studentId al resolver.
  studentIds: jsonb('student_ids').$type<string[]>(),
  email: text('email'), // destinatario al que se envió: clave de reutilización del token
  proposito: text('proposito'), // 'licencias' | 'salidas' | null (cualquiera)
  expiresAt: timestamp('expires_at'),
  usedAt: timestamp('used_at'), // primer uso (informativo: el token NO es de un solo uso)
  lastUsedAt: timestamp('last_used_at'),
  useCount: integer('use_count').notNull().default(0),
  sentAt: timestamp('sent_at'), // última vez que se envió por correo
  revokedAt: timestamp('revoked_at'), // anulado a mano desde el panel
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('fam_access_tokens_proposito_email_idx').on(t.proposito, t.email),
]);

export type FamAccessToken = typeof famAccessTokens.$inferSelect;
export type NewFamAccessToken = typeof famAccessTokens.$inferInsert;

// ─── Auth: usuarios y roles (prefijo auth_) ───────────────────────────────────
export const authUsers = pgTable('auth_users', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  email: text('email').unique().notNull(), // email Google del dominio
  nombre: text('nombre'),
  role: text('role').notNull(), // ver Role en src/lib/permissions.ts
  // Ajuste fino sobre lo que da el rol: el rol es el punto de partida de un clic y
  // estos dos arrays son la excepción persona a persona ("este tutor SÍ lleva las
  // evaluaciones"). Se guardan como diferencia, no como lista final, para que al
  // cambiar lo que da un rol el cambio llegue a todos menos a quien tenga excepción.
  modulosExtra: jsonb('modulos_extra').$type<string[]>().notNull().default([]),
  modulosBloqueados: jsonb('modulos_bloqueados').$type<string[]>().notNull().default([]),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export type AuthUser = typeof authUsers.$inferSelect;
export type NewAuthUser = typeof authUsers.$inferInsert;

// Lo que cada persona ya ha visto una vez (la bienvenida de un estreno…), por correo y no por
// navegador: un profe que entra desde otro iPad no la vuelve a ver. SQL: src/db/sql/auth-vistos.sql.
export const authVistos = pgTable(
  'auth_vistos',
  {
    email: text('email').notNull(),
    clave: text('clave').notNull(),
    vistoAt: timestamp('visto_at').defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.email, t.clave] })],
);

// Grupos de usuarios: equipos (Pastoral, Comunicación…) que dan módulos a sus miembros ENCIMA
// del rol, y se puede estar en varios. Solo suman; quitar algo a alguien se hace con sus
// `modulos_bloqueados`, que ganan a todo. SQL: src/db/sql/auth-grupos.sql.
export const authGrupos = pgTable(
  'auth_grupos',
  {
    id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    nombre: text('nombre').notNull(),
    descripcion: text('descripcion'),
    modulos: jsonb('modulos').$type<string[]>().notNull().default([]),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('auth_grupos_nombre_idx').on(sql`lower(${t.nombre})`)],
);

export const authGrupoMiembros = pgTable(
  'auth_grupo_miembros',
  {
    id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    grupoId: uuid('grupo_id')
      .notNull()
      .references(() => authGrupos.id, { onDelete: 'cascade' }),
    email: text('email').notNull(), // en minúsculas, como auth_users
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('auth_grupo_miembros_grupo_email_idx').on(t.grupoId, t.email),
    index('auth_grupo_miembros_email_idx').on(t.email),
  ],
);

export type AuthGrupo = typeof authGrupos.$inferSelect;

// ─── Types Educamos ───────────────────────────────────────────────────────────
export type EduTeacher = typeof eduTeachers.$inferSelect;
export type NewEduTeacher = typeof eduTeachers.$inferInsert;
export type EduStudent = typeof eduStudents.$inferSelect;
export type NewEduStudent = typeof eduStudents.$inferInsert;
export type EduGuardian = typeof eduGuardians.$inferSelect;
export type NewEduGuardian = typeof eduGuardians.$inferInsert;
export type EduStudentGuardian = typeof eduStudentGuardians.$inferSelect;
export type NewEduStudentGuardian = typeof eduStudentGuardians.$inferInsert;
export type EduSyncRun = typeof eduSyncRuns.$inferSelect;
export type NewEduSyncRun = typeof eduSyncRuns.$inferInsert;

// ─── Tool: Salidas y pagos (prefijo sal_) ─────────────────────────────────────
export const salTrips = pgTable('sal_trips', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  nombre: text('nombre').notNull(),
  descripcion: text('descripcion'),
  fecha: date('fecha'),
  importe: numeric('importe', { precision: 6, scale: 2 }),
  clases: jsonb('clases').$type<{ curso: string; letra: string | null }[]>().notNull().default([]),
  estado: text('estado').notNull().default('abierta'), // 'abierta' | 'cerrada'
  // 'transferencia' (defecto): las familias suben justificante · 'mano': el profe
  // recoge el dinero en mano y marca pagos desde el panel (no aparece en /salidas)
  tipoPago: text('tipo_pago').notNull().default('transferencia'),
  createdByEmail: text('created_by_email'), // email de sesión de quien la creó
  createdByTeacherId: uuid('created_by_teacher_id').references(() => eduTeachers.id),
  // Previsto para la futura API de Educamos (la salida y sus autorizaciones se
  // gestionan allí): id de la actividad en Educamos + resto de datos en extra.
  educamosActividadId: text('educamos_actividad_id'),
  extra: jsonb('extra').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Responsables de la salida: reciben las alertas por email cuando entra un justificante.
export const salTripManagers = pgTable('sal_trip_managers', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  tripId: uuid('trip_id').notNull().references(() => salTrips.id, { onDelete: 'cascade' }),
  eduTeacherId: uuid('edu_teacher_id').notNull().references(() => eduTeachers.id),
}, (t) => [
  uniqueIndex('sal_trip_managers_uq').on(t.tripId, t.eduTeacherId),
]);

export const salSignups = pgTable('sal_signups', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  tripId: uuid('trip_id').notNull().references(() => salTrips.id),
  // null = entrada MANUAL: la familia no se encontró con DNI/NIA y tecleó los datos.
  // Sale muy marcada en el panel para arreglar el enlace (y el dato de origen).
  studentId: uuid('student_id').references(() => eduStudents.id),
  manualNombre: text('manual_nombre'),
  manualClase: text('manual_clase'),
  manualIdentificador: text('manual_identificador'), // lo que tecleó y no casó, para depurar
  estado: text('estado').notNull().default('apuntado'), // 'apuntado' | 'no_va' (sin fila = pendiente)
  justificanteUrl: text('justificante_url'), // Vercel Blob (privado)
  justificanteEstado: text('justificante_estado'), // null (no enviado) | 'subido' (enviado) — no hay validación manual
  justificanteSubidoAt: timestamp('justificante_subido_at'),
  emailContacto: text('email_contacto'),
  // Previsto para la futura API de Educamos: autorización firmada allí.
  educamosAutorizado: boolean('educamos_autorizado'),
  educamosSyncedAt: timestamp('educamos_synced_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('sal_signups_trip_student_uq').on(t.tripId, t.studentId),
]);

// ─── Tool: Banco de libros (prefijo bl_) ──────────────────────────────────────
// El lote físico es estable (nº dentro de una clase); cada curso académico se asigna
// a un alumno y se valora POR LIBRO (digitaliza el Word "Registro de valoración").
export const blLotes = pgTable('bl_lotes', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  curso: text('curso').notNull(),
  letra: text('letra'),
  numero: integer('numero').notNull(),
  activo: boolean('activo').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('bl_lotes_clase_numero_uq').on(t.curso, t.letra, t.numero),
]);

export const blAsignaciones = pgTable('bl_asignaciones', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  loteId: uuid('lote_id').notNull().references(() => blLotes.id),
  academicYear: text('academic_year').notNull(), // '2025-26'
  studentId: uuid('student_id').notNull().references(() => eduStudents.id),
  entregado: boolean('entregado').notNull().default(false),
  docInicio: boolean('doc_inicio').notNull().default(false),
  docFin: boolean('doc_fin').notNull().default(false),
  notas: text('notas'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('bl_asignaciones_lote_year_uq').on(t.loteId, t.academicYear),
]);

export const blLibroRegistros = pgTable('bl_libro_registros', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  asignacionId: uuid('asignacion_id').notNull().references(() => blAsignaciones.id, { onDelete: 'cascade' }),
  bookCod: text('book_cod').notNull(), // COD de lic_books (banco_libros=true)
  estado: text('estado'), // 'nuevo'|'mb'|'b'|'r'|'m'|'mojado'
  borrado: boolean('borrado').notNull().default(true),
  forrado: boolean('forrado').notNull().default(true),
  notas: text('notas'),
  revisadoPorEmail: text('revisado_por_email'),
  revisadoAt: timestamp('revisado_at'),
}, (t) => [
  uniqueIndex('bl_libro_registros_uq').on(t.asignacionId, t.bookCod),
]);

// Libros del banco configurados a mano por curso (mientras el catálogo de Licencias no esté
// listo o no encaje: una asignatura puede tener varios libros). El `book_cod` de
// bl_libro_registros para estos es `manual:<id>`, nunca choca con los COD de lic_books.
export const blLibrosCurso = pgTable('bl_libros_curso', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  curso: text('curso').notNull(),
  asignatura: text('asignatura'),
  nombre: text('nombre').notNull(),
  orden: integer('orden').notNull().default(0),
  activo: boolean('activo').notNull().default(true),
  // COD del Excel "BBDD Libros" (mismo origen que lic_books) cuando la fila viene del
  // conector de sincronización; NULL en los libros tecleados a mano. Identidad de upsert:
  // Postgres no choca varios NULL en un índice único, así que los manuales conviven sin más.
  cod: text('cod'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('bl_libros_curso_curso_idx').on(t.curso),
  uniqueIndex('bl_libros_curso_curso_cod_uq').on(t.curso, t.cod),
]);

export type BlLote = typeof blLotes.$inferSelect;
export type BlAsignacion = typeof blAsignaciones.$inferSelect;
export type BlLibroRegistro = typeof blLibroRegistros.$inferSelect;
export type BlLibroCurso = typeof blLibrosCurso.$inferSelect;

// ─── Types Salidas ────────────────────────────────────────────────────────────
export type SalTrip = typeof salTrips.$inferSelect;
export type NewSalTrip = typeof salTrips.$inferInsert;
export type SalSignup = typeof salSignups.$inferSelect;
export type NewSalSignup = typeof salSignups.$inferInsert;

export const licEmailTemplates = pgTable('lic_email_templates', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  nombre: text('nombre').notNull(),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  // Qué pantalla la usa: 'masivo' (correos a familias) o 'licencias' (envío de códigos). Las
  // variables disponibles no son las mismas, así que cada una lista solo las suyas.
  contexto: text('contexto').notNull().default('masivo'),
  /** Marca las dos plantillas de fábrica ('banco' y 'pago'), independientemente del nombre. */
  clave: text('clave'),
  createdByEmail: text('created_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
export type LicEmailTemplate = typeof licEmailTemplates.$inferSelect;

// Una fila por fichero de pedido generado en Drive. `tiradaId` agrupa los de una misma
// pulsación del botón: los pasos siguientes (PDF y marcar como hechos) actúan sobre lo que se
// generó, no sobre lo que haya pendiente después. Ver licencias-pedidos-editorial.sql
export const licPedidosEditorial = pgTable(
  'lic_pedidos_editorial',
  {
    id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    campaignId: uuid('campaign_id').notNull().references(() => licCampaigns.id, { onDelete: 'cascade' }),
    tiradaId: uuid('tirada_id').notNull(),
    tipo: text('tipo').notNull(), // 'pago' | 'banco'
    editorial: text('editorial').notNull(),
    nombre: text('nombre').notNull(),
    sheetId: text('sheet_id'),
    sheetUrl: text('sheet_url'),
    pdfId: text('pdf_id'),
    pdfUrl: text('pdf_url'),
    unidades: integer('unidades').notNull().default(0),
    libros: integer('libros').notNull().default(0),
    importe: numeric('importe', { precision: 10, scale: 2 }).notNull().default('0'),
    /** Solo en las tiradas de pago: los pedidos que entraron en el fichero. */
    orderIds: jsonb('order_ids').$type<string[]>(),
    marcadoAt: timestamp('marcado_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('lic_pedidos_editorial_campaign_idx').on(t.campaignId, t.createdAt),
    index('lic_pedidos_editorial_tirada_idx').on(t.tiradaId),
  ],
);
export type LicPedidoEditorial = typeof licPedidosEditorial.$inferSelect;

// Retoques a mano de las unidades de un informe. Nace de las optativas de 4ºESO, que el censo
// del banco da a todo el alumnado porque la matrícula por materia no está en ninguna tabla.
// Ver licencias-ajustes-pedido.sql
export const licAjustesPedido = pgTable(
  'lic_ajustes_pedido',
  {
    id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    campaignId: uuid('campaign_id').notNull().references(() => licCampaigns.id, { onDelete: 'cascade' }),
    tipo: text('tipo').notNull(), // 'pago' | 'banco'
    curso: text('curso').notNull(),
    cod: text('cod').notNull(),
    unidades: integer('unidades').notNull(),
    nota: text('nota'),
    updatedByEmail: text('updated_by_email'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('lic_ajustes_pedido_uq').on(t.campaignId, t.tipo, t.curso, t.cod)],
);
export type LicAjustePedido = typeof licAjustesPedido.$inferSelect;

// Una fila por licencia a entregar: es la unidad de asignación de código y de envío. Las de
// pago salen de `lic_order_items`; las del banco de libros NO existen en ninguna tabla (son un
// censo alumno × libro) y se materializan aquí. Una fila con `studentId` NULL es un SOBRANTE
// guardado en el almacén, para colocarlo más adelante. Ver licencias-envios.sql
export const licLicencias = pgTable(
  'lic_licencias',
  {
    id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    campaignId: uuid('campaign_id').notNull().references(() => licCampaigns.id, { onDelete: 'cascade' }),
    tipo: text('tipo').notNull(), // 'pago' | 'banco'
    /** Curso efectivo: con `cod` forma la identidad del libro (un `cod` suelto no la forma). */
    curso: text('curso').notNull(),
    cod: text('cod').notNull(),
    studentId: uuid('student_id').references(() => licStudents.id),
    orderItemId: uuid('order_item_id').references(() => licOrderItems.id, { onDelete: 'cascade' }),
    codigo: text('codigo'),
    codigoAt: timestamp('codigo_at'),
    codigoPorEmail: text('codigo_por_email'),
    estado: text('estado').notNull().default('pendiente'), // 'pendiente' | 'enviado' | 'error'
    enviadoAt: timestamp('enviado_at'),
    enviadoA: text('enviado_a'),
    envioId: uuid('envio_id'),
    error: text('error'),
    /** La optativa que este alumno no cursa: deja de contar como "falta" sin borrar la fila. */
    descartadoAt: timestamp('descartado_at'),
    descartadoMotivo: text('descartado_motivo'),
    nota: text('nota'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('lic_licencias_order_item_uq').on(t.orderItemId).where(sql`order_item_id IS NOT NULL`),
    uniqueIndex('lic_licencias_banco_uq')
      .on(t.campaignId, t.studentId, t.curso, t.cod)
      .where(sql`tipo = 'banco' AND student_id IS NOT NULL`),
    // El mismo código no puede acabar en dos alumnos: último cortafuegos del copiar y pegar.
    uniqueIndex('lic_licencias_codigo_uq').on(t.campaignId, t.codigo).where(sql`codigo IS NOT NULL`),
    index('lic_licencias_campaign_idx').on(t.campaignId, t.tipo, t.curso, t.cod),
    index('lic_licencias_student_idx').on(t.studentId),
    index('lic_licencias_envio_idx').on(t.envioId),
  ],
);
export type LicLicencia = typeof licLicencias.$inferSelect;
export type NewLicLicencia = typeof licLicencias.$inferInsert;

// Licencias del PROFESORADO (Fase 5b de docs/11-licencias-v2.md). Se usan muy poco, así que no
// hay censo ni sincronización como en `lic_licencias`: es una anotación — se pega el código,
// se dice de qué profe es y, si se quiere, se le manda por correo. `edu_teacher_id` NULL = un
// código pegado al que todavía no se le ha puesto dueño.
export const licLicenciasProfes = pgTable(
  'lic_licencias_profes',
  {
    id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    campaignId: uuid('campaign_id').notNull().references(() => licCampaigns.id, { onDelete: 'cascade' }),
    eduTeacherId: uuid('edu_teacher_id').references(() => eduTeachers.id),
    /** Texto libre y corto: «Inglés 3ºESO · guía docente». */
    libro: text('libro'),
    codigo: text('codigo').notNull(),
    nota: text('nota'),
    enviadoAt: timestamp('enviado_at'),
    enviadoA: text('enviado_a'),
    createdPorEmail: text('created_por_email'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('lic_licencias_profes_codigo_uq').on(t.campaignId, t.codigo),
    index('lic_licencias_profes_teacher_idx').on(t.eduTeacherId),
  ],
);
export type LicLicenciaProfe = typeof licLicenciasProfes.$inferSelect;

// Una fila por CORREO enviado (no por licencia): es lo que permite "fusionar" varias licencias
// de un alumno en un solo correo y seguir sabiendo después qué salió, a dónde y cuándo.
export const licEnvios = pgTable(
  'lic_envios',
  {
    id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    campaignId: uuid('campaign_id').notNull().references(() => licCampaigns.id, { onDelete: 'cascade' }),
    tipo: text('tipo').notNull(),
    studentId: uuid('student_id').references(() => licStudents.id),
    para: text('para').notNull(),
    asunto: text('asunto').notNull(),
    numLicencias: integer('num_licencias').notNull().default(1),
    ok: boolean('ok').notNull().default(true),
    error: text('error'),
    enviadoPorEmail: text('enviado_por_email'),
    enviadoAt: timestamp('enviado_at').defaultNow().notNull(),
  },
  (t) => [
    index('lic_envios_campaign_idx').on(t.campaignId, t.enviadoAt),
    index('lic_envios_student_idx').on(t.studentId),
  ],
);
export type LicEnvio = typeof licEnvios.$inferSelect;

// Informe de cobro para secretaría: una FOTO de lo que hay que cobrar (alumno → licencias →
// importe) en el momento de generarla, servida por un enlace abierto con caducidad. La foto
// (`datos`) hace que el Excel, el PDF y los ficheros de Educamos digan lo mismo aunque luego
// cambie un pedido; «Actualizar datos» la rehace con el mismo enlace. Ver
// `src/lib/licencias-cobro.ts` y docs/11-licencias-v2.md (Fase 3 · cobro).
export const licCobroInformes = pgTable(
  'lic_cobro_informes',
  {
    id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    campaignId: uuid('campaign_id').notNull().references(() => licCampaigns.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(), // cob_<aleatorio>: es la credencial del enlace
    // La foto (`InformeCobro`). Se vacía al anular el enlace: lo anulado no guarda datos personales.
    datos: jsonb('datos'),
    generadoAt: timestamp('generado_at').notNull(),
    generadoPor: text('generado_por'),
    caducaAt: timestamp('caduca_at').notNull(),
    anuladoAt: timestamp('anulado_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('lic_cobro_informes_campaign_idx').on(t.campaignId, t.createdAt)],
);
export type LicCobroInforme = typeof licCobroInformes.$inferSelect;

// Cada descarga de un fichero del informe. «Descargado» = hay una fila posterior a la última
// vez que se generaron los datos. `por` = correo si quien descarga tenía sesión; null si entró
// solo con el enlace.
export const licCobroDescargas = pgTable(
  'lic_cobro_descargas',
  {
    id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    informeId: uuid('informe_id').notNull().references(() => licCobroInformes.id, { onDelete: 'cascade' }),
    fichero: text('fichero').notNull(), // 'educamos.zip' | 'educamos-1ESO.xlsx' | 'informe.xlsx' | 'informe.pdf'
    por: text('por'),
    at: timestamp('at').defaultNow().notNull(),
  },
  (t) => [index('lic_cobro_descargas_informe_idx').on(t.informeId, t.at)],
);
export type LicCobroDescarga = typeof licCobroDescargas.$inferSelect;

// ─── Types Licencias ──────────────────────────────────────────────────────────
export type LicCampaign = typeof licCampaigns.$inferSelect;
export type NewLicCampaign = typeof licCampaigns.$inferInsert;
export type LicStudent = typeof licStudents.$inferSelect;
export type NewLicStudent = typeof licStudents.$inferInsert;
export type LicBook = typeof licBooks.$inferSelect;
export type NewLicBook = typeof licBooks.$inferInsert;
export type LicPack = typeof licPacks.$inferSelect;
export type NewLicPack = typeof licPacks.$inferInsert;
export type LicOrder = typeof licOrders.$inferSelect;
export type NewLicOrder = typeof licOrders.$inferInsert;
export type LicOrderItem = typeof licOrderItems.$inferSelect;
export type NewLicOrderItem = typeof licOrderItems.$inferInsert;

// ─── Tool: Evaluaciones de actividades (prefijo eval_) ────────────────────────
//
// Modelo mental (ver docs/16-evaluaciones.md):
//
//   ACTIVIDAD (eval_activities) = lo que se evalúa. Vive fuera del formulario y está
//   atada a un curso académico. Se puede copiar del año anterior; las copias comparten
//   `serie_id`, que es lo que permite comparar "la Convivencia de Inicio" entre cursos.
//
//   FORMULARIO (eval_forms) = un envío concreto a UNA audiencia (alumnos, profesores o
//   familias). La misma actividad puede tener formulario de alumnos y de profesores con
//   preguntas distintas: son dos formularios que apuntan a la misma actividad.
//
//   BLOQUE (eval_blocks) = una actividad DENTRO de un formulario (un formulario puede
//   evaluar varias). Las preguntas cuelgan del bloque, no de la actividad, porque son
//   distintas según a quién se pregunte.
//
// Anonimato: los formularios son anónimos y así se les dice a quien responde. En los de
// alumnado, si el enlace llegó personalizado (`?a=<token de invitación>`) se guarda
// `edu_student_id` para poder investigar incidencias; en los de profesorado NO se guarda
// jamás identidad ni se marca quién ha respondido (100 % anónimo, decisión cerrada).
export const evalActivities = pgTable('eval_activities', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  academicYear: text('academic_year').notNull(), // '2025-26'
  nombre: text('nombre').notNull(),
  fecha: date('fecha'),
  lugar: text('lugar'),
  categoria: text('categoria').notNull().default('pastoral'), // pastoral | innovacion | general | otra
  // Puerta abierta a evaluar cosas que no son actividades (una asignatura y su profe,
  // una encuesta general a familias…). Hoy solo se crean 'actividad'.
  tipo: text('tipo').notNull().default('actividad'), // actividad | asignatura | general
  objetivo: text('objetivo'), // se muestra a PROFESORADO encima de las preguntas
  resumen: text('resumen'), // versión para ALUMNADO (explica sin "explicar el objetivo")
  notas: text('notas'), // recordatorio interno, no se muestra a quien responde
  // Misma actividad a lo largo de los años: al copiar del curso anterior se hereda.
  serieId: uuid('serie_id').notNull(),
  // Acento visual de la actividad en el formulario público (hex). Se asigna al azar de
  // un catálogo curado al crearla; se puede cambiar desde el editor en un clic. Copiar
  // la actividad a otro curso conserva el color, para que se siga reconociendo.
  color: text('color'),
  archivada: boolean('archivada').notNull().default(false),
  createdByEmail: text('created_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('eval_activities_year_idx').on(t.academicYear, t.categoria),
  index('eval_activities_serie_idx').on(t.serieId),
]);

export const evalForms = pgTable('eval_forms', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  academicYear: text('academic_year').notNull(),
  titulo: text('titulo').notNull(),
  descripcion: text('descripcion'), // intro de la primera pantalla
  audiencia: text('audiencia').notNull().default('alumnos'), // alumnos | profesores | familias
  estado: text('estado').notNull().default('borrador'), // borrador | abierto | cerrado
  token: text('token').notNull().unique(), // enlace público: /evaluaciones/<token>
  anonimo: boolean('anonimo').notNull().default(true),
  // Solo alumnado: si el enlace es personalizado, se guarda de qué alumno viene.
  identificaAlumno: boolean('identifica_alumno').notNull().default(false),
  pedirClase: boolean('pedir_clase').notNull().default(false), // alumnado
  pedirEtapa: boolean('pedir_etapa').notNull().default(false), // profesorado
  requiereLogin: boolean('requiere_login').notNull().default(false),
  avisoAnonimato: text('aviso_anonimato'), // mini-indicador del pie del formulario
  mensajeFinal: text('mensaje_final'),
  // Color dominante del formulario público (hex): botón de enviar, barra/anillo de
  // progreso, tinte muy suave del fondo y las manchas decorativas. Distinto del color
  // de cada actividad (eval_activities.color, que solo acenta su propio bloque): este
  // es el que "viste" la experiencia entera de quien responde.
  color: text('color'),
  clases: jsonb('clases').$type<{ curso: string; letra: string | null }[]>().notNull().default([]),
  // Evaluación conjunta: los formularios de alumnado/profesorado/familias creados a la vez
  // comparten grupo. Cada uno sigue siendo independiente; el grupo solo los enseña juntos.
  grupoId: uuid('grupo_id'),
  // Apertura automática (envío programado): si sigue en borrador al llegar esta hora, se
  // abre sola la primera vez que alguien carga el formulario. Sin cron.
  abrirEn: timestamp('abrir_en'),
  createdByEmail: text('created_by_email'),
  abiertoAt: timestamp('abierto_at'),
  cerradoAt: timestamp('cerrado_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('eval_forms_grupo_idx').on(t.grupoId),
]);

// Envíos por correo de un formulario: inmediatos (historial) y programados. Los programados
// los dispara Resend (`scheduled_at`), no un cron nuestro; aquí quedan sus ids para cancelar.
export const evalEnvios = pgTable('eval_envios', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  formId: uuid('form_id').notNull().references(() => evalForms.id, { onDelete: 'cascade' }),
  estado: text('estado').notNull().default('programado'), // programado | enviando | enviado | cancelado
  programadoPara: timestamp('programado_para'), // null = inmediato
  asunto: text('asunto').notNull(),
  total: integer('total').notNull().default(0), // correos ya SALIDOS
  errores: integer('errores').notNull().default(0),
  resendIds: jsonb('resend_ids').$type<string[]>().notNull().default([]),
  soloPendientes: boolean('solo_pendientes').notNull().default(false),
  createdByEmail: text('created_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  canceladoAt: timestamp('cancelado_at'),
  // Envío en segundo plano (cola): lo que hace falta para seguir sin la ventana abierta.
  previstos: integer('previstos').notNull().default(0), // destinatarios del envío (0 = envío antiguo)
  cuerpo: text('cuerpo'), // plantilla del cuerpo, con {variables}
  titulo: text('titulo'),
  academicYear: text('academic_year'),
  replyTo: text('reply_to'),
  aviso: text('aviso'), // lo último que ha ido mal en la cola, para enseñarlo en el panel
  ultimaActividadAt: timestamp('ultima_actividad_at'), // latido: cada tanda que sale
  terminadoAt: timestamp('terminado_at'),
}, (t) => [
  index('eval_envios_form_idx').on(t.formId),
]);

// Cola de un envío en segundo plano: una fila por correo. Guarda el magic link del destinatario
// (es una credencial: no se muestra ni se loguea) y se BORRA al salir; solo se quedan las filas
// con error, que son las que se pueden reintentar.
export const evalEnvioDestinos = pgTable('eval_envio_destinos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  envioId: uuid('envio_id').notNull().references(() => evalEnvios.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  nombre: text('nombre').notNull().default(''),
  curso: text('curso'),
  enlace: text('enlace').notNull(),
  tokenInvitacion: text('token_invitacion'), // para marcar la invitación como enviada SOLO si sale
  estado: text('estado').notNull().default('pendiente'), // pendiente | haciendo | enviado | error | cancelado
  error: text('error'),
  claimedAt: timestamp('claimed_at'),
}, (t) => [
  index('eval_envio_destinos_envio_idx').on(t.envioId, t.estado),
]);

// Lo que se ha publicado en Google Classroom desde un formulario (una fila por clase). Sirve para
// no publicar dos veces y para retirarlo desde la app. Solo guarda ids de Classroom, nada de personas.
export const evalClassroomPosts = pgTable('eval_classroom_posts', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  formId: uuid('form_id').notNull().references(() => evalForms.id, { onDelete: 'cascade' }),
  etiqueta: text('etiqueta').notNull(), // «1ESO B», para pantalla
  courseId: text('course_id').notNull(), // la clase de Classroom
  courseNombre: text('course_nombre'),
  tipo: text('tipo').notNull(), // tarea | anuncio
  postId: text('post_id'), // id de la tarea/anuncio en Classroom (sin él no se puede retirar)
  enlace: text('enlace'),
  titulo: text('titulo').notNull(),
  programadoPara: timestamp('programado_para'), // null = publicada al momento
  createdByEmail: text('created_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  retiradoAt: timestamp('retirado_at'),
  retiradoPor: text('retirado_por'),
}, (t) => [
  index('eval_classroom_posts_form_idx').on(t.formId),
]);

// A qué clase de Classroom es la tutoría de cada clase del cole, cuando se ha dicho A MANO (la
// deducción por el nombre no la encontró). Vale para todo el curso escolar y todas las
// evaluaciones; `letra` va vacía, no null, para que la clave única funcione.
export const evalClassroomDestinos = pgTable('eval_classroom_destinos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  academicYear: text('academic_year').notNull(),
  curso: text('curso').notNull(),
  letra: text('letra').notNull().default(''),
  courseId: text('course_id').notNull(),
  courseNombre: text('course_nombre'),
  updatedByEmail: text('updated_by_email'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('eval_classroom_destinos_clase_uq').on(t.academicYear, t.curso, t.letra),
]);

export const evalBlocks = pgTable('eval_blocks', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  formId: uuid('form_id').notNull().references(() => evalForms.id, { onDelete: 'cascade' }),
  activityId: uuid('activity_id').references(() => evalActivities.id), // null = bloque libre
  titulo: text('titulo').notNull(),
  intro: text('intro'), // texto sobre las preguntas (objetivo si profes, resumen si alumnos)
  orden: integer('orden').notNull().default(0),
});

// Fila de una matriz de escala ("Duración", "Ambiente"…). `clave` es estable: es lo que
// permite comparar la misma fila entre formularios y entre cursos.
export interface EvalFila { clave: string; texto: string }
export interface EvalOpcion { clave: string; texto: string; correcta?: boolean }

export const evalQuestions = pgTable('eval_questions', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  blockId: uuid('block_id').notNull().references(() => evalBlocks.id, { onDelete: 'cascade' }),
  clave: text('clave').notNull(), // slug estable para comparar entre años/audiencias
  texto: text('texto').notNull(),
  ayuda: text('ayuda'),
  tipo: text('tipo').notNull().default('escala'), // escala | texto | opcion | varias | quiz
  escala: text('escala').notNull().default('nada_mucho'), // nada_mucho | 1_5 | si_no | estrellas_4 | estrellas_5
  // Solo para escalas de estrellas: con qué se pinta (estrella, corazón, fuego…).
  estilo: text('estilo'),
  filas: jsonb('filas').$type<EvalFila[]>().notNull().default([]),
  opciones: jsonb('opciones').$type<EvalOpcion[]>().notNull().default([]),
  permiteOtra: boolean('permite_otra').notNull().default(false),
  obligatoria: boolean('obligatoria').notNull().default(true),
  // Viene de un preset y hay que adaptar la frase: la ficha lo marca en ámbar hasta
  // que se toca ("aquí tienes que cambiar unas frases").
  revisar: boolean('revisar').notNull().default(false),
  feedbackAcierto: text('feedback_acierto'), // solo quiz
  feedbackFallo: text('feedback_fallo'),
  orden: integer('orden').notNull().default(0),
});

// Catálogo de preguntas guardadas para reutilizar en un clic. Las de fábrica viven en
// código (`src/lib/evaluaciones.ts`); aquí van las que el claustro guarda desde el editor.
export const evalQuestionTemplates = pgTable('eval_question_templates', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  nombre: text('nombre').notNull(),
  audiencia: text('audiencia').notNull().default('alumnos'),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  activa: boolean('activa').notNull().default(true),
  createdByEmail: text('created_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Invitación personalizada: un enlace por destinatario (`/evaluaciones/<token>?a=<inv>`).
// En formularios de PROFESORADO existe solo para enviar el correo: nunca se marca
// respondida ni se enlaza con la respuesta.
export const evalInvites = pgTable('eval_invites', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  formId: uuid('form_id').notNull().references(() => evalForms.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  eduStudentId: uuid('edu_student_id').references(() => eduStudents.id),
  eduTeacherId: uuid('edu_teacher_id').references(() => eduTeachers.id),
  email: text('email'),
  sentAt: timestamp('sent_at'),
  respondedAt: timestamp('responded_at'), // solo alumnado/familias
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('eval_invites_form_idx').on(t.formId),
]);

export const evalResponses = pgTable('eval_responses', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  formId: uuid('form_id').notNull().references(() => evalForms.id, { onDelete: 'cascade' }),
  // Trazabilidad interna del alumnado (solo si el enlace era personalizado). NUNCA se
  // rellena en formularios de profesorado.
  eduStudentId: uuid('edu_student_id').references(() => eduStudents.id),
  curso: text('curso'),
  letra: text('letra'),
  etapa: text('etapa'),
  email: text('email'), // solo formularios nominales
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('eval_responses_form_idx').on(t.formId),
]);

export const evalAnswers = pgTable('eval_answers', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  responseId: uuid('response_id').notNull().references(() => evalResponses.id, { onDelete: 'cascade' }),
  questionId: uuid('question_id').notNull().references(() => evalQuestions.id, { onDelete: 'cascade' }),
  filaClave: text('fila_clave'), // null si la pregunta no es matriz
  valorNum: integer('valor_num'), // escalas (1..4 / 1..5) y sí/no (1/0)
  opcionClave: text('opcion_clave'), // opcion | varias | quiz
  valorTexto: text('valor_texto'), // texto libre y "Otra"
}, (t) => [
  index('eval_answers_question_idx').on(t.questionId),
]);

// Comentarios que alguien de coordinación marca para tenerlos a mano (estrella en
// resultados). Uno por respuesta de texto: se marca o se desmarca.
export const evalDestacados = pgTable('eval_destacados', {
  answerId: uuid('answer_id').primaryKey().references(() => evalAnswers.id, { onDelete: 'cascade' }),
  formId: uuid('form_id').notNull().references(() => evalForms.id, { onDelete: 'cascade' }),
  createdByEmail: text('created_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('eval_destacados_form_idx').on(t.formId),
]);

// Análisis de resultados hecho por Claude. Se guarda cada uno (no se pisa) para no volver a
// pagar por lo mismo y poder ver qué decía antes de las últimas respuestas.
export const evalInsights = pgTable('eval_insights', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  formId: uuid('form_id').notNull().references(() => evalForms.id, { onDelete: 'cascade' }),
  filtro: text('filtro').notNull().default(''), // '' | 'etapa:ESO' | 'clase:3ESO|A'
  modelo: text('modelo').notNull(),
  contenido: jsonb('contenido').notNull(),
  respuestas: integer('respuestas').notNull(), // cuántas había al analizar
  tokensEntrada: integer('tokens_entrada'),
  tokensSalida: integer('tokens_salida'),
  createdByEmail: text('created_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('eval_insights_form_idx').on(t.formId),
]);

export const evalEmailTemplates = pgTable('eval_email_templates', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  nombre: text('nombre').notNull(),
  audiencia: text('audiencia').notNull().default('alumnos'),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  createdByEmail: text('created_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ─── Types Evaluaciones ───────────────────────────────────────────────────────
export type EvalActivity = typeof evalActivities.$inferSelect;
export type NewEvalActivity = typeof evalActivities.$inferInsert;
export type EvalForm = typeof evalForms.$inferSelect;
export type EvalInsight = typeof evalInsights.$inferSelect;
export type EvalEnvio = typeof evalEnvios.$inferSelect;
export type EvalEnvioDestino = typeof evalEnvioDestinos.$inferSelect;
export type EvalClassroomPost = typeof evalClassroomPosts.$inferSelect;
export type EvalClassroomDestino = typeof evalClassroomDestinos.$inferSelect;
export type NewEvalForm = typeof evalForms.$inferInsert;
export type EvalBlock = typeof evalBlocks.$inferSelect;
export type NewEvalBlock = typeof evalBlocks.$inferInsert;
export type EvalQuestion = typeof evalQuestions.$inferSelect;
export type NewEvalQuestion = typeof evalQuestions.$inferInsert;
export type EvalInvite = typeof evalInvites.$inferSelect;
export type EvalResponse = typeof evalResponses.$inferSelect;
export type EvalAnswer = typeof evalAnswers.$inferSelect;
export type EvalQuestionTemplate = typeof evalQuestionTemplates.$inferSelect;
export type EvalEmailTemplate = typeof evalEmailTemplates.$inferSelect;

// ─── Tool: Puntualidad (prefijo pun_) ─────────────────────────────────────────
//
// Modelo mental (ver docs/17-puntualidad.md):
//
//   REGISTRO (pun_records) = un alumno llegó tarde un día a una hora. Es la unidad del
//   módulo y se crea en segundos: alumno + asignatura + hora. El retraso en minutos se
//   calcula contra la hora límite del centro (08:05) y se GUARDA junto con el límite
//   vigente, para que cambiar la constante mañana no reescriba la historia.
//
//   ASIGNATURA (pun_subjects) = catálogo editable desde el panel. Hoy se elige a mano;
//   cuando estén los horarios del claustro en la app, la asignatura (y su profe) se
//   deducirán del día + hora y este campo se rellenará solo. `edu_teacher_id` ya está
//   aquí para eso: es el profe al que se avisará cuando ese aviso se encienda.
//
//   CONSECUENCIA (con_consequences) = "este día se queda sin patio". Lleva prefijo PROPIO
//   (`con_`) a propósito: cada 3 retrasos no justificados se genera una, pero una
//   consecuencia NO está siempre atada a la puntualidad (mañana puede venir de convivencia
//   o crearse a mano). El vínculo con los retrasos que la motivaron vive en la tabla
//   puente `con_consequence_records`, así que el día que las consecuencias sean módulo
//   aparte se mueven estas tres tablas y no hay que renombrar nada.
export const punSubjects = pgTable('pun_subjects', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  nombre: text('nombre').notNull(),
  abreviatura: text('abreviatura'), // lo que se pinta en el chip del formulario ('GEH')
  // Profe que la imparte, cuando se sepa. Hoy opcional y sin uso: es el destinatario del
  // aviso "tu alumno llegó tarde a tu clase" que queda escrito pero apagado.
  eduTeacherId: uuid('edu_teacher_id').references(() => eduTeachers.id),
  orden: integer('orden').notNull().default(0),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const punRecords = pgTable('pun_records', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  eduStudentId: uuid('edu_student_id').notNull().references(() => eduStudents.id),
  // Clase congelada en el momento del registro: el alumno promociona, el histórico no.
  curso: text('curso'),
  letra: text('letra'),
  fecha: date('fecha').notNull(),
  hora: text('hora').notNull(), // 'HH:mm' hora de llegada (sin zona horaria, es hora de centro)
  horaLimite: text('hora_limite').notNull(), // 'HH:mm' vigente al registrar
  minutosRetraso: integer('minutos_retraso').notNull(),
  subjectId: uuid('subject_id').references(() => punSubjects.id),
  justificado: boolean('justificado').notNull().default(false),
  justificacionTipo: text('justificacion_tipo'), // 'familiar' | 'medico' | 'transporte' | 'otro'
  justificacionNota: text('justificacion_nota'),
  subeAClase: boolean('sube_a_clase').notNull().default(false),
  observaciones: text('observaciones'),
  eduTeacherId: uuid('edu_teacher_id').references(() => eduTeachers.id), // quién lo registró
  registradoPorEmail: text('registrado_por_email'),
  academicYear: text('academic_year').notNull(),
  // Aviso al profe de la asignatura: escrito pero apagado hasta que estén los horarios.
  avisoProfeEnviadoAt: timestamp('aviso_profe_enviado_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('pun_records_alumno_fecha_idx').on(t.eduStudentId, t.fecha),
  index('pun_records_fecha_idx').on(t.fecha),
  index('pun_records_year_idx').on(t.academicYear),
]);

// Catálogo abierto de tipos de consecuencia. Hoy solo 'sin_patio'; se pueden añadir más
// desde el panel sin tocar código (aula de convivencia, tarde, tarea…).
export const conConsequenceTypes = pgTable('con_consequence_types', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  clave: text('clave').notNull().unique(), // 'sin_patio'
  nombre: text('nombre').notNull(), // 'Se queda sin patio'
  orden: integer('orden').notNull().default(0),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const conConsequences = pgTable('con_consequences', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  eduStudentId: uuid('edu_student_id').notNull().references(() => eduStudents.id),
  tipoClave: text('tipo_clave').notNull().default('sin_patio'),
  // De dónde nace: 'puntualidad' (las 3 acumuladas) o 'manual'. Deja sitio a otros
  // orígenes el día que las consecuencias sean su propio módulo.
  origen: text('origen').notNull().default('puntualidad'),
  fecha: date('fecha'), // el día que la cumple; null mientras el tutor no la fija
  motivo: text('motivo'), // frase del aviso ('3er retraso del curso: 12/09, 18/09 y 24/09')
  notas: text('notas'),
  cumplida: boolean('cumplida').notNull().default(false),
  cumplidaAt: timestamp('cumplida_at'),
  avisadaEducamos: boolean('avisada_educamos').notNull().default(false),
  avisadaEducamosAt: timestamp('avisada_educamos_at'),
  // Enlace de un clic del correo al tutor (token propio del módulo, no de familias).
  token: text('token').unique(),
  tokenExpiraAt: timestamp('token_expira_at'),
  avisoEnviadoAt: timestamp('aviso_enviado_at'),
  avisoDestinatarios: jsonb('aviso_destinatarios').$type<string[]>(),
  creadaPorEmail: text('creada_por_email'), // null si la generó el sistema
  fijadaPorEmail: text('fijada_por_email'), // quién puso la fecha (tutor)
  academicYear: text('academic_year').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('con_consequences_alumno_idx').on(t.eduStudentId),
  index('con_consequences_fecha_idx').on(t.fecha),
]);

// Qué retrasos motivaron una consecuencia. Un retraso ya vinculado NO vuelve a contar para
// el siguiente ciclo de tres: es así como "se reinicia el contador" sin guardar contadores.
export const conConsequenceRecords = pgTable('con_consequence_records', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  consequenceId: uuid('consequence_id').notNull().references(() => conConsequences.id, { onDelete: 'cascade' }),
  punRecordId: uuid('pun_record_id').notNull().references(() => punRecords.id, { onDelete: 'cascade' }),
}, (t) => [
  uniqueIndex('con_consequence_records_uq').on(t.consequenceId, t.punRecordId),
  index('con_consequence_records_record_idx').on(t.punRecordId),
]);

// Bitácora del resumen semanal a tutores (para no mandarlo dos veces si el cron repite).
export const punDigestRuns = pgTable('pun_digest_runs', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  semana: text('semana').notNull().unique(), // '2026-W36' (lunes de la semana resumida)
  enviados: integer('enviados').notNull().default(0),
  destinatarios: jsonb('destinatarios').$type<string[]>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ─── Types Puntualidad ────────────────────────────────────────────────────────
export type PunSubject = typeof punSubjects.$inferSelect;
export type NewPunSubject = typeof punSubjects.$inferInsert;
export type PunRecord = typeof punRecords.$inferSelect;
export type NewPunRecord = typeof punRecords.$inferInsert;
export type ConConsequence = typeof conConsequences.$inferSelect;
export type NewConConsequence = typeof conConsequences.$inferInsert;
export type ConConsequenceType = typeof conConsequenceTypes.$inferSelect;

// ─── Cuaderno de tutor (prefijo cuad_) ────────────────────────────────────────
// Generador de la documentación de tutoría a partir de plantillas de Google Docs.
// Ficha: docs/18-cuaderno-tutor.md. La idea de fondo: el código NO conoce las etiquetas de
// las plantillas (son de David y las cambia cuando quiere); conoce campos, y `cuad_alias`
// traduce etiqueta → campo. Nada de esto guarda datos personales: solo referencias a
// alumnos (`edu_students.id`) e ids de Drive.

export const cuadPlantillas = pgTable('cuad_plantillas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  nombre: text('nombre').notNull(), // 'Dossier Personal' — sale en el nombre del archivo
  googleDocId: text('google_doc_id').notNull(), // id del Google Doc plantilla
  // 'alumno' = una copia por alumno · 'trimestre' = una por trimestre · 'unica' = una sola.
  repeticion: text('repeticion').notNull().default('alumno'),
  // Etapas a las que aplica la plantilla: `['EP','ESO']`. Vacío o null = vale para todas.
  // Es una lista porque la misma hoja sirve a menudo para más de una etapa (y no queremos
  // duplicar la plantilla en Docs solo para eso). Se lee siempre con `etapasDePlantilla()`.
  etapas: jsonb('etapas').$type<Etapa[]>(),
  // LEGACY: la etapa única de antes. Ya no se escribe; `etapasDePlantilla()` la lee como
  // respaldo para las filas que existían antes de `etapas`. Se podrá borrar la columna
  // cuando David dé el ok (ver src/db/sql/cuaderno-plantillas-etapas.sql).
  etapa: text('etapa'),
  orden: integer('orden').notNull().default(1), // el `x` de "1.x" en el nombre del archivo
  saltoDePagina: boolean('salto_de_pagina').notNull().default(true),
  generaPdf: boolean('genera_pdf').notNull().default(true),
  activa: boolean('activa').notNull().default(true),
  // Última lectura de la plantilla: etiquetas encontradas y si tiene filas repetibles.
  etiquetas: jsonb('etiquetas').$type<string[]>(),
  tieneFilas: boolean('tiene_filas').notNull().default(false),
  analizadaAt: timestamp('analizada_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Etiqueta normalizada → campo del catálogo. Es el "aprendizaje" del panel: se mapea una
// vez y no se vuelve a preguntar, aunque la etiqueta aparezca en otras plantillas.
export const cuadAlias = pgTable('cuad_alias', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  etiqueta: text('etiqueta').notNull().unique(), // normalizada: 'n_clase'
  campo: text('campo').notNull(), // id del catálogo: 'clase'
  creadoPor: text('creado_por'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Ajustes del módulo (fila única, id fijo 'global'): la carpeta base de Drive la da David.
export const cuadAjustes = pgTable('cuad_ajustes', {
  id: text('id').primaryKey().default('global'),
  carpetaBaseId: text('carpeta_base_id'), // id de la subcarpeta de la unidad compartida
  carpetaBaseUrl: text('carpeta_base_url'),
  nombreCentro: text('nombre_centro').notNull().default('Colegio Consolación Burriana'),
  // Al compartir la carpeta de clase: 'reader' (solo imprimir) o 'writer' (rellenar a mano).
  permisoTutores: text('permiso_tutores').notNull().default('writer'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Una ejecución del generador. `numero` es el 1, 2, 3… del curso escolar: la primera tirada
// va a la carpeta de la clase y las siguientes a una subcarpeta "aammdd - Ejecución N".
export const cuadTiradas = pgTable('cuad_tiradas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  academicYear: text('academic_year').notNull(),
  numero: integer('numero').notNull().default(1),
  estado: text('estado').notNull().default('pendiente'), // pendiente | ejecutando | hecha | error | cancelada
  opciones: jsonb('opciones').$type<{
    formatos: ('doc' | 'pdf')[];
    cuadernoCompletoPdf: boolean;
    compartir: boolean;
    avisarPorCorreo: boolean;
    soloSinHoja: boolean;
    subcarpetaPropia: boolean;
  }>(),
  carpetaCursoId: text('carpeta_curso_id'), // carpeta "Cuaderno de tutor 2026-2027"
  carpetaCursoUrl: text('carpeta_curso_url'),
  lanzadaPor: text('lanzada_por'), // email de la sesión
  error: text('error'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  finishedAt: timestamp('finished_at'),
  // Latido del worker: la única forma de distinguir "va lento" de "no ha arrancado nunca".
  // `pases` cuenta las vueltas del worker sobre esta tirada (una por invocación).
  latidoAt: timestamp('latido_at'),
  pases: integer('pases').notNull().default(0),
}, (t) => [
  index('cuad_tiradas_estado_idx').on(t.estado),
]);

// Bitácora de la tirada: lo que el panel le cuenta a quien la lanzó y lo que se mira
// después para saber por qué algo no salió. Es append-only y se borra con la tirada.
export const cuadEventos = pgTable('cuad_eventos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  tiradaId: uuid('tirada_id').references(() => cuadTiradas.id, { onDelete: 'cascade' }),
  itemId: uuid('item_id'), // sin FK: el evento sobrevive al borrado de un ítem
  nivel: text('nivel').notNull().default('info'), // info | aviso | error
  fase: text('fase').notNull(), // lanzar | worker | drive | documento | cierre | correo | toque | listas
  mensaje: text('mensaje').notNull(),
  datos: jsonb('datos').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('cuad_eventos_tirada_idx').on(t.tiradaId, t.createdAt),
]);

// La unidad de trabajo de la cola: un documento = un tutor × una plantilla.
// `alumnoIds` es el SNAPSHOT de quién entró en ese documento, que es lo que permite saber
// después a quién le falta su hoja y regenerar solo eso.
export const cuadItems = pgTable('cuad_items', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  tiradaId: uuid('tirada_id').notNull().references(() => cuadTiradas.id, { onDelete: 'cascade' }),
  // Cascade: quitar una plantilla se lleva por delante los documentos que salieron de ella.
  // Sin esto, la BBDD rechazaba el borrado y el panel decía «quitada» sin haber quitado nada.
  plantillaId: uuid('plantilla_id').notNull().references(() => cuadPlantillas.id, { onDelete: 'cascade' }),
  curso: text('curso').notNull(),
  letra: text('letra').notNull().default(''),
  eduTeacherId: uuid('edu_teacher_id').references(() => eduTeachers.id), // null = clase sin tutor
  indiceTutor: integer('indice_tutor').notNull().default(1),
  alumnoIds: jsonb('alumno_ids').$type<string[]>().notNull().default([]),
  estado: text('estado').notNull().default('pendiente'), // pendiente | haciendo | hecho | error | omitido
  docId: text('doc_id'),
  docUrl: text('doc_url'),
  pdfId: text('pdf_id'),
  pdfUrl: text('pdf_url'),
  carpetaId: text('carpeta_id'), // carpeta donde acabó (la de la clase o la de la ejecución)
  carpetaUrl: text('carpeta_url'),
  intentos: integer('intentos').notNull().default(0),
  error: text('error'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('cuad_items_tirada_estado_idx').on(t.tiradaId, t.estado),
  index('cuad_items_estado_idx').on(t.estado),
]);

// Número de lista congelado por curso escolar. Una vez impreso el cuaderno, el nº 14 es el
// nº 14 todo el año: quien llega tarde recibe el siguiente número libre de su clase, y en
// los listados regenerados aparece como "7* (31)" (ver `numeroListaTexto`).
export const cuadNumeracion = pgTable('cuad_numeracion', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  eduStudentId: uuid('edu_student_id').notNull().references(() => eduStudents.id, { onDelete: 'cascade' }),
  academicYear: text('academic_year').notNull(),
  curso: text('curso').notNull(),
  letra: text('letra').notNull().default(''),
  numero: integer('numero').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('cuad_numeracion_uq').on(t.eduStudentId, t.academicYear),
  index('cuad_numeracion_clase_idx').on(t.academicYear, t.curso, t.letra),
]);

// "Este alumno ya tiene su hoja de esta plantilla en este curso escolar". Lo escribe el
// worker cuando un documento sale bien; es lo que contesta a "¿a quién le falta?".
export const cuadHojas = pgTable('cuad_hojas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  eduStudentId: uuid('edu_student_id').notNull().references(() => eduStudents.id, { onDelete: 'cascade' }),
  plantillaId: uuid('plantilla_id').notNull().references(() => cuadPlantillas.id, { onDelete: 'cascade' }),
  academicYear: text('academic_year').notNull(),
  tiradaId: uuid('tirada_id').references(() => cuadTiradas.id, { onDelete: 'set null' }),
  itemId: uuid('item_id').references(() => cuadItems.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('cuad_hojas_uq').on(t.eduStudentId, t.plantillaId, t.academicYear),
]);

// Cómo se llama a alguien en el cuaderno, cuando lo que trae Educamos no vale. Es la
// válvula de escape de `nombresDe()`: la heurística acierta casi siempre («CARLOS ANDRES
// VALERO AICART» → «Carlos Valero Aicart»), y para el resto se escribe aquí a mano.
// Solo se guardan las personas que se han tocado; el resto ni aparece.
export const cuadPersonas = pgTable('cuad_personas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  ambito: text('ambito').notNull(), // profe | alumno | familiar
  personaId: uuid('persona_id').notNull(), // edu_teachers.id | edu_students.id | edu_guardians.id
  pila: text('pila'), // «Pepe» donde el export dice «JOSE MANUEL»
  completo: text('completo'), // el nombre entero, si ni los apellidos valen
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('cuad_personas_uq').on(t.ambito, t.personaId),
]);

// ─── Types Cuaderno de tutor ──────────────────────────────────────────────────
export type CuadPlantilla = typeof cuadPlantillas.$inferSelect;
export type NewCuadPlantilla = typeof cuadPlantillas.$inferInsert;
export type CuadAlias = typeof cuadAlias.$inferSelect;
export type CuadAjustes = typeof cuadAjustes.$inferSelect;
export type CuadTirada = typeof cuadTiradas.$inferSelect;
export type NewCuadTirada = typeof cuadTiradas.$inferInsert;
export type CuadItem = typeof cuadItems.$inferSelect;
export type NewCuadItem = typeof cuadItems.$inferInsert;
export type CuadNumeracion = typeof cuadNumeracion.$inferSelect;
export type CuadHoja = typeof cuadHojas.$inferSelect;
export type CuadEvento = typeof cuadEventos.$inferSelect;
export type CuadPersona = typeof cuadPersonas.$inferSelect;
// ─── Horarios (prefijo hor_, pieza transversal) ───────────────────────────────
//
// Modelo mental (ver docs/07-horarios.md). TRES CAPAS, separadas a propósito:
//
//   1. LA REJILLA — cuándo hay huecos.
//      hor_periodos    tramo de FECHAS con horario propio (ordinario / junio / septiembre),
//                      con prioridad: el de junio pisa al ordinario en sus fechas. Va por
//                      fechas y no por meses porque "normalmente junio" nunca empieza el
//                      mismo día dos años seguidos.
//      hor_rejillas    la plantilla de huecos de ese periodo ("Primaria ordinaria").
//      hor_tramos      UN hueco: rejilla + día + orden + horas. Hay una fila por
//                      (rejilla, DÍA, orden) y no una por orden compartida entre días:
//                      así los viernes de primaria pueden tener las mismas 6 sesiones con
//                      horas distintas sin descolocar nada, porque las sesiones del horario
//                      se refieren al tramo por ORDEN (la 3ª), nunca por hora.
//      hor_rejilla_ambitos  a quién aplica cada rejilla, con precedencia:
//                      centro → etapa → curso → curso+letra. Gana el más específico.
//
//   2. LA ASIGNACIÓN DOCENTE — qué se imparte, a quién y por quién. Existe con
//      independencia de en qué hueco cae (es el "Unterricht" de Untis). Es la unidad que
//      se importa y la que se duplica de un curso al siguiente.
//      hor_actividades       catálogo del TIPO de hora (clase, guardia, departamento,
//                            reunión, atención a padres…), con `lectiva` y
//                            `cubre_sustitucion`.
//      hor_materias          catálogo de asignaturas COMPARTIDO del centro.
//      hor_asignaciones      actividad + materia + aula + periodo.
//      hor_asignacion_grupos a qué grupo(s)/subgrupo(s) va (varios = optativa que junta
//                            dos clases; subgrupo = desdoble).
//      hor_asignacion_profes qué profe(s), con rol y `principal` (varios = dos profes en
//                            el aula, o PT/AL entrando a apoyar).
//
//   3. LA COLOCACIÓN — hor_sesiones: la celda del horario, una asignación puesta en un
//      tramo. SIN unicidad por grupo ni por profe a propósito: dos sesiones del mismo
//      grupo en el mismo tramo es un desdoble legítimo y dos del mismo profe es un error
//      de verdad; esa diferencia la sabe el negocio, no una constraint. Los choques salen
//      como informe de conflictos.
//
// Y encima, hor_apoyos: QUÉ ALUMNOS concretos toca una asignación de PT/AL. El horario de
// PT y AL viene en el fichero como el de cualquier profe (son asignaciones normales); lo
// que no viene, y se mete a mano, es a quién sacan o a quién acompañan.

export const horPeriodos = pgTable('hor_periodos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  academicYear: text('academic_year').notNull(), // '2026-27'
  nombre: text('nombre').notNull(), // 'Ordinario', 'Junio', 'Septiembre'
  fechaInicio: date('fecha_inicio').notNull(),
  fechaFin: date('fecha_fin').notNull(),
  // A mayor prioridad, gana cuando dos periodos se solapan en una fecha. El ordinario va
  // a 0 y puede cubrir el curso entero; junio y septiembre van por encima y le recortan.
  prioridad: integer('prioridad').notNull().default(0),
  esOrdinario: boolean('es_ordinario').notNull().default(false),
  notas: text('notas'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('hor_periodos_year_idx').on(t.academicYear),
  index('hor_periodos_fechas_idx').on(t.fechaInicio, t.fechaFin),
]);

export const horRejillas = pgTable('hor_rejillas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  periodoId: uuid('periodo_id').notNull().references(() => horPeriodos.id),
  nombre: text('nombre').notNull(), // 'Primaria ordinaria', 'Secundaria junio'
  notas: text('notas'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('hor_rejillas_periodo_idx').on(t.periodoId),
]);

// A quién aplica una rejilla. Cuantos más campos rellenos, más específica y más manda:
// todo a null = centro entero · solo etapa = 'EP' · etapa+curso = '1PRI' · +letra = '1PRI A'.
export const horRejillaAmbitos = pgTable('hor_rejilla_ambitos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  rejillaId: uuid('rejilla_id').notNull().references(() => horRejillas.id),
  etapa: text('etapa'), // 'EI' | 'EP' | 'ESO' | 'BACH' | 'CFGM' | 'CFGS'
  curso: text('curso'), // '2ESO'
  letra: text('letra'), // 'B'
}, (t) => [
  index('hor_rejilla_ambitos_rejilla_idx').on(t.rejillaId),
  uniqueIndex('hor_rejilla_ambitos_uq').on(t.rejillaId, t.etapa, t.curso, t.letra),
]);

export const horTramos = pgTable('hor_tramos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  rejillaId: uuid('rejilla_id').notNull().references(() => horRejillas.id),
  diaSemana: integer('dia_semana').notNull(), // 1 = lunes … 5 = viernes
  orden: integer('orden').notNull(), // 1ª, 2ª… incluidos recreos, para que el orden sea el real
  etiqueta: text('etiqueta'), // '1ª', 'Patio', '6ª'
  // Hora de centro en texto 'HH:mm', sin zona horaria — igual que `pun_records.hora`.
  horaInicio: text('hora_inicio').notNull(),
  horaFin: text('hora_fin').notNull(),
  tipo: text('tipo').notNull().default('sesion'), // 'sesion'|'recreo'|'comedor'|'entrada'|'salida'|'otro'
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('hor_tramos_uq').on(t.rejillaId, t.diaSemana, t.orden),
  index('hor_tramos_rejilla_dia_idx').on(t.rejillaId, t.diaSemana),
]);

export const horActividades = pgTable('hor_actividades', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  codigo: text('codigo').notNull().unique(), // 'clase'|'guardia'|'departamento'|'reunion'|…
  nombre: text('nombre').notNull(),
  // Defecto del catálogo; `hor_asignaciones.lectiva` lo pisa cuando toque (hay reuniones
  // que caen en hora lectiva y otras que no).
  lectiva: boolean('lectiva').notNull().default(true),
  // ¿Si el profe falta, hay que cubrir esta hora? Y al revés: la guardia es la hora desde
  // la que se cubre. No la usa el módulo de Sustituciones (docs/32): tiene su propia configuración.
  cubreSustitucion: boolean('cubre_sustitucion').notNull().default(false),
  requiereGrupo: boolean('requiere_grupo').notNull().default(false),
  color: text('color'),
  orden: integer('orden').notNull().default(0),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const horMaterias = pgTable('hor_materias', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  nombre: text('nombre').notNull(),
  abreviatura: text('abreviatura'), // 'GEH' — lo que se pinta en la celda del horario
  etapa: text('etapa'),
  orden: integer('orden').notNull().default(0),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Espacios físicos del centro (aulas, pistas, salas). Nacen porque los horarios traen el
// aula en la celda ('EFI1 - SDOM0 - Poli2') con su propia leyenda de códigos, y porque el
// navegador tiene que poder mirar el horario POR AULA. Hoy el dato es pobre y sucio en el
// origen (tres códigos, 'POLI' y 'Poli2' conviviendo), así que `hor_asignaciones.aula`
// sigue existiendo como texto libre: `espacio_id` es lo que se rellena cuando el código se
// reconoce, y el texto es la red de seguridad para no perder lo que no se reconoce.
export const horEspacios = pgTable('hor_espacios', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  codigo: text('codigo').notNull().unique(), // 'POLI2', 'MUS' — normalizado a mayúsculas
  nombre: text('nombre').notNull(), // 'Polideportivo 2'
  tipo: text('tipo'), // 'aula' | 'pista' | 'sala' | 'laboratorio' | 'otro'
  // ¿Caben varias clases a la vez? En el polideportivo sí: dos grupos haciendo EF en las
  // dos pistas no es un choque, es un martes normal. En un aula, dos clases a la vez SÍ es
  // un error. Por eso el detector de conflictos mira esta columna en vez de suponer que
  // todo espacio es exclusivo.
  admiteSolapes: boolean('admite_solapes').notNull().default(false),
  capacidad: integer('capacidad'),
  notas: text('notas'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const horAsignaciones = pgTable('hor_asignaciones', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  periodoId: uuid('periodo_id').notNull().references(() => horPeriodos.id),
  academicYear: text('academic_year').notNull(),
  actividadId: uuid('actividad_id').notNull().references(() => horActividades.id),
  materiaId: uuid('materia_id').references(() => horMaterias.id), // null: una guardia no tiene materia
  etiqueta: text('etiqueta'), // 'Religión desdoble A', 'Reunión de departamento de Ciencias'
  lectiva: boolean('lectiva'), // null = lo que diga la actividad
  espacioId: uuid('espacio_id').references(() => horEspacios.id),
  aula: text('aula'), // lo que venía en el fichero, aunque no se reconociera
  notas: text('notas'),
  origen: text('origen').notNull().default('manual'), // 'importado' | 'manual'
  importRunId: uuid('import_run_id'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('hor_asignaciones_periodo_idx').on(t.periodoId),
  index('hor_asignaciones_year_idx').on(t.academicYear),
]);

// Grupos por texto (curso + letra), como en todo el repo (edu_tutorias, pun_records…).
// Varias filas = una asignación que junta clases (la optativa de 1ESO A + 1ESO B).
export const horAsignacionGrupos = pgTable('hor_asignacion_grupos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  asignacionId: uuid('asignacion_id').notNull().references(() => horAsignaciones.id),
  curso: text('curso').notNull(),
  letra: text('letra'),
  subgrupo: text('subgrupo'), // desdoble: 'A1', 'Religión', 'Valores'
}, (t) => [
  index('hor_asignacion_grupos_asig_idx').on(t.asignacionId),
  index('hor_asignacion_grupos_clase_idx').on(t.curso, t.letra),
]);

export const horAsignacionProfes = pgTable('hor_asignacion_profes', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  asignacionId: uuid('asignacion_id').notNull().references(() => horAsignaciones.id),
  eduTeacherId: uuid('edu_teacher_id').notNull().references(() => eduTeachers.id),
  rol: text('rol').notNull().default('titular'), // 'titular'|'apoyo'|'pt'|'al'|'practicas'
  // El que responde por esa hora cuando hace falta uno solo (p. ej. el destinatario del
  // aviso de Puntualidad). Los demás siguen ahí, no se pierden.
  principal: boolean('principal').notNull().default(false),
}, (t) => [
  uniqueIndex('hor_asignacion_profes_uq').on(t.asignacionId, t.eduTeacherId),
  index('hor_asignacion_profes_profe_idx').on(t.eduTeacherId),
]);

export const horSesiones = pgTable('hor_sesiones', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  asignacionId: uuid('asignacion_id').notNull().references(() => horAsignaciones.id),
  tramoId: uuid('tramo_id').notNull().references(() => horTramos.id),
  // Desnormalizados desde el tramo: pintar la cuadrícula de una clase no debería
  // necesitar tres joins.
  diaSemana: integer('dia_semana').notNull(),
  orden: integer('orden').notNull(),
  // null = todas las semanas (es lo que hay hoy). Está por si algún día hay ciclo
  // quincenal: es el segundo caso más común en las herramientas de horarios y cuesta
  // una columna nullable ahora frente a una migración entonces.
  semana: text('semana'),
  espacioId: uuid('espacio_id').references(() => horEspacios.id), // pisa el de la asignación
  aula: text('aula'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('hor_sesiones_uq').on(t.asignacionId, t.tramoId),
  index('hor_sesiones_tramo_idx').on(t.tramoId),
]);

// Alumnos concretos atendidos por PT/AL en una asignación. El profe y la hora salen de la
// asignación (que viene del fichero como cualquier otra); esto es lo que NO viene y se
// mete a mano desde orientación. `modalidad` distingue al PT que entra al aula del AL que
// se lleva al alumno fuera, y `sale_de_asignacion_id` dice de qué clase se lo llevan — que
// es la pregunta de verdad ("¿a este alumno siempre le estamos quitando Lengua?").
export const horApoyos = pgTable('hor_apoyos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  asignacionId: uuid('asignacion_id').notNull().references(() => horAsignaciones.id),
  eduStudentId: uuid('edu_student_id').notNull().references(() => eduStudents.id),
  modalidad: text('modalidad').notNull().default('fuera'), // 'dentro' | 'fuera'
  saleDeAsignacionId: uuid('sale_de_asignacion_id').references(() => horAsignaciones.id),
  // Estos apoyos se reorganizan a mitad de curso; con fechas el histórico no se pierde.
  fechaInicio: date('fecha_inicio'),
  fechaFin: date('fecha_fin'),
  notas: text('notas'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('hor_apoyos_asig_idx').on(t.asignacionId),
  index('hor_apoyos_alumno_idx').on(t.eduStudentId),
]);

// Traducción de los códigos del fichero externo a nuestros IDs ('ALP' → un edu_teacher,
// '2ESOB' → curso 2ESO letra B). Aquí vive el 90% del dolor de un importador: con esta
// tabla, la segunda importación y todas las siguientes solo preguntan por los códigos nuevos.
export const horAlias = pgTable('hor_alias', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  tipo: text('tipo').notNull(), // 'profe' | 'materia' | 'grupo' | 'aula'
  codigoExterno: text('codigo_externo').notNull(),
  eduTeacherId: uuid('edu_teacher_id').references(() => eduTeachers.id),
  materiaId: uuid('materia_id').references(() => horMaterias.id),
  espacioId: uuid('espacio_id').references(() => horEspacios.id),
  curso: text('curso'),
  letra: text('letra'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('hor_alias_uq').on(t.tipo, t.codigoExterno),
]);

// Bitácora de importaciones, calcada de edu_sync_runs.
export const horImportRuns = pgTable('hor_import_runs', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  periodoId: uuid('periodo_id').references(() => horPeriodos.id),
  tipo: text('tipo').notNull().default('horarios'), // 'horarios' | 'rejillas'
  filename: text('filename'),
  formato: text('formato'), // 'csv' | 'xls' | 'xlsx'
  quienEmail: text('quien_email'),
  resumen: jsonb('resumen').$type<{
    asignaciones: number;
    sesiones: number;
    profesVinculados: number;
    aliasNuevos: number;
    conflictos: string[];
    errores: string[];
  }>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('hor_import_runs_created_idx').on(t.createdAt),
]);

// ─── Types Horarios ───────────────────────────────────────────────────────────
export type HorPeriodo = typeof horPeriodos.$inferSelect;
export type NewHorPeriodo = typeof horPeriodos.$inferInsert;
export type HorRejilla = typeof horRejillas.$inferSelect;
export type NewHorRejilla = typeof horRejillas.$inferInsert;
export type HorTramo = typeof horTramos.$inferSelect;
export type NewHorTramo = typeof horTramos.$inferInsert;
export type HorActividad = typeof horActividades.$inferSelect;
export type HorMateria = typeof horMaterias.$inferSelect;
export type NewHorMateria = typeof horMaterias.$inferInsert;
export type HorAsignacion = typeof horAsignaciones.$inferSelect;
export type NewHorAsignacion = typeof horAsignaciones.$inferInsert;
export type HorSesion = typeof horSesiones.$inferSelect;
export type NewHorSesion = typeof horSesiones.$inferInsert;
export type HorEspacio = typeof horEspacios.$inferSelect;
export type NewHorEspacio = typeof horEspacios.$inferInsert;
export type HorApoyo = typeof horApoyos.$inferSelect;
export type NewHorApoyo = typeof horApoyos.$inferInsert;

// Calendario de festivos del centro: COMPARTIDO (no es de cada profe), por rangos porque
// Navidad, Fallas y Semana Santa lo son, y meterlos día a día es garantizar que alguien se
// deje uno. Lo usa "Mi horario" para no crear eventos en días sin clase, y algún día también
// el navegador para pintarlos. El primero que los mete los deja puestos para el resto del
// claustro — no hay "mis festivos", son los del centro.
export const horFestivos = pgTable('hor_festivos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  academicYear: text('academic_year').notNull(),
  nombre: text('nombre').notNull(), // 'Navidad', '9 d\'Octubre', 'Fallas'
  fechaInicio: date('fecha_inicio').notNull(),
  fechaFin: date('fecha_fin').notNull(), // igual a fechaInicio si es un solo día
  tipo: text('tipo').notNull().default('festivo'), // 'festivo' | 'vacaciones' | 'no_lectivo'
  notas: text('notas'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('hor_festivos_year_idx').on(t.academicYear),
  index('hor_festivos_fechas_idx').on(t.fechaInicio, t.fechaFin),
]);

export type HorFestivo = typeof horFestivos.$inferSelect;
export type NewHorFestivo = typeof horFestivos.$inferInsert;

// El cuadro «HORARIO SUSTITUCIONES» del .docx de horarios: quién está para sustituir a cada hora
// (docs/32, decisión 21). Es parte del horario de su periodo: se rehace con cada importación,
// como las sesiones. `texto` guarda lo que ponía la celda, case o no con un profe.
export const horCuadroSustituciones = pgTable('hor_cuadro_sustituciones', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  periodoId: uuid('periodo_id').notNull().references(() => horPeriodos.id),
  diaSemana: integer('dia_semana').notNull(), // 1 = lunes … 5 = viernes
  horaInicio: text('hora_inicio').notNull(),
  horaFin: text('hora_fin').notNull(),
  eduTeacherId: uuid('edu_teacher_id').references(() => eduTeachers.id), // null = el texto no casa con nadie
  texto: text('texto').notNull(),
  importRunId: uuid('import_run_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('hor_cuadro_sustituciones_idx').on(t.periodoId, t.diaSemana),
]);

// ─── Sustituciones (prefijo sust_) ─────────────────────────────────────────────
// Ficha: docs/32-sustituciones.md. Cuando un profe falta unas horas o unos días, quién entra
// en cada una de sus clases. No confundir con las Coberturas por baja (`edu_sustituciones`).
// Todo es FOTO: una reimportación de horarios borra y rehace `hor_sesiones`, así que cada hora
// guarda fecha, tramo, grupos, materia, aula y nombres, y `hor_sesion_id` va sin FK.

// Una ausencia: un profe, de tal a tal fecha, un motivo. Las horas, en sust_sesiones. No se
// borra nunca: se anula (deja de contar). Sin unicidad (profe, fecha) a propósito: dos ausencias
// del mismo profe pueden caer el mismo día si no se solapan en horas (lo comprueba el servidor).
export const sustAusencias = pgTable('sust_ausencias', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  academicYear: text('academic_year').notNull(),
  desde: date('desde').notNull(),
  hasta: date('hasta').notNull(), // = desde si es un día
  profeId: uuid('profe_id').notNull().references(() => eduTeachers.id),
  profeNombre: text('profe_nombre').notNull(),
  etapa: text('etapa').notNull().default('EP'), // 'EI' | 'EP' | 'ESO', etapa a la que pertenece la ausencia
  salidaId: uuid('salida_id').references((): AnyPgColumn => sustSalidas.id), // la de un acompañante de una salida
  avisarAusente: boolean('avisar_ausente').notNull().default(true),
  // 'actividad_escolar'|'medico'|'medico_familiar'|'enfermedad_leve'|'baja'|'otros'. Dato de
  // salud en casi todos: NUNCA sale en un correo, en «Mis sustituciones» ni en un log.
  motivo: text('motivo').notNull(),
  nota: text('nota'), // detalle de «Otros» u observación interna; tampoco va en correos
  indicaciones: text('indicaciones'), // qué hace la clase: SÍ va al sustituto
  estado: text('estado').notNull().default('confirmada'), // 'confirmada' | 'anulada'
  creadaPorEmail: text('creada_por_email').notNull(),
  anuladaPorEmail: text('anulada_por_email'),
  anuladaAt: timestamp('anulada_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('sust_ausencias_fechas_idx').on(t.desde, t.hasta),
  index('sust_ausencias_profe_idx').on(t.profeId, t.desde),
  index('sust_ausencias_year_idx').on(t.academicYear),
  index('sust_ausencias_etapa_fechas_idx').on(t.etapa, t.desde, t.hasta),
]);

// Cada hora de cada día de la ausencia, con su foto. Es lo que se cuenta.
export const sustSesiones = pgTable('sust_sesiones', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  ausenciaId: uuid('ausencia_id').notNull().references(() => sustAusencias.id),
  fecha: date('fecha').notNull(),
  horSesionId: uuid('hor_sesion_id'), // SIN FK: los imports rehacen hor_sesiones
  tramo: text('tramo'), // '3ª'
  horaInicio: text('hora_inicio').notNull(), // 'HH:mm', como hor_tramos
  horaFin: text('hora_fin').notNull(),
  grupos: text('grupos'), // '2º B' o '3 años A, 3 años B', ya formateado
  materia: text('materia'),
  aula: text('aula'),
  actividad: text('actividad'),
  hayQueCubrir: boolean('hay_que_cubrir').notNull(),
  sustitutoId: uuid('sustituto_id').references(() => eduTeachers.id), // null = sin cubrir (o no hace falta)
  sustitutoNombre: text('sustituto_nombre'),
  sustitutoEmail: text('sustituto_email'),
  sustitutoHoraInicio: text('sustituto_hora_inicio'),
  sustitutoHoraFin: text('sustituto_hora_fin'),
  sustituto2Id: uuid('sustituto_2_id').references(() => eduTeachers.id),
  sustituto2Nombre: text('sustituto_2_nombre'),
  sustituto2Email: text('sustituto_2_email'),
  sustituto2HoraInicio: text('sustituto_2_hora_inicio'),
  sustituto2HoraFin: text('sustituto_2_hora_fin'),
  nivel: text('nivel'), // 'en_aula'|'guardia'|'codocencia'|…|'otras'|'libre'|'manual'
  disponibilidad: text('disponibilidad'), // con la que se eligió: 'si'|'si_hace_falta'|'urgencia'|'no'
  avisoEstado: text('aviso_estado').notNull().default('no'), // 'no'|'enviado'|'error'
  avisoProgramadoPara: timestamp('aviso_programado_para'),
  avisoEnviadoAt: timestamp('aviso_enviado_at'),
  avisoError: text('aviso_error'),
  confirmacionToken: uuid('confirmacion_token'),
  confirmacionEstado: text('confirmacion_estado').notNull().default('pendiente'), // 'pendiente' | 'confirmada'
  confirmacionAt: timestamp('confirmacion_at'),
  confirmacion2Token: uuid('confirmacion_2_token'),
  confirmacion2Estado: text('confirmacion_2_estado').notNull().default('pendiente'),
  confirmacion2At: timestamp('confirmacion_2_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('sust_sesiones_ausencia_idx').on(t.ausenciaId),
  index('sust_sesiones_sustituto_idx').on(t.sustitutoId, t.fecha),
  index('sust_sesiones_fecha_idx').on(t.fecha),
  index('sust_sesiones_confirmacion_token_idx').on(t.confirmacionToken),
]);

// Los retoques a mano de la disponibilidad (decisión 15). Lo que no está aquí sale del horario.
// Por día + horas, no por id de tramo (como ora_disponibilidad): reimportar no lo borra.
export const sustDisponibilidad = pgTable('sust_disponibilidad', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  profeId: uuid('profe_id').notNull().references(() => eduTeachers.id),
  academicYear: text('academic_year').notNull(),
  diaSemana: integer('dia_semana').notNull(), // 1-5
  horaInicio: text('hora_inicio').notNull(),
  horaFin: text('hora_fin').notNull(),
  estado: text('estado').notNull(), // 'si'|'si_hace_falta'|'urgencia'|'no'
  nota: text('nota'),
  updatedByEmail: text('updated_by_email'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  // Con la hora de fin: quien da en dos etapas tiene franjas que empiezan igual y acaban distinto.
  uniqueIndex('sust_disponibilidad_franja_uq').on(t.profeId, t.academicYear, t.diaSemana, t.horaInicio, t.horaFin),
]);

// Un informe mensual mandado (idempotencia del cron del día 1).
export const sustInformes = pgTable('sust_informes', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  mes: text('mes').notNull().unique(), // '2026-10'
  destinatarios: jsonb('destinatarios').$type<string[]>().notNull().default([]),
  resumen: jsonb('resumen').$type<Record<string, unknown>>(),
  enviadoAt: timestamp('enviado_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sustEnvios = pgTable('sust_envios', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  ausenciaId: uuid('ausencia_id').notNull().references(() => sustAusencias.id),
  sesionesIds: text('sesiones_ids').array().notNull().default([]),
  destinatario: text('destinatario').notNull(),
  tipo: text('tipo').notNull(),
  asunto: text('asunto').notNull(),
  html: text('html').notNull(),
  replyTo: text('reply_to'),
  programadoPara: timestamp('programado_para').notNull(),
  // pendiente (lo guardamos nosotros: aún no está en Resend) | programado (en Resend, con `resend_id`,
  // que lo manda a su hora sin cron) | enviando | enviado | error | cancelado
  estado: text('estado').notNull().default('pendiente'),
  resendId: text('resend_id'),
  error: text('error'),
  enviadoAt: timestamp('enviado_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Una salida (decisión 25): unos grupos fuera un día, entero (horas a null) o unas horas. Libera a
// quien les da clase esas horas y hace faltar a los acompañantes (ausencias con `salida_id`).
export const sustSalidas = pgTable('sust_salidas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  academicYear: text('academic_year').notNull(),
  fecha: date('fecha').notNull(),
  horaInicio: text('hora_inicio'),
  horaFin: text('hora_fin'),
  grupos: jsonb('grupos').$type<{ curso: string; letra: string | null; etiqueta: string }[]>().notNull().default([]),
  acompanantes: jsonb('acompanantes').$type<{ id: string; nombre: string }[]>().notNull().default([]),
  descripcion: text('descripcion').notNull(),
  // Importada del módulo Salidas y pagos (para no ofrecerla otra vez).
  salTripId: uuid('sal_trip_id').references(() => salTrips.id),
  estado: text('estado').notNull().default('activa'), // 'activa' | 'anulada'
  creadaPorEmail: text('creada_por_email').notNull(),
  anuladaPorEmail: text('anulada_por_email'),
  anuladaAt: timestamp('anulada_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [index('sust_salidas_fecha_idx').on(t.fecha)]);

export type SustSalida = typeof sustSalidas.$inferSelect;
export type SustAusencia = typeof sustAusencias.$inferSelect;
export type SustSesion = typeof sustSesiones.$inferSelect;
export type NewSustSesion = typeof sustSesiones.$inferInsert;
export type SustDisponibilidad = typeof sustDisponibilidad.$inferSelect;

// ─── Tool: Mi horario (prefijo mih_) ───────────────────────────────────────────
//
// Módulo pequeño y personal: cada profe ve SOLO lo suyo y se lo lleva a su Google Calendar.
// No tiene datos de horario propios — todo sale de `hor_*` — solo dos cosas que son de cada
// persona: cómo quiere que se llamen sus eventos, y el registro de qué se exportó para poder
// deshacerlo. Ver docs/20-mi-horario.md.

export const mihPreferencias = pgTable('mih_preferencias', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  eduTeacherId: uuid('edu_teacher_id').notNull().unique().references(() => eduTeachers.id),
  plantillaTitulo: text('plantilla_titulo').notNull().default('{emoji} {abrev} · {clase}'),
  plantillaDescripcion: text('plantilla_descripcion'),
  // Emoji por clave: 'materia:<id>' o 'actividad:<codigo>'. Empieza vacío; la pantalla
  // propone los del centro (ver EMOJIS_POR_DEFECTO en mihorario.ts) y esto guarda solo lo
  // que la persona ha CAMBIADO respecto a esa propuesta — igual que auth_users con los
  // módulos extra/bloqueados: la propuesta del centro puede mejorar sin pisar lo que alguien
  // ya eligió a mano.
  emojis: jsonb('emojis').$type<Record<string, string>>().notNull().default({}),
  // Abreviatura por clave (mismas claves que `emojis`). Solo lo que la persona ha cambiado:
  // sin entrada, sale la de la materia (o la generada por respaldo).
  abreviaturas: jsonb('abreviaturas').$type<Record<string, string>>().notNull().default({}),
  // Color del evento en Google Calendar por clave (mismas claves que `emojis`): el `colorId`
  // '1'..'11' de la paleta de eventos de Google. Solo lo que la persona ha cambiado; sin
  // entrada, se propone el más parecido al de la rejilla (ver colorIdsPorDefecto).
  colores: jsonb('colores').$type<Record<string, string>>().notNull().default({}),
  // Qué tramo del curso se exporta: 'sep-jun' (septiembre a junio) o 'oct-may' (octubre a
  // mayo). Se cruza con las fechas del periodo: nunca las amplía.
  rangoCurso: text('rango_curso').notNull().default('sep-jun'),
  calendarioGoogleId: text('calendario_google_id'), // null = el calendario principal
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export type MihPreferencias = typeof mihPreferencias.$inferSelect;
export type NewMihPreferencias = typeof mihPreferencias.$inferInsert;

// Bitácora de qué se exportó, para poder deshacer sin tocar lo que la persona haya puesto a
// mano en su calendario: cada evento creado se marca con `origen` (ver mihorario-google.ts)
// y esta fila es la que dice "esto es lo tuyo de este periodo, se puede borrar limpio".
export const mihExportaciones = pgTable('mih_exportaciones', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  eduTeacherId: uuid('edu_teacher_id').notNull().references(() => eduTeachers.id),
  periodoId: uuid('periodo_id').notNull().references(() => horPeriodos.id),
  calendarioGoogleId: text('calendario_google_id').notNull(),
  eventosCreados: integer('eventos_creados').notNull().default(0),
  // null = exportó SU horario. Con valor: exportó el horario de este profe, al que sustituye
  // (docs/02-integracion-educamos.md → Coberturas por baja). Va aparte para que reexportar uno no borre el otro.
  deProfeId: uuid('de_profe_id').references(() => eduTeachers.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('mih_exportaciones_profe_idx').on(t.eduTeacherId, t.periodoId),
]);

export type MihExportacion = typeof mihExportaciones.$inferSelect;
export type NewMihExportacion = typeof mihExportaciones.$inferInsert;

// Asignaturas por curso para el cuaderno de tutor. Salen del horario (`hor_materias` vía
// `hor_asignaciones`) con un botón, y a partir de ahí se editan a mano: el horario dice
// "Valencià: Llengua i Literatura" y en una hoja impresa cabe "Valencià".
//
// El CÓDIGO de una asignatura (`<<asignatura1>>`, `<<asignatura2>>`…) es su POSICIÓN dentro
// del curso, no un id: la plantilla es la misma para todos los cursos y cada clase rellena
// las suyas. Por eso `orden` es lo único que decide qué sale en cada hueco.
export const cuadAsignaturas = pgTable('cuad_asignaturas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  academicYear: text('academic_year').notNull(),
  curso: text('curso').notNull(), // '2ESO', '1PRI'… (sin letra: son del curso, no de la clase)
  nombre: text('nombre').notNull(), // el nombre largo, tal cual viene del horario
  nombreCorto: text('nombre_corto'), // 'Mates' — si está, es lo que sale en las hojas
  orden: integer('orden').notNull().default(1),
  // De dónde salió, para que "traer del horario" no pise lo que se editó a mano.
  horMateriaId: uuid('hor_materia_id').references(() => horMaterias.id, { onDelete: 'set null' }),
  origen: text('origen').notNull().default('manual'), // 'horario' | 'manual'
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('cuad_asignaturas_curso_idx').on(t.academicYear, t.curso, t.orden),
]);

export type CuadAsignatura = typeof cuadAsignaturas.$inferSelect;
export type NewCuadAsignatura = typeof cuadAsignaturas.$inferInsert;

// ─── AUTOASM (prefijo asm_) ───────────────────────────────────────────────────
//
// El módulo trabaja en el navegador y no guarda ningún export en la base de datos (ver
// docs/19-autoasm.md). Lo único que sí vive aquí son DOS cosas que tienen que sobrevivir
// al navegador de quien lo prepare:
//
//   1. El **histórico de entregas**: qué día se generó el fichero y si se llegó a subir a
//      Apple School Manager, a mano o por FTP. Sin nombres ni NIAs: solo recuentos.
//   2. La **configuración del FTP**, con la contraseña cifrada (nunca en claro, ver
//      `src/lib/cripto.ts`), para no tener que pedirla cada septiembre.

export const asmEntregas = pgTable('asm_entregas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  academicYear: text('academic_year').notNull(),
  // 'descargado' = se generó el ZIP y ahí se quedó · 'ftp' = lo subió el módulo ·
  // 'manual' = lo subió una persona a mano y lo marcó aquí.
  modo: text('modo').notNull().default('descargado'),
  estado: text('estado').notNull().default('ok'), // 'ok' | 'error'
  quien: text('quien'), // correo de quien lo hizo
  desdeCurso: text('desde_curso'), // alcance del alumnado en esa entrega ('6PRI', null = todo)
  // Recuentos del ZIP: sirven para el histórico y para no tener que guardar los ficheros.
  alumnos: integer('alumnos').notNull().default(0),
  profes: integer('profes').notNull().default(0),
  cursos: integer('cursos').notNull().default(0),
  clases: integer('clases').notNull().default(0),
  matriculas: integer('matriculas').notNull().default(0),
  errores: integer('errores').notNull().default(0),
  avisos: integer('avisos').notNull().default(0),
  fichero: text('fichero'), // nombre del ZIP generado
  destino: text('destino'), // host y carpeta, si se subió por FTP
  detalle: text('detalle'), // notas o el error, si lo hubo
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('asm_entregas_year_idx').on(t.academicYear, t.createdAt),
]);

export const asmFtpConfig = pgTable('asm_ftp_config', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  protocolo: text('protocolo').notNull().default('ftps'), // 'ftps' | 'ftp' | 'sftp'
  host: text('host').notNull(),
  puerto: integer('puerto'),
  usuario: text('usuario').notNull(),
  // AES-256-GCM (ver src/lib/cripto.ts). Nunca sale de aquí hacia el navegador.
  passwordCifrada: text('password_cifrada').notNull(),
  ruta: text('ruta').notNull().default('/'), // carpeta remota donde deja los CSV
  notas: text('notas'),
  actualizadoPor: text('actualizado_por'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Lo que se ha escrito A MANO en un fichero de ASM y tiene que sobrevivir al siguiente
// "traer del centro". Está en Neon y no en el borrador del navegador justo por eso: el
// sync rehace las filas de quien está en `edu_*`, y estos ajustes se re-aplican después
// (ver `aplicarAjustes`). Una fila por campo tocado; `valor` vacío = "déjalo en blanco".
// Nada personal que no esté ya en la BBDD central: es el mismo dato, corregido.
export const asmAjustes = pgTable('asm_ajustes', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  archivo: text('archivo').notNull(), // 'students' | 'staff' | 'classes' | 'courses' | 'locations'
  clave: text('clave').notNull(), // person_id | class_id | course_id | location_id
  campo: text('campo').notNull(), // 'email_address', 'first_name'…
  valor: text('valor').notNull().default(''),
  quien: text('quien'), // correo de quien lo fijó
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('asm_ajustes_uq').on(t.archivo, t.clave, t.campo),
]);

export type AsmEntrega = typeof asmEntregas.$inferSelect;
export type NewAsmEntrega = typeof asmEntregas.$inferInsert;
export type AsmFtpConfig = typeof asmFtpConfig.$inferSelect;
export type AsmAjuste = typeof asmAjustes.$inferSelect;

// ─── Venta de materiales (prefijo mat_, dentro de Alumnado) ───────────────────
// Ficha: docs/21-alumnado.md (fase 3). Secretaría, dirección y TIC crean «materiales» (la
// agenda, la bata, el cuaderno de 3º…) y cada uno es una COLUMNA de la vista de Alumnado para
// las clases a las que va dirigido. No se crean columnas en Postgres por material: un material
// es una fila de `mat_materiales` y su estado por alumno una fila de `mat_estados`.
//
// `destinos` dice a quién va: una etapa entera, un curso entero o clases sueltas, mezclables
// (`aplicaMaterial` en src/lib/alumnado.ts). Se guarda la regla y no la lista de alumnos, así
// que una alta de mitad de curso en 3ºA ya tiene su casilla sin tocar nada.
export const matMateriales = pgTable('mat_materiales', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  academicYear: text('academic_year').notNull(),
  nombre: text('nombre').notNull(),
  importe: numeric('importe', { precision: 8, scale: 2 }), // informativo; puede no tenerlo
  notas: text('notas'),
  destinos: jsonb('destinos')
    .$type<({ tipo: 'etapa'; etapa: string } | { tipo: 'curso'; curso: string } | { tipo: 'clase'; curso: string; letra: string | null })[]>()
    .notNull(),
  activo: boolean('activo').notNull().default(true), // archivado = false; nunca se borra con estados
  createdAt: timestamp('created_at').defaultNow().notNull(),
  createdBy: text('created_by'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Estado de pago de un material para un alumno. Sin fila (o `estado` null) = «—», no hay
// información todavía. `becado` solo lo ven dirección, secretaría, orientación y TIC: al
// resto del claustro se le manda como `pagado` (`estadoVisible`), porque para un tutor lo
// único que importa es que el alumno tiene su material.
export const matEstados = pgTable('mat_estados', {
  materialId: uuid('material_id').notNull().references(() => matMateriales.id, { onDelete: 'cascade' }),
  eduStudentId: uuid('edu_student_id').notNull().references(() => eduStudents.id),
  estado: text('estado'), // 'pagado' | 'no' | 'becado' | 'no_aplica' | null
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  updatedBy: text('updated_by'),
}, (t) => [
  uniqueIndex('mat_estados_material_alumno_idx').on(t.materialId, t.eduStudentId),
]);

// ─── Tareas de la plataforma (prefijo tar_) ───────────────────────────────────
// Ficha: docs/23-tareas.md. El cuaderno de bitácora del propio desarrollo: fallitos de una
// línea que alguien ve en una pantalla, e ideas de módulos nuevos con su descripción y su
// checklist. Se apunta desde el botón flotante de /gestion y se lleva en /gestion/tareas.
//
// Una sola tabla para los dos tipos a propósito: el día que esto sea un kanban, las
// columnas son `estado` y los dos tipos de tarjeta conviven en el mismo tablero.
export const tarTareas = pgTable('tar_tareas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  tipo: text('tipo').notNull(), // 'fallo' | 'modulo'
  titulo: text('titulo').notNull(), // el fallito entero, o el nombre del módulo nuevo
  modulo: text('modulo'), // fallo: clave de MODULES o null = la plataforma en general
  descripcion: text('descripcion'), // módulo: definición funcional
  checklist: jsonb('checklist').$type<{ id: string; texto: string; hecho: boolean }[]>().notNull().default([]),
  estado: text('estado').notNull().default('pendiente'), // 'pendiente' | 'en_curso' | 'hecho' | 'descartado'
  ruta: text('ruta'), // pantalla desde la que se apuntó (/gestion/puntualidad/registros)
  createdBy: text('created_by'), // email
  createdByNombre: text('created_by_nombre'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  hechoAt: timestamp('hecho_at'),
}, (t) => [
  index('tar_tareas_estado_idx').on(t.estado),
  index('tar_tareas_created_by_idx').on(t.createdBy),
]);
export type TarTarea = typeof tarTareas.$inferSelect;

// ─── Números del cole (prefijo num_) ──────────────────────────────────────────
// Ficha: docs/24-numeros.md. La pantalla de hoy no tiene tablas: se calcula al abrir. Esto es
// solo el HISTÓRICO: una foto de todos los recuentos por clase, el día 1 de cada mes (cron) o
// cuando alguien la pide. Solo recuentos, nunca personas, así que una foto no arrastra datos
// personales. `datos` es el `DatosNumeros` de `src/lib/numeros.ts` tal cual, sin recortar
// por permisos (se recorta al leerlo), y `version` dice con qué formato se guardó.
export const numFotos = pgTable('num_fotos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  tomadaAt: timestamp('tomada_at').defaultNow().notNull(),
  academicYear: text('academic_year').notNull(),
  origen: text('origen').notNull(), // 'mensual' (cron) | 'manual'
  nota: text('nota'),
  version: integer('version').notNull().default(1),
  datos: jsonb('datos').notNull(),
  creadaPor: text('creada_por'), // correo, o 'cron'
}, (t) => [
  index('num_fotos_tomada_idx').on(t.tomadaAt),
]);
export type NumFoto = typeof numFotos.$inferSelect;

// ─── Oratorios, Godly Play y Talleres (prefijo ora_) ────────────────────────────────────
// Ficha: docs/26-oratorios.md. Un profe se lleva a (media) clase un rato en la hora de otro
// profe. Genérico por dentro: un TIPO de momento (oratorio, Godly Play, mañana un taller) con
// su objetivo por clase, su calendario de Google y su texto de correo.

export const oraTipos = pgTable('ora_tipos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  codigo: text('codigo').notNull().unique(), // 'oratorio' | 'godly' | …
  nombre: text('nombre').notNull(), // 'Oratorio' — va en el título del evento
  nombreCorreo: text('nombre_correo').notNull(), // 'oratorio' — «un momento de oratorio»
  emoji: text('emoji').notNull().default('🙏'),
  calendarioId: text('calendario_id'), // calendario compartido de Google donde va el evento
  // Objetivo POR CLASE: `cantidad` sesiones cada `frecuencia` ('mes' | 'trimestre' | 'curso').
  frecuencia: text('frecuencia').notNull().default('mes'),
  cantidad: integer('cantidad').notNull().default(1),
  // A qué clases va: `clases` (claves 'curso|letra') manda si está; si es null, todas las de
  // `etapas` sacadas del alumnado activo, con el PDC dentro.
  etapas: jsonb('etapas').$type<string[]>().notNull().default([]),
  clases: jsonb('clases').$type<string[]>(),
  textoCorreo: text('texto_correo'), // párrafo extra del correo («Será primero la mitad…»)
  avisoDias: integer('aviso_dias').notNull().default(7), // aviso programado N días antes
  // Revisar que ninguna sesión del abanico se repita en la vida escolar del alumno.
  sinRepetir: boolean('sin_repetir').notNull().default(true),
  orden: integer('orden').notNull().default(0),
  activo: boolean('activo').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
export type OraTipo = typeof oraTipos.$inferSelect;

// El abanico de SESIONES de cada tipo: lo que se hace en el momento (no confundir con
// `ora_sesiones`, los momentos planificados). Una sesión del abanico se puede hacer en muchos
// momentos, y la regla es que un alumno no vea la misma dos veces en su vida escolar.
export const oraCatalogo = pgTable('ora_catalogo', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  tipoId: uuid('tipo_id').notNull().references(() => oraTipos.id),
  nombre: text('nombre').notNull(),
  enlace: text('enlace'), // al documento donde está escrita; solo http(s)
  // Curso en que se hizo ('2024-25'); null = aún no. Las de cursos anteriores cuentan como
  // vistas por los niveles de `cursos` aunque no estén planificadas en la app.
  academicYear: text('academic_year'),
  cursos: jsonb('cursos').$type<string[]>(), // niveles ('1ESO'…); null = todos los del tipo
  orden: integer('orden').notNull().default(0),
  activo: boolean('activo').notNull().default(true),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('ora_catalogo_tipo_idx').on(t.tipoId),
]);
export type OraCatalogo = typeof oraCatalogo.$inferSelect;

// Una fila por curso: los trimestres (para el objetivo y los recuentos) y si el claustro
// puede entrar a ver lo suyo (`oratorios-ver`).
export const oraAjustes = pgTable('ora_ajustes', {
  academicYear: text('academic_year').primaryKey(),
  trimestres: jsonb('trimestres').$type<{ inicio: string; fin: string }[]>().notNull().default([]),
  accesoComun: boolean('acceso_comun').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  updatedBy: text('updated_by'),
});

// Cómo sale el evento de Google Calendar de las sesiones que lleva cada persona (se escribe
// suplantándola). Una fila por persona; sin fila, los valores por defecto (todo a `false`).
// Ver docs/26-oratorios.md → «Qué le llega al profe y cuándo».
export const oraPreferencias = pgTable('ora_preferencias', {
  email: text('email').primaryKey(), // en minúsculas
  // Invitarse a sí mismo al evento. Casi nunca hace falta: el evento ya vive en el calendario
  // compartido que esa persona ve, y invitarse lo duplica en su calendario personal.
  invitarme: boolean('invitarme').notNull().default(false),
  // Que Google mande SU correo de invitación/cambio/cancelación al profe: con esa invitación el
  // profe confirma con un clic. Por defecto sí; al confirmar se puede elegir «solo confirmar».
  avisoGoogle: boolean('aviso_google').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Huecos de cada responsable en la semana tipo. Por día + horas (no por id de tramo):
// reimportar horarios regenera los tramos y esto no se tiene que perder.
export const oraDisponibilidad = pgTable('ora_disponibilidad', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  responsableEmail: text('responsable_email').notNull(),
  diaSemana: integer('dia_semana').notNull(), // 1 = lunes … 5 = viernes
  horaInicio: text('hora_inicio').notNull(), // 'HH:MM'
  horaFin: text('hora_fin').notNull(),
  nivel: text('nivel').notNull(), // 'optima' | 'alternativa' | 'ultima'
  cursos: jsonb('cursos').$type<string[]>(), // para qué niveles ('1PRI'…); null = todos
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('ora_disponibilidad_uq').on(t.responsableEmail, t.diaSemana, t.horaInicio),
]);

export interface EntradaHistorialOra {
  at: string;
  por: string;
  que: string;
  fecha?: string;
  horaInicio?: string;
  horaFin?: string;
}

export const oraSesiones = pgTable('ora_sesiones', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  tipoId: uuid('tipo_id').notNull().references(() => oraTipos.id),
  academicYear: text('academic_year').notNull(),
  curso: text('curso').notNull(),
  letra: text('letra'),
  // Otras clases que se juntan en este mismo momento (3º PDC + 4º PDC, dos grupos en una sola
  // hora). `curso`/`letra` es la principal; cuentan para el objetivo de TODAS, pero hay un solo
  // evento, un solo aviso y los profes afectados de todas. Vacío = una clase.
  juntas: jsonb('juntas').$type<{ curso: string; letra: string | null }[]>().notNull().default([]),
  numero: integer('numero').notNull(), // «Sesión 2» de esa clase y tipo en el curso
  // Qué sesión del abanico (`ora_catalogo`) se hace en este momento; null = sin elegir.
  catalogoId: uuid('catalogo_id').references(() => oraCatalogo.id),
  fecha: date('fecha').notNull(),
  horaInicio: text('hora_inicio').notNull(),
  horaFin: text('hora_fin').notNull(),
  responsableEmail: text('responsable_email').notNull(), // quien lo lleva e invita
  responsableNombre: text('responsable_nombre'),
  // El profe al que se le quita la hora. Materia y nombre, de FOTO: el horario puede cambiar
  // y la sesión tiene que seguir diciendo a quién se avisó.
  profeId: uuid('profe_id').references(() => eduTeachers.id),
  profeNombre: text('profe_nombre'),
  materia: text('materia'),
  // TODOS los profes que pierden esa hora (el primero es `profeId`): en un desdoble o una
  // optativa conjunta son varios, y a todos se les invita y se les avisa.
  profes: jsonb('profes').$type<{ id: string; nombre: string; materia: string | null; sinMolestia?: boolean }[]>().notNull().default([]),
  estado: text('estado').notNull().default('borrador'), // 'borrador'|'confirmado'|'reprogramar'|'anulado'
  avisoEstado: text('aviso_estado').notNull().default('no'), // 'no'|'pendiente'|'programado'|'enviado'
  avisoTipo: text('aviso_tipo').notNull().default('aviso'), // 'aviso'|'cambio'|'anulacion'
  avisoProgramadoPara: date('aviso_programado_para'),
  avisoEnviadoAt: timestamp('aviso_enviado_at'),
  avisoManual: boolean('aviso_manual').notNull().default(false), // «se lo he dicho en persona»
  avisoError: text('aviso_error'),
  googleEventId: text('google_event_id'),
  googleCalendarId: text('google_calendar_id'),
  calendarioError: text('calendario_error'),
  // Lo que ha contestado el profe al evento de Google ('accepted' | 'declined' | 'tentative' |
  // 'needsAction'); null = no se sabe (sin evento, sin invitado o aún sin leer). Se lee de
  // Calendar, no se escribe a mano: un check verde aquí es que el profe ha pulsado «Sí».
  respuestaProfe: text('respuesta_profe'),
  respuestaAt: timestamp('respuesta_at'),
  notas: text('notas'),
  // Cada cambio de fecha y cada aviso enviado (con la fecha que se avisó: es el «antes» del
  // correo de cambio).
  historial: jsonb('historial').$type<EntradaHistorialOra[]>().notNull().default([]),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('ora_sesiones_year_idx').on(t.academicYear, t.tipoId),
  index('ora_sesiones_fecha_idx').on(t.fecha),
  index('ora_sesiones_profe_idx').on(t.profeId),
  index('ora_sesiones_aviso_idx').on(t.avisoEstado, t.avisoProgramadoPara),
  index('ora_sesiones_catalogo_idx').on(t.catalogoId),
]);
export type OraSesion = typeof oraSesiones.$inferSelect;

// ─── Calendarios del dominio (prefijo cal_) ───────────────────────────────────
// Ficha: docs/25-calendarios.md. El inventario de los calendarios SECUNDARIOS del dominio
// (cada clase de Classroom crea uno) para ver de quién son, si tienen eventos y borrarlos en
// bloque. Es una FOTO: la rellena el escaneo (Classroom + calendarList de cada usuario) y se
// puede rehacer cuando se quiera. Las filas no se borran nunca: un calendario borrado se
// queda con `borrado_at`, que es el registro de quién se lo llevó y cuándo.
export const calCalendarios = pgTable('cal_calendarios', {
  id: text('id').primaryKey(), // el id de Google Calendar (c_classroom…@group.calendar.google.com)
  nombre: text('nombre'),
  descripcion: text('descripcion'),
  esClassroom: boolean('es_classroom').notNull().default(false),
  // La clase de Classroom de la que sale, si se ha encontrado en courses.list
  courseId: text('course_id'),
  courseNombre: text('course_nombre'),
  courseSeccion: text('course_seccion'),
  courseEstado: text('course_estado'), // ACTIVE | ARCHIVED | PROVISIONED | DECLINED | SUSPENDED
  courseCreadoAt: timestamp('course_creado_at'),
  courseOwnerEmail: text('course_owner_email'),
  courseVistoAt: timestamp('course_visto_at'), // último escaneo en que la clase seguía existiendo
  // Eventos (el último recuento)
  eventos: integer('eventos'),
  eventosFuturos: integer('eventos_futuros'),
  primerEventoAt: timestamp('primer_evento_at'),
  ultimoEventoAt: timestamp('ultimo_evento_at'),
  eventosContadosAt: timestamp('eventos_contados_at'),
  eventosError: text('eventos_error'),
  vistoAt: timestamp('visto_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  // Borrado (nunca se borra la fila)
  borradoAt: timestamp('borrado_at'),
  borradoPor: text('borrado_por'),
  borradoComo: text('borrado_como'), // buzón suplantado que lo borró
  borradoError: text('borrado_error'), // último intento fallido, si lo hubo
}, (t) => [
  index('cal_calendarios_borrado_idx').on(t.borradoAt),
  index('cal_calendarios_course_idx').on(t.courseId),
]);
export type CalCalendario = typeof calCalendarios.$inferSelect;

// Quién tiene cada calendario en su lista y con qué permiso. Sirve para dos cosas: contar a
// cuánta gente le sale y saber a quién suplantar para borrarlo (el `owner`).
export const calSuscripciones = pgTable('cal_suscripciones', {
  calendarId: text('calendar_id').notNull(),
  email: text('email').notNull(),
  rol: text('rol').notNull(), // owner | writer | reader | freeBusyReader
  vistoAt: timestamp('visto_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('cal_suscripciones_pk').on(t.calendarId, t.email),
  index('cal_suscripciones_email_idx').on(t.email),
]);
export type CalSuscripcion = typeof calSuscripciones.$inferSelect;

// Las clases de Classroom del dominio (todas, tengan calendario o no), para poder borrar las
// de hace años. Misma idea que cal_calendarios: foto del último escaneo, y las filas no se
// borran nunca — una clase borrada se queda con `borrado_at`.
export const calClases = pgTable('cal_clases', {
  id: text('id').primaryKey(), // courseId de Classroom
  nombre: text('nombre'),
  seccion: text('seccion'),
  estado: text('estado'), // ACTIVE | ARCHIVED | PROVISIONED | DECLINED | SUSPENDED | DESAPARECIDA
  creadaAt: timestamp('creada_at'),
  actualizadaAt: timestamp('actualizada_at'),
  ownerEmail: text('owner_email'),
  calendarId: text('calendar_id'),
  enlace: text('enlace'), // alternateLink: la clase en la web de Classroom
  vistoAt: timestamp('visto_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  borradoAt: timestamp('borrado_at'),
  borradoPor: text('borrado_por'),
  borradoError: text('borrado_error'),
}, (t) => [
  index('cal_clases_borrado_idx').on(t.borradoAt),
]);
export type CalClase = typeof calClases.$inferSelect;

// ─── Tableros (kanban por equipos, prefijo tab_) ──────────────────────────────
// Ficha: docs/27-tableros.md. Tareas pendientes al estilo Trello: EQUIPOS con sus miembros
// (añadidos a mano), y dentro TABLEROS con columnas y tarjetas. Lo que manda es ser MIEMBRO
// del equipo: ningún rol —ni dirección ni TIC— ve un tablero en el que no está. Por eso aquí
// no hay ninguna comprobación de rol: todo pasa por `tab_miembros`.
export const tabEquipos = pgTable('tab_equipos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  nombre: text('nombre').notNull(),
  emoji: text('emoji').notNull().default('👥'),
  color: text('color').notNull().default('azul'), // clave de COLORES_TABLERO
  descripcion: text('descripcion'),
  archivado: boolean('archivado').notNull().default(false),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
export type TabEquipo = typeof tabEquipos.$inferSelect;

// Quién está en cada equipo. `admin` cambia el equipo y sus miembros y borra tableros; el
// resto (`miembro`) lo usa todo lo demás. El nombre es FOTO del momento en que se añadió.
export const tabMiembros = pgTable('tab_miembros', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  equipoId: uuid('equipo_id').notNull().references(() => tabEquipos.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  nombre: text('nombre'),
  rol: text('rol').notNull().default('miembro'), // 'admin' | 'miembro'
  addedBy: text('added_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('tab_miembros_equipo_email_idx').on(t.equipoId, t.email),
  index('tab_miembros_email_idx').on(t.email),
]);
export type TabMiembro = typeof tabMiembros.$inferSelect;

export interface EtiquetaTablero {
  id: string;
  nombre: string;
  color: string; // clave de COLORES_ETIQUETA
}

export const tabTableros = pgTable('tab_tableros', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  equipoId: uuid('equipo_id').notNull().references(() => tabEquipos.id, { onDelete: 'cascade' }),
  nombre: text('nombre').notNull(),
  emoji: text('emoji').notNull().default('📋'),
  color: text('color').notNull().default('azul'),
  descripcion: text('descripcion'),
  etiquetas: jsonb('etiquetas').$type<EtiquetaTablero[]>().notNull().default([]),
  orden: integer('orden').notNull().default(0),
  archivado: boolean('archivado').notNull().default(false),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('tab_tableros_equipo_idx').on(t.equipoId),
]);
export type TabTablero = typeof tabTableros.$inferSelect;

// Las listas del tablero. Se llaman como se quiera; `hecho` dice cuál (o cuáles) significan
// «terminado»: lo que está ahí no avisa, no sale en «lo tuyo» y cuenta como completado.
export const tabColumnas = pgTable('tab_columnas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  tableroId: uuid('tablero_id').notNull().references(() => tabTableros.id, { onDelete: 'cascade' }),
  nombre: text('nombre').notNull(),
  orden: integer('orden').notNull().default(0),
  hecho: boolean('hecho').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('tab_columnas_tablero_idx').on(t.tableroId),
]);
export type TabColumna = typeof tabColumnas.$inferSelect;

export interface ItemChecklistTab {
  id: string;
  texto: string;
  hecho: boolean;
}
export interface EnlaceTab {
  id: string;
  url: string;
  titulo: string | null;
}

export const tabTarjetas = pgTable('tab_tarjetas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  tableroId: uuid('tablero_id').notNull().references(() => tabTableros.id, { onDelete: 'cascade' }),
  columnaId: uuid('columna_id').notNull().references(() => tabColumnas.id),
  titulo: text('titulo').notNull(),
  descripcion: text('descripcion'),
  prioridad: text('prioridad'), // 'baja' | 'media' | 'alta' | 'urgente' | null
  vence: date('vence'), // deadline (día, sin hora)
  // Posición dentro de la columna: número con decimales para meter una tarjeta entre otras
  // dos sin renumerar la columna entera.
  orden: doublePrecision('orden').notNull().default(0),
  responsables: jsonb('responsables').$type<string[]>().notNull().default([]), // correos
  etiquetas: jsonb('etiquetas').$type<string[]>().notNull().default([]), // ids de tab_tableros.etiquetas
  checklist: jsonb('checklist').$type<ItemChecklistTab[]>().notNull().default([]),
  enlaces: jsonb('enlaces').$type<EnlaceTab[]>().notNull().default([]),
  completadaAt: timestamp('completada_at'),
  archivadaAt: timestamp('archivada_at'),
  // Avisos por correo de vencimiento ya mandados, con la fecha de `vence` que se avisó: si el
  // deadline cambia, vuelve a tocar avisar.
  avisoProximoPara: date('aviso_proximo_para'),
  avisoVencidoPara: date('aviso_vencido_para'),
  createdBy: text('created_by'),
  createdByNombre: text('created_by_nombre'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('tab_tarjetas_tablero_idx').on(t.tableroId),
  index('tab_tarjetas_columna_idx').on(t.columnaId),
  index('tab_tarjetas_vence_idx').on(t.vence),
]);
export type TabTarjeta = typeof tabTarjetas.$inferSelect;

// El seguimiento de una tarjeta: comentarios de la gente y, mezclado, lo que ha ido pasando
// («Pepe la movió a En curso», «asignada a Ana»).
export const tabSeguimiento = pgTable('tab_seguimiento', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  tarjetaId: uuid('tarjeta_id').notNull().references(() => tabTarjetas.id, { onDelete: 'cascade' }),
  tipo: text('tipo').notNull().default('comentario'), // 'comentario' | 'actividad'
  texto: text('texto').notNull(),
  autorEmail: text('autor_email'),
  autorNombre: text('autor_nombre'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('tab_seguimiento_tarjeta_idx').on(t.tarjetaId),
]);
export type TabSeguimiento = typeof tabSeguimiento.$inferSelect;

// Los correos que cada uno quiere recibir. Sin fila = todo encendido.
export const tabPreferencias = pgTable('tab_preferencias', {
  email: text('email').primaryKey(),
  correoAsignacion: boolean('correo_asignacion').notNull().default(true),
  correoVencimientos: boolean('correo_vencimientos').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ─── Ajustes del colegio (editables desde /gestion/ajustes) ──────────────────
// Clave → valor JSON. Solo lo que tiene sentido cambiar sin tocar código; lo demás sigue
// en `configuracion.ts` y en variables de entorno (la pantalla lo enseña igualmente).
export const cfgAjustes = pgTable('cfg_ajustes', {
  clave: text('clave').primaryKey(),
  valor: jsonb('valor').notNull(),
  updatedByEmail: text('updated_by_email'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ─── Nouvinguts (prefijo nou_) ────────────────────────────────────────────────
// Ficha: docs/28-nouvinguts.md. El ciclo de vida del alumno nuevo: cada uno es una fila con
// sus pasos (matrícula, claves de Educamos, protección de datos, correo, iPad, ASM…) hasta que
// alguien cierra su ciclo. NO duplica datos del alumno: lo apuntado a mano antes de que esté
// en Educamos solo guarda nombre, apellidos, curso y fecha, y en cuanto se vincula todo lo
// demás se lee de `edu_students` y de cada módulo. Aquí vive solo lo que no está en otro
// sitio: los pasos marcados a mano, las notas y el cierre.
export const nouAlumnos = pgTable('nou_alumnos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  // Nulo mientras espera a Educamos (apuntado a mano). Uno por alumno.
  eduStudentId: uuid('edu_student_id').references(() => eduStudents.id),
  // Lo que se teclea al apuntarlo a mano (MAYÚSCULAS). Vinculado, manda la ficha central.
  nombre: text('nombre'),
  apellidos: text('apellidos'),
  curso: text('curso'), // código de la BBDD central ('6PRI', '1ESO'…)
  fechaMatricula: date('fecha_matricula').notNull(),
  origen: text('origen').notNull(), // 'manual' | 'sync'
  estado: text('estado').notNull().default('abierto'), // 'abierto' | 'cerrado'
  // Varias altas de Educamos se le parecen y no se ha vinculado solo: hay que elegir a mano.
  avisoVinculo: text('aviso_vinculo'),
  cerradoAt: timestamp('cerrado_at'),
  cerradoPor: text('cerrado_por'),
  createdBy: text('created_by'), // correo, o 'sync'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('nou_alumnos_edu_uq').on(t.eduStudentId),
  index('nou_alumnos_estado_idx').on(t.estado),
]);
export type NouAlumno = typeof nouAlumnos.$inferSelect;

// Un paso resuelto a mano (claves entregadas, foto, iPad…) o el «ya está decidido» de un dato
// que vive en otro módulo (banco, AMPA). Sin fila = pendiente.
export const nouMarcas = pgTable('nou_marcas', {
  nouvingutId: uuid('nouvingut_id').notNull().references(() => nouAlumnos.id, { onDelete: 'cascade' }),
  paso: text('paso').notNull(),
  valor: text('valor').notNull().default('hecho'),
  por: text('por'),
  porNombre: text('por_nombre'),
  at: timestamp('at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('nou_marcas_uq').on(t.nouvingutId, t.paso),
]);
export type NouMarca = typeof nouMarcas.$inferSelect;

export const nouNotas = pgTable('nou_notas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  nouvingutId: uuid('nouvingut_id').notNull().references(() => nouAlumnos.id, { onDelete: 'cascade' }),
  paso: text('paso'), // null = general
  texto: text('texto').notNull(),
  autorEmail: text('autor_email'),
  autorNombre: text('autor_nombre'),
  // Si se mandó también por correo: a quién («Secretaría, TIC, a.gil@…»). Null = solo nota.
  enviadaA: text('enviada_a'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('nou_notas_nouvingut_idx').on(t.nouvingutId),
]);
export type NouNota = typeof nouNotas.$inferSelect;

// El proceso: orden, responsable y «desde» de cada paso. Sin fila = lo de por defecto de
// `PASOS` (src/lib/nouvinguts.ts), así que un paso nuevo en código entra solo.
export const nouPasos = pgTable('nou_pasos', {
  clave: text('clave').primaryKey(),
  orden: integer('orden').notNull(),
  activo: boolean('activo').notNull().default(true),
  responsable: text('responsable').notNull(), // 'secretaria' | 'tic'
  desdeCurso: text('desde_curso'), // null = todos los cursos
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
export type NouPaso = typeof nouPasos.$inferSelect;

// ─── Dispositivos 1:1 (prefijo dis_) ──────────────────────────────────────────
// Ficha: docs/29-dispositivos.md. Cómo tiene el iPad cada alumno (comprado, de casa, prestado,
// de hermano) para el listado de cuotas, y el inventario de iPads del cole (sustitución, que son
// los del alumnado —prestados o mientras arreglan el suyo—, y profesorado). No copia ni curso ni clase del alumno: se leen de `edu_students`.
// Quién tiene un iPad del cole vive en el iPad (`dis_aparatos`), no en el alumno.

// Catálogo de modelos estándar («iPad 9.ª generación · 64 GB»), para no escribirlo cada vez.
export const disModelos = pgTable('dis_modelos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  tipo: text('tipo').notNull().default('ipad'),
  nombre: text('nombre').notNull(),
  capacidadGb: integer('capacidad_gb'),
  notas: text('notas'),
  activo: boolean('activo').notNull().default(true), // false = archivado: ya no se ofrece
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
export type DisModelo = typeof disModelos.$inferSelect;

// Las categorías de iPads del cole (las pestañas de «iPads del cole»). Sustitución («S») y
// Profesorado («P») vienen sembradas —su `clave` es el `uso` que ya llevaban los iPads— y el
// colegio añade las suyas: TEC, AL… `titular` dice a quién se le dan: un alumno, un profe o a
// nadie (iPads del centro, sin dueño). Prefijo y titular no cambian cuando ya hay iPads dentro.
export const disCategorias = pgTable('dis_categorias', {
  clave: text('clave').primaryKey(), // 'sustitucion', 'profesorado', 'tec'…
  nombre: text('nombre').notNull(),
  prefijo: text('prefijo').notNull(), // 'S', 'P', 'TEC': letras; los códigos son prefijo + número
  titular: text('titular').notNull().default('profe'), // 'alumno' | 'profe' | 'nadie'
  explica: text('explica'),
  orden: integer('orden').notNull().default(0),
  activo: boolean('activo').notNull().default(true), // false = archivada: ya no sale como pestaña
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('dis_categorias_prefijo_uq').on(sql`upper(${t.prefijo})`),
]);
export type DisCategoria = typeof disCategorias.$inferSelect;

// Los iPads del cole. Un titular como mucho: un alumno o un profe, según la categoría.
export const disAparatos = pgTable('dis_aparatos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  uso: text('uso').notNull(), // la `clave` de su categoría (dis_categorias): 'sustitucion', 'profesorado', 'tec'…
  codigo: text('codigo').notNull(), // 'S3', 'P12'
  tipo: text('tipo').notNull().default('ipad'),
  modeloId: uuid('modelo_id').references(() => disModelos.id),
  numeroSerie: text('numero_serie'),
  estado: text('estado').notNull().default('activo'), // 'activo' | 'reparacion' | 'baja'
  eduStudentId: uuid('edu_student_id').references(() => eduStudents.id),
  eduTeacherId: uuid('edu_teacher_id').references(() => eduTeachers.id),
  asignadoAt: timestamp('asignado_at'),
  notas: text('notas'),
  actualizadoPor: text('actualizado_por'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('dis_aparatos_codigo_uq').on(t.codigo),
  index('dis_aparatos_alumno_idx').on(t.eduStudentId),
  index('dis_aparatos_profe_idx').on(t.eduTeacherId),
]);
export type DisAparato = typeof disAparatos.$inferSelect;

// El cargador de un iPad del cole. Va unido a su iPad (uno como mucho, `aparato_id` único) y tiene
// su propio estado: puede perderse o romperse sin que el iPad deje de estar operativo. `codigo` es
// lo que lleva escrito el cargador (suele ser el del iPad, «S3»): no es único a propósito, para no
// impedir apuntar lo que de verdad pone en la etiqueta.
export const disCargadores = pgTable('dis_cargadores', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  aparatoId: uuid('aparato_id').notNull().references(() => disAparatos.id),
  codigo: text('codigo').notNull(),
  estado: text('estado').notNull().default('activo'), // 'activo' | 'perdido' | 'baja'
  notas: text('notas'),
  actualizadoPor: text('actualizado_por'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('dis_cargadores_aparato_uq').on(t.aparatoId),
]);
export type DisCargador = typeof disCargadores.$inferSelect;

// Cómo tiene el dispositivo cada alumno. Sin fila = sin informar.
export const disAlumnos = pgTable('dis_alumnos', {
  eduStudentId: uuid('edu_student_id').primaryKey().references(() => eduStudents.id),
  modalidad: text('modalidad').notNull(), // 'comprado' | 'casa' | 'prestado' | 'hermano'
  tipo: text('tipo').notNull().default('ipad'),
  cursoCompra: text('curso_compra'), // '2022-23' (comprado y de hermano)
  aCasa: boolean('a_casa'), // prestado: true = se lo lleva (firma + cuota), false = se queda en el cole
  firmadoAt: date('firmado_at'), // prestado: cuándo firmó la familia el documento
  hermanoId: uuid('hermano_id').references(() => eduStudents.id), // de hermano: de quién viene
  modeloId: uuid('modelo_id').references(() => disModelos.id),
  numeroSerie: text('numero_serie'),
  notas: text('notas'),
  actualizadoPor: text('actualizado_por'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
export type DisAlumno = typeof disAlumnos.$inferSelect;

// Lo que ha pasado, en una línea: «Prestado · se lo lleva a casa», «S3 a Bruno Ferrer».
export const disHistorial = pgTable('dis_historial', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  eduStudentId: uuid('edu_student_id'),
  eduTeacherId: uuid('edu_teacher_id'),
  aparatoId: uuid('aparato_id'),
  texto: text('texto').notNull(),
  por: text('por'),
  porNombre: text('por_nombre'),
  at: timestamp('at').defaultNow().notNull(),
}, (t) => [
  index('dis_historial_alumno_idx').on(t.eduStudentId),
  index('dis_historial_aparato_idx').on(t.aparatoId),
]);
export type DisHistorial = typeof disHistorial.$inferSelect;

// ─── Correos y grupos (prefijo cue_) ──────────────────────────────────────────
// Ficha: docs/30-cuentas.md. Las cuentas, las unidades organizativas y los grupos de Google
// puestos al lado de la BBDD central. `cue_usuarios`, `cue_unidades` y los datos de Google de
// `cue_grupos` son una FOTO: la rehace «Leer de Google» y cada acción actualiza su fila. Lo que
// solo vive aquí son las marcas de las cuentas que se quedan, las reglas de cada grupo y el
// registro de lo que se ha hecho (que no se borra).
export const cueUsuarios = pgTable('cue_usuarios', {
  googleId: text('google_id').primaryKey(),
  email: text('email').notNull(),
  alias: jsonb('alias').$type<string[]>().notNull().default([]),
  nombre: text('nombre'),
  apellidos: text('apellidos'),
  uo: text('uo').notNull(),
  suspendida: boolean('suspendida').notNull().default(false),
  archivada: boolean('archivada').notNull().default(false),
  admin: boolean('admin').notNull().default(false),
  creadaAt: timestamp('creada_at'),
  ultimoAccesoAt: timestamp('ultimo_acceso_at'), // null = no ha entrado nunca
  vistoAt: timestamp('visto_at').defaultNow().notNull(),
}, (t) => [
  index('cue_usuarios_email_idx').on(t.email),
]);
export type CueUsuario = typeof cueUsuarios.$inferSelect;

export const cueUnidades = pgTable('cue_unidades', {
  ruta: text('ruta').primaryKey(),
  googleId: text('google_id'),
  nombre: text('nombre').notNull(),
  descripcion: text('descripcion'),
  // 'google' = leída de la API · 'usuarios' = deducida de dónde están las cuentas (sin el scope
  // de unidades no se ven las que están vacías)
  origen: text('origen').notNull().default('google'),
  vistoAt: timestamp('visto_at').defaultNow().notNull(),
});

export const cueGrupos = pgTable('cue_grupos', {
  email: text('email').primaryKey(),
  googleId: text('google_id'),
  nombre: text('nombre'),
  descripcion: text('descripcion'),
  miembros: integer('miembros'), // miembros directos, según la última lectura
  // Gestionado = tiene reglas y se mantiene desde aquí. Sin gestionar, solo se enseña.
  gestionado: boolean('gestionado').notNull().default(false),
  reglas: jsonb('reglas').$type<Record<string, unknown>>(), // ReglasGrupo (src/lib/cuentas.ts), se lee con `leerReglas`
  ultimaSyncAt: timestamp('ultima_sync_at'),
  ultimaSyncPor: text('ultima_sync_por'),
  ultimaSync: jsonb('ultima_sync').$type<{ anadidos: number; quitados: number; errores: number }>(),
  vistoAt: timestamp('visto_at'), // null = creado aquí y aún no leído de Google
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  updatedBy: text('updated_by'),
});
export type CueGrupo = typeof cueGrupos.$inferSelect;

// Cuentas que no casan con nadie de Educamos y se dejan como están: una cuenta del colegio
// (tic@, secretaría…) o de alguien que no está en Educamos (PAS, colaboradores).
export const cueMarcas = pgTable('cue_marcas', {
  googleId: text('google_id').primaryKey(),
  email: text('email').notNull(),
  tipo: text('tipo').notNull(), // 'centro' | 'conservar'
  nota: text('nota'),
  por: text('por'),
  at: timestamp('at').defaultNow().notNull(),
});

// Lo que se ha hecho desde aquí, firmado. Una fila por cuenta o por cambio de grupo.
export const cueRegistro = pgTable('cue_registro', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  at: timestamp('at').defaultNow().notNull(),
  por: text('por'),
  accion: text('accion').notNull(), // ver ACCION_LABEL en src/lib/cuentas.ts
  objetivo: text('objetivo').notNull(), // correo de la cuenta o del grupo
  detalle: text('detalle'),
  ok: boolean('ok').notNull().default(true),
  error: text('error'),
}, (t) => [
  index('cue_registro_at_idx').on(t.at),
]);
export type CueRegistro = typeof cueRegistro.$inferSelect;

// ─── Libro de cambios · auditoría de Alumnado (prefijo aud_) ──────────────────
// Ficha: docs/31-auditoria.md. Una fila por alumno y casilla tocada, con el valor de antes y el
// de después, quién, cuándo y de dónde vino (a mano, Educamos, restauración). Las filas de un
// mismo clic masivo comparten `lote`. NO tiene claves foráneas a propósito: el registro tiene
// que sobrevivir a lo que le pase al alumno, y guarda el nombre y la clase de ese momento.
export const audCambios = pgTable('aud_cambios', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  at: timestamp('at').defaultNow().notNull(),
  lote: uuid('lote').notNull(),
  por: text('por'), // correo de quien lo hizo; null en lo que hace el sistema
  origen: text('origen').notNull().default('usuario'), // 'usuario' | 'nouvinguts' | 'educamos' | 'restauracion'
  eduStudentId: uuid('edu_student_id').notNull(),
  alumno: text('alumno').notNull(), // nombre en ese momento
  clase: text('clase').notNull().default(''), // clase en ese momento
  campo: text('campo').notNull(), // ver CAMPO_LABEL en src/lib/auditoria.ts
  antes: text('antes'), // 'si' | 'no' | null (no consta); en 'clase', el texto
  despues: text('despues'),
}, (t) => [
  index('aud_cambios_at_idx').on(t.at),
  index('aud_cambios_lote_idx').on(t.lote),
  index('aud_cambios_alumno_idx').on(t.eduStudentId, t.at),
]);
export type AudCambio = typeof audCambios.$inferSelect;

// ─── Inventario y aulas (prefijo inv_) ────────────────────────────────────────
// Ficha: docs/33-inventario.md. El aula es el sitio físico y se conoce por el NÚMERO de su
// puerta, que no cambia; la clase que la ocupa sí cambia cada curso (se cambia el cartelito), y
// por eso vive aparte, en `inv_ocupacion`, una fila por aula y curso académico. Lo que hay
// dentro (audiovisual, mesas y sillas, antena, material de robótica, arreglos) cuelga del aula,
// nunca de la clase: así sobrevive al cambio de curso sin tocar nada.
export const invAulas = pgTable('inv_aulas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  numero: text('numero'), // lo que pone en la puerta: '12', '17-18'. Null en salas sin número
  orden: integer('orden').notNull().default(0), // para ordenar: 17 en '17-18'
  // Edificio y planta en un código: C0-C3 (Colegio), P0-P2 (Pabellón). Null si no se sabe.
  piso: text('piso'),
  tipo: text('tipo').notNull().default('clase'), // 'clase' | 'especifica' | 'comun'
  nombre: text('nombre'), // nombre fijo de una sala: 'Aula de música', 'Comedor'
  espacioCodigo: text('espacio_codigo'), // su código en Horarios (`hor_espacios.codigo`): MUS, CREA…
  notas: text('notas'),
  activa: boolean('activa').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('inv_aulas_numero_uq').on(t.numero),
]);
export type InvAula = typeof invAulas.$inferSelect;

// Qué clase ocupa cada aula en cada curso académico. Una clase (curso + letra, los códigos de
// `edu_students`: '3PRI' + 'B') solo puede estar en un aula por curso. `etiqueta` es para lo que
// no es una clase («Desdobles», «Apoyo»); un aula sin fila ese curso = sin clase.
export const invOcupacion = pgTable('inv_ocupacion', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  aulaId: uuid('aula_id').notNull().references(() => invAulas.id),
  academicYear: text('academic_year').notNull(),
  curso: text('curso'),
  letra: text('letra'),
  etiqueta: text('etiqueta'),
  actualizadoPor: text('actualizado_por'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('inv_ocupacion_aula_uq').on(t.aulaId, t.academicYear),
  index('inv_ocupacion_year_idx').on(t.academicYear),
]);
export type InvOcupacion = typeof invOcupacion.$inferSelect;

// El audiovisual de un aula (uno por aula): pantalla, audio, Apple TV, cómo está y qué hay que hacer.
export const invAv = pgTable('inv_av', {
  aulaId: uuid('aula_id').primaryKey().references(() => invAulas.id),
  pantalla: text('pantalla'), // 'proyector' | 'tv' | 'ninguna'
  marca: text('marca'), // 'Epson EB-X20', 'HKC 50"'
  audio: text('audio'), // 'altavoz_grande' | 'pantalla' | 'altavoces_pequenos' | 'tv' | 'ninguno'
  appleTv: boolean('apple_tv').notNull().default(false),
  valoracion: integer('valoracion'), // 0-5; null = sin valorar
  accion: text('accion').notNull().default('correcto'), // ver ACCIONES_AV en src/lib/inventario.ts
  notas: text('notas'),
  actualizadoPor: text('actualizado_por'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
export type InvAv = typeof invAv.$inferSelect;

// Mesas y sillas de un aula (uno por aula). Null = sin contar.
export const invMobiliario = pgTable('inv_mobiliario', {
  aulaId: uuid('aula_id').primaryKey().references(() => invAulas.id),
  sillas: integer('sillas'),
  mesas: integer('mesas'),
  notas: text('notas'),
  actualizadoPor: text('actualizado_por'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
export type InvMobiliario = typeof invMobiliario.$inferSelect;

// Los puntos de acceso wifi. `nombre_nuevo` es el que tiene que llevar (por número de aula o por
// pasillo); mientras no coincida con `nombre_actual`, la antena está «por renombrar».
export const invAntenas = pgTable('inv_antenas', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  nombreActual: text('nombre_actual').notNull(),
  nombreNuevo: text('nombre_nuevo'),
  aulaId: uuid('aula_id').references(() => invAulas.id),
  piso: text('piso'),
  ubicacion: text('ubicacion'), // dónde está, si no es un aula: 'Pasillo 3 años'
  notas: text('notas'),
  activa: boolean('activa').notNull().default(true),
  actualizadoPor: text('actualizado_por'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('inv_antenas_actual_uq').on(t.nombreActual),
]);
export type InvAntena = typeof invAntenas.$inferSelect;

// Robótica: el catálogo de lo pedido (modelos) y cada unidad que ha llegado, con su número.
// `pedidas` null = está en el catálogo del proveedor pero no se ha pedido.
export const invRobModelos = pgTable('inv_rob_modelos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  codigoArticulo: text('codigo_articulo'), // el del proveedor: '169961'
  nombre: text('nombre').notNull(),
  categoria: text('categoria').notNull().default('otro'), // ver CATEGORIAS_ROB
  pedidas: integer('pedidas'),
  prefijo: text('prefijo'), // 'L' → L1, L2…
  notas: text('notas'),
  orden: integer('orden').notNull().default(0),
  activo: boolean('activo').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('inv_rob_modelos_nombre_uq').on(t.nombre),
]);
export type InvRobModelo = typeof invRobModelos.$inferSelect;

export const invRobKits = pgTable('inv_rob_kits', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  modeloId: uuid('modelo_id').notNull().references(() => invRobModelos.id),
  codigo: text('codigo').notNull(), // 'L3'
  aulaId: uuid('aula_id').references(() => invAulas.id), // dónde está
  estado: text('estado').notNull().default('ok'), // 'ok' | 'incompleto' | 'averiado' | 'baja'
  notas: text('notas'),
  recibidoAt: date('recibido_at'),
  actualizadoPor: text('actualizado_por'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('inv_rob_kits_codigo_uq').on(t.codigo),
  index('inv_rob_kits_modelo_idx').on(t.modeloId),
]);
export type InvRobKit = typeof invRobKits.$inferSelect;

// Recursos didácticos de un modelo: la guía, las sesiones, el curso de formación…
export const invRobRecursos = pgTable('inv_rob_recursos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  modeloId: uuid('modelo_id').notNull().references(() => invRobModelos.id),
  titulo: text('titulo').notNull(),
  url: text('url'),
  notas: text('notas'),
  creadoPor: text('creado_por'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('inv_rob_recursos_modelo_idx').on(t.modeloId),
]);
export type InvRobRecurso = typeof invRobRecursos.$inferSelect;

// Lo que hay que arreglar, de un aula o de un kit de robótica. Hecho = `hecho_at` puesto: no se
// borra, para poder ver qué se hizo y cuándo.
export const invArreglos = pgTable('inv_arreglos', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  aulaId: uuid('aula_id').references(() => invAulas.id),
  kitId: uuid('kit_id').references(() => invRobKits.id),
  area: text('area').notNull().default('otro'), // 'av' | 'mobiliario' | 'red' | 'robotica' | 'otro'
  texto: text('texto').notNull(),
  prioridad: text('prioridad').notNull().default('normal'), // 'urgente' | 'normal' | 'baja'
  hechoAt: timestamp('hecho_at'),
  hechoPor: text('hecho_por'),
  creadoPor: text('creado_por'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('inv_arreglos_aula_idx').on(t.aulaId),
  index('inv_arreglos_kit_idx').on(t.kitId),
]);
export type InvArreglo = typeof invArreglos.$inferSelect;

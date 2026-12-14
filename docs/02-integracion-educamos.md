# BBDD central Educamos (alumnos + tutores) · plan y checklist

Educamos es la fuente de verdad administrativa de alumnado y de tutores legales. Esta pieza crea
la **BBDD central en Neon** (`edu_*`) que todos los módulos consumen, alimentada por **exports
de Educamos que se resincronizan a mano** desde un panel: subes el excel, la app compara, te
enseña los conflictos, decides, y listo. Es el **hito 1 del roadmap** (ver `plataforma.md`).

---

## Estado: fases 0-1 + import de profesorado + coberturas por baja implementados ✅ · faltan pantallas de gestión (Fase 2)

La BBDD central ya está poblada (642 alumnos, 97 profes) y Licencias y el Registro ABC
leen de ella. Quedan las pantallas de gestión (listado con bulk de banco de libros, ficha
de alumno, historial de syncs).

## Decisiones cerradas

- **Sync manual por export, no API.** David exporta desde Educamos (o desde su Google Sheets),
  lo sube al panel y la app resuelve. Nada automático contra la API de Educamos.
- **Formatos soportados: `.xls`, `.xlsx` y `.csv`** (el CSV real es UTF-8 con BOM, separado por
  comas). Detección de columnas **por nombre de cabecera, nunca por posición**.
- **El código interno de alumno (`AAXXXYYY`) es la clave humana**: `AA` = año de nacimiento en
  2 cifras, `XXX` = 3 letras del primer apellido, `YYY` = 3 letras del **nombre** (ej. Zacarías
  Naranjo Serrano n. 2015 → `15NARZAC`). Colisión → variantes deslizando letras del nombre y
  luego del apellido. Si la columna A del fichero lo trae, se usa para casar; si es el export
  crudo de Educamos sin él, también se acepta (ver cascada de matching). *(2026-07-09: se
  regeneraron los 642 códigos a esta regla; 1 variante y 4 alumnos sin fecha de nacimiento
  quedaron sin código.)*
- **El sync nunca borra**: upsert; quien desaparece del export se puede marcar `active=false`
  (opt-in en la vista previa).
- **Conflicto de curso**: ahora mismo Educamos tiene el curso "antiguo" y el Sheets de David el
  bueno. Habrá un selector **"Respetar curso de: [BBDD actual | Excel subido]"**, por defecto
  **BBDD actual** (en septiembre estarán equilibrados y dará igual).
- **Más datos que menos**: se guardan tipados los campos que los módulos usan o usarán (NIA el
  primero), y el resto del export se conserva en un `extra jsonb` por alumno/tutor para tenerlo
  disponible sin migrar schema.
- **Excepción deliberada: datos bancarios NO.** El bloque PAGADOR1-3 del export trae IBAN,
  nº de cuenta y firmas de ordenante. No se importan (ni tipados ni en `extra`): ningún módulo
  los necesita y son el dato más peligroso del fichero. Si algún día hay módulo de pagos, se
  revisará esta decisión a propósito.
- **`banco_libros` vive en `edu_students`** (default `true`, la mayoría son). Gestión ágil desde
  el listado de alumnado: filtro por clase + toggles con bulk. Lo consumen Banco de libros y
  (a futuro) Licencias.
- **Dónde vive**: módulo transversal `/gestion/educamos`, para perfiles `tic`/`supertic`
  (dirección/secretaría en lectura si se quiere; matriz en `01-auth-roles.md`).
- **Los exports jamás se commitean**: patrones `*educamos*.{csv,xls,xlsx}` en `.gitignore`.
  Se suben por el panel y se procesan en memoria; no se guardan en el repo ni en Blob.

## El export real (fijado con `ejemploeducamos.csv`, ~200 columnas)

Bloques del fichero y qué se hace con cada uno:

| Bloque | Columnas clave | Destino |
|---|---|---|
| Identidad alumno | `ID Alumno` (código interno si está), `ID PERSONA` (GUID Educamos), `NIA`, `DNI ALUMNO`, `MATRÍCULA ALUMNO` | `edu_students` tipado |
| Filiación | `NOMBRE/APELLIDO1/APELLIDO2 ALUMNO`, `SEXO`, `FECHA NACIMIENTO ALUMNO` (DD/MM/YYYY) | `edu_students` tipado |
| Escolarización | `CLASE` (p. ej. `2ESOB` → curso `2ESO` + letra `B`), `CÓDIGO CLASE`, `TUTOR PERSONAL`, `MODELO LINGÜÍSTICO`, `DÉFICIT` | `edu_students` tipado |
| Contacto alumno | `EMAIL ALUMNO`, `EMAILGOOGLE ALUMNO`, `MÓVIL1/2`, `TEL EMERGENCIA` | `edu_students` tipado |
| Familia | `ID FAMILIA` (GUID) | `edu_students` tipado |
| Tutor 1 y Tutor 2 | `IDPERSONA TUTORn` (GUID, clave de dedupe), nombre/apellidos, `PARENTESCO`, `RECIBE INFORMACIÓN`, `GUARDA Y CUSTODIA`, `DNI`, dirección completa, `EMAIL`, teléfonos | `edu_guardians` + `edu_student_guardians` |
| Pagadores 1-3 | nombre, DNI, dirección, **IBAN/cuenta/firmas** | **NO se importa** |
| Resto (nacimiento, nacionalidad, fam. numerosa, procedencia, O365…) | ~40 columnas | `extra jsonb` |

> El fichero puede venir también desde el Google Sheets de David con la columna A = código
> interno y quizá menos columnas: por eso el parser mapea por cabecera y tolera ausencias —
> cada campo que falte simplemente no se toca en el upsert.

## Plan técnico

### Schema (`edu_*`, en `src/db/schema.ts`)

```ts
edu_students (
  id uuid pk,
  codigo text unique,                  // 14PONROS — clave humana, la de Licencias
  educamos_persona_id text unique,     // GUID 'ID PERSONA' del export
  nia text, dni text, matricula text,
  nombre text, apellido1 text, apellido2 text,
  sexo text, fecha_nacimiento date,
  curso text, letra text,              // derivados de CLASE ('2ESOB' → '2ESO','B'; PDC = letra)
  clase_codigo text,                   // CÓDIGO CLASE
  tutor_personal text,                 // nombre del tutor/a de clase
  modelo_linguistico text, deficit text,
  email text, email_google text,
  movil1 text, movil2 text, tel_emergencia text,
  familia_id text,                     // GUID ID FAMILIA
  banco_libros boolean default true,   // gestión ágil con bulk desde el panel
  active boolean default true,
  extra jsonb,                         // resto del export (SIN bloque pagadores)
  created_at, updated_at, last_synced_at
)

edu_guardians (
  id uuid pk,
  educamos_persona_id text unique,     // GUID 'IDPERSONA TUTORn' — clave de dedupe
  nombre text, apellido1 text, apellido2 text,
  dni text, sexo text,
  email text, email_google text,
  tel_casa text, tel_personal text, movil_trabajo text,
  direccion text, cp text, localidad text, provincia text,
  extra jsonb,
  created_at, updated_at
)

edu_student_guardians (
  student_id -> edu_students, guardian_id -> edu_guardians,
  orden integer,                       // 1 = TUTOR1, 2 = TUTOR2
  parentesco text,                     // 'PADRE' | 'MADRE' | ...
  recibe_informacion boolean, guarda_custodia boolean,
  unique(student_id, guardian_id)
)

edu_sync_runs (
  id uuid pk,
  filename text, formato text,         // 'csv' | 'xls' | 'xlsx'
  resumen jsonb,                       // { altas, cambios, desactivados, conflictos_resueltos, errores[] }
  opciones jsonb,                      // { respetarCursoDe: 'bbdd'|'excel', ... }
  created_at
)
```

### Parser y matching (`src/lib/educamos.ts`)

- **Parseo** con SheetJS (`xlsx`), que lee los tres formatos con el mismo código. Cabeceras
  normalizadas (mayúsculas, sin acentos) → mapa cabecera→campo en un único objeto exportado.
- **Detección del código interno**: si los valores de la columna A casan con
  `/^\d{2}[A-ZÀ-Ü]{3}[A-ZÀ-Ü]{3}$/` se usa como `codigo`. Si no, se ignora esa vía.
- **Cascada de matching** por fila (en orden, primera que case gana):
  1. `codigo` (columna A si es código interno)
  2. `educamos_persona_id` (GUID `ID PERSONA`)
  3. `nia`
  4. `dni`
  5. `apellido1 + apellido2 + fecha_nacimiento` (último recurso, exige match exacto)
  6. Sin match → **alta nueva**. Si no traía código interno, se **genera**
     (`AA` + 3 letras apellido1 + 3 letras del nombre, mayúsculas sin acentos; si colisiona,
     se marca para revisión manual en la vista previa, no se inventa sufijo en silencio).
- **Tutores**: dedupe por su GUID; sin GUID (export recortado), dedupe por `dni` y si no por
  `email`. La relación (parentesco, recibe info, custodia) se upsertea en la tabla puente.

### Flujo de sincronización (pantalla `/gestion/educamos/sincronizar`)

1. **Subir fichero** (dropzone, `.csv/.xls/.xlsx`). Se procesa en memoria; no se persiste el
   fichero en ningún sitio.
2. **Opciones**: selector "Respetar curso de: **BBDD actual** (defecto) | Excel subido".
3. **Vista previa** (no escribe nada), en cuatro cubos:
   - **Altas** (N) — lista con el código generado/detectado.
   - **Cambios** (N) — diff campo a campo por alumno. Los campos de contacto/datos ganan por
     defecto del excel (Educamos va más fresco); el curso obedece al selector; los conflictos
     "gordos" (nombre, apellidos o fecha de nacimiento distintos = probable mismatch) se marcan
     en rojo y piden elección explícita alumno a alumno (radio BBDD/Excel).
   - **Desaparecidos** (N) — están en Neon activos pero no en el fichero → checkbox "desactivar"
     (desmarcado por defecto si el fichero parece parcial, p. ej. trae solo un curso).
   - **Sin cambios** (N) — colapsado.
4. **Aplicar**: upsert transaccional + fila en `edu_sync_runs` con el resumen y las opciones.
5. Pantalla de resultado con el resumen (y siempre disponible en el historial de syncs).

> Un fichero parcial (una clase, un curso) es un caso normal, no un error: solo se compara
> contra lo que trae, y "desaparecidos" se limita a los alumnos activos del mismo ámbito
> (mismos cursos presentes en el fichero).

### Pantallas del módulo (`/gestion/educamos`)

- **Alumnado**: tabla con búsqueda y filtros (curso, letra, banco libros sí/no, activos),
  columna `banco_libros` con toggle rápido + **bulk por selección/clase** ("marcar todos
  1ESO A como banco: sí"). Ficha de alumno con sus tutores y su `extra`.
- **Sincronizar**: el wizard de arriba.
- **Historial**: lista de `edu_sync_runs` con sus resúmenes.

### Capa de acceso común

`src/lib/educamos.ts` exporta también `getStudents({curso?, letra?, bancoLibros?, active?})`,
`getStudent(idOrCodigo)`, `getGuardians(studentId)`. Los módulos consumen de aquí, nunca
consultan `edu_*` a pelo desde sus rutas.

### Adopción por los módulos (hito 3)

- **Licencias**: `lic_students` sigue siendo snapshot por campaña, pero se puebla con un botón
  "traer de la BBDD central" cruzando por `codigo` (retirar import Excel, dejarlo de fallback).
- **Registro ABC**: alta de alumnos con buscador sobre `edu_students`.
- **Salidas / Banco de libros / Evaluaciones**: nacen leyendo de `edu_*`.

## Fases

### Fase 0 · Schema y parser
- [x] Tablas `edu_*` en `src/db/schema.ts` + `pnpm db:push`
- [x] Parser SheetJS con mapa de cabeceras + normalización, probado contra **fixtures con
      datos inventados** que imiten la estructura real documentada arriba (el export real está
      borrado y prohibido en git; los fixtures NO deben llamarse `*educamos*` o el `.gitignore`
      los bloqueará — usar p. ej. `src/db/data/fixture-sync-alumnado.csv`): uno "completo"
      (~200 columnas) y uno recortado con columna A = código interno
      *(los fixtures viven en `src/db/data/`, gitignoreado: existen en local, no en el repo)*
- [ ] Prueba final con un export real que David sube por el wizard (nunca al repo)
- [x] Cascada de matching + generación de código interno con detección de colisiones
- [x] `getStudents` / `getGuardians` tipados (en `src/lib/educamos-server.ts`; el parser puro
      queda en `src/lib/educamos.ts` siguiendo `04-convenciones-tecnicas.md`)

### Fase 1 · Wizard de sincronización
- [x] Subida de fichero + parseo en memoria (`.csv/.xls/.xlsx`)
- [x] Vista previa con los 4 cubos + selector "respetar curso de" + resolución de conflictos gordos
- [x] Aplicar: upsert transaccional (alumnos + tutores + relaciones) + `edu_sync_runs`
      *(un único `db.batch()` del driver neon-http = una transacción; el plan se recalcula
      en servidor, no se fía del diff del cliente)*
- [x] Manejo de fichero parcial (desaparecidos acotados a los cursos presentes; checkbox
      "desactivar" desmarcado por defecto si el fichero parece parcial)

### Fase 2 · Pantallas de gestión
- [x] ~~Listado de alumnado con filtros + toggle/bulk de `banco_libros`~~ — lo cubre el módulo de
      Banco de libros (`/gestion/bancolibros`, pestaña Alumnado: listado por clase con toggle
      sí/no y resumen agregado). Aquí no hace falta duplicarlo.
- [ ] Ficha de alumno (datos + tutores + extra)
- [x] **Historial de syncs** (`/gestion/educamos/historial`): las últimas 50 con tipo
      (alumnado/profesorado), fichero, quién lo lanzó, contadores y avisos desplegables. Se
      apoya en `getSyncRuns()`, que ya existía sin usarse. Para que el historial sea legible se
      añadieron a `edu_sync_runs` las columnas `tipo` y `quien_email` (antes el profesorado solo
      se distinguía por `opciones.tipo`, y se perdían `sinCambios`, `tutores` y `vinculos`).
- [x] **Importación unificada** (`/gestion/educamos/sincronizar` con pestañas Alumnado /
      Profesorado): antes alumnado tenía página propia y profesorado era un widget suelto en el
      panel. Los dos comparten ahora `FileDropzone`, que además **arregla el drag & drop** — el
      borde punteado era solo decoración de la `<label>` y soltar un fichero encima hacía que el
      navegador lo abriera en la pestaña (faltaba `preventDefault()` en `onDragOver`/`onDrop`).
- [x] Protegido con `requireModule('educamos')` (guard en el layout con `canAccess` y
      `isEducamosAdmin()` en las rutas de API)

### Fase 3 · Adopción (= hito 3 del roadmap, checklist en cada ficha)
- [x] Licencias pobla su campaña desde `edu_students` (enlace `lic_students.edu_student_id`;
      backfill 2026-07-10: 329/338, 0 pedidos sin enlace)
- [x] Registro ABC busca sobre `edu_students` (destacados + buscador; profes por sesión)
- [x] **Avisos en el sync de alumnado (2026-09-15):** el plan de vista previa avisa por cada
      **alta sin NIA** (aparecía en silencio: caso real, Yanet Vergara Ríos entró sin NIA/DNI/
      código y se quedó fuera de Licencias sin que nadie lo viera) y por cada **alta que entra en
      el rango de Licencias (6PRI-4ESO) mientras la campaña está abierta**, para acordarse de
      sincronizarla. `computeSyncPlan()` en `src/lib/educamos.ts`; los avisos salen en la vista
      previa del wizard y quedan guardados en `edu_sync_runs.resumen.errores` (historial).

### Profesorado (añadido 2026-07-10)
- [x] Tabla `edu_teachers`: **ALIAS** como código, correo del dominio priorizado para casar
      con el login; activo = sin fecha de baja; tutor/clase tipados
- [x] Import desde `ExportacionDatosProfesores.xls` en `/gestion/educamos` (vista previa +
      aplicar); **excluidos** pagadores/IBAN/nº seg. social/retribuciones/contrato/jornada
- [x] Importados los 97 profes reales (54 activos)
- [x] Columna `edu_teachers.etapa` (EI/EP/ESO): se deriva sola en tutores desde `claseTutor`
      en cada sync; en no-tutores se asigna a mano (Educamos no la trae). Backfill 2026-07-15/16.
- [x] Tutorías como recurso muchos-a-muchos (`edu_tutorias`, prefijo `edu_`, sin límite de
      cardinalidad): pantalla `/gestion/profes` (módulo nuevo `profes` en `permissions.ts`,
      acceso SuperTIC/TIC/Dirección/Jefatura) para asignar/quitar tutores por clase. Sembrada
      desde `esTutor`/`claseTutor` de Educamos; a partir de ahora es la fuente de verdad, el
      sync de Educamos ya no la toca.
- [x] Botón "promocionar +1 curso" y "limpiar tutorías" (todas o por etapa), con vista previa
      antes de aplicar. Reglas de ciclo en `cursoSiguiente()`, ver `00-desarrollos-futuros.md`.

### Nombre visible del profesorado · el "given name" (2026-09-09)

Educamos manda «JOSE MANUEL SANCHEZ GIL» y a esa persona todo el mundo la llama «Pepe». La
heurística de `nombreDePila()` (`src/lib/personas.ts`) acierta casi siempre, pero cuando no,
hace falta poder decirlo **una vez y para todas partes** — sobre todo para las salidas que ve
gente de fuera del claustro.

Decisión (David, sep-2026): el nombre visible vive en la **ficha del profe**, no en la de un
módulo. Columna `edu_teachers.nombre_mostrado` (solo el nombre; los apellidos salen del export),
que el sync de Educamos **no toca nunca**, y un único sitio donde se escribe:
`/gestion/profes` → tarjeta «Nombre visible». Se ve de un vistazo cómo va a salir cada profe y
solo se escriben las excepciones; en blanco = vuelve la heurística.

De ahí lo leen, con los helpers de `src/lib/profes.ts` (`nombresDeProfe`, `nombreProfe`,
`nombreProfeBreve`, `pilaProfe`), todos los sitios donde se nombra a un profe: el `first_name`
del `staff.csv` del ASM, el cuaderno de tutor, los correos y avisos de Puntualidad, las
evaluaciones, el ABC, Salidas, Horarios, Usuarios y las propias tutorías. **Un sitio nuevo donde
salga un profe = llamar a esos helpers, nunca volver a juntar `[nombre, apellido1]` a mano.**

- [x] Columna `edu_teachers.nombre_mostrado` en `schema.ts` (el sync no la pisa)
- [x] Helpers puros en `src/lib/profes.ts` sobre `src/lib/personas.ts` (antes en `cuaderno/`,
      ahora transversal), con tests
- [x] API `POST /api/profes/admin/nombres` (guard de módulo `profes`) y tarjeta «Nombre visible»
      en `/gestion/profes`
- [x] Enganchado en ASM, cuaderno, Puntualidad, Evaluaciones, ABC, Salidas, Horarios y Usuarios
- [x] `src/db/sql/profes-nombre-mostrado.sql` *(aplicado en Neon el 9-sep-2026)*

### Coberturas por baja: «Ángela Guillamón cubre la baja de Alejandro Sánchez» (2-nov-2026)

> **Desde el 23-nov-2026 se gestionan en Sustituciones › Bajas** ([`32`](./32-sustituciones.md),
> decisión 22): cada cobertura cuelga de una **baja** (`edu_bajas`, por `edu_sustituciones.baja_id`)
> con su inicio, alta prevista o real y motivo, y la baja le pone las fechas. Lo que llega de Educamos
> sin baja anotada sale allí para acogerlo; al acogerlo pasa a origen `manual` (el sync ya no le
> cambia las fechas). La tarjeta de `/gestion/profes` sigue, con un enlace a Bajas.

> **Nombre (13-nov-2026, David):** esto se llamaba «Sustituciones». Pasa a llamarse **coberturas
> por baja** en pantalla y en código (`src/lib/coberturas-baja.ts`, `coberturas-baja-server.ts`,
> `components/profes/coberturas-baja-panel.tsx`, `/api/profes/admin/coberturas-baja`,
> `/api/cuentas/admin/coberturas-baja`), para dejar «Sustituciones» al módulo de las ausencias
> del día ([`32-sustituciones.md`](./32-sustituciones.md)). La tabla **sigue siendo
> `edu_sustituciones`** (export TS `eduCoberturasBaja`): renombrarla sería una migración sobre
> datos reales sin ganar nada. Y el resumen guardado de cada sync de profes conserva su clave
> `sustituciones` (son históricos en `jsonb`). Los papeles siguen siendo **sustituto** y **titular**.

El export de profesorado **ya trae** quién sustituye a quién, en dos columnas que hasta ahora
se guardaban en `edu_teachers.extra` sin que nada las usara:

| Columna de Educamos | Qué dice | Qué hacemos |
|---|---|---|
| `PROF. SUSTITUTO` | `TRUE` / `FALSE` | `TRUE` = esta fila es una sustitución |
| `PROF. TITULAR` | nombre completo de a quién sustituye (`ALEJANDRO SÁNCHEZ GIL`) | se busca en el profesorado por nombre + apellidos, sin acentos ni mayúsculas |
| `FECHA ALTA` / `FECHA BAJA` | cuándo entró y cuándo se fue | la **vigencia**: `desde` y `hasta` (inclusive) |
| `PROFESOR COMPARTIDO` | `FALSE` en las 99 filas | no se usa |

Datos reales del 2-nov-2026: 21 filas con titular escrito, de las que **solo 4 son sustituciones en
curso** (`SUSTITUTO = TRUE` y sin baja); 13 son histórico con baja de años anteriores y 4 llevan el
titular escrito con `SUSTITUTO = FALSE` (sustitutos que pasaron a plantilla). Esas 17 no crean nada.

Mientras una sustitución está **vigente** (activa y hoy dentro de `[desde, hasta]`, los dos
opcionales), el sustituto hereda del titular:

- **Tutorías**: a quién se avisa del tercer retraso y demás avisos al tutor
  (`tutoresDeClase` / `tutoresDeAlumno`): sale el sustituto **en lugar** del titular. Si el tutor
  personal de un alumno es el titular, el aviso va al sustituto, no a toda la clase.
- **Alcance «lo mío»** (`clasesDeTutor`): lo que ve en Alumnado y en Puntualidad.
- **Etapa por horario** (Alumnado): el horario del titular cuenta para las etapas que ve.
- **Destinatarios sugeridos del ABC**: «Tutor/a de 3PRI A» es el sustituto.
- **Mi horario** (`/mi-horario`): el sustituto ve el horario del titular con un segmentado «Mi horario /
  El de Alejandro (sustituyes)» (`?de=`). Si no tiene horario propio, abre directamente el del titular.
  Ve sus clases importadas y **sus propias notas** (no las personales del titular), puede anotar en
  los huecos y **exportarlo a su Google Calendar** con una marca distinta a la de su propio horario,
  para que reexportar o deshacer uno no toque el otro.
- **Oratorios**: los correos de aviso y la invitación de Google Calendar van a quien cubre, no al
  titular, con una línea que dice por qué le llega («ahora estás sustituyendo a…»).
- **Correos y grupos** (`Por hacer` → «Coberturas por baja»): **solo sugiere**. «Ver grupos» lee de Google
  en cuáles está el titular y se marca **a mano** en cuáles entra el sustituto; no se añade nada solo.
  Un grupo con reglas que añaden y quitan sale sin casilla (el próximo «Aplicar» lo sacaría). Al
  terminar la sustitución, quitarlo es a mano.
- **No lo hereda, por decisión de David**: el cuaderno de tutor y Dispositivos. **AUTOASM**, anotado
  para verlo más adelante.

Cómo se guarda y se mantiene: tabla `edu_sustituciones` (`sustituto_id`, `titular_id`, `desde`,
`hasta`, `activa`, `origen` = `educamos` | `manual`, `nota`; única por par). Lógica pura y testeada
en `src/lib/coberturas-baja.ts`; consultas en `coberturas-baja-server.ts`; pantalla en
`/gestion/profes` → tarjeta **Coberturas por baja**.

- El **sync de profesorado** crea y actualiza las de origen `educamos` (y muestra cuántas en la vista
  previa). Un titular que no se encuentra o que tiene dos fichas con ese nombre **se avisa, no se
  adivina**. Si Educamos deja de marcarlo como sustituto o cambia de titular, la fila **se apaga**
  (no se borra: queda de histórico).
- **El sync nunca reactiva** una que se haya apagado a mano, y **nunca toca las manuales**.
- Cambiar las fechas a mano de una de Educamos la convierte en manual (si no, el siguiente sync
  desharía lo decidido). Encender y apagar no cambia el origen.
- «Releer de Educamos» rehace todo desde lo ya guardado, sin volver a subir el fichero.
- A mano: «sustituye / a / desde / hasta» (fechas opcionales), para lo que Educamos no sepa.

- [x] Tabla `edu_sustituciones` + `src/db/sql/edu-sustituciones.sql` *(aplicado en Neon el 2-nov-2026)*
- [x] Lógica pura (vigencia, titular por nombre, plan del sync) con 32 tests
- [x] El sync de profesorado la crea/actualiza/apaga; vista previa con el recuento y avisos
- [x] Tarjeta «Sustituciones» (hoy «Coberturas por baja») en `/gestion/profes`: lista con estado, interruptor, fechas, borrar, apuntar a mano y «Releer de Educamos»
- [x] Efecto: avisos de Puntualidad, alcance de Alumnado y Puntualidad, destinatarios del ABC
- [x] Verificado contra Neon con datos reales: 4 sustituciones detectadas sin avisos, idempotente,
      Ángela Guillamón pasa a ser tutora de 3PRI A y el aviso de esa clase le llega a ella; apagada,
      programada o caducada no hereda; la relectura no reactiva lo apagado. *(Las 4 filas de la prueba
      se borraron: la tabla está vacía hasta que se pulse «Releer de Educamos» o se suba el fichero.)*
- [ ] **David**: tras desplegar, pulsar «Releer de Educamos» en `/gestion/profes` (o resubir el export
      de profes) para que entren las 4 de ahora, y revisar las decisiones de `00-desarrollos-futuros.md`
- [x] Mi horario: el sustituto ve el horario del titular con sus propias notas, y lo exporta a su Calendar *(Calendar sin probar con Google real, como el resto de Mi horario)*
- [x] Oratorios: aviso por correo e invitación de Calendar al sustituto
- [x] Correos y grupos: sugerir los grupos del titular y elegir a mano *(scopes delegados y lectura probada con Google real el 2-nov-2026; falta
      estrenar el alta en un grupo)*
- [ ] AUTOASM: decidir si el sustituto entra en la clase del ASM del titular (anotado, «ya vemos»)
- [x] **Vista previa del import de profesorado con su diff** (14-dic-2026), como la de alumnado y con sus mismos
      grupos plegables (`components/educamos/cubo.tsx`): **Pasan a inactivos** (con su fecha de baja y, si cubre ahora
      una baja, «Cubre a Carlos Rallo desde el 02/11/2026»; se elige a quién desactivar, y quien cubre una baja sale
      **sin marcar**), **Altas**, **Vuelven a estar activos**, **Cambios** campo a campo (antes → después),
      **Coberturas por baja** con nombres (nuevas, fechas nuevas, se apagan) y **Sin cambios**. Quien se deja activo
      no se desactiva ni se le pisa la fecha de baja; el servidor rehace la comparación al aplicar y solo lo admite
      para quien estaba activo. El historial guarda los nombres de quién pasó a inactivo y de quién se dejó activo.
      Lógica pura en `src/lib/educamos-profes.ts` (tests). Motivo: el 12-dic el export traía a Meritxell Pitarch con
      la baja de su contrato anterior (01/06/2026); quedó inactiva y desapareció de Sustituciones, Mi horario y
      tutorías aunque cubre la paternidad de Carlos Rallo desde el 2-nov, y la vista previa solo decía «1 con baja».
      Su ficha se reactivó a mano en Neon el 14-dic (activa y sin fecha de baja). Falta que secretaría corrija su
      contrato en Educamos; mientras tanto, cada import la propondrá como «Pasa a inactiva» sin marcar.

### Dos campos que el sync deja solo en `extra` (visto el 10-sep-2026)

Salió al montar la ficha de alumnado (`docs/21-alumnado.md`), inventariando los datos reales:

- **`edu_students.tel_emergencia` está a null en las 639 filas activas**, pero
  `extra['TEL EMERGENCIA ALUMNO']` lo trae en 511. La columna existe y `campos` no la mapea.
- **`edu_guardians.direccion` está a null en las 977 filas.** La dirección viene repartida en
  `TIPO VÍA` / `CALLE` / `NÚMERO` / `BLOQUE` / `ESCALERA` / `PISO` / `PUERTA` del `extra`.

- [ ] Mapear los dos en `aplicarSync*` (aditivo, sin tocar lo ya guardado). Mientras no esté,
      quien los necesite usa `delExtra()` / `domicilio()` de `src/lib/alumnado.ts`, que es lo
      que hace la ficha.

### Etapas y clases: cómo se lee `CLASE` (2026-09-30)

`parseClase()` (en `src/lib/educamos.ts`) parte la columna `CLASE` en `curso` + `letra`:

| `CLASE` | `curso` | `letra` |
|---|---|---|
| `2ESOB`, `3INFA`, `1PRIA` (y `2º ESO B`) | `2ESO`, `3INF`, `1PRI` | `B`, `A`, `A` |
| `2ESO`, `6PRI`, `3INF` (una sola línea) | igual | `null` |
| `3ºPPDC`, `3ºPDC`, `3ESOPDC`, `3PDC` | el código tal cual | `PDC` |
| `1BACHA`, `1º Bachillerato B`, `2BAT`, `2BACHCT` | `1BACH`, `2BACH` | `A`, `B`, `null`, `CT` |

- **PDC**: vale `PPDC` (como lo manda Educamos aquí) y `PDC` (por si otro colegio lo tiene así).
  Todo el repo lo trata como ESO con letra `PDC` (`esPdc()`, `cursoBaseEso()`).
- **Bachillerato** — ⚠️ **convención deducida, sin export real todavía**: se guarda siempre como
  `1BACH`/`2BACH` aunque llegue como `BAT`, `BTO` o `Bachillerato`; la letra (o modalidad) puede
  tener hasta tres caracteres. Vive en `parseBachillerato()` de `cursos.ts`, que también usan el
  import de Horarios y el parser de tutorías. **Cuando llegue el primer fichero real, comprobar
  esto primero.**
- **Etapa desconocida**: si `CLASE` viene informada pero `etapaDeCurso()` no la reconoce (FP,
  un aula de enlace…), esa fila **no se importa** —ni el alumno ni sus tutores— y el fichero
  sigue. `parseEducamosFile` devuelve esas filas en `omitidas` y avisa una vez por clase; la vista
  previa las conoce para no dar por «desaparecido» a quien ya estuviera en la BBDD. Sin `CLASE`
  (curso `null`) sí se importa, como siempre.

### Tutor personal: reparto del alumnado entre los tutores de una clase (2026-09-03)

En Infantil y Primaria lo normal es un tutor por clase, pero **a veces son dos** (y como mucho
tres). Cuando la tutoría está compartida, la clase entera es de los dos, pero cada alumno tiene
un **tutor personal**: la persona a la que le toca lo que le pasa a ese alumno en concreto.

Decisiones cerradas con David:

- **El reparto es por orden alfabético y por mitades** (de 30 alumnos, del 1 al 15 para uno y
  del 16 al 30 para el otro). Es el punto de partida, no una regla: se puede tocar alumno a
  alumno.
- **Al alumnado nuevo NUNCA se le autoasigna tutor personal.** Si una clase de 25 repartidos
  pasa a 28, esos 3 se quedan en blanco y la clase avisa de que falta asignarlos; se colocan a
  mano (o con "completar los que faltan", que los mete donde les toca por orden de lista).
- **Hace falta confirmar el reparto cada curso** (`edu_reparto_confirmado`): mientras nadie diga
  "esto ya está revisado", la clase lleva un aviso ámbar. Cambiar los tutores de la clase
  (añadir, quitar, promocionar, limpiar) retira la confirmación: el reparto ya no vale.
- **Hasta tres tutores**, no más.
- Un tutor personal que **deja de tutorizar la clase** no cuenta: se muestra como hueco y hay
  que reasignarlo (no se borra la fila hasta que se guarda el reparto).
- **El aviso del tercer retraso de Puntualidad va al tutor personal** del alumno cuando lo
  tiene; si no lo tiene (o su tutor personal ya no tutoriza la clase, o no tiene correo), a
  todos los tutores de la clase. El **resumen semanal** y el alcance del panel siguen siendo
  por clase completa; ver `00-desarrollos-futuros.md` para lo que queda por decidir (ABC y
  resumen semanal).

Plan técnico: `edu_tutor_personal` (una fila por alumno y curso académico, sin fila = sin
asignar) y `edu_reparto_confirmado` (una fila por clase y curso, con quién y cuándo). Lógica de
reparto **pura y testeada** en `src/lib/tutorias.ts` (`repartoPorMitades`, `aplicarCorte`,
`invertirReparto`, `completarHuecos`, `cortesDeReparto`), queries en `tutorias-server.ts`, API en
`/api/profes/admin/tutorias/reparto` (GET lista · PUT mapa completo de la clase · POST confirmar)
y UI en `src/components/profes/reparto-alumnos.tsx`.

Cómo es la pantalla (pensada para iPad, sin arrastrar nada porque en táctil no hay hover): la
tarjeta de cada clase con dos o más tutores despliega la lista alfabética con un chip por tutor
en cada fila (un toque = tutor personal de ese alumno) y **una franja de corte entre cada dos
alumnos**: al tocarla, de ahí hacia arriba son de un tutor y hacia abajo del otro. Con tres
tutores hay dos cortes y tocar cerca de uno lo mueve. Arriba: repartir por mitades, invertir el
orden, completar los que faltan, limpiar, y el botón de confirmar. Se guarda solo (el PUT manda
el mapa entero de la clase, así que el último toque gana).

- [x] Tablas `edu_tutor_personal` y `edu_reparto_confirmado` en `src/db/schema.ts`
- [x] Helpers puros del reparto en `src/lib/tutorias.ts` + 20 tests nuevos (`pnpm test` en verde)
- [x] API `/api/profes/admin/tutorias/reparto` (GET/PUT/POST) con guard de módulo `profes`
- [x] Reparto en la tarjeta de clase: cortes, chips por alumno, mitades, invertir, completar,
      limpiar y confirmar; aviso ámbar por clase ("N sin tutor personal" / "falta confirmar")
- [x] Pensada también para ordenador (es donde se hará casi siempre): al pasar el ratón por una
      línea de corte se **previsualiza** cómo quedaría la lista antes de hacer clic,
      Mayús+clic en un tutor asigna el tramo entero desde el último alumno tocado, cada fila
      lleva barra de color, y con el reparto abierto la tarjeta ocupa el ancho completo
- [x] El aviso del tercer retraso de Puntualidad va al tutor personal del alumno
      (`destinatariosDelAviso()` en `src/lib/puntualidad.ts`, con tests)
- [ ] `pnpm db:push` para crear las dos tablas en Neon (**David**) y repasar el reparto real de
      las clases con dos tutores de 2026-27

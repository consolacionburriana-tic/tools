# Convenciones técnicas del repo · guía para implementar

Documento transversal de **cómo se escribe código aquí**. Las fichas de módulo dicen *qué*
construir; este documento dice *cómo*, para que todos los módulos salgan coherentes aunque los
implementen agentes distintos en sesiones distintas. Si un patrón de aquí contradice a una
ficha, gana la ficha (y se anota la excepción en ella).

---

## Stack (verificado en `package.json`)

Next.js 16 App Router + TypeScript estricto · Tailwind v4 + shadcn/ui sobre **@base-ui/react**
· `motion/react` · Drizzle ORM + Neon (`@neondatabase/serverless`) · Zod + react-hook-form ·
Resend · date-fns (locale `es`) · recharts (gráficos) · sonner (toasts) · lucide-react (iconos)
· ios-haptics · @dnd-kit (arrastrar tarjetas en Tableros, con ratón, táctil y teclado) · pnpm.

> **Next 16 no es el Next de tu entrenamiento.** Antes de usar cualquier API de Next, mira la
> guía en `node_modules/next/dist/docs/`. Esto incluye dónde vive el middleware/proxy.

## Scripts

```bash
pnpm dev          # desarrollo
pnpm build        # SIEMPRE antes de dar algo por hecho
pnpm lint         # oxlint (.oxlintrc.json)
pnpm typecheck    # tsc --noEmit (más rápido que build para solo tipos)
pnpm test         # vitest — helpers puros de src/lib/*.ts (sin IO)
pnpm db:push      # aplicar schema a Neon (drizzle-kit push) — ⚠️ borra lo que no esté en schema.ts
pnpm db:sql --pendientes # aplicar en Neon el SQL aditivo que falte (src/db/sql/pendientes.txt)
pnpm db:sql --lista      # qué ficheros SQL hay y cuáles están pendientes
pnpm db:studio    # inspeccionar la BBDD
pnpm tokens:familias     # genera los magic links de las familias de la campaña de licencias
pnpm db:migrate:abc-nia  # migración puntual: enlaza abc_students con edu_students por NIA
pnpm horarios:importar <fichero> [--dry]  # importa horarios de Educamos (.docx/.xlsx) a Neon
pnpm horarios:aulas [--dry]  # pone aula a las clases de ESO ya importadas, con las normas del centro
pnpm oratorios:profes [--dry] [--avisar]  # añade a las sesiones futuras de Oratorios los profes del horario que faltaban
```

## Variables de entorno

En uso hoy (`.env.local` local · Settings→Environment Variables en Vercel):

| Var | Para qué |
|---|---|
| `DATABASE_URL` | Neon (pooled connection string) |
| `EMAIL_TRANSPORTE` (`gmail`\|`resend`) · `EMAIL_TRANSPORTE_<PERFIL>` | Transporte de correo, global o por módulo. Sin valor: `gmail` si hay cuenta de servicio, si no `resend`. Evaluaciones también va por Gmail (estuvo en Resend por código hasta el 7-oct-2026; el plan gratuito de Resend corta a 100/día) |
| `EMAIL_FROM_<PERFIL>` · `EMAIL_REPLYTO_<PERFIL>` · `EMAIL_BUZON_<PERFIL>` | Remitente, Reply-To y buzón suplantado por módulo (perfiles: `LICENCIAS`, `SALIDAS`, `ABC`, `EVALUACIONES`, `GENERAL`) |
| `GMAIL_CONCURRENCIA` | Correos en paralelo en los masivos por Gmail (por defecto 3; la cuota real es ≈ 2,5/s por buzón) |
| `RESEND_API_KEY` · `RESEND_FROM` | Transporte Resend (alternativa/respaldo; el plan gratuito **corta a 100 correos al día**) |
| `LICENCIAS_GESTORES` | Lista de correos de aviso de Licencias |
| `GOOGLE_SA_CLIENT_EMAIL` · `GOOGLE_SA_PRIVATE_KEY` (antes `GOOGLE_SHEETS_*`, siguen valiendo) · `GOOGLE_SHEETS_SPREADSHEET_ID` | Cuenta de servicio: Sheet de Licencias **y** envío por la API de Gmail |
| `GOOGLE_ADMIN_BUZON` | Opcional. Buzón **administrador** del dominio que suplantan Calendarios (Directory y Classroom) y Correos y grupos (Directory). Sin fijar, se usa el de quien está en la pantalla (docs/25-calendarios.md, docs/30-cuentas.md). Si se fija, secretaría también puede refrescar Correos y grupos |
| `LICENCIAS_PLANTILLA_PEDIDO` · `LICENCIAS_CARPETA_PEDIDOS` | IDs de Drive de la plantilla de pedido (Google Sheet) y de la carpeta donde se dejan los pedidos a editoriales de Licencias. Ambas compartidas con la cuenta de servicio. **Sin ellas se usan los IDs del colegio original** (`PLANTILLA_POR_DEFECTO`, `CARPETA_PEDIDOS_POR_DEFECTO`), así que un fork tiene que fijarlas |
| `TAREAS_BUZON` | Opcional. Buzón cuyos correos a `<buzón>+tarea@` se convierten en tarjetas de Tableros (necesita `gmail.modify` en la delegación). Sin fijar, `tic@` del colegio (`COLEGIO.correoTic`). Ver `docs/34-paleta-y-tareas-por-correo.md` |
| `EVALUACIONES_CLASSROOM_BUZON` | Opcional. Cuenta que publica las evaluaciones en las tutorías de Classroom (tiene que ser profe de ellas y un usuario real). Sin fijar, `tic@` del colegio (`COLEGIO.correoTic`). Ver `docs/16-evaluaciones.md` |
| `GOOGLE_CALENDAR_CONCURRENCIA` | Opcional. Llamadas a Calendar en paralelo al exportar «Mi horario» (1-10, por defecto 3) |
| `AUTOASM_CRYPTO_KEY` | Opcional. Clave para cifrar la contraseña del FTP de Apple School Manager; sin ella se deriva de `AUTH_SECRET` |
| `ANTHROPIC_API_KEY` | Opcional. Clave de la API de Anthropic (platform.claude.com → API keys) para el análisis con IA de Evaluaciones y para que ⌘K entienda las sustituciones escritas a mano (sin el nombre de nadie, docs/32). El modelo se elige en `/gestion/ajustes` (Claude Haiku 5.5 por defecto). Sin ella, el botón no sale y la pantalla dice qué falta |
| `NEXT_PUBLIC_ETAPAS_VISIBLES` | Opcional. Etapas que se ofrecen en los selectores vacíos, separadas por comas (`EI,EP,ESO` por defecto; `EI,EP,ESO,BACH` para ofrecer Bachillerato). No afecta a lo que se importa: lo importado siempre sale. Cambiarla exige redeploy |
| `APP_BASE_URL` | URL pública que usa **todo** el código para construir enlaces (`appBaseUrl()` en `src/lib/constants.ts`) — magic links, avisos por correo, botones de plantillas. **El único sitio donde cambiar de dominio es Vercel → Settings → Environment Variables, nunca el código.** Mientras `tools.consolacionburriana.com` no esté enganchado, va aquí la URL real de Vercel (p. ej. `https://consolacionburriana-tools1.vercel.app`); el día que el dominio esté listo, se cambia este valor y se redeploya. Sin fijar, cae a `https://tools.consolacionburriana.com`. En local, `http://localhost:3000` |

| `AUTH_SECRET` · `AUTH_GOOGLE_ID` · `AUTH_GOOGLE_SECRET` | Login Google (Auth.js v5) |

| `BLOB_READ_WRITE_TOKEN` | Vercel Blob (justificantes de Salidas) |

| `PUNTUALIDAD_AVISOS_COPIA` | Correos (separados por comas) que reciben copia del aviso del tercer retraso, además del tutor/a. Vacío = solo el tutor |
| `EMAIL_FROM_SUSTITUCIONES` | Remitente del módulo Sustituciones. En Consolación: `jeinfyprim@consolacionburriana.com`; necesita estar delegado para Gmail. Lo de la ESO sale siempre de `COLEGIO.correoJefaturaEso` (`jesecundaria@`), que también tiene que poder suplantarse (docs/32, decisión 34). |
| `SUSTITUCIONES_INFORME_COPIA` | (Retirada) Los informes de Sustituciones se enrutan por etapa a jeinfyprim, jesecundaria y titular. |
| `CRON_SECRET` | Secreto de los crons de Vercel (`vercel.json`): resumen semanal de Puntualidad, worker del Cuaderno de tutor, worker del envío de Evaluaciones, foto mensual de Números del cole, avisos programados de Oratorios, aviso diario de vencimientos de Tableros e informe mensual de Sustituciones (los avisos por sustitución NO usan cron: los programa Resend con `scheduled_at`, ver docs/32). El worker también lo usa para re-despertarse a sí mismo |

Cualquier var nueva se añade a esta tabla y a `.env.local.example` en el mismo commit que el
código que la usa. Los pasos para conseguir cada credencial (dónde se crea, qué se copia) están
en [`08-despliegue-y-fork.md`](./08-despliegue-y-fork.md).
Ya retiradas: las de `licencias-auth` (el login por cookie murió con el hito 2).

## Base de datos (Drizzle + Neon)

- **Todas las tablas en `src/db/schema.ts`**, agrupadas por módulo con su prefijo (`abc_`,
  `lic_`, `edu_`, `auth_`, `sal_`, `bl_`, `eval_`, `pun_`, `con_`, `cuad_`, `ora_`, `cal_`, `tab_`, `nou_`, `dis_`, `inv_`, `cue_`, `sust_`) y un comentario separador
  por bloque.
  Nombres de tabla y columna en `snake_case`; los exports TS en `camelCase`.
- ⚠️ **Antes de `pnpm db:push`, mira qué hay en Neon.** Push borra lo que no esté en
  `schema.ts`: si otra sesión está construyendo un módulo y ha aplicado sus tablas
  directamente, push se las lleva con sus datos (pasó el 4-sep con las `hor_*`, ver
  `00-desarrollos-futuros.md`). Cuando eso ocurre, los cambios se aplican con SQL aditivo en
  `src/db/sql/`, como `horarios.sql` y `cuaderno-tutor.sql`.
- **Cambios de schema siempre aditivos** vía `pnpm db:push`: añadir tablas/columnas sí; renombrar
  o borrar, solo con decisión explícita de David (hay datos reales de producción).
- **El SQL aditivo de `src/db/sql/` se aplica con `pnpm db:sql`**, no pegándolo a mano en la
  consola de Neon. Reglas de la casa: cada fichero es **idempotente** (`IF NOT EXISTS`,
  `ON CONFLICT DO NOTHING`), y **al crear uno nuevo se apunta en `src/db/sql/pendientes.txt`**
  — ese fichero es la lista de lo que le falta a Neon, y se vacía a medida que se aplica. Un
  cambio de schema sin su línea ahí es un cambio que alguien va a dar por hecho sin estarlo
  (pasó con `autoasm.sql`, tres días de histórico de entregas que no se guardaba).
- **Nunca borrar filas con significado histórico**: el patrón es `active=false` (así funcionan
  alumnos de Licencias y funcionará `edu_students`). Los borrados de verdad, solo para datos
  claramente erróneos y desde paneles con confirmación.
- La conexión se inicializa **lazy** en `src/db/index.ts` para que el build no explote sin
  `DATABASE_URL`. No cambiar ese patrón.
- Páginas server component que leen la BBDD llevan `export const dynamic = 'force-dynamic'`.
- **Lo que cuesta es el VIAJE, no la consulta.** Medido contra Neon: cada consulta cuesta
  ~127 ms de latencia, gane lo que gane el planificador. Así que 13 consultas en `Promise.all`
  valen lo mismo que una, y dos encadenadas valen el doble. Antes de optimizar una consulta,
  cuenta las **tandas**: lo que depende de un dato anterior casi siempre se puede resolver con
  una **subconsulta** (`inArray(tabla.col, db.select(...))`) en vez de esperar a un viaje
  previo. Ejemplos trabajados en `alumnado-server.ts` (`fichaAlumno`, 4 tandas → 1) y
  `horarios-server.ts`.
- **Nunca `db.select()` entero de una tabla con `extra`.** `select * from edu_teachers` (97
  filas) tarda 357 ms contra 128 ms pidiendo solo las cinco columnas del nombre: el `jsonb` del
  export se lleva el resto. Pide siempre las columnas que vas a usar.
- **Para mover un `?parametro=` de la URL sin recargar, `window.history.pushState`, no
  `router.replace`.** En una página `force-dynamic` que lee `searchParams`, `router.replace`
  re-renderiza la página ENTERA en el servidor a cada clic. Next integra el history nativo con
  `useSearchParams` justo para esto (guía «Shallow routing on the client»).
- IDs: `uuid` con default aleatorio. Fechas: `timestamp` con `defaultNow()` para `created_at`;
  `updated_at` se actualiza en el código de escritura.

## Rutas y estructura de un módulo

```
src/app/(public)/<modulo>/        # formularios públicos (familias) — sin login
src/app/gestion/<modulo>/         # paneles internos — detrás del login
src/app/api/<modulo>/...          # endpoints públicos del módulo (validados con Zod)
src/app/api/<modulo>/admin/...    # endpoints de gestión — SIEMPRE con guard de auth
src/lib/<modulo>.ts               # helpers puros (testeables, sin IO)
src/lib/<modulo>-server.ts        # queries Drizzle del módulo
src/lib/<modulo>-email.ts         # plantillas/envíos si el módulo manda correo
src/components/<modulo>/          # componentes propios del módulo
```

- **Un módulo con pantalla pública se asoma a la portada**: `/` no es un menú fijo, enseña
  los trámites abiertos en ese momento (campaña de licencias, salidas cobrando…). Si el
  módulo nuevo tiene una pantalla pública auto-explicativa, se declara en
  `src/lib/portada.ts` con su `accesoX()` puro — receta en [`22-portada.md`](./22-portada.md).
  Y si su panel interno también toca, su tarjeta va en `escritorio-cards.tsx`.
- **Guard de auth**: `src/lib/auth-guards.ts` — `requireModule('<modulo>')` /
  `hasModule('<modulo>')` en route handlers de gestión, `requireSession()` para endpoints que
  solo exigen claustro (formulario ABC), y `canAccess(user, modulo)` —el usuario entero, NO
  `user.role`: si no, se saltan los ajustes de módulos por persona— en el layout de cada sección de
  `/gestion/<modulo>`. `src/proxy.ts` (Next 16, sustituye a middleware) solo exige sesión.
- **Server Actions vs route handlers**: los formularios públicos y las descargas usan route
  handlers (`route.ts`, como todo lo existente). Para mutaciones de paneles internos nuevos se
  permiten Server Actions si simplifican; en ese caso el guard de auth va dentro de la action.
- **Validación**: todo payload que entra por la red pasa por un schema Zod compartido entre
  cliente (react-hook-form resolver) y servidor.

## UI

- **El diseño tiene su guía: [`docs/diseno.md`](./diseno.md).** De dónde sale cada pieza (todo
  lo común está en `src/components/ui/`: `Button`, `Input`, `Segmentado`, `Estado`, `Tarjeta`,
  `Confirmar`, `PaginaModulo`…), las reglas y lo que no se hace. Ningún módulo se pinta sus
  botones, campos o cabecera. Escaparate en `/gestion/diseno`; guardia, `pnpm diseno:guardia`.
- **shadcn/ui sobre @base-ui/react, NO Radix**: los Triggers (`PopoverTrigger`, `DialogTrigger`…)
  **no tienen `asChild`** — se les pasa `className` directamente o el render prop. Un `Link` con
  forma de botón: `className={buttonVariants({ … })}`.
- Mobile-first pensado para **iPad** (los usuarios reales): 44 px para lo que se toca, nada que
  dependa del ratón, barra de guardar fija con `safe-area-inset` (`BarraAcciones`), formularios
  completables en <90s.
- **Dark mode automático** (next-themes): todo componente nuevo se revisa en claro y oscuro.
- Animaciones con `motion/react` (transiciones de confirmación, checks "latentes" — ver
  Licencias como referencia). Haptics con `ios-haptics` vía `src/lib/haptics.ts`:
  `haptic.tap()` toque, `haptic.success()` éxito, `haptic.warning()` error/aviso.
- Gráficos con **recharts** y la paleta de datos (`--datos-*` en `globals.css`). Toasts con
  **sonner**. Iconos **lucide-react** (nada de emojis en la interfaz). Marca: logo
  `public/logobur.png` y azul.
- Textos de interfaz **en castellano**, tono cercano (como "¿algo más?").

## Cuenta de servicio de Google

Credencial, JWT por buzón suplantado, reintentos (429, 5xx y cuota), errores explicados y
`enParalelo`: **`src/lib/google-sa.ts`**. Un módulo nuevo que hable con Google lo usa en vez de copiar
otra vez la credencial. Un scope por acción, para que lo que falte en la delegación no rompa lo demás,
y un botón «Comprobar permisos» que diga qué falta (Calendarios y Correos y grupos lo tienen).
Todavía llevan su propia copia `email-gmail.ts`, `mihorario-google.ts` y `google-sheets.ts`.

## Email (API de Gmail / Resend)

- **Punto de entrada único**: `src/lib/email.ts` → `enviar(perfil, mensaje)` y
  `enviarLote(perfil, mensajes)`. Plantillas por módulo en `src/lib/<modulo>-email.ts`.
  **Nunca** instanciar Resend ni `googleapis` para mandar correo fuera de ahí: los adaptadores
  son `src/lib/email-gmail.ts` (API de Gmail, cuenta de servicio con delegación de dominio) y
  el bloque Resend de `email.ts`. Se elige por env (`EMAIL_TRANSPORTE[_<PERFIL>]`), sin deploy.
- **Perfiles de remitente** (`PerfilCorreo`: `licencias`, `salidas`, `abc`, `evaluaciones`,
  `puntualidad`, `cuaderno`, `oratorios`, `tableros`, `nouvinguts`, `sustituciones`, `general`): cada módulo manda desde su identidad. Licencias sale y contesta a
  `licencias@consolacionburriana.com` (centralizado, buzón real); el resto sale del buzón
  genérico y **el `Reply-To` lo pone quien envía** (`guard.email` del tutor/gestor en los
  routes de recordatorio y de evaluaciones), para que las familias no contesten al vacío.
  Un módulo nuevo con correo añade su perfil a `DEFECTOS` en `email.ts`, no un `from` suelto.
- **Mandar «como» una persona** (`mensaje.como = { nombre, email }`): con Gmail sale de SU buzón
  del dominio (suplantado por la delegación); con Resend, del remitente del perfil con su nombre
  y su `Reply-To`. Lo estrenó Oratorios: el aviso al profe es de compañero a compañero.
- Envíos masivos: `sendChunks` de `src/lib/correos.ts` con `{ perfil, replyTo }` — variables
  `{nombre}`, `{apellidos}`, `{curso}`, vista previa y envío de prueba antes del masivo.
  Ojo al transporte: Resend manda 100 por llamada pero su plan gratuito **corta a 100 al día**;
  **Gmail va de uno en uno** (≈ 2,5/s y ~2.000/día por buzón), así que un masivo de 300 familias
  tarda ~2 min. Eso no cabe en una petición con el navegador esperando: un masivo grande va
  **en segundo plano** con cola en BBDD y progreso en vivo — el patrón está en
  `evaluaciones-envios-server.ts` (cola + `after()` + worker que se vuelve a llamar).
- **Alta en Workspace** (una vez, consola de admin): en Seguridad → Control de API →
  Delegación de todo el dominio, añadir al Client ID de la cuenta de servicio el scope
  `https://www.googleapis.com/auth/gmail.send`. El `From` tiene que ser el buzón suplantado o
  un alias verificado suyo (`Enviar como`); los grupos no se pueden suplantar — si
  `licencias@` fuera un grupo, se pone `EMAIL_BUZON_LICENCIAS` con un buzón real que lo tenga
  como alias.

## PWA y service worker

- La app es **una única PWA** para toda la plataforma (`public/manifest.json`, ficha
  [`05-pwa.md`](./05-pwa.md)). Los iconos se generan con `python3 scripts/icono-app.py`
  (herramienta manual, necesita Pillow; usa `scripts/iconos-pwa.py` para sacar el emblema
  del colegio); no se editan a mano.
- **El service worker (`public/sw.js`) no cachea HTML de páginas ni `/api`, nunca.** Los
  iPads del claustro son compartidos: una pantalla con datos de alumnado en caché es
  información servida a quien no le toca. Solo se cachean estáticos con hash, iconos y la
  página `/offline.html`.
- Cualquier página de fallback que tenga que verse **sin red** va en HTML plano con estilos
  en línea (como `public/offline.html`): el CSS de Next lleva hash de build y puede no estar
  en caché justo el día que hace falta.

## Exportaciones y ficheros

- CSV de descarga: route handler protegido + generación en `src/lib/<modulo>-exports.ts`
  (referencia: `licencias-exports.ts`).
- Subida de archivos: **Vercel Blob privado** vía `src/lib/blob.ts` (ya existe; lo estrenó
  Salidas). Límite 10 MB, tipos `jpg/png/pdf/heic` validados en servidor; se sirve SIEMPRE por
  ruta API que comprueba permisos, nunca URL pública.
- **Identificación pública de familias**: nunca por nombre/apellidos. Usa
  `identifyFamily`/`verifyFamilyStudent` de `src/lib/familias-server.ts` (DNI tutor / NIA /
  token) y muestra solo `maskAlumno` ("Fra. M. Luc."). En cada petición posterior del flujo se
  revalida el identificador contra el alumno (los flujos públicos no tienen sesión).
- **Magic links de familias** (`fam_access_tokens`, `src/lib/fam-tokens-server.ts`): un token por
  **correo de tutor** que cubre a todos sus hijos; el formulario público lo lee de `?t=tok_…` y
  lo usa como identificador en el resto del flujo. Para estrenarlo en un módulo nuevo:
  `getFamiliasDeAlumnos` → `ensureTokens({ proposito })` → `urlAccesoFamilia(appBaseUrl(), …)`.
  Son **credenciales**: nunca se loguean, ni se listan en pantalla, ni se commitea el CSV.
  En los correos a familias sí se puede poner el nombre de pila de sus propios hijos (va a la
  dirección de sus tutores); el enmascarado es obligatorio en **pantalla**.
- Parseo de excels: **SheetJS (`xlsx`)** para `.csv/.xls/.xlsx`, detección de columnas por
  cabecera normalizada (mayúsculas sin acentos), nunca por posición.
- **Escribir** un `.xlsx` con estilos: `src/lib/xlsx-escribir.ts` (OOXML a mano sobre JSZip), no
  SheetJS — su versión community escribe datos, anchos y paneles, pero ni rellenos ni
  tipografías ni colores de pestaña. Sabe de fuentes, rellenos, alineado, anchos, columnas
  ocultas, panel congelado, autofiltro, color de pestaña, fechas y fórmulas, y con eso basta.
  Para dejarlo como **Google Sheet nativa**, se sube a Drive con conversión
  (`subirComoGoogleSheet`), igual que el cuaderno hace `.docx` → Google Doc: la API de Sheets no
  está habilitada en el proyecto de la cuenta de servicio.
- **Dejar un export en el Drive de quien lo pide**: `guardarEnDriveDe(email, { nombre, xlsx, formato })`
  de `src/lib/drive-usuario.ts` (Google Sheet o `.xlsx`) y, en la pantalla, `GuardarEnDrive` +
  `pedirGuardadoEnDrive` de `ui/guardar-en-drive`. La ruta es un **`POST`** (crea algo) que reutiliza
  el mismo libro que la descarga, con el mismo permiso y alcance; devuelve `{ id, nombre, url, formato }`.
  Suplanta a quien pulsa con el scope `drive.file` (ver `00-desarrollos-futuros.md`): el archivo es
  suyo y no queda copia en una carpeta del colegio. Nunca a una carpeta compartida con datos personales.
  Si ya hay un botón de descarga en Excel, pásalo como `tambienDescargar`: al elegir Excel se guarda en
  Drive **y** se baja al dispositivo.
- Parseo de **.docx**: también con SheetJS, sin dependencias nuevas — `XLSX.CFB.read()` abre
  el ZIP y `word/document.xml` se recorre con el árbol mínimo de `src/lib/horarios-lectores.ts`.
  No añadas `mammoth` ni `jszip` para esto.

## Etapas y cursos

Las etapas (`Etapa`: Infantil, Primaria, ESO, Bachillerato) y todo lo que se decide por curso
—reconocerlo, promocionarlo, si entra en el banco— viven en `src/lib/cursos.ts`. Reglas:

- **`ETAPAS` son todas las etapas** (lo que se importa, se reconoce); **`ETAPAS_VISIBLES`** son las que se
  *ofrecen* en selectores vacíos (`NEXT_PUBLIC_ETAPAS_VISIBLES`, por defecto sin Bachillerato: el
  colegio no lo tiene). Una lista de elegir etapas usa `ETAPAS_VISIBLES`; una pantalla que pinta datos,
  `ETAPAS` filtrada por lo que hay.

- **Nunca escribas `'EI' | 'EP' | 'ESO'` a mano** (ni `['EI','EP','ESO']`, ni `z.enum([...])`):
  importa `Etapa`, `ETAPAS` y `ETAPA_LABEL`. Así una etapa nueva entra sola.
- **Cuidado con lo que el compilador no ve**: un `Record<string, …>` inicializado con tres claves, o
  un `find(...)` sobre una lista fija, descartan en silencio las clases de una etapa nueva
  (pasó con `tutorias-panel` y con Evaluaciones). Recorre `ETAPAS`.
- **Cuidado con `else` = ESO** (`CASE … ELSE 2`, `return '… ESO'` al final): ahora hay una etapa
  detrás de la ESO. Números tenía varios.
- **No compares letras con `includes`**: `'BACH'` contiene la A, la B y la C.
- Una etapa nueva se añade a `ETAPAS`/`ETAPA_LABEL` y a `etapaDeCurso`, `cursoSiguiente` y
  `cursoEnBanco`; `tsc` señala los `Record<Etapa, …>` que faltan. Prueba de humo: los tests de
  `etapas-bachillerato.test.ts`.
- Al importar de Educamos, una etapa que no se reconoce **no importa** a ese alumno pero **no
  rompe** el fichero (ver `docs/02-integracion-educamos.md`).

## Parámetros del centro

Los valores que dependen de **cómo es el colegio** (niveles de cada etapa, promoción, desde dónde
hay banco de libros, hora límite de Puntualidad, calendario escolar, sesión, tamaño máximo de
archivo) viven en `src/lib/configuracion.ts` (`CONFIGURACION`), sin imports de valores para que
lo usen servidor y cliente. **No los escribas a pelo en código nuevo**, y si un texto de pantalla
repite un valor (`08:05`, `10 MB`), léelo de ahí. Lo que aún no está movido, y por qué, está en
[`09-parametros-del-centro.md`](./09-parametros-del-centro.md). Un test por parámetro fija los
valores de Consolación (`configuracion.test.ts`).

## Identidad del colegio

El dominio de Workspace, el nombre, el host y los buzones (Licencias, no-responder, soporte) viven
**solo** en `src/lib/colegio.ts` (`COLEGIO`), sin imports para que lo puedan usar servidor y cliente.
No escribas `consolacionburriana.com` a pelo en código nuevo: importa `COLEGIO`. Los tests sí
pueden usarlo como dato de ejemplo. Lo que no sale de ahí (logo, iconos, títulos, `manifest.json`)
está listado en el §6 de [`08-despliegue-y-fork.md`](./08-despliegue-y-fork.md).

## Datos personales (esto no es negociable)

- **Ningún export con datos reales se commitea.** `.gitignore` ya bloquea `*educamos*`; ante
  cualquier fichero nuevo con datos personales, primero gitignore, luego trabajar con él, y
  borrarlo al terminar.
- Fixtures de test: **datos inventados** que imiten la estructura real. Nunca recortes de
  ficheros reales.
- **Datos bancarios: no se importan ni se guardan** (decisión en `02-integracion-educamos.md`).
- No loguear datos personales (`console.log` de errores: sí el mensaje, no la fila entera).
- Minimización en pantalla pública: patrón de nombre enmascarado a 3 letras ("Dav.") de
  Licencias para cualquier búsqueda expuesta a familias.

## Definition of done (cada casilla de checklist)

0. `pnpm test` pasa (si tocaste algún helper puro de `src/lib/*.ts`).
1. `pnpm lint` y `pnpm build` pasan.
2. Verificado de verdad: prueba manual en dev o llamada a la API con datos reales de dev
   (no "debería funcionar").
3. La casilla `[ ]` de la ficha se marca `[x]` **en el mismo commit** que el código.
4. Si cambió el estado global de un módulo, se actualiza la tabla maestra de `plataforma.md`.
5. Decisiones nuevas que hayan surgido: apuntadas en `00-desarrollos-futuros.md`, nunca
   resueltas en silencio.
6. Si tocaste pantallas: `pnpm diseno:guardia` en verde y la lista «Antes de dar una pantalla
   por hecha» de [`diseno.md`](./diseno.md) repasada (claro/oscuro, 390 y 1180 px, 44 px,
   `loading.tsx`, estado vacío).
7. **No se apunta como pendiente «probarlo con sesión real» ni «dar una vuelta»** (David, 23-nov-2026: «yo
   siempre doy una vuelta, no me lo apuntes»). Lo que se verifica se verifica (tests, Neon, la pantalla pintada en
   local); lo que solo falta que David lo use no es una casilla.

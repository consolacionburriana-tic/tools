# Tools Consolación · visión de la plataforma

Este repo deja de ser "una herramienta" para convertirse en la **navaja suiza digital del
colegio**: un único sitio (`tools.consolacionburriana.com`) donde viven módulos pequeños e
independientes que, en general, siguen el mismo patrón:

> **formulario (a veces con archivo adjunto) → datos centralizados en Neon → aviso/notificación
> a quien tiene que enterarse (Resend)**.

Cada módulo resuelve una gestión concreta del día a día del colegio. No comparten lógica de
negocio entre sí, pero sí comparten infraestructura: base de datos, envío de correo, y (cuando
estén listos) el login por roles y la BBDD central de alumnado/tutores importada de Educamos.

---

## Cómo se organiza esta documentación

Convención de nombres: `docs/plataforma.md` es el mapa (este documento); el resto van numerados —
`0x-*` para piezas transversales y `1x-*` para módulos.

Léelo en este orden si te incorporas a una sesión de desarrollo (persona o agente):

1. **`docs/plataforma.md`** *(este documento)* — el mapa: qué módulos hay, en qué estado está
   cada uno, el roadmap de hitos y las decisiones de arquitectura compartidas.
2. **[`docs/04-convenciones-tecnicas.md`](./04-convenciones-tecnicas.md)** — CÓMO se escribe
   código aquí: patrones, gotchas del stack, reglas de datos personales y definition of done.
   Lectura obligada antes de implementar nada.
   **[`docs/diseno.md`](./diseno.md)** — CÓMO se pinta: las piezas comunes de
   `src/components/ui/`, las reglas de diseño y lo que no se hace. Antes de tocar una pantalla.
3. **[`docs/00-desarrollos-futuros.md`](./00-desarrollos-futuros.md)** — una página: lo que
   está para decidir, ideas sin decidir y limpieza técnica pendiente.
4. **[`docs/08-despliegue-y-fork.md`](./08-despliegue-y-fork.md)** — dónde se hace cada cosa para
   desplegar el repo en otro colegio (fork con cuentas propias). Si tocas algo que afecte a
   variables de entorno, cuentas externas o al schema inicial, actualízala en el mismo commit.
5. **`docs/<nn>-<modulo>.md`** — un documento por módulo/pieza con su plan funcional, plan
   técnico y checklist de fases (formato heredado de `11-licencias-v2.md`, que fue el primero).

**Regla de oro:** antes de tocar un módulo, lee su ficha. Antes de decidir alcance nuevo, mira
«Para decidir» en `00-desarrollos-futuros.md`. Cuando una decisión se cierra, se mueve
del doc de futuros a la sección "Decisiones cerradas" de la ficha del módulo correspondiente.

### Protocolo "sigue haciendo" (para agentes)

Cuando David diga "sigue haciendo" (o equivalente) sin más contexto, este es el algoritmo:

1. Lee la **tabla maestra de estado** (abajo) y el **roadmap de hitos** para ver qué toca.
2. Abre la ficha del hito activo y busca la primera casilla `[ ]` sin marcar de la fase en curso.
3. Si la casilla depende de una **decisión pendiente** o de un **input de David** (credenciales,
   accesos, ficheros), sáltala, dilo explícitamente al final de la sesión, y sigue con la
   siguiente casilla desbloqueada.
4. Implementa, verifica (build + prueba manual o por API), y **marca la casilla `[x]` en la
   ficha en el mismo commit** que el código. Una casilla sin marcar = no está hecho; una casilla
   marcada = está hecho y verificado.
   Excepción: una casilla puede marcarse `[~]` = "código terminado, pendiente solo de
   verificación o credenciales de David" — cuenta como bloqueada (ver punto 3), no como
   pendiente de implementar. No abuses de este estado: solo cuando el código ya existe y
   funciona, y lo único que falta es algo que solo David puede dar o probar.
5. Si durante el trabajo surge una decisión nueva, no la tomes en silencio: apúntala en
   `00-desarrollos-futuros.md` (en «Para decidir», en una línea) y
   menciónala al reportar.
6. Al terminar la sesión, actualiza la tabla maestra si algún estado cambió (⬜ → 🟡 → ✅).

---

## Schema en Neon

`src/db/sql/pendientes.txt` es la lista de ficheros SQL que el repo tiene escritos y **Neon
todavía no**. Mientras no esté vacío, hay código en producción esperando su tabla o su
columna. Se aplica de una vez, con `DATABASE_URL` en el entorno o en `.env.local`:

```bash
pnpm db:sql --pendientes --dry   # qué haría
pnpm db:sql --pendientes         # aplicarlo (todos los ficheros son idempotentes)
```

Al aplicarlos: quitarlos de `pendientes.txt` y marcar las casillas `[~]` → `[x]` de la ficha
del módulo, en el mismo commit.

**Ahora mismo no queda nada pendiente** `auth-vistos.sql` (la tabla `auth_vistos`: la bienvenida del escritorio sale una vez por persona) se aplicó el 10-dic-2026. `licencias-cobro-secretaria.sql` (`lic_cobro_informes` y `lic_cobro_descargas`: el informe de cobro para secretaría) se aplicó el 3-dic-2026. `dispositivos-sustitucion-profes.sql` (la categoría Sustitución pasa a `ambos`: los iPads de sustitución también se dan a profesorado) se aplicó el 2-dic-2026. `edu-bajas.sql` (la tabla `edu_bajas` y `edu_sustituciones.baja_id`: las bajas del profesorado en Sustituciones) se aplicó el 23-nov-2026. `dispositivos-categorias.sql` (la tabla `dis_categorias`: las categorías de iPads del cole editables, con Sustitución y Profesorado sembradas) se aplicó el 18-nov-2026. `sustituciones-envios-resend.sql` (`sust_envios.resend_id`, correos de Sustituciones programados por Resend sin cron) se aplicó el 18-nov-2026. `sustituciones-etapas-confirmacion.sql` y `sustituciones-horarios-envios.sql` (etapas, confirmaciones, segunda persona, horas parciales y envíos programados de Sustituciones) se aplicaron el 16-nov-2026. `inventario-edificios.sql` (edificios, plantas, tipos de espacio, el Pabellón y los nombres de las salas de Horarios) y `inventario.sql` (las nueve tablas `inv_*` de Inventario y aulas, con los cuatro Excel de David dentro) se aplicaron el 16-nov-2026. `oratorios-calendario.sql` (`ora_preferencias` y `ora_sesiones.respuesta_profe`) y `oratorios-juntas.sql` (`ora_sesiones.juntas`, clases juntas en un momento) se aplicaron el 5-nov-2026. `fuente-unica-fase2.sql` (borra las columnas copia de `lic_students`) y `licencias-campana-promociona.sql` (`lic_campaigns.promociona`) se aplicaron el 5-nov-2026. `mihorario-exportar-titular.sql` (`mih_exportaciones.de_profe_id`, exportar a Calendar el horario de a quien se sustituye) y `edu-sustituciones.sql` (la tabla `edu_sustituciones`, quién sustituye a quién) se aplicaron el 2-nov-2026. `dispositivos-cargadores.sql` (la tabla `dis_cargadores`) se aplicó el 26-oct-2026, y ese día se volcaron en Neon los iPads de sustitución S1–S21 con sus cargadores. `dispositivos.sql` (las cuatro tablas `dis_*` de Dispositivos 1:1) se aplicó el 20-oct-2026. `nouvinguts.sql` (las cuatro tablas `nou_*` de Nouvinguts) se aplicó el 19-oct-2026. `alumnado-servicios.sql` (`comedor` y
`complementarias` de `edu_students`) y `licencias-profes.sql` (`lic_licencias_profes`) se
aplicaron el 19-oct-2026, y `oratorios-taller.sql` (el tipo `taller_pc`, Taller de Pensamiento Computacional, en `ora_tipos`) también. `evaluaciones-envios-cola.sql` (cola del envío en segundo plano) y `evaluaciones-destacados-ia.sql` (`eval_destacados`, `eval_insights` y `cfg_ajustes`) se aplicaron el 15-oct-2026. `oratorios-catalogo.sql` (la tabla `ora_catalogo` del abanico de Sesiones, `ora_sesiones.catalogo_id` y `ora_tipos.sin_repetir`) se aplicó y verificó el 4-oct-2026. `tableros.sql` (las siete tablas `tab_*` y la semilla del equipo TIC con sus dos tableros) se aplicó y verificó el 3-oct-2026. `oratorios.sql` (las cuatro tablas `ora_*` y la semilla
de Oratorio y Godly Play) se aplicó y verificó el 30-sep-2026. `calendarios.sql` y `calendarios-clases.sql` (las tablas `cal_*` de Calendarios del dominio) se aplicaron y verificó el 30-sep-2026. `numeros-fotos.sql` (la tabla `num_fotos` del histórico de Números del cole) se aplicó y verificó el 28-sep-2026. `licencias-banco-report.sql`
(`lic_campaigns.banco_report_at`) y `licencias-pedidos-editorial.sql` (la tabla de tiradas de
pedidos a editoriales) se aplicaron y verificaron el 16-sep-2026; los tres de la sesión del
9-sep-2026 (`cuaderno-plantillas-etapas.sql`, `profes-nombre-mostrado.sql` y `autoasm.sql`), ese
mismo día.

---

## Tabla maestra de estado

Esta tabla es el check-list general: para cada módulo o pieza transversal, si está **planificado
a nivel funcional** (sabemos qué tiene que hacer), si tiene **plan técnico** (sabemos cómo se va
a construir) y si está **implementado** (ya funciona en el repo).

| Módulo / pieza | Plan funcional | Plan técnico | Implementado | Ficha |
|---|---|---|---|---|
| Registro ABC (conductas disruptivas) | ✅ | ✅ | ✅ (login del claustro; alumnado enlazado por NIA y en siglas; panel en `/gestion/abc`) | [`10-registro-abc.md`](./10-registro-abc.md) |
| Licencias digitales | ✅ | ✅ | ✅ (Fases 0-3 + 5: campaña completa de punta a punta — pedido a editoriales de pago **y** del banco de libros (dos pedidos separados), **envío de los códigos a cada alumno desde la app** (pegar la columna del Excel de la editorial, asignación en orden, sobrantes, correo por licencia), **licencias del profesorado** (pegar y repartir, 19-oct-2026, en Neon), seguimiento 🧾/📤/💰, **cobro con el informe para secretaría** (un botón en Económica → enlace abierto de 3 meses con los .xlsx de Educamos por curso, el Excel y el PDF, estado de descargas; 3-dic-2026, en Neon) y esquema del proceso; informes verificados contra Neon. Los pedidos salen como Google Sheets por editorial en Drive, con PDF. `licencias-envios.sql` aplicado en Neon) | [`11-licencias-v2.md`](./11-licencias-v2.md) |
| BBDD central Educamos (alumnos + tutores + profes) | ✅ | ✅ | 🟡 (poblada y en uso: 640 alumnos y 54 profes activos —97 fichas contando bajas—; faltan pantallas de gestión. Tutor personal por alumno en uso: 56 alumnos repartidos; nombre visible del profesorado editable en `/gestion/profes`. **Coberturas por baja** (2-nov-2026; se llamaban «Sustituciones» hasta el 13-nov-2026): lo que Educamos marca como sustituto —y lo que se apunte a mano, con fechas opcionales— hace que quien sustituye herede las tutorías y los avisos del titular, el horario en Mi horario, los avisos de Oratorios y una sugerencia de grupos en Correos y grupos, mientras dure; falta pulsar «Releer de Educamos» tras desplegar) | [`02-integracion-educamos.md`](./02-integracion-educamos.md) |
| Auth (login Google) + roles/permisos + grupos de usuarios | ✅ | ✅ | ✅ (sesión 10 meses; grupos encima del rol desde el 12-nov-2026, con Pastoral creado sin miembros; falta prueba OAuth real de David) | [`01-auth-roles.md`](./01-auth-roles.md) |
| Escritorio de administración (bienvenida) | ✅ | ✅ | ✅ (por rol, en grupos: «Ahora», «Tu día» y cinco grupos, con buscador y pensado para iPad en horizontal; reordenado 2026-10-20) | [`03-escritorio-admin.md`](./03-escritorio-admin.md) |
| Portada pública (`/`) | ✅ | ✅ | ✅ (dinámica: enseña los trámites abiertos —campaña de licencias, salidas cobrando— y el acceso del claustro si no hay ninguno; con sesión del claustro, `/` lleva al escritorio, y «Ver como familia» la enseña con `?vista=familia`) | [`22-portada.md`](./22-portada.md) |
| Salidas y pagos | ✅ | ✅ | ✅ (Blob activo, correos de recordatorio activos; falta export CSV) | [`15-salidasypagos.md`](./15-salidasypagos.md) |
| Banco de libros | ✅ | ✅ | ✅ (participantes, AMPA, lotes, valoración por libro, resumen agregado y conector Excel→catálogo; schema al día en Neon) | [`12-bancolibros.md`](./12-bancolibros.md) |
| Evaluaciones de actividades | ✅ | ✅ | ✅ (Fases 0-4 en producción: editor con presets, formulario público, envío por correo (Resend, también programado), dashboard y comparativas · evaluación conjunta alumnado + profesorado + familias · comentarios destacados y análisis con IA (Claude)) | [`16-evaluaciones.md`](./16-evaluaciones.md) |
| Puntualidad (retrasos de entrada) | ✅ | ✅ | ⏸ **desactivado** desde 2026-10-20 (`modulosDesactivados`; nada borrado). Antes: ✅ (Fases 0-3 en Neon y verificadas; tutorías de 2026-27 asignadas en las 28 clases, así que los avisos ya salen) | [`17-puntualidad.md`](./17-puntualidad.md) |
| Alumnado (ficha por alumno) | ✅ | ✅ | 🟡 (navegador por clase, buscador y ficha completa con los 8 módulos, todo copiable de un toque; alcance por etapa verificado contra la app. Pestañas por clase de protección de datos —un check general sí/no que despliega imagen, redes, AMPA y ONG, más la desestimación del correo del alumno—, banco de libros, AMPA y **venta de materiales** (columnas creadas por secretaría/dirección/TIC, pagado/no/becado/no aplica), e **informes a medida en PDF, Excel y CSV**. Desde el 19-oct-2026, **comedor y complementarias** (pestaña con filtros y «Lista del comedor», chips en la ficha) y **listas rápidas en Excel** (lista de clase, correos del alumnado y de las familias); SQL aplicado en Neon) | [`21-alumnado.md`](./21-alumnado.md) |
| Cuaderno de tutor | ✅ | ✅ | 🟡 (motor, cola, panel, asignaturas por curso, compartir y **lista de clase en Google Sheets** listos y probados con datos reales; tablas ya en Neon. Falta la tirada real de documentos con las plantillas definitivas) | [`18-cuaderno-tutor.md`](./18-cuaderno-tutor.md) |
| PWA en iPad (transversal, priorizada) | ✅ | ✅ | 🟡 (Fases 1-2: iconos con el emblema real, atajos, service worker y página de sin conexión; falta la QA en iPad de David) | [`05-pwa.md`](./05-pwa.md) |
| Horarios (transversal: rejillas, horarios de clase y de profe) | ✅ | ✅ | 🟡 (infantil, primaria y ESO importados y navegables en `/gestion/horarios`: profesorado con acceso a salas especiales desde «Mi horario»; Aula de Creatividad añadida) | [`07-horarios.md`](./07-horarios.md) |
| AUTOASM (Apple School Manager) | ✅ | ✅ | ✅ (los seis CSV de ASM: se generan de la BBDD central o del ZIP del curso pasado, se validan, se navegan y se descargan; falta la subida real a ASM de David) | [`19-autoasm.md`](./19-autoasm.md) |
| Mi horario (ver el mío, anotar en los huecos y llevarlo a Google Calendar) | ✅ | ✅ | 🟡 (Fases 0-3 y 6 hechas y en Neon; falta la primera prueba real contra Google Calendar y probar las anotaciones con sesión real) | [`20-mi-horario.md`](./20-mi-horario.md) |
| Tareas de la plataforma (fallitos e ideas de módulos) | ✅ | ✅ | ✅ (botón flotante en `/gestion` para apuntar en dos segundos, tablero a pantalla completa en `/gestion/tareas`, copiar para pegar a un agente; TIC lo lleva, dirección/secretaría/orientación reportan) | [`23-tareas.md`](./23-tareas.md) |
| Números del cole (recuentos por clase, curso, etapa y colegio, copiables, con fotos mensuales) | ✅ | ✅ | ✅ (en `/gestion/numeros`: ocho pestañas, tocar un número enseña quiénes son, copiar / WhatsApp / imprimir A4, fotos mensuales; ideas para más adelante en su ficha) | [`24-numeros.md`](./24-numeros.md) |
| Classrooms y calendarios (clases de Classroom y calendarios del dominio: limpieza en bloque y meter profes en clases ajenas) | ✅ | ✅ | 🟡 (en `/gestion/calendarios`, solo TIC. Calendarios: escaneo, pestañas por curso, inborrables y borrado en bloque, **en uso** (~1.400 borrados). Clases: filtros por antigüedad, texto y fecha de creación; borrar clases y añadir profe escritos, falta que David delegue `classroom.courses` y `classroom.rosters` y estrenarlos) | [`25-calendarios.md`](./25-calendarios.md) |
| Oratorios, Godly Play y Talleres (planificar momentos en la hora de otro profe, con Calendar y aviso por correo; el **Taller de Pensamiento Computacional** de primaria es un tipo más, desde el 19-oct-2026) | ✅ | ✅ | 🟡 (en `/gestion/oratorios`: disponibilidad, asistente semana a semana con avisos 🔴/×N, autocompletar, estados, Google Calendar probado de verdad —sin correo de Google por defecto y con el ✅ verde cuando el profe acepta—, correos agrupados por profe con cron diario, números y vista del claustro, y **el abanico de Sesiones** —lo que se hace en cada momento, preseleccionado al planificar y revisado para que no se repita en la vida escolar del alumno—; falta el primer correo real, que David meta su abanico y repase las decisiones 🤖, el horario del PDC **y el de primaria** en Neon —sin él, el taller se planifica con ➕ A mano— y el calendario del taller) | [`26-oratorios.md`](./26-oratorios.md) |
| Tableros (tareas por equipos, estilo Trello: tableros kanban con prioridad, fecha, responsables, checklist, enlaces y seguimiento) | ✅ | ✅ | ✅ (en `/gestion/tableros`, todo el claustro, pero **solo se ve lo de los equipos en los que estás**: ni dirección ni TIC ven tableros ajenos. Arrastrar en iPad, aviso flotante de lo vencido, tarjeta en el escritorio y correos de asignación y diario de vencimientos. Equipo TIC sembrado con Desarrollo interno y Mantenimiento de aulas. Falta el primer correo real) | [`27-tableros.md`](./27-tableros.md) |
| Nouvinguts (ciclo de vida del alumno nuevo: matrícula, claves, protección de datos, correo, iPad, ASM, licencias… hasta cerrar su ciclo) | ✅ | ✅ | 🟡 (en `/gestion/nouvinguts`: lista con la línea de pasos de cada alumno, ficha con sus pasos y notas, apuntar a mano, proceso arrastrable; las altas de la sincronización de Educamos entran solas y se vinculan con lo apuntado. Tablas `nou_*` en Neon. Falta estrenarlo con altas reales) | [`28-nouvinguts.md`](./28-nouvinguts.md) |
| Dispositivos 1:1 (el iPad de cada alumno —comprado, de casa, prestado o de un hermano—, las cuotas y los iPads del cole por categorías: sustitución —los del alumnado—, profesorado y las que añada el colegio, como TEC o AL) | ✅ | ✅ | 🟡 (en `/gestion/dispositivos`, TIC, secretaría y dirección: alumnado del alcance de AUTOASM por clase, cuotas en Excel y CSV, inventario con alta en serie, modelos e historial; enganchado al paso «iPad» de Nouvinguts y al aviso «No se lleva el iPad a casa» de la ficha de Alumnado. Tablas `dis_*` en Neon, **categorías de iPads del cole editables** (pestañas nuevas con su prefijo, 18-nov-2026), **cargadores de cada iPad del cole** y el inventario de sustitución (S1–S21) ya volcado el 26-oct-2026. Falta el volcado del estado del alumnado y cerrar cómo se cobra) | [`29-dispositivos.md`](./29-dispositivos.md) |
| Inventario y aulas (cada aula por su número de puerta y la clase que la ocupa cada curso; equipamiento audiovisual, mesas y sillas, antenas wifi, arreglos y el material de robótica con sus kits numerados) | ✅ | ✅ | 🟡 (en `/gestion/inventario` desde el 16-nov-2026, TIC, secretaría y dirección: seis secciones, informes para imprimir y Excel; los cuatro Excel de David volcados en Neon (`inventario.sql`). «Clases de cada aula» con propuesta por tutor o ciclo y aviso del 10-jul al 30-sep. Dos edificios (Colegio C0-C3, Pabellón P0-P2) con el tipo de cada espacio, y cruzado con Horarios: mismos nombres y la puerta de cada aula en el navegador. Falta que David marque lo que ha llegado de robótica) | [`33-inventario.md`](./33-inventario.md) |
| Paleta ⌘K y tareas por correo (transversal: ir a cualquier herramienta, tablero, aula o alumno, y apuntar una tarea de Tableros en una línea o reenviando un correo) | ✅ | ✅ | 🟡 (⌘K / Ctrl+K y la lupa de la barra en todo `/gestion` desde el 16-nov-2026, probado; las tareas por correo a `tic+tarea@` están escritas y esperan a que David añada `gmail.modify` a la delegación de dominio) | [`34-paleta-y-tareas-por-correo.md`](./34-paleta-y-tareas-por-correo.md) |
| Sustituciones del profesorado (ausencias de horas o días en infantil, primaria y ESO: quién cubre cada hora por la disponibilidad de cada profe y la prioridad del centro, avisos programados con confirmación, «Mis sustituciones», recuentos e informe mensual por etapa) | ✅ (13-nov-2026, ampliado el 16-nov) | ✅ | 🟡 (módulo en `/gestion/sustituciones`, todas sus tablas en Neon; **rediseño del 23-nov-2026**: la semana en la rejilla de cada etapa (o en calendario para Infantil y Primaria o todo el cole) con estados —confirmada, cubierta, borrador, sin cubrir— o colores por ciclo/curso, apuntar tocando una casilla o con ⌘K en lenguaje natural, sustituciones de una parte de la hora, **Salidas** que liberan profes (importables del módulo Salidas), jefaturas por etapa, aviso a Jefatura cuando confirman, correos de la ESO desde `jesecundaria@` y «Mis sustituciones» abierta a todo el claustro; **Bajas** con quién la cubre; faltan el cuadro del centro en el importador y ver salir el primer correo de verdad) | [`32-sustituciones.md`](./32-sustituciones.md) |
| Correos y grupos (cuentas de Google cruzadas con Educamos: crear correos, cada alumno en la unidad de su clase, suspender y archivar bajas, grupos con reglas) | ✅ | ✅ | 🟡 (en `/gestion/cuentas` desde el 20-oct-2026: TIC gestiona, secretaría ve. Leer Google en real (1.237 cuentas, 70 alumnos y 2 profes sin correo); crear, mover, suspender, unidades y grupos escritos: faltan tres scopes en la delegación y confirmar las unidades de cada clase) | [`30-cuentas.md`](./30-cuentas.md) |
| Libro de cambios (auditoría de las casillas de Alumnado: quién, cuándo, antes y después; restaurar un cambio entero o una línea; el sync de Educamos se anota sin poder restaurarse) | ✅ | ✅ | 🟡 (3-nov-2026: protección de datos, banco, AMPA, comedor y complementarias; pestaña «Historial de cambios» e historial en la ficha para secretaría/dirección/TIC. Falta probarlo con sesión real; la venta de materiales aún no se audita) | [`31-auditoria.md`](./31-auditoria.md) |
| ✅ **Fuente única de alumnado** (transversal) | ✅ | ✅ | ✅ **Era prioridad máxima desde el 1-nov-2026.** Hecha el 5-nov-2026: Licencias lee de `edu_students` en vivo, las altas de Educamos entran solas en la campaña y `lic_students` ya no tiene columnas duplicadas. Incluye el botón «Crear la campaña siguiente» | [`06-fuente-unica-alumnado.md`](./06-fuente-unica-alumnado.md) |

Leyenda: ✅ hecho y verificado · 🟡 empezado y en uso, pero le falta algo (lo que falta va entre
paréntesis) · ⬜ sin empezar.

> **Última revisión de esta tabla contra Neon: 5-sep-2026** (la fila de Licencias, revisada
> contra el código el 16-sep-2026; sin acceso a Neon en esa sesión). Los estados se van quedando viejos
> solos; cuando toques un módulo, comprueba su fila y actualiza esta fecha.

> Cuando arranquemos un módulo cualquier día, este documento dice de un vistazo qué falta:
> si falta el "plan funcional", tocan preguntas y decisiones (ver `00-desarrollos-futuros.md`).
> Si el funcional ya está pero falta el técnico, toca diseñar schema + rutas. Si ambos están en
> ✅ y falta implementado, toca picar código siguiendo las fases de la ficha.

---

## Roadmap de hitos (orden de implementación)

El orden importa porque los módulos nuevos dependen de las dos piezas transversales. No se
empieza un hito hasta que el anterior está funcional (no hace falta que esté perfecto).

| # | Hito | Ficha | Por qué en este orden |
|---|---|---|---|
| 1 | **BBDD central Educamos → Neon** (`edu_*`) | [`02`](./02-integracion-educamos.md) | Todo lo demás consume alumnado/tutores de aquí. Sin esto, cada módulo repetiría su import manual. |
| 2 | **Auth + roles** (`auth_*`) + **escritorio de administración** | [`01`](./01-auth-roles.md) · [`03`](./03-escritorio-admin.md) | Los módulos nuevos nacen ya detrás del login; el escritorio es "lo que ves tras el login", así que va junto. |
| 3 | **Migración de ABC y Licencias** al nuevo login y a `edu_students` | [`10`](./10-registro-abc.md) · [`11`](./11-licencias-v2.md) | Cierra la deuda: `/admin` sin auth y `licencias-auth.ts` con password fija. |
| 4 | **Salidas y pagos** (`sal_*`) | [`15`](./15-salidasypagos.md) | Primer módulo nuevo completo; introduce la subida de archivos (Vercel Blob). |
| 5 | **Banco de libros** (`bl_*`) | [`12`](./12-bancolibros.md) | Necesita el modelo anual lote↔alumno bien pensado; se apoya en `edu_students`. |
| 6 | **Evaluaciones** (`eval_*`) | [`16`](./16-evaluaciones.md) | Motorcito de formularios propio; el más independiente, puede ir en paralelo si conviene. |

Fuera de esos seis hitos, y por eso no llevan número: los **horarios**
([`07-horarios.md`](./07-horarios.md), Fase 0 hecha — los estrena Puntualidad y enseguida los
piden sustituciones y documentación de clase); el **cuaderno de tutor**
([`18-cuaderno-tutor.md`](./18-cuaderno-tutor.md), construido de una pieza en septiembre de 2026:
no dependía de nada nuevo, solo lee `edu_*`); y la **PWA** ([`05-pwa.md`](./05-pwa.md),
priorizada por David — Fases 1-2 hechas: iconos, atajos, service worker y página de sin
conexión). Auditoría de cambios y dashboard de dirección siguen como ideas en
`00-desarrollos-futuros.md`.

---

## Principios de arquitectura compartidos

- **Monolito modular en Next.js (App Router).** Cada módulo vive en su propia carpeta de rutas
  (`src/app/(public)/<modulo>` si es formulario público, `src/app/gestion/<modulo>` si es panel
  interno) y no depende de las demás.
- **Una base de datos (Neon + Drizzle), un schema por módulo con prefijo de tabla propio**:
  `abc_*` Registro ABC · `lic_*` Licencias · `edu_*` BBDD central Educamos · `auth_*` usuarios y
  roles · `sal_*` Salidas y pagos · `bl_*` Banco de libros · `eval_*` Evaluaciones ·
  `hor_*` Horarios · `sust_*` Sustituciones puntuales · `num_*` Números del cole · `ora_*` Oratorios, Godly Play y Talleres · `tab_*` Tableros · `nou_*` Nouvinguts · `dis_*` Dispositivos 1:1 · `inv_*` Inventario y aulas · `cue_*` Correos y grupos · `pun_*` Puntualidad y `con_*` consecuencias (prefijo aparte a propósito: una consecuencia no
  siempre nace de un retraso, ver [`17-puntualidad.md`](./17-puntualidad.md)). Así
  cualquiera puede ver en `src/db/schema.ts` a qué módulo pertenece cada tabla sin leer código.
- **Alumnos y tutores como recurso compartido en `edu_*`.** La fuente de verdad administrativa
  es Educamos; se exporta desde Educamos y se **resincroniza a mano** contra Neon (patrón
  vista previa → upsert, igual que el sync de Licencias con Google Sheets). Los módulos leen de
  `edu_students`/`edu_guardians`, nunca mantienen su propio listado (salvo snapshots justificados
  como `lic_students`, que congela el alumnado por campaña). Ver `02-integracion-educamos.md`.
- **Profesores:** hoy `teachers` es una tabla común (usada por ABC); a futuro se alimenta también
  del export de Educamos o del propio alta de usuarios en `auth_users`.
- **Notificaciones por email con Resend.** Ya integrado (`src/lib/email.ts`,
  `src/lib/licencias-email.ts`). Los módulos nuevos reusan ese cliente, no crean uno propio.
- **Login único con Google, permisos por rol.** Un login central con Google (cuentas del dominio
  para gestión) y una matriz rol→módulos. Sustituye al `/admin` sin auth y al password fijo de
  Licencias. Ver `01-auth-roles.md`.
- **Dos puertas, y las dos son dinámicas.** `/gestion` (escritorio del claustro) enseña
  módulos según tu **rol**; `/` (portada pública) enseña trámites según el **momento del
  curso**: la campaña de licencias mientras está abierta, las salidas mientras cobran, y si
  no hay nada, lo dice y ofrece la entrada del profesorado. Un módulo con pantalla pública
  y auto-explicativa se asoma a la portada declarándose en `src/lib/portada.ts`; ver
  [`22-portada.md`](./22-portada.md). Ningún módulo se enlaza "a pelo" desde la portada.
- **Etapas y cursos, en un solo sitio: `src/lib/cursos.ts`.** Infantil, Primaria, ESO y
  Bachillerato (`Etapa`, `ETAPAS`, `ETAPA_LABEL`), cómo se reconoce un curso, cómo se promociona
  y si entra en el banco. Ningún módulo enumera las etapas a mano: importa de ahí (ver
  [`04-convenciones-tecnicas.md`](./04-convenciones-tecnicas.md#etapas-y-cursos)). Nombre, dominio
  y buzones del colegio: `src/lib/colegio.ts`; parámetros del centro (niveles, promoción, banco,
  hora límite, calendario…): `src/lib/configuracion.ts`, inventario en
  [`09-parametros-del-centro.md`](./09-parametros-del-centro.md).
- **Identificación pública de familias SIN datos personales**: los formularios de familias
  nunca buscan por nombre/apellidos ni muestran datos sin enmascarar. Patrón común en
  `src/lib/familias{,-server}.ts`: DNI/NIE del tutor → sus hijos como "Fra. M. Luc." · NIA →
  alumno directo · **magic link** (`?t=tok_…`, un enlace por familia que combina a todos sus
  hijos; generación en `src/lib/fam-tokens-server.ts`, transversal a los módulos). Decisión de
  protección de datos (2026-07-11), obligatoria para cualquier módulo público nuevo.
- **Subida de archivos con Vercel Blob** (cuando un módulo la necesite; el primero será Salidas
  y pagos). Un único helper compartido en `src/lib/blob.ts` cuando exista.
- **Cada módulo se documenta con el mismo patrón**: sección "Estado", "Decisiones cerradas",
  "Plan técnico" y checklist de "Fases". Así el estado de desarrollo de cualquier funcionalidad
  es legible por cualquier agente sin tener que preguntar.

### Cómo añadir un módulo nuevo (para el próximo que se plantee)

1. Crear `docs/1x-<modulo>.md` con el mismo formato (Estado → Decisiones cerradas → Plan
   técnico → Fases con checklist). Implementar siguiendo `04-convenciones-tecnicas.md`.
2. Añadir su fila en la tabla maestra y, si procede, en el roadmap de este documento.
3. Elegir prefijo de tablas y declararlo en `src/db/schema.ts`.
4. Decidir en la ficha qué roles acceden (ver `01-auth-roles.md`) y registrarlo en la matriz de
   permisos (`src/lib/permissions.ts` cuando exista).
5. Carpeta de rutas: pública (`src/app/(public)/<modulo>`) si recibe formularios de
   familias/alumnado, o de gestión (`src/app/gestion/<modulo>`) si es panel interno.
6. Consumir alumnado/tutores desde `edu_*`; no crear imports manuales nuevos.

---

## Módulos existentes (resumen)

### Registro ABC — conductas disruptivas
Formulario rápido (<90s, pensado para iPad) donde el profesorado registra incidencias de
conducta de alumnado con NEE: contexto, comportamientos, antecedentes, consecuencias y qué
redirección se aplicó. Panel de administración con listado y gráficos. Detrás del login del
claustro (el panel, además, con el módulo `abc`); el alumnado se da de alta a mano por **NIA**
contra `edu_students` (son pocos, de mucha necesidad) y en pantalla solo se ven **dos
iniciales** ("R.H.") y la clase.
Detalle completo en [`10-registro-abc.md`](./10-registro-abc.md).

### Puntualidad
**⏸ Desactivado desde el 20-oct-2026** (no se usa por ahora; se enciende quitándolo de
`CONFIGURACION.modulosDesactivados`).
Registro exprés de los retrasos de entrada de secundaria (puertas cerradas a las 8:05):
buscador de alumno, asignatura, hora, y guardar — con el historial del alumno a la vista
mientras se registra. Cada 3 retrasos sin justificar avisa al tutor/a por correo con un
enlace de un clic para fijar el día que el alumno se queda sin patio, y hay resumen semanal
a tutores. Panel con dashboard, ficha por alumno y consecuencias; tutores ven solo sus
clases. Detalle completo en [`17-puntualidad.md`](./17-puntualidad.md).

### Licencias digitales
Formulario público donde las familias se identifican (DNI del tutor o NIA del alumno,
identificación común de `src/lib/familias-server.ts`), eligen sus
libros digitales con precios en vivo y confirman el pedido; panel de gestión (`/gestion`) con
dashboard "quién falta", exportaciones CSV, packs, correos masivos y sincronización con Google
Sheets. Cubre la campaña entera (Fases 0-3 y 5): recoger pedidos, **pedir a las editoriales** (dos
informes: las de pago, incremental, y las gratis del banco de libros, censo completo),
**mandarle a cada alumno su código** desde `/gestion/licencias/envios` (se pega la columna del
Excel de la editorial, se reparte en orden, los que sobran quedan en el almacén, y sale un correo
por licencia marcándolas una a una) y cobrar con el CSV de Educamos, con seguimiento 🧾/📤/💰 por
pedido. Quien se pierda tiene el **esquema del proceso** en `/gestion/licencias/proceso`. Queda el
enganche a la BBDD central (Fase 4). Detalle completo en [`11-licencias-v2.md`](./11-licencias-v2.md).

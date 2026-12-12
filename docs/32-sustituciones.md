# Sustituciones · cubrir las ausencias del profesorado (Infantil, Primaria y ESO)

**Estado:** plan funcional ✅ · plan técnico ✅ · implementado 🟡 (todas las tablas en Neon; rediseño del 23-nov-2026 con
calendario semanal, estados, salidas, jefaturas por etapa, «Mis sustituciones» abierta y ⌘K; faltan el cuadro del centro en
el importador y ver salir el primer correo de verdad — ver §5). Las sustituciones largas de Educamos ya se llaman
**Coberturas por baja**.

> **Rediseño del 23-nov-2026 (David).** Lo principal pasa a ser **un calendario de la semana** (decisión 28): las horas a
> escala de reloj (cada etapa tiene su rejilla, así que Infantil y Primaria van juntas en el mismo eje), cada hora que pide
> sustituto pintada con su **estado** (decisión 29: **Confirmada** verde · **Cubierta** azul · **Borrador** gris punteado ·
> **Sin cubrir** ámbar · **Correo con error** rojo), y las salidas y bajas de cada día encima. Se apunta **tocando un hueco**
> (esa hora ya marcada), **el nombre del día** (el día entero) o con **⌘K** en lenguaje natural (decisión 27); todo en un
> panel al lado, sin salir de la semana, con la propuesta hecha: elegir quién falta, el motivo y «Guardar y avisar» (o
> «Borrador»). En el móvil, día a día. **Jefaturas por etapa** (decisión 30): José Miguel Batalla lleva Infantil y Primaria
> y Lucía Vives la ESO (se cambia en Ajustes del colegio); cada una ve por defecto solo lo suyo en todas las secciones y
> puede mirar lo de la otra con un toque. **Salidas** (decisión 25), **aviso a Jefatura cuando un sustituto confirma**
> (decisión 26) y **«Mis sustituciones» abierta a todo el claustro**, solo con lo de hoy en adelante y ya avisado (decisión
> 16). Lo que sustituye a lo anterior en lo que se contradiga (la pantalla «Hoy» y la de «Nueva ausencia» desaparecen).

> **Ajustes acordados el 16-nov-2026:** el perfil de correo sale desde
> `jeinfyprim@consolacionburriana.com`; el aviso al sustituto incluye un enlace para confirmar y da las
> gracias; las horas de Lectura de Jorge y Santiago van inmediatamente después de Codocencia en la
> prioridad; en la ausencia se puede desactivar el aviso al profesor sustituido (apagado por defecto
> para «Baja»). Los resúmenes mensuales se separan por etapa: EI+EP a `jeinfyprim@…`, ESO a
> `jesecundaria@…` y el informe conjunto a `titular@…`. Estos acuerdos sustituyen las instrucciones
> anteriores de las decisiones 7, 10 y 12 en lo que se contradigan. Las ausencias se asignan a la
> etapa principal de `edu_teachers.etapa`; si está vacía se usa la primera etapa de `edu_teachers.etapas`.

> **Bajas y ajustes del 23-nov-2026 (David).** Nueva sección **Bajas** (`/gestion/sustituciones/bajas`,
> decisión 22): se anota quién está de baja, desde cuándo (pasado o futuro), con un **alta prevista**
> (posible) o un **alta** (segura o ya llegada), el **motivo** (enfermedad, accidente, maternidad,
> paternidad, riesgo durante el embarazo, otros) y si es **ampliable**, y **quién la cubre**. Es el sitio
> donde se gestionan las Coberturas por baja: lo que viene de Educamos sale arriba para acogerlo y
> ponerle fechas; la tarjeta de Profesorado sigue, con un enlace aquí. Mientras alguien está de baja
> **no recibe sustituciones** (con o sin sustituto); fuera de esas fechas, sí. Además: los sustitutos ya
> salen en «Profe que falta» y en Disponibilidad (antes no: no tienen horario propio, lo heredan);
> **ningún correo sale en sábado ni domingo** (lo que tocaba sale el lunes a las 8; «Enviar ya» lo
> salta, decisión 10); el **Huerto** es un nivel más de la prioridad (decisión 7), y la rejilla de
> disponibilidad deja **subir a mano también una clase propia** (decisión 15). Lo que sustituye a lo
> anterior en lo que se contradiga.

> **Ampliación solicitada el 16-nov-2026:** los avisos por sustitución se encolan para respetar el
> límite de las 18:00 y la antelación máxima de dos días; se entregan desde las 08:00 (Europe/Madrid)
> sin cron: el correo se entrega a **Resend con `scheduled_at`** y Resend lo dispara a su hora (ver
> la decisión 10, «Programación sin cron», y el arreglo del 18-nov-2026). La propuesta admite un segundo sustituto con franja manual dentro de
> la sesión. Cada fila elegida significa que el ausente no asiste a esa sesión, aunque quede sin
> cubrir, y cuenta en las cifras. Números permite elegir una cuenta activa de Jefatura/Dirección y
> etapa del envío manual. Las cuentas con rol Dirección comparten rol; la titular tiene opción fija.

> **14-nov-2026 · rama de Jose Miguel rehecha sobre este plan.** Su primer borrador (`codexJM/sustituciones`) seguía el
> plan antiguo (un solo día, por tramo, solo EI/EP, motivo en los correos) y se aplicó en Neon con otra forma de tablas,
> sin datos. Se ha rehecho entero sobre lo de aquí, conservando lo que valía (perfil de correo, cron, arreglo del build
> de ABC). Lo que se decidió al implementarlo está en [`00-desarrollos-futuros.md`](./00-desarrollos-futuros.md)
> («Sustituciones (14-nov-2026)»).

Idea y primer plan de Jose Miguel Batalla (12-nov-2026, con David). Revisado contra el código y
contra los horarios reales de Neon y cerrado con David el 13-nov-2026 (§1: lo que cambió y por qué).

Ruta: `/gestion/sustituciones` (secciones **Semana · Salidas · Bajas · Disponibilidad · Historial · Números**, y un
enlace a **Correos y avisos**). Grupo del escritorio: **Organización del centro**, pero con
**icono en índigo**, no en el teal del grupo, para no confundirlo con Oratorios (decisión 20).
«Mis sustituciones» en `/gestion/mis-sustituciones`, para todo el claustro (decisión 16).

Cuando un profe falta unas horas o unos días, Jefatura tiene que decidir quién entra en cada una
de sus clases, avisar a cada sustituto y al ausente, y llevar la cuenta de cuántas horas falta
cada uno y por qué. Hoy se hace de memoria y con el horario en papel. Este módulo lo convierte
en: **elijo profe, fechas y motivo → la app me dice qué clases quedan descubiertas y me propone a
quién mandar, por la disponibilidad y la prioridad del centro → reviso, confirmo y salen los
correos.**

> **Coberturas por baja ≠ Sustituciones.** Lo que Educamos marca como sustituto («Ángela cubre la
> baja de Alejandro mientras dure», ficha [`02`](./02-integracion-educamos.md), tarjeta en
> `/gestion/profes`) se llamaba «Sustituciones» y desde el 13-nov-2026 se llama **Coberturas por
> baja**, en pantalla y en código (`src/lib/coberturas-baja.ts`, `coberturas-baja-server.ts`,
> `components/profes/coberturas-baja-panel.tsx`, `/api/profes/admin/coberturas-baja`,
> `/api/cuentas/admin/coberturas-baja`; la tabla sigue siendo `edu_sustituciones`). Así el nombre
> «sustituciones» queda **libre y entero** para este módulo. Los dos conviven y este lee de aquel
> (decisión 4).

### Glosario (para quien lo implemente)

| Palabra | Qué es |
|---|---|
| **Ausencia** | Un profe, de tal a tal fecha, un motivo, y las sesiones de esos días en las que no está. Una fila de `sust_ausencias`. |
| **Sesión ausente** | Cada hora de cada día de esa ausencia, con su foto (fecha, hora, grupo, materia, aula). Una fila de `sust_sesiones`. Es lo que se **cuenta**. |
| **Hay que cubrirla** | Sesión ausente en la que el ausente es quien da la clase a un grupo. Si no (era codocencia, una reunión…), cuenta pero no necesita sustituto. |
| **Sesión cubierta** | Sesión ausente con sustituto asignado. |
| **Ocupación** | Lo que un posible sustituto está haciendo a esa hora según su horario (una clase, una codocencia, una reunión de Pastoral, nada…). |
| **Nivel** | El escalón de la lista de prioridad en que cae una ocupación (`Codocencia` es el 1). Lo da el horario, igual para todos. |
| **Disponibilidad** | Lo dispuesto que está **cada profe en cada franja** de su semana: **Sí** · **Si hace falta** · **Solo urgencia** · **No**. Sale sola del horario y Jefatura la retoca a mano (decisión 15). Es lo primero que ordena. |
| **Cuadro del centro** | El cuadro «HORARIO SUSTITUCIONES» del `.docx` de horarios: el resumen de quién está para sustituir en cada hora. Segundo criterio de orden (decisión 8). |

---

## 1. Revisión del 13-nov-2026: lo que cambió y por qué

El plan de partida era bueno en lo funcional; estos fallos habrían salido en producción:

1. **«Mismo tramo» no sirve: cada etapa tiene su rejilla.** En Neon, un martes, la 2ª de EP es
   09:45-10:30 y en EI no hay 2ª (la 1ª va de 09:00 a 10:10); la ESO tiene otras dos. Comparar
   por tramo u orden deja fuera a media plantilla y empareja horas que no coinciden. **Se compara
   por solape de horas** (`horaInicio`/`horaFin`), como ya hace Oratorios (`solapa()`).
2. **El periodo «vigente» de horarios no vale tal cual.** En septiembre y junio manda un periodo
   que **solo tiene rejilla de EP**. Hay que resolver el periodo **por rejilla** (decisión 4).
3. **La lista de prioridad no existe como tal en el horario.** No hay una actividad
   «Codocencia» ni «TIC»: son un **rol** (segundo profe en una clase) o **etiquetas** de reuniones
   y coordinaciones. Se mapeó contra Neon (decisión 7).
4. **Faltaban exclusiones**: otro profe que también falta ese día, alguien que **ya cubre** otra
   hora a la misma hora, el responsable de un **Oratorio** fechado ese día a esa hora
   (`ora_sesiones`) y el titular de una baja cubierta. Sin eso, la app propone a la misma persona
   en dos aulas.
5. **«Se omite a quien tenga otra asignación concurrente» se contradecía** con la propia lista:
   todo candidato tiene algo a esa hora (la codocencia, la reunión…). La regla buena sale de la
   disponibilidad (decisión 6).
6. **El correo no decía el grupo**, que es lo primero que necesita el sustituto. Ahora: hora,
   **grupo**, materia, aula e indicaciones, y la hora y el sitio también en el asunto.
7. **Datos de salud.** «Médico», «Enfermedad leve» o «Baja» son datos de salud (categoría
   especial del RGPD). **El motivo no sale nunca en los correos** ni en «Mis sustituciones», y en
   informes y cifras se agrupa en «Actividad escolar / Personal» (decisión 11).
8. **No había vida después de confirmar**: cambiar un sustituto, añadir una hora, anular la
   ausencia, un correo que falla. Ahora sí (decisiones 9 y 10).
9. **No había reparto**: siempre saldría la misma persona. Desempate por **quien menos ha
   cubierto** (decisión 8).
10. **Choque de nombres**: el código de las sustituciones largas ocupaba `src/lib/sustituciones.ts`.
    **Resuelto**: ahora son las Coberturas por baja (hecho el 13-nov-2026, ver arriba).
11. **`hor_actividades.cubre_sustitucion` no se usa.** Su comentario mezclaba dos preguntas
    contrarias. Las reglas de este módulo viven en su configuración.
12. **Interruptor «Avisar por correo»** para registrar a posteriori sin mandar correos a
    destiempo, y los días tienen que ser **lectivos** (ni fin de semana ni `hor_festivos`).

---

## 2. Decisiones cerradas

1. **Alcance: infantil, primaria y ESO** (David, 13-nov-2026: «a la ESO hay que llevarlo
   también»). `CONFIGURACION.sustituciones.etapas = ['EI', 'EP', 'ESO']`, nunca a mano en el
   código. Un candidato puede ser **cualquiera** del claustro, dé en la etapa que dé: se mira su
   horario en todas sus rejillas.
   En la ESO, hoy (Neon, 13-nov-2026), **no hay ninguna hora de guardia importada**: casi todo lo
   liberable es departamento (20 sesiones), atención a familias (19) y a alumnado (16),
   coordinaciones y reuniones, que caen en «Otras horas sin alumnado» (nivel 13). Si algún día se
   importan guardias, van las primeras (nivel «Guardia»).
2. **Acceso.** Módulo `sustituciones`, que ven Jefatura (`jefe`), Dirección (`direccion`; titular
   y pedagógica comparten rol, David 12-nov-2026), Secretaría y TIC (estos dos y `supertic` lo
   reciben solos al entrar en `MODULES`, ver `permissions.ts`). No va a orientación ni al resto
   del claustro. Quien tiene el módulo lo ve y lo edita todo, **motivo incluido** (David,
   13-nov-2026: también Secretaría y TIC). La **rejilla de disponibilidad la marca Jefatura**
   (David, 13-nov-2026), es decir, quien tiene el módulo.
3. **Una ausencia es un profe, de tal a tal fecha, y un motivo** (David, 13-nov-2026). Un solo día
   es `desde = hasta`, que es lo de por defecto. Para cada día se eligen sus sesiones (de salida,
   las que hay que cubrir). Como mucho `maxDiasAusencia` días lectivos (15 por defecto): una baja
   más larga es una **cobertura por baja** y la pantalla lo dice con un enlace a Profesorado. Dos
   ausencias del mismo profe pueden caer el mismo día (a 1ª por médico, a 5ª por una salida), pero
   **no pueden solaparse** en horas.
   Motivos (en `configuracion.ts`, en este orden): **Actividad escolar · Médico · Médico familiar
   · Enfermedad leve · Baja · Otros**. «Otros» pide una nota corta.
4. **Qué horario tiene alguien en una fecha** (la función clave, `horarioDelDia(fecha)`):
   - Día de la semana de la fecha (1-5). Sábado, domingo o `hor_festivos`: ese día se salta y la
     pantalla lo dice.
   - Para **cada etapa**: de los periodos que contienen la fecha y **tienen rejilla con ámbito**
     de esa etapa, gana el de más `prioridad`. **Si no hay nada subido, se mantiene el horario
     ordinario** (David, 13-nov-2026): en septiembre y junio hoy solo primaria tiene horario
     propio, así que infantil y la ESO siguen con el ordinario hasta que se suba el suyo, y en
     cuanto se suba manda solo, sin tocar nada. Vale para cualquier etapa y cualquier periodo
     especial. En pantalla, una línea discreta lo dice («Infantil: horario ordinario, no hay de
     septiembre»), para que nadie se extrañe.
   - Sesiones de esas rejillas en ese día, con su tramo (horas), asignación, actividad, grupos,
     profes (rol, `principal`), materia y aula (`hor_sesiones.aula`/`espacio_id` pisa a la de la
     asignación). Solo `tipo = 'sesion'` (recreos, comedor… no se cubren desde aquí).
   - **Coberturas por baja vigentes** en esa fecha (`esVigente`, `aplicarCoberturasBaja` de
     `src/lib/coberturas-baja.ts`): el horario del titular **pasa** al sustituto. El titular de
     una baja cubierta no se propone como candidato ni se le puede apuntar una ausencia (sale con
     una nota «Su baja la cubre Ángela»).
   - Todo en **una tanda** de consultas en `Promise.all` (04-convenciones: cuesta el viaje). Para
     una ausencia de varios días, una tanda para todo el rango, no una por día.
5. **Qué sesiones del ausente hay que cubrir** (todas salen en la lista; estas van marcadas de
   salida y con «Hay que cubrirla»):
   - la sesión **tiene grupo** (`hor_asignacion_grupos` no vacío) **y** el ausente es
     `principal` en ella, **o** es el único profe;
   - si en esa misma sesión hay **otro profe que no falta** (codocencia en su clase), se le
     propone a él primero, nivel «Ya está en el aula» (David, 13-nov-2026), **y se le avisa** con
     su propio correo: «A 3ª tienes codocencia en 2º B; como falta Marta, te quedas tú con el
     grupo» (plantilla `en_aula`, decisión 17).
   Las demás (codocencia en clase ajena, PT/AL, reuniones, atención a familias, Dirección…)
   salen desmarcadas: Jefatura puede marcarlas para que **cuenten** como ausencia, pero nunca
   piden sustituto (`hay_que_cubrir = false`).
6. **Quién puede cubrir una sesión** (`proponerSustitutos`, puro y con tests). Para cada sesión a
   cubrir, cada profe activo del claustro es candidato si, en esa fecha y en las horas que
   **solapan** con la sesión:
   - no es el ausente, no tiene **otra ausencia** confirmada que solape, y no es titular de una
     baja cubierta vigente;
   - no **cubre ya** otra sesión que solape ese día (confirmada en BBDD **o** elegida en esta
     misma propuesta, para que la propuesta no reparta a la misma persona dos veces);
   - no es responsable de un **Oratorio** ese día a esa hora (`ora_sesiones` con estado distinto
     de `anulado`);
   - su **disponibilidad** en esa franja (decisión 15) no es **No**. Si varias ocupaciones
     solapan, manda la **peor** disponibilidad y el **peor** nivel.
   - Una **hora libre** (nada en el horario) solo cuenta si ese día tiene algo antes **y** después
     (está en el colegio), y es «Solo urgencia» (David, 13-nov-2026: «libres no trabaja en
     realidad»).
7. **La lista de prioridad de David, traducida al horario real** (comprobado en Neon el
   13-nov-2026). Vive en `CONFIGURACION.sustituciones.niveles`, en este orden; gana el **primer**
   nivel que case. Las etiquetas se comparan normalizadas (mayúsculas, sin acentos):

   | # | Nivel | Casa con… (actividad · condición) | En Neon hoy (ordinario) |
   |---|---|---|---|
   | 0 | Ya está en el aula | el otro profe de **la misma sesión** que se cubre | — |
   | 1 | Guardia | `guardia` | 0 (no hay importadas) |
   | 2 | Codocencia | `clase`/`tutoria` con grupo y el candidato **no** es `principal` (rol `apoyo`) | 62 asignaciones EI+EP, 15 profes |
   | 3 | Lectura | etiqueta contiene `LECTURA` (Jorge y Santiago; 16-nov-2026) | — |
   | 4 | Tut. indiv. | etiqueta contiene `TUTORIA INDIVIDUAL` | 4 sesiones + 1 alternada con Orientación |
   | 5 | J.E. | `coordinacion`, etiqueta contiene `JEFATURA` | 6 sesiones, 1 profe |
   | 6 | A.L. | `apoyo_al` | 11 sesiones con profe |
   | 7 | P.T. | `apoyo_pt` | 13 sesiones con profe |
   | 8 | Godly | `oratorio`, etiqueta contiene `GODLY` | 4 sesiones |
   | 9 | TIC | `reunion`, etiqueta **igual a** `TIC` | 5 sesiones, 1 profe |
   | 10 | Pastoral | etiqueta contiene `PASTORAL` | 2 sesiones, 5 profes |
   | 11 | Gabinete | etiqueta contiene `ORIENTACION` (David, 13-nov-2026: Gabinete es Orientación) | 2 sesiones |
   | 12 | Dirección | `coordinacion`, etiqueta empieza por `DIRECCION` | 27 sesiones, 1 profe |
   | 13 | Otras horas sin alumnado | **sin grupo** y actividad `atencion_padres`, `atencion_alumnos`, `departamento`, `reunion`, `coordinacion`, `libre_disposicion` u `otros` (David, 13-nov-2026: «al final del orden de prioridad») | la mayoría de la ESO |

   **Nunca liberables**: una clase o tutoría propia como `principal` (dejaría otra clase sola),
   cualquier hora **con grupo** que no sea codocencia (el Almuerzo de infantil, por ejemplo), un
   `oratorio` que no sea Godly y las etiquetas de `nuncaLiberables` (`TALLER DE PENSAMIENTO`,
   `ALMUERZO`: son horas con alumnos aunque el horario no ponga el grupo).
   **Huerto** (David, 23-nov-2026: «cuenta como opción disponible para sustituir»): sale de
   `nuncaLiberables` y es un nivel propio justo **después de Godly**, «Si hace falta». En Neon es un
   `oratorio` con etiqueta «Huerto», sin grupo, un profe y dos sesiones.
   Sondeo con estos niveles (primaria, mañanas, sin el 13): entre 2 y 12 candidatos por hora;
   **el martes a 6ª salen 0** (todo el claustro está en la reunión de Coordinación, que con el
   nivel 13 pasa a ser liberable en último lugar). «Sin cubrir» es un estado normal, no un error.
8. **Orden de los candidatos (y el reparto).** 1) **disponibilidad**: Sí, luego Si hace falta;
   2) **nivel** de la lista; 3) **está en el cuadro del centro** para esa hora (David, 13-nov-2026:
   «se puede consultar también, en segundo orden de prioridad»), ver decisión 21; 4) quien
   **continúa** (ya va a cubrir la sesión anterior o siguiente de esta misma ausencia ese día: el
   mismo adulto toda la mañana en infantil); 5) **menos sesiones cubiertas en los últimos 30
   días**; 6) nombre. La propuesta elige el primero de cada sesión, en orden de fecha y hora, y lo
   descuenta antes de la siguiente (decisión 6). **«Solo urgencia» nunca se elige sola**: sale en
   el desplegable, en su grupo, para que Jefatura lo decida. Junto a cada nombre, las que lleva
   este mes («· 3 este mes») y, si está, «en el cuadro».
9. **Ciclo de vida.** La propuesta **no se guarda** (vive en la pantalla hasta confirmar).
   Confirmar crea la ausencia y sus sesiones **en una sola escritura** (`db.batch`) y **vuelve a
   comprobar en el servidor** que ningún sustituto se ha ocupado mientras tanto (dos personas de
   Jefatura a la vez): si alguno choca, `409` con el nombre, el día y la hora, y no se guarda nada.
   Después, desde la ficha de la ausencia: **cambiar el sustituto** de una hora (incluido «Sin
   cubrir»), **añadir o quitar** una hora, **alargar o acortar** las fechas, editar indicaciones,
   **anular** la ausencia (el profe al final viene: `estado = 'anulada'`, no se borra, deja de
   contar) y **reenviar** avisos. Las ausencias no se borran nunca (04-convenciones: histórico).
10. **Correos** (perfil nuevo `sustituciones` en `email.ts`; plantillas en
    `sustituciones-email.ts`, con el mismo estilo que `oratorios-email.ts`: de compañero a
    compañero, sin firmas ni logos, y un **bloque por hora** con raya azul, que es lo que se busca
    al abrirlo). Salen desde `jeinfyprim@consolacionburriana.com`.
    Los textos se editan en Ajustes (decisión 17); **cuándo y dónde** no se pueden quitar:
    - **El asunto dice la hora y el sitio**: `Sustitución · mar 17 nov · 10:30 · 2º B (aula 2B)`;
      con varias horas, `Sustituciones · mar 17 nov · 10:30 y 12:30 · 2º B`; con varios días,
      `Sustituciones · del 17 al 19 nov · 4 horas`.
    - **A cada sustituto, uno** con todas sus horas de esa ausencia. Cada bloque, en grande la
      **hora** («10:30 – 11:15 · martes 17 de noviembre») y el **lugar** («Aula 2B · 2º B ·
      Matemáticas»), las **indicaciones** si las hay y el botón **«Añadir a mi Google Calendar»**
      (decisión 18). **Sin motivo.**
    - **Al codocente que se queda con su grupo**, el suyo (`en_aula`, decisión 5).
    - **Al ausente, uno**: qué horas se cubren y quién entra en cada una (y cuáles se quedan sin cubrir), solo si Jefatura activa el envío; para «Baja» viene apagado por defecto. Tampoco repite el motivo.
    - **Cambios**: al sustituto nuevo, el aviso normal; al que deja de serlo, «ya no hace falta que
      cubras…»; al ausente, la lista actualizada. **Anulación**: a todos los sustitutos y al ausente.
    - Cada sesión guarda `aviso_estado` (`no` · `programado` · `enviado` · `error`): un correo que falla **no
      deshace** la ausencia; la ficha enseña el error y el botón «Reenviar».
    - **Programación sin cron** (18-nov-2026; antes un cron diario a las 7:05 UTC lo entregaba todo, y si
      el cron no corría —Hobby solo admite 2 diarios— el correo se quedaba en «programado» para siempre).
      Reglas de `cuandoEnviar`: nunca antes de las 08:00 ni después de las 18:00 (Madrid), como mucho
      2 días antes y **nunca en sábado ni domingo** (`sinCorreoLosDias`, David 23-nov-2026): lo que
      caería en fin de semana sale el **lunes a las 8**. **Enviar ya** se lo salta: un interruptor en
      Nueva ausencia y un botón en la ficha cuando hay avisos programados (`enviarYa`). Si toca ya, sale por el transporte del perfil; si toca más tarde, **se entrega a
      Resend con `scheduled_at`** (`programar()` en `email.ts`; sale por Resend aunque el transporte
      global sea Gmail, que no sabe programar) y se guarda el id en `sust_envios.resend_id`. Resend solo
      guarda 30 días: si la hora pasa de 29, o `RESEND_API_KEY` no está, queda `pendiente`.
      `repasarEnvios()` (en `after()` al abrir **Hoy** y la **ficha**, sin cron) cuadra cuentas:
      pregunta a Resend por los programados ya vencidos (→ `enviado`/`error` y el estado de la hora),
      y entrega los `pendiente` (los manda si ya tocan y la ventana está abierta, o los programa en
      Resend si ya caben).
    - **Cambios con correos en vuelo.** Cambiar, quitar o acortar horas cancela (en Resend, con
      `cancelarProgramados`) **solo** los correos que tocan esas horas y el resumen del ausente, no los
      de los demás sustitutos (antes se cancelaban todos y el resto quedaba «programado» sin correo).
      Un correo lleva todas las horas de un sustituto: si se cancela por una hora, las otras se vuelven
      a avisar. A quien su correo se canceló antes de salir no se le manda «ya no hace falta».
    - **Resend gratis corta a 100 correos al día** (ver 16-evaluaciones): holgado para sustituciones.
      El remitente `jeinfyprim@…` sale por Resend en los programados, así que el dominio tiene que
      estar verificado en Resend (comprobado el 18-nov-2026 programando y cancelando un correo).
    - Botón **«Confirmar sustitución»** en el correo al sustituto; registra la confirmación desde un enlace personal. El correo incluye un agradecimiento.
    - Opción **«Enviar correo al profesor sustituido»**; desactivada por defecto cuando el motivo es «Baja».
11. **Cuentas y datos de salud.** Cada sesión ausente de una ausencia confirmada cuenta **para el
    ausente**; cada sesión cubierta, **para el sustituto**. En cifras e informes el motivo se
    agrupa en **Actividad escolar** (motivo «Actividad escolar») y **Personal** (el resto) (David,
    12-nov-2026). El motivo concreto solo se ve en la ficha de la ausencia y en el historial,
    dentro del módulo. No se loguea.
12. **Informe mensual** del mes anterior, el **día 1**, por cron (`/api/sustituciones/cron/informe`, protegido con `CRON_SECRET`, en `vercel.json`). Se separa en tres envíos: Infantil+Primaria a `jeinfyprim@consolacionburriana.com`, ESO a `jesecundaria@consolacionburriana.com` y el conjunto de EI+EP+ESO a `titular@consolacionburriana.com`. Es idempotente: `sust_informes` guarda el mes y los destinatarios enviados. Los buzones viven en `colegio.ts` (`correoJefaturaInfantilPrimaria`, `correoJefaturaEso`, `correoTitular`) y el reparto por etapa en `CONFIGURACION.sustituciones.informes`; el asunto lleva la etapa (`Sustituciones · Octubre · ESO`). Cada ausencia cuenta en la etapa del profe que falta (la primera de `etapa`/`etapas`): quien da en primaria y en la ESO cuenta en una sola.
    Incluye el total del mes, el desglose por profe y el acumulado del curso; el motivo se agrupa
    en Actividad escolar / Personal. En Números se puede previsualizar y enviar a mano.
13. **Curso académico** con `academicYearActual(fecha)` de `src/lib/constants.ts`, guardado en la
    ausencia (los totales del curso no dependen de recalcular fechas).
14. **Foto, no referencia.** Cada sesión ausente guarda fecha, hora, tramo, grupos, materia, aula y
    nombres: una reimportación de horarios **borra y rehace** `hor_sesiones`, así que
    `hor_sesion_id` se guarda **sin FK**, solo como pista.
15. **Rejilla de disponibilidad** (la de Lucía en la ESO, con el patrón de la de Oratorios). Por
    profe y franja de su semana, uno de cuatro estados, con icono de lucide y su texto (nada de
    emojis en pantalla, `diseno.md`). Lo que sale solo del horario está en
    `CONFIGURACION.sustituciones.disponibilidadPorDefecto`, **configurable** (David, 13-nov-2026):

    | Estado | Icono | Quiere decir | Sale solo del horario cuando a esa hora tiene… |
    |---|---|---|---|
    | **Sí** | `Smile` (verde) | Intentamos que sí | Ya está en el aula, Guardia |
    | **Si hace falta** | `Meh` (neutro) | Disponible | Codocencia, Tut. indiv., J.E., A.L., P.T., Godly, TIC, Pastoral, Gabinete, Dirección, Atención a familias y el resto de «Otras horas sin alumnado» |
    | **Solo urgencia** | `Frown` (ámbar) | Si no hay otra, pero intentamos que no | Hora libre en el colegio |
    | **No** | `Ban` (gris) | No se le propone | Clase propia, y todo lo nunca liberable |

    (David, 13-nov-2026: codocencia, tutoría individual y atención a familias, «si hace falta».)
    Dentro de un mismo estado ordena el nivel, así que atención a familias queda detrás de toda la
    lista. **Solo se guarda lo que Jefatura cambia a mano** (`sust_disponibilidad`), por **día +
    hora de inicio y fin** y curso, no por id de tramo (como `ora_disponibilidad`: reimportar
    horarios no lo borra). Una clase propia como principal sale en «No», pero **se puede subir a mano**
    (David, 23-nov-2026: «pueden pasar cosas»; antes no se podía): la casilla dice «a mano · tiene
    clase» y la propuesta la tiene en cuenta como cualquier retoque. Un botón
    «Volver a lo del horario» borra los retoques de un profe.
16. **«Mis sustituciones»: abierta a todo el claustro desde el 23-nov-2026** (`misSustitucionesParaTodos = true`; David:
    «que lo puedan ver los profes, pero solo las de hoy o del futuro, y solo si ha salido el aviso por correo»). Cada uno ve
    lo suyo de hoy en adelante y solo lo que ya le ha llegado por correo (`sust_envios` enviado a su dirección con esa hora);
    nada de lo pasado. Grande y por días («Hoy», «Mañana»…), con «Confirmar» (lo mismo que el enlace del correo) y «Añadir
    a mi Google Calendar». Lo que sigue es la historia de cómo empezó:
    **«Mis sustituciones»: hecho para todo el claustro, abierto de momento solo a quien tiene el
    módulo** (David, 13-nov-2026: «prueba de concepto»). Se construye entero, pero
    `CONFIGURACION.sustituciones.misSustitucionesParaTodos = false` hace que la página, su API y
    el aviso del escritorio pidan el módulo `sustituciones` (Jefatura, Dirección, Secretaría, TIC).
    Dentro de la página, un `Aviso` (`info`) lo dice: «Prueba de concepto: de momento esta
    pantalla solo la ven Jefatura, Dirección, Secretaría y TIC. Para abrirla a todo el
    profesorado hay que cambiar `misSustitucionesParaTodos` en `src/lib/configuracion.ts`
    (docs/32, decisión 16)». Abrirla es poner `true`: entonces basta la sesión (`requireSession`).
    En los dos casos cada uno ve **solo lo suyo**, casado por su correo (`getProfePorEmail`).
    - En el **escritorio**, franja «Ahora»: aviso «Tus sustituciones» cuando tiene alguna hoy o en
      los próximos 7 días («Hoy a 3ª en 2º B, aula 2B» / «3 en los próximos días»). Sin ninguna, no
      sale nada.
    - **En «Mi horario»** (David, 13-nov-2026: «ok, bonito»): una franja encima de la rejilla, «Esta
      semana cubres: martes 10:30 · 2º B · aula 2B», con el mismo interruptor de arriba.
    - **`/gestion/mis-sustituciones`**: próximas y de los últimos 30 días, cada una con fecha, hora,
      grupo, materia, aula, a quién cubre (sin motivo), indicaciones y «Añadir a mi Google
      Calendar». Si es él quien falta, «Te cubren»: quién entra en cada hora.
    - Nada más: ni cifras de otros, ni rejilla, ni historial ajeno.
17. **Plantillas de correo editables**, en `/gestion/sustituciones/ajustes` (un enlace en la página,
    no una sección). Cinco: **aviso al sustituto**, **al codocente que se queda el grupo**
    (`en_aula`), **al ausente**, **cambio** y **anulación** (el informe mensual no: es una tabla).
    De cada una se edita el **asunto** y el **texto de antes y de después** de los bloques, con
    variables `{nombre}` `{ausente}` `{fecha}` `{horas}` `{grupo}` `{aula}` `{quien}` (botones que
    las insertan). Los bloques de hora y lugar los pone siempre el código. **Vista previa en vivo**
    con datos de ejemplo, «Enviarme una prueba» y «Volver al texto de fábrica». Se guardan en
    `cfg_ajustes` (clave `sustituciones.correos`); sin nada guardado, el de fábrica. El texto se
    escapa (como en Evaluaciones).
18. **«Añadir a mi Google Calendar» es un enlace, no una integración.** Un enlace a
    `https://calendar.google.com/calendar/render?action=TEMPLATE` con título («Sustitución · 2º B ·
    Matemáticas»), fechas en hora de Madrid (`ctz=Europe/Madrid`), lugar (el aula) y detalles
    (indicaciones). Cada uno se lo crea si quiere, en su calendario, al tocarlo: **la app no crea
    eventos ni pide permisos de Calendar** (David, 13-nov-2026). Uno por hora, en el correo y en
    «Mis sustituciones». Función pura `enlaceGoogleCalendar()` en `sustituciones.ts`, con test.
19. **Quién ha cubierto más** (como «A quién se ha molestado más» de Oratorios). En Números, profe ×
    mes / trimestre / curso, ordenado de más a menos con barra, y cuántas fueron de «Solo
    urgencia». Es información para repartir mejor, no un marcador: aquí, si te toca, te toca.
20. **Icono en índigo** (David, 13-nov-2026: «otro color que Oratorios», que es teal como todo
    «Organización del centro»). Es una **excepción** a «el color del módulo es el de su grupo»
    (`diseno.md`): `modulos.ts` gana un `acento` opcional por módulo que `IconoModulo` usa antes
    que el del grupo, solo Sustituciones lo lleva, y la excepción se apunta en la tabla §3 de
    `diseno.md` en el mismo commit. Índigo porque no es de estado (verde, ámbar, rojo) ni de
    ningún grupo. Sigue siendo **solo el icono**: botones en azul como siempre.
21. **El cuadro «HORARIO SUSTITUCIONES» del `.docx`** (David, 13-nov-2026: «es un resumen; se puede
    consultar también, en segundo orden de prioridad»). Hoy el lector de horarios **lo salta**
    (`RE_CUADRO_AJENO` en `horarios-lectores.ts`). Se pasa a leer al importar y se guarda en
    `hor_cuadro_sustituciones` (es parte del horario: se rehace con cada importación de su
    periodo, como las sesiones): por periodo, día, hora de inicio y fin, y profe (con el texto tal
    cual si no casa con nadie, y aviso en la vista previa del import). Se usa en dos sitios: como
    tercer criterio de orden (decisión 8) y **para consultarlo**: en «Nueva ausencia», junto a cada
    hora, «En el cuadro: Lucía, Pere»; y en Disponibilidad › La semana, en cada casilla. **Antes de
    leerlo hay que ver su formato** en un `.docx` real (no está en el repo: los ficheros con datos
    no se commitean).
22. **Bajas** (David, 23-nov-2026). Tabla `edu_bajas` (`edu-bajas.sql`, aplicado en Neon el
    23-nov-2026): profe, `desde`, `alta_prevista`, `alta_real`, `motivo`
    (`CONFIGURACION.sustituciones.motivosBaja`), `ampliable`, nota. Lógica pura en `src/lib/bajas.ts`
    (con tests) y servidor en `bajas-server.ts`.
    - **Vigencia.** Está de baja un día si `desde <= día` y no hay alta real o el día es anterior a
      ella: el **alta es el primer día de vuelta**. El **alta prevista no cierra la baja** (decisión
      de implementación, ver 00-desarrollos-futuros): cuando pasa sin alta real, la tarjeta avisa
      («¿ha vuelto?») para confirmarla o ampliarla. Así nadie de baja recibe una sustitución por
      despiste. Dos bajas de la misma persona no se pisan.
    - **Con sustituto.** Cada sustituto es una Cobertura por baja (`edu_sustituciones`) con `baja_id`,
      origen `manual` (el sync de Educamos ya no le toca las fechas) y fechas que pone la baja:
      empieza con la baja o cuando llega el sustituto (lo que sea más tarde: Paula de baja desde el
      10, Alba llega el 19) y acaba el día antes del alta. Todo lo que ya leía las coberturas
      (tutorías, avisos, Mi horario, Oratorios, esta propuesta) sigue igual. El titular
      «desaparece»: no se le propone y no se le apunta ausencia esos días.
    - **Sin sustituto.** Sus horas se cubren con ausencias (como hasta ahora): «Nueva ausencia» lo
      detecta, pone el motivo «Baja» y apaga el correo al ausente (se puede encender). Tampoco
      recibe sustituciones mientras dure.
    - **Fuera de la baja, normal**: una baja futura no impide cubrir antes (vuelve el lunes, médico
      el viernes), y una ausencia de hace tres meses, antes de la baja, se apunta y cuenta igual.
      Todo se decide **día a día** (`deBajaEn`).
    - **Pantalla**: aviso arriba con las coberturas sin baja anotada («Anotar la baja», que la
      prellena), «De baja ahora», «Próximas» y «Terminadas» (plegadas); cada tarjeta con «Con / Sin
      sustituto», motivo, fechas, quién la cubre, «Editar», «Dar el alta» y «Borrar» (solo si se
      apuntó por error; sus coberturas se quedan, sin baja). El motivo es dato de salud: solo aquí.
    - **Dónde se ve**: en «Profe que falta» y en Disponibilidad cada nombre lleva su estado de hoy
      («de baja · la cubre Ángela», «de baja · sin sustituto», «sustituye a Alejandro»); en el
      desplegable de candidatos, quien está de baja ese día sale **deshabilitado** en «De baja (no
      reciben sustituciones)»; «La semana» no los cuenta. La tarjeta de Profesorado avisa de que
      esto se gestiona aquí.
24. **Disponibilidad, por etapa** (David, 23-nov-2026: «Bárbara Adsuara no tiene que salir en
    Infantil»). Antes «La semana» evaluaba a TODO el claustro contra las franjas de cada etapa, así que
    quien tenía algo a esa hora en otra etapa contaba como disponible allí. Ahora un filtro **Etapa**
    (Infantil · Primaria · ESO) manda en las dos vistas:
    - **Pertenencia** (`etapasDePersona`): las etapas de su ficha (`edu_teachers.etapas`, o la etapa
      única; ESO y Bachillerato juntas) **más** las de su horario (rejillas propias de cada etapa y las
      del titular al que cubre). Quien da en dos etapas sale en las dos; quien no es de la etapa, no sale.
    - **Equipo directivo** (`equipoDirectivoRoles`: roles `direccion` y `jefe`): va **al final** de cada
      etapa. Si es de la etapa cuenta; si no lo es, sale **marcado** («no es de esta etapa» en el
      selector; «Directivos de otra etapa (no cuentan)» en la casilla) y no cuenta ni tapa un hueco.
    - **Por profe**: el desplegable lista la etapa elegida, luego «Equipo directivo»; al elegir a alguien
      de otra etapa (o abrir un enlace) salta a la suya. **La semana**: sus casillas desglosan
      «disponibles», «Equipo directivo» y los de otra etapa.
    - La propuesta de sustitutos **no cambia**: un candidato puede ser de cualquier etapa (decisión 1).
23. **Los sustitutos, en las listas** (arreglo del 23-nov-2026). «Profe que falta» solo listaba a
    quien tiene horario propio importado y Disponibilidad calculaba las etapas con el horario sin
    coberturas: Ángela, Elena, Alba… (que heredan el horario del titular) no salían. Ahora salen en
    los dos (comprobado contra Neon: 51 en el selector, con los 6 sustitutos y sus etapas).

---

25. **Salidas** (David, 23-nov-2026: «4º ESO A este día no está: se libera a todos los profes de esas horas menos a
    fulanito y menganito, que se van a la salida, y si tienen clases hay que sustituirles; bien integrado y que no se
    solapen»). Sección **Salidas**, pantalla sencilla: adónde, día, todo el día o de tal a tal hora, qué grupos (los de mi
    etapa; «ver otras») y quién va. Tabla `sust_salidas` y `sust_ausencias.salida_id` (`sustituciones-salidas.sql`, aplicado
    en Neon el 23-nov-2026). Al guardarla:
    - **Libera**: una sesión cuyos grupos están TODOS fuera a esa hora (`marcarGruposFuera`, por `curso|letra`) deja libre
      a quien la da: nivel `grupo_fuera` («Su grupo está de salida»), disponibilidad «Sí», el primero tras «Ya está en el
      aula». Si junta un grupo que se va con otro que se queda, no se libera. Y si quien la da falta, esa hora ya no pide
      sustituto.
    - **Acompañantes**: a cada uno se le prepara una **ausencia en borrador** (motivo Actividad escolar, nota «Salida: …»)
      con sus horas de esa franja menos las de su propio grupo de salida, y la propuesta de quién entra (sin proponer a
      otro acompañante). Nadie recibe nada hasta que Jefatura la revisa y pulsa «Avisar».
    - **Sin pisar nada**: las horas que el acompañante ya tenía en otra ausencia se saltan; lo que él cubría se queda sin
      cubrir (y se dice); las sustituciones de esos grupos que ya no hacen falta se señalan en la salida y en el calendario
      (bloque con autobús) con «Ya no hace falta» (acción `no_hace_falta`: la hora sigue contando, nadie entra, y al
      sustituto que ya lo sabía le llega «ya no hace falta»).
    - **Anular** una salida anula las ausencias de sus acompañantes (avisando a quien ya lo sabía).
26. **Aviso a Jefatura cuando confirman** (David, 23-nov-2026). Cada persona de Jefatura se lo activa o no en Correos y
    avisos («Avisarme por correo cuando un sustituto confirme»; `cfg_ajustes` `sustituciones.avisoConfirmacion`, lista de
    correos). Le llega de lo de su etapa y de lo que apuntó, **como respuesta al aviso que salió** (cada envío lleva su
    `Message-ID` `<sust-{envío}@dominio>` y la respuesta va con `In-Reply-To`/`References`), y el asunto lo dice todo:
    `Re: Sustitución · mar 24 nov · 10:30 · 2º B · Confirmada: Lucía Vives cubre a Marta Rubio`.
27. **⌘K en lenguaje natural** (David, 23-nov-2026). En la paleta, «Marta falta mañana a 3ª y 4ª, médico» (o `s marta
    mañana`) ofrece «Falta Marta Rubio · mié 25 nov · 3ª, 4ª · Médico»; Intro abre el panel con todo rellenado y la
    propuesta hecha (nada se guarda sin confirmar). Lo entiende primero **sin IA** (`sustituciones-interpretar.ts`, con
    tests: nombres sin tildes y por apellido, hoy/mañana/días/fechas, ordinales y horas de reloj, motivo por palabras); si
    falta cuándo, a qué horas o el motivo y la IA está activada en Ajustes del colegio, **Claude** rellena lo que falte. A
    Claude **no le llega el nombre de nadie**: se quita antes (`anonimizar`). Con dos Martas, la paleta ofrece las dos.
28. **El calendario** (David, 23-nov-2026). Semana de lunes a viernes, eje de horas a escala (1,2 px por minuto, de la
    primera a la última hora de las rejillas de las etapas que se ven), una columna por día; los bloques que se pisan van
    uno al lado de otro (`colocarBloques`). Cabecera del día: tocarla apunta el día entero; debajo, salidas y bajas que
    empiezan o acaban (las de toda la semana van en una línea arriba, plegable). Hueco: un botón por hora (accesible con
    teclado) y el minuto sale de dónde se toca; tocar cerca de una clase vale como tocarla. ← → cambian de semana, `N`
    apunta. En el móvil, pestañas L-V y «Anterior / Siguiente» (pasa de semana). Solo las horas que piden sustituto: las
    que solo cuentan se ven en la ficha. La ficha de una ausencia se abre en el mismo panel (`/gestion/sustituciones/[id]`
    redirige a la semana con el panel abierto).
29. **Estados de una hora** (David, 23-nov-2026: «una sustitución perfecta es la cubierta y confirmada»). `estadoHora`
    (puro, con tests): **Confirmada** (tiene sustituto y ha dicho que sí, con el enlace o desde «Mis sustituciones»),
    **Cubierta** (avisada o con el aviso programado: «yo ya la tengo clara»), **Borrador** (tiene sustituto y no se ha
    avisado; hoy o futura), **Sin cubrir**, **Correo con error** y **No hace falta**. Una hora pasada apuntada sin avisar
    (lo que se registra a posteriori, la mayoría de lo que hay en Neon) es **Cubierta**: ya no queda nada que hacer. Con
    dos sustitutos, confirmada cuando confirman los dos. Guardar sin avisar es «Borrador»; la ficha tiene «Avisar a N
    personas» (manda a los sustitutos pendientes y, si nunca le llegó, al ausente).
30. **Jefaturas por etapa** (David, 23-nov-2026: «separación total de infantil-primaria vs secundaria; que se pueda
    cambiar fácil, no en el módulo»). En **Ajustes del colegio › Jefaturas de estudios**, quién lleva Infantil y Primaria y
    quién la ESO (`cfg_ajustes` `jefaturas`; las jefaturas y sus etapas en `CONFIGURACION.sustituciones.jefaturas`).
    Puesto en Neon: José Miguel Batalla e Infantil y Primaria, Lucía Vives y ESO. En Semana, Salidas, Bajas, Historial,
    Números y Disponibilidad cada uno ve por defecto lo suyo (`etapasActivas`), con «Infantil y Primaria · ESO · Todo»
    para mirar lo otro; la elección se recuerda (cookie `sust_etapas`). Al apuntar, los profes de su etapa salen primero.
    Una ausencia es de la etapa del profe que falta (como hasta ahora).

31. **Rejilla por etapa, calendario para lo conjunto y colores por curso** (David, 23-nov-2026, segunda vuelta: «no es
    un calendario de horas libres, va a rejillas»). En la Semana se elige qué ver: **Infantil · Primaria · ESO** (cada
    una en su **rejilla**: sus tramos de verdad en filas, un día por columna; tocar una casilla apunta a esa hora) o
    **Infantil y Primaria · Todo el cole** (en **calendario** por horas, porque cada etapa tiene su rejilla). Una etapa
    también se puede ver en calendario con un toque (dos iconos). Por defecto, cada jefatura su etapa en rejilla (José
    Miguel, Primaria; Lucía, ESO); quien no lleva ninguna, todo el cole. Se recuerda lo último (cookies `sust_vista` y
    `sust_modo`). Cada hora es de la etapa de **su grupo** (lo que le pasa a ese alumnado), no de quien falta.
    - **Colores**: por **estado** por defecto; con un toque («Ciclos» / «Cursos»), por **ciclo** en Infantil y Primaria
      (Infantil y los tres ciclos: cuatro colores) y por **curso** en la ESO (cuatro); el estado sigue en el icono. Es
      una excepción de `diseno.md`.
    - **Bajas**: fuera de la rejilla. Un botón «Bajas N» (N = las que no tienen sustituto, que son las que importan) que
      despliega quién está de baja sin sustituto y, plegado, «Con sustituto»: «Alejandro Sán. → Ángela Gui.».
32. **Sustituciones de una parte de la hora** (David, 23-nov-2026: «voy a llegar 20 minutos tarde»). En cada hora, «Solo
    una parte»: atajos «Primeros 15′ · 20′ · 30′» y «Últimos …», o la franja a mano en saltos de 5 minutos, y si hace
    falta otra persona para el resto (se le pone sola la franja que queda). La propuesta busca a quien esté libre en ESA
    parte. Ya se guardaba (`sustituto_hora_inicio/fin`); ahora se ve en la ficha («Solo de 11:45-12:05»), en la rejilla y
    en el calendario, y le llega así al sustituto.
33. **Importar salidas del módulo Salidas y pagos** (David, 23-nov-2026). En Salidas, «Del módulo Salidas · próximos dos
    meses»: las salidas de tus etapas con fecha de hoy a dos meses que aún no se han traído. «Importar» abre el formulario
    relleno (nombre, día y grupos; «3ºPPDC» se entiende como 3º PDC): **van** quienes reciben sus justificantes de pago,
    **menos los tutores de esos grupos**, que salen aparte para tocarlos si van. Una importada no vuelve a salir
    (`sust_salidas.sal_trip_id`, `sustituciones-salidas-importar.sql`, aplicado en Neon el 23-nov-2026).
34. **Los correos de la ESO salen de `jesecundaria@`** (David, 23-nov-2026); los de Infantil y Primaria, de `jeinfyprim@`.
    Lo decide la etapa de la ausencia (`buzonDeEtapa`), también en los programados, el aviso de «confirmada» y el informe
    de la ESO (`Mensaje.desde` en `email.ts`). Comprobado el 23-nov-2026 que la cuenta de servicio puede enviar como los dos
    buzones (delegación de `gmail.send`). En el correo y en «Mis sustituciones», «Añadir a mi Google Calendar» pasa a ser
    un botón de calendario con «+».

35. **Arreglos de fallitos (2-dic-2026).** (1) **Nombre completo del sustituto**: el correo al ausente decía «Entra Lucía»
    (solo el nombre de pila) y con varias compañeras con el mismo nombre no se sabía quién; ahora dice nombre y primer
    apellido, como el resto de pantallas (comprobado en Neon: ningún par de profes activos coincide así). (2) **Quien va a
    una salida no se propone como sustituto en su franja** (`bloqueosDeSalidas`, también si es de todo el día): antes, con
    su grupo fuera, su hora quedaba «libre» y salía el primero. Quien NO va y tiene su grupo fuera sigue saliendo libre
    y de los primeros (decisión 25). (3) **Lo puesto a mano en Disponibilidad se nota en la lista de candidatos**: los
    «No» a mano salen juntos y al final en «Marcados «No» en Disponibilidad», y un «Sí» a mano sobre una clase propia dice
    «puesto a mano» en vez de «Tiene clase». La lógica ya aplicaba los retoques (verificado contra Neon); lo que faltaba
    era que se viera.
36. **Confirmar con el enlace, de un toque, y registrar lo pasado (2-dic-2026).** (1) El enlace del correo **confirma al
    abrirse** (David: «pam, sustitución confirmada»): la página lanza sola el `POST` al cargar (no es un `GET`, para que
    los revisores de enlaces del correo no confirmen por nadie), hace una animación de «hecho» y enseña **una tarjeta por
    hora** con día, hora grande, grupo · materia · aula, a quién cubre, las indicaciones y **«Añadir a mi Google
    Calendar»**; sin motivo. Si falla la conexión, «Reintentar» (no dice que el enlace es inválido). (2) **Apuntar
    sustituciones de fechas pasadas** de quien tiene hoy su baja cubierta (Alejandro, que desde el 15 tiene a Ángela y
    antes no): el selector de «Profe que falta» los **bloqueaba** por el estado de hoy; ahora se pueden elegir y el
    servidor decide día a día. Para los días anteriores a que llegara el sustituto hay que poner su **fecha de llegada**
    en Bajas («Llega el»); el aviso de «su baja ya está cubierta» lo explica y enlaza a Bajas.
37. **Santi «tiene clase» siendo codocente (3-dic-2026).** El horario subido SÍ estaba en Neon; el fallo era el orden: la
    celda `TUT3 - SDOM0` + `CSEO0` pone a Santi primero y el importador toma al primero como titular y `principal`
    (→ «tiene clase», nivel `null`), aunque su hoja diga `COD. TUT3: 3PRIB`. Ahora `reconciliarClase` pasa al final al
    que en su hoja es `COD.` (`horarios-import.ts`). Afectaba a 20 asignaciones de Primaria (Santi, Jenny, Rocío, Javier…).
    Hay que **corregir lo ya importado** (reimportar o ajustar `principal`/`rol` de `hor_asignacion_profes`).

## 3. Preguntas para David

Ninguna: todas respondidas el 13-nov-2026 (están en §2). La última, qué horario manda en
septiembre y junio cuando una etapa no tiene el suyo subido: **el ordinario** (decisión 4).

---

## 4. Plan técnico

### 4.1 Nombres

| Cosa | Nombre |
|---|---|
| Módulo (`permissions.ts`, `modulos.ts`, `escritorio.ts`) | `sustituciones` · «Sustituciones» · grupo `centro` · `acento` índigo |
| Rutas de pantalla | `src/app/gestion/sustituciones/…` y `src/app/gestion/mis-sustituciones/` |
| API | `src/app/api/sustituciones/admin/…` (guard `requireModule('sustituciones')`), `src/app/api/sustituciones/mias` y `src/app/api/sustituciones/cron/informe` |
| Tablas | `sust_ausencias`, `sust_sesiones`, `sust_disponibilidad`, `sust_informes`; y `hor_cuadro_sustituciones` (de Horarios) |
| Lógica pura (con tests) | `src/lib/sustituciones.ts` · `src/lib/__tests__/sustituciones.test.ts` |
| Consultas | `src/lib/sustituciones-server.ts` |
| Correos | `src/lib/sustituciones-email.ts` · perfil `sustituciones` |
| Componentes | `src/components/sustituciones/` |
| SQL | `src/db/sql/sustituciones.sql` (+ línea en `pendientes.txt`) |
| Coberturas por baja (se **importan**, no se tocan) | `esVigente`, `aplicarCoberturasBaja` de `src/lib/coberturas-baja.ts` |

### 4.2 Schema (`src/db/schema.ts`, bloque `// ─── Sustituciones (prefijo sust_) ───`)

```ts
// Una ausencia: un profe, de tal a tal fecha, un motivo. Las horas, en sust_sesiones.
sust_ausencias
  id               uuid pk
  academic_year    text not null                 // '2026-27'
  desde            date not null
  hasta            date not null                 // = desde si es un día
  profe_id         uuid not null → edu_teachers
  profe_nombre     text not null                 // foto
  motivo           text not null                 // 'actividad_escolar'|'medico'|'medico_familiar'|'enfermedad_leve'|'baja'|'otros'
  nota             text                          // detalle de «Otros» u observación interna; NUNCA va en correos
  indicaciones     text                          // qué hace la clase; SÍ va al sustituto
  estado           text not null default 'confirmada'   // 'confirmada'|'anulada'
  creada_por_email text not null
  anulada_por_email text, anulada_at timestamp
  created_at, updated_at
  index (desde, hasta) · index (profe_id, desde) · index (academic_year)

// Cada hora de cada día de la ausencia, con su foto. Lo que se cuenta.
sust_sesiones
  id               uuid pk
  ausencia_id      uuid not null → sust_ausencias
  fecha            date not null
  hor_sesion_id    uuid                          // SIN FK: los imports rehacen hor_sesiones
  tramo            text                          // '3ª'
  hora_inicio      text not null, hora_fin text not null   // 'HH:mm', como hor_tramos
  grupos           text                          // '2º B' o '3 años A, 3 años B', ya formateado
  materia          text, aula text, actividad text
  hay_que_cubrir   boolean not null
  sustituto_id     uuid → edu_teachers           // null = sin cubrir (o no hace falta)
  sustituto_nombre text, sustituto_email text
  nivel            text                          // clave del nivel: 'en_aula'|'guardia'|'codocencia'|…|'otras'|'libre'|'manual'
  disponibilidad   text                          // con la que se eligió: 'si'|'si_hace_falta'|'urgencia'
  aviso_estado     text not null default 'no'    // 'no'|'enviado'|'error'
  aviso_enviado_at timestamp, aviso_error text
  created_at, updated_at
  index (ausencia_id) · index (sustituto_id, fecha) · index (fecha)

// Los retoques a mano de la disponibilidad (decisión 15). Lo que no está aquí sale del horario.
sust_disponibilidad
  id uuid pk
  profe_id uuid not null → edu_teachers
  academic_year text not null
  dia_semana integer not null              // 1-5
  hora_inicio text not null, hora_fin text not null   // por horas, no por tramo
  estado text not null                     // 'si'|'si_hace_falta'|'urgencia'|'no'
  nota text                                // «los martes acompaña a 5º a piscina»
  updated_by_email text, updated_at timestamp
  unique (profe_id, academic_year, dia_semana, hora_inicio)

// Un informe mensual mandado (idempotencia del cron).
sust_informes
  id uuid pk · mes text not null unique ('2026-10') · destinatarios jsonb · resumen jsonb · enviado_at timestamp · created_at

// En el bloque de Horarios: el cuadro «HORARIO SUSTITUCIONES» del .docx (decisión 21).
hor_cuadro_sustituciones
  id uuid pk
  periodo_id uuid not null → hor_periodos
  dia_semana integer not null
  hora_inicio text not null, hora_fin text not null
  edu_teacher_id uuid → edu_teachers       // null si el texto no casa con nadie
  texto text not null                      // lo que ponía la celda, para no perder nada
  import_run_id uuid
  index (periodo_id, dia_semana)
```

Sin unicidad (profe, fecha) a propósito (decisión 3); el no-solape se comprueba en el servidor.
SQL aditivo e idempotente en `src/db/sql/sustituciones.sql` (y `hor_cuadro_sustituciones` en el
mismo fichero o en uno de horarios), apuntado en `pendientes.txt` y aplicado con
`pnpm db:sql --pendientes` (**nunca `db:push`**, ver 04-convenciones).

### 4.3 Configuración (`src/lib/configuracion.ts`, sin imports)

```ts
sustituciones: {
  etapas: ['EI', 'EP', 'ESO'],
  motivos: [
    { clave: 'actividad_escolar', nombre: 'Actividad escolar', escolar: true },
    { clave: 'medico', nombre: 'Médico' },
    { clave: 'medico_familiar', nombre: 'Médico familiar' },
    { clave: 'enfermedad_leve', nombre: 'Enfermedad leve' },
    { clave: 'baja', nombre: 'Baja' },
    { clave: 'otros', nombre: 'Otros', pideNota: true },
  ],
  maxDiasAusencia: 15,               // más largo = cobertura por baja (Profesorado)
  enAulaPrimero: true,
  diasReparto: 30,                   // ventana del desempate «quien menos ha cubierto»
  avisoProximosDias: 7,              // «Tus sustituciones» en el escritorio
  misSustitucionesParaTodos: true,   // decisión 16: abierta a todo el claustro (23-nov-2026)
  // Disponibilidad automática (decisión 15). Lo que no está aquí es 'no'.
  disponibilidadPorDefecto: {
    en_aula: 'si', guardia: 'si',
    codocencia: 'si_hace_falta', tut_indiv: 'si_hace_falta', je: 'si_hace_falta',
    al: 'si_hace_falta', pt: 'si_hace_falta', godly: 'si_hace_falta', tic: 'si_hace_falta',
    pastoral: 'si_hace_falta', gabinete: 'si_hace_falta', direccion: 'si_hace_falta',
    otras: 'si_hace_falta',          // atención a familias incluida
    libre: 'urgencia',
  },
  nuncaLiberables: ['TALLER DE PENSAMIENTO', 'ALMUERZO'],   // etiquetas, normalizadas (Huerto: nivel desde 23-nov-2026)
  niveles: [                         // decisión 7; texto normalizado (MAYÚSCULAS, sin acentos)
    { clave: 'guardia',    nombre: 'Guardia',     actividades: ['guardia'] },
    { clave: 'codocencia', nombre: 'Codocencia',  actividades: ['clase', 'tutoria'], noPrincipal: true, conGrupo: true },
    { clave: 'tut_indiv',  nombre: 'Tut. indiv.', etiquetaContiene: ['TUTORIA INDIVIDUAL'] },
    { clave: 'je',         nombre: 'J.E.',        actividades: ['coordinacion'], etiquetaContiene: ['JEFATURA'] },
    { clave: 'al',         nombre: 'A.L.',        actividades: ['apoyo_al'] },
    { clave: 'pt',         nombre: 'P.T.',        actividades: ['apoyo_pt'] },
    { clave: 'godly',      nombre: 'Godly',       actividades: ['oratorio'], etiquetaContiene: ['GODLY'] },
    { clave: 'tic',        nombre: 'TIC',         actividades: ['reunion'], etiquetaIgual: ['TIC'] },
    { clave: 'pastoral',   nombre: 'Pastoral',    etiquetaContiene: ['PASTORAL'] },
    { clave: 'gabinete',   nombre: 'Gabinete',    etiquetaContiene: ['ORIENTACION'] },
    { clave: 'direccion',  nombre: 'Dirección',   actividades: ['coordinacion'], etiquetaEmpieza: ['DIRECCION'] },
    { clave: 'otras',      nombre: 'Otras horas sin alumnado', sinGrupo: true,
      actividades: ['atencion_padres', 'atencion_alumnos', 'departamento', 'reunion', 'coordinacion', 'libre_disposicion', 'otros'] },
  ],
},
```

Más su test en `configuracion.test.ts` (fija los valores de Consolación, como el resto).

### 4.4 Lógica pura (`src/lib/sustituciones.ts`, todo con tests)

- Tipos: `SesionDia` (`sesionId, fecha, horaInicio, horaFin, tramo, actividad, etiqueta,
  grupos[], materia, aula, profes[{id, principal, rol}]`), `Ocupacion`, `Candidato`, `Propuesta`.
- `solapa(a, b)` (sacar la de `oratorios.ts` a un sitio común o copiarla con su test).
- `diasLectivos(desde, hasta, festivos)` y el tope de `maxDiasAusencia`.
- `nivelDe(ocupacion, profeId, config)` → clave del primer nivel que case, o `null` si es nunca
  liberable.
- `disponibilidadDe(ocupaciones, retoques, config)` → `'si' | 'si_hace_falta' | 'urgencia' | 'no'`
  (lo automático de la decisión 15, pisado por el retoque si lo hay; nunca sube una clase propia).
- `rejillaDisponibilidad(semana, profeId, retoques, cuadro, config)` → la semana de un profe;
  `mapaSemana(...)` → por franja, cuántos hay en cada estado y quién sale en el cuadro.
- `sesionesDelAusente(dia, profeId)` → sus sesiones, cada una con `hayQueCubrir` y, si hay otro
  profe en ella, `enAula` (decisión 5).
- `proponerSustitutos({ dias, ausenteId, sesionesElegidas, ausentesDelDia, ocupadosDelDia,
  oratoriosDelDia, cuadro, cargas, config })` → por sesión: candidatos agrupados por
  disponibilidad y nivel (ordenados, decisión 8) y `elegido`. Puro, determinista, y se llama otra
  vez en el cliente cuando Jefatura cambia un desplegable (para descontar al elegido).
- `enlaceGoogleCalendar({ titulo, fecha, horaInicio, horaFin, lugar, detalles })` (decisión 18).
- `pintarPlantilla(plantilla, variables)` con escapado, y `PLANTILLAS_DE_FABRICA`.
- `agruparMotivo(motivo)` → `'escolar' | 'personal'`; `resumenMes(filas)` para cifras e informe.
- `puedeVerMisSustituciones(acceso, config)` (decisión 16), para página, API y escritorio.
- Schemas **Zod** de las peticiones (compartidos cliente/servidor).
- **Tests mínimos** (fixtures inventadas, nunca de Neon): rejillas EI, EP y ESO con horas
  distintas que solapan a medias; candidato con dos ocupaciones (una nunca liberable → fuera); el
  mismo candidato no sale dos veces a la misma hora del mismo día; otro ausente excluido; oratorio
  fechado excluido; baja cubierta vigente (el sustituto hereda el horario, el titular no es
  candidato); «Si hace falta» de nivel 11 va antes que «Solo urgencia»; dentro del mismo estado
  manda el nivel; a igual nivel, el del cuadro va primero; continuidad antes que reparto; «Solo
  urgencia» nunca elegido solo; un retoque a «No» saca a alguien; un retoque no sube una clase
  propia; el Almuerzo y el Taller de Pensamiento no son liberables; atención a familias cae en
  «Otras»; `Reunión Orientación | Tutoría individual` cae en Tut. indiv.; 0 candidatos →
  `elegido = null`; codocente en el aula → nivel 0; rango con un festivo en medio (se salta);
  rango de 16 días lectivos → error; periodo especial sin rejilla de la etapa → horario
  ordinario (y con rejilla propia, la suya); `enlaceGoogleCalendar` con hora de Madrid y caracteres raros.

### 4.5 Servidor (`src/lib/sustituciones-server.ts`)

- `horarioDeDias(desde, hasta)`: decisión 4, **una tanda** (`Promise.all`) para todo el rango:
  periodos + rejillas + ámbitos; sesiones de los días de la semana que caen con tramo,
  asignación, actividad, grupos, profes, materia, aula; `edu_sustituciones` (coberturas por
  baja); `hor_festivos`; `edu_teachers` activos (solo id, nombre mostrado, correo); `sust_*`
  confirmadas del rango; `ora_sesiones` del rango no anuladas; `sust_disponibilidad` del curso;
  `hor_cuadro_sustituciones` de los periodos; cargas (sesiones cubiertas por sustituto en
  `diasReparto`). Pide solo columnas (nada de `select *` en `edu_teachers`).
- `semanaTipo(academicYear)`: lo mismo sin fecha (la semana ordinaria) para la rejilla de
  disponibilidad; `guardarRetoque`, `borrarRetoques(profeId)`.
- `misSustituciones(email)` (solo lo suyo) y `avisoEscritorio(email)` (consulta ligera para
  «Ahora» y para la franja de Mi horario).
- `getPlantillas()` / `guardarPlantillas()` sobre `cfg_ajustes` (`ajustes-server.ts`).
- `confirmarAusencia(entrada, quien)`: valida (días lectivos, tope de días, no solape con otra
  ausencia del mismo profe, sustitutos libres **releyendo** la BBDD), inserta con `db.batch`, y
  luego manda los correos y actualiza `aviso_estado`. Devuelve la ausencia y los fallos de
  correo, si los hay.
- `cambiarSesion`, `anadirSesion`, `quitarSesion`, `cambiarFechas`, `anularAusencia`,
  `reenviarAvisos`.
- `listarDia(fecha)`, `listarHistorial(filtros)`, `cifras(academicYear, mes?)`,
  `informeMes(mes)` y `enviarInforme(mes, { forzar })`.
- Horarios (aparte, en `horarios-lectores.ts` / `horarios-import.ts` / `horarios-server.ts`):
  leer el cuadro en vez de saltarlo, enseñarlo en la vista previa y guardarlo al importar
  (decisión 21), con sus tests.

### 4.6 API (route handlers, Zod en la entrada)

| Método y ruta | Guard | Qué hace |
|---|---|---|
| `POST /api/sustituciones/admin/propuesta` | módulo | `{ profeId, desde, hasta }` → sus sesiones por día y la propuesta. No escribe. |
| `POST /api/sustituciones/admin/ausencias` | módulo | Confirmar: `{ profeId, desde, hasta, motivo, nota?, indicaciones?, avisar, sesiones: [{ fecha, horSesionId, sustitutoId \| null, nivel }] }` |
| `PATCH /api/sustituciones/admin/ausencias/[id]` | módulo | `{ accion: 'cambiar' \| 'anadir' \| 'quitar' \| 'fechas' \| 'indicaciones' \| 'anular', … }` |
| `POST /api/sustituciones/admin/ausencias/[id]/reenviar` | módulo | Reenvía los avisos en `error` (o todos con `todos: true`). |
| `GET /api/sustituciones/admin/informe?mes=2026-10` · `POST` | módulo | Vista previa · enviar ahora. |
| `GET /api/sustituciones/admin/disponibilidad?profeId=` · `PUT` · `DELETE` | módulo | Rejilla de un profe · guardar un retoque · «Volver a lo del horario». |
| `GET /api/sustituciones/admin/plantillas` · `PUT` · `POST …/plantillas/prueba` | módulo | Leer · guardar · enviarme una prueba. |
| `GET /api/sustituciones/mias` | `puedeVerMisSustituciones` | Lo mío, filtrado por el correo de la sesión. |
| `GET /api/sustituciones/cron/informe` | `CRON_SECRET` | Cron del día 1, mes anterior, idempotente. |

### 4.7 Pantallas (todo con piezas de `src/components/ui/`, ver [`diseno.md`](./diseno.md))

`layout.tsx`: `PaginaModulo modulo="sustituciones" ancho="normal"`, `secciones` **Hoy ·
Disponibilidad · Bajas · Historial · Números**, acción principal **«Nueva ausencia»**
(`buttonVariants({ size: 'sm' })` con `Plus`, enlace a `/gestion/sustituciones/nueva`). Modelo de
cómo queda: Nouvinguts.

- **Hoy** (`page.tsx`, `h1` oculto). Arriba, la fecha (`Input type="date"`, hoy por defecto, con
  «‹ ›» para día anterior y siguiente; `history.pushState`, no `router.replace`). `Cifras`: horas
  a cubrir · cubiertas · **sin cubrir** (`tono="aviso"` si > 0). Debajo, **por hora** (no por
  profe: es como lo piensa Jefatura a las 8:45), una fila por sesión: `3ª · 10:30-11:15` ·
  `Etiqueta` del grupo · materia · aula · «Falta Marta → entra **Lucía**» · `Estado` (`Cubierta`
  verde, `Sin cubrir` ámbar, `Correo con error` rojo). Toca la fila → ficha de la ausencia. Vacío:
  `Vacio` «Hoy no falta nadie».
- **Nueva ausencia** (`nueva/page.tsx`, `EnlaceVolver` + `TituloPagina` «Nueva ausencia»,
  formulario en `max-w-2xl`, todo en una pantalla, en tres bloques que se van abriendo):
  1. **Quién y cuándo**: profe (`Selector` con todo el profesorado con horario, por nombre
     mostrado), **desde** (hoy) y **hasta** (igual que desde; dos `Input type="date"` en una
     fila), motivo (`Selector`; con «Otros», `Campo` + `Input` para la nota). Si algún día no es
     lectivo, se dice y se salta; si el rango pasa de 15 días lectivos o el profe tiene una baja
     cubierta, `Aviso` con enlace a Profesorado y no se sigue. Si una etapa usa el ordinario
     porque no tiene horario de septiembre o junio, una línea lo dice (decisión 4).
  2. **Sus horas**: un bloque por día (con varios días, el primero abierto y el resto plegados,
     «martes 17 · 4 horas a cubrir»), una fila por sesión (hora, grupo, materia, aula, y
     «Codocencia» / «Reunión»… en gris si no hay que cubrirla) con un `Interruptor`
     (`etiquetaOculta`); las que hay que cubrir, encendidas. Atajos «Todo el día» / «Solo las
     clases» (dos `Button` `outline`). Sin horario ese día: `Vacio` «Ese día no tiene horas».
  3. **Quién cubre**: por hora encendida, `Selector` nativo con `<optgroup>` por disponibilidad y
     nivel («Ya está en el aula», «Sí · Guardia», «Si hace falta · Codocencia», …, «Solo
     urgencia», «Todo el claustro (tiene clase)») y la opción «Sin cubrir»; cada opción con «· N
     este mes» y «en el cuadro» si lo está. Debajo, en pequeño, «En el cuadro: Lucía, Pere»
     (decisión 21). Al lado, `Estado` con el nivel elegido o «Sin cubrir» (ámbar). `Textarea`
     **Indicaciones para la clase** (opcional, una para toda la ausencia).
  `BarraAcciones`: `Interruptor` «Avisar por correo» y el único botón azul: **«Confirmar y avisar
  a 3 personas»** (o «Guardar sin avisar»), con `cargando`. Al terminar: `toast` y a la ficha.
- **Ficha de la ausencia** (`[id]/page.tsx`): `EnlaceVolver` a Hoy, `TituloPagina` «Marta Rubio ·
  del martes 17 al jueves 19 de noviembre», motivo (`Etiqueta`), indicaciones editables, y las
  horas por día con su sustituto (`Selector` para cambiarlo, en el sitio, con `toast` «Avisado
  Lucía»), estado del aviso y «Reenviar». Añadir hora, cambiar fechas. Abajo, `ConfirmarEnLinea`
  «Anular ausencia» (`destructive`): «Se avisará a 3 personas de que ya no hace falta».
- **Disponibilidad** (`disponibilidad/page.tsx`). Dos vistas con `Filtros` (no un segundo
  segmentado: ya hay secciones): **Por profe** y **La semana**.
  - *Por profe*: `Selector` del profe y su semana (días × franjas de sus rejillas); en cada
    casilla, **lo que tiene en el horario** («Codocencia 3º A», «At. familias») en pequeño y **el
    estado** (icono + texto) en grande. Tocar cicla Sí → Si hace falta → Solo urgencia → No →
    Automático, y se guarda solo (`toast`); la casilla retocada lleva una marca «a mano». Las de
    clase propia, en gris y sin toque. «Volver a lo del horario» con `ConfirmarEnLinea`. Misma
    apariencia que la rejilla de Oratorios: reutilizar `franjasDeEtapas`/`huecoEn` de
    `lib/oratorios.ts` y, si el componente se puede compartir **sin cambiar cómo funciona
    Oratorios**, subirlo a `ui/` y apuntarlo en `diseno.md`; si no, uno propio igual de aspecto.
  - *La semana*: un `Filtro` por etapa (Infantil · Primaria · ESO) y sus días × franjas con, en
    cada casilla, cuántos hay de cada estado («3 · 2 · 1») y quién sale en el cuadro, en
    **ámbar** si no hay ningún Sí ni Si hace falta: dónde va a faltar gente antes de que pase.
    Tocar abre la lista de esa franja.
- **Ajustes** (`ajustes/page.tsx`, `EnlaceVolver` + `TituloPagina` «Correos»): las cinco
  plantillas (`Filtros` para elegir cuál), `Input` del asunto, dos `Textarea` (antes y después de
  los bloques), botones de variables, la **vista previa** al lado (debajo en el móvil) tal como
  llega, y en `BarraAcciones`: «Volver al de fábrica» (`ghost`), «Enviarme una prueba» (`outline`)
  y **«Guardar»**.
- **Historial** (`historial/page.tsx`): `Filtros` de mes, profe y motivo (escolar / personal);
  lista de ausencias (fechas, profe, horas, cubiertas / sin cubrir, `Estado` «Anulada» en gris).
- **Números** (`numeros/page.tsx`): `Filtros` «Este mes / Trimestre / Curso»; `Cifras` totales; dos
  tablas (dentro de `Tarjeta`, desplazables): **por profe ausente** (escolar · personal · total) y
  **quién ha cubierto más** (decisión 19: ordenado, con barra, y cuántas de urgencia). «Ver el
  informe de octubre» y «Enviarlo ahora».
- **Mis sustituciones** (`src/app/gestion/mis-sustituciones/`, fuera del layout del módulo; su
  `layout.tsx` comprueba `puedeVerMisSustituciones` y pinta `PaginaModulo modulo="sustituciones"`
  sin secciones ni acción, que solo dibuja la cabecera): **arriba, el `Aviso` de prueba de
  concepto** (decisión 16) mientras `misSustitucionesParaTodos` sea `false`; luego «Próximas» y
  «Últimos 30 días», una `Tarjeta` por hora con hora y lugar en grande, a quién cubre,
  indicaciones y «Añadir a mi Google Calendar» (`buttonVariants({ variant: 'outline' })`, enlace
  externo); y «Te cubren» si es él quien falta. Vacío: «No tienes sustituciones a la vista».
- **Escritorio**: tarjeta en «Organización del centro» con el recuento del día («2 horas sin
  cubrir hoy», en ámbar si > 0) para quien tiene el módulo; y el aviso «Tus sustituciones» en
  «Ahora» (decisión 16, en `gestion/page.tsx` junto a los demás avisos) para quien
  `puedeVerMisSustituciones` y tiene alguna próxima.
- **Mi horario**: la franja «Esta semana cubres…» (decisión 16), con la misma condición.
- **Cada ruta con su `loading.tsx`** (`SkeletonPage` + `SkeletonRows`/`SkeletonTabla`), claro y
  oscuro, 390 y 1180 px, 44 px, nada solo al pasar el ratón, `pnpm diseno:guardia` en verde.

### 4.8 Lo que se reutiliza (no se vuelve a escribir)

| Necesito… | Ya existe en… |
|---|---|
| El horario de todos, con rejillas, periodos y festivos | `hor_*` (07-horarios); `diaSemana`, `solapa`, `periodoDeFecha` de `lib/oratorios.ts` como modelo |
| Quién cubre la baja de quién | `esVigente`, `aplicarCoberturasBaja` de `lib/coberturas-baja.ts` |
| Quién lleva un Oratorio ese día | `ora_sesiones` |
| El estilo de correo de compañero a compañero | `lib/oratorios-email.ts` (bloque con raya azul, `mensaje.como`) |
| Plantillas con variables y escapado | Evaluaciones (`plantillas-correo`), `lib/correos.ts` |
| Una rejilla de disponibilidad por franjas | `components/oratorios/disponibilidad.tsx`, `ora_disponibilidad` |
| «A quién se ha molestado más» | `components/oratorios/numeros.tsx` |
| Ajustes guardados sin tabla propia | `cfg_ajustes` + `ajustes-server.ts` |
| El profe de quien ha iniciado sesión | `getProfePorEmail` de `mihorario-server.ts` |
| Avisos de «Ahora» en el escritorio | `src/app/gestion/page.tsx` (`avisos.push`) |
| Envío, perfiles, transporte | `lib/email.ts` |
| El color del icono | `ACENTO_GRUPO` de `ui/icono-modulo.tsx` (se le añade el `acento` por módulo) |

### 4.9 Lo que el agente **no** debe hacer

- Usar `getPeriodoVigente()` para la fecha (elige un periodo para todo el centro) o comparar por
  `tramo_id`/`orden` (§1 y decisión 4). El periodo se elige **por etapa**, con el ordinario de
  respaldo.
- Usar `hor_actividades.cubre_sustitucion`.
- Tocar las Coberturas por baja más allá de importar sus funciones.
- Poner el motivo en un correo, en «Mis sustituciones» o en un `console.log`.
- Crear eventos de Google Calendar desde el servidor o pedir scopes de Calendar (decisión 18).
- Dejar que «Mis sustituciones» enseñe algo de otra persona, o abrirla a todos sin que David cambie
  `misSustitucionesParaTodos`.
- Poner el color índigo en algo que no sea el icono del módulo.
- `pnpm db:push`.

---

## 5. Fases (checklist)

### Fase 0 · reglas

- [x] Sesiones concretas de un día; Dirección titular y pedagógica comparten `direccion` (12-nov-2026).
- [x] Informes mensuales separados para EI+EP, ESO y el conjunto para Titular (16-nov-2026).
- [x] Prioridad de David traducida al horario real, con Lectura tras Codocencia (13 y 16-nov-2026).
- [x] Revisión del plan: solape por horas, periodo por rejilla, exclusiones, ciclo de vida, salud (13-nov-2026).
- [x] Ideas de David del 13-nov-2026: plantillas, botón de Calendar, «Mis sustituciones», rejilla de disponibilidad, quién ha cubierto más.
- [x] Respuestas de David a P1-P11 (13-nov-2026): ESO, rangos de fechas, cuadro del centro, color propio.
- [x] **Las sustituciones largas de Educamos pasan a llamarse Coberturas por baja** en pantalla y código, para dejar libre «sustituciones» (13-nov-2026; typecheck, 1.436 tests, lint, guardia y build en verde; la tabla `edu_sustituciones` no cambia).
- [x] Septiembre y junio sin horario propio de una etapa: se mantiene el ordinario (David, 13-nov-2026).

### Fase 1 · proponer, confirmar y avisar (lo mínimo que se usa de verdad)

- [x] Módulo `sustituciones` en `permissions.ts` (`MODULES`, `MODULE_LABELS`, `jefe` y `direccion`), `modulos.ts` (grupo `centro`, icono, `acento` índigo + excepción en `diseno.md`), `escritorio.ts`; tests de permisos.
- [x] `CONFIGURACION.sustituciones` (§4.3) y su test (más `ALMUERZO` en `nuncaLiberables`, ver 00-desarrollos-futuros).
- [x] Schema `sust_*` aplicado en Neon, con `sustituciones-etapas-confirmacion.sql` (16-nov-2026; desde Codex no se podía por falta de conexión a Neon).
- [x] Envíos programados, franja de segundo sustituto y cuenta de sesiones ausentes: código y migración `sustituciones-horarios-envios.sql`, aplicada en Neon el 16-nov-2026.
- [x] Programación de correos **sin cron** (18-nov-2026): `scheduled_at` de Resend + `repasarEnvios()`, cancelado selectivo al cambiar horas, `sustituciones-envios-resend.sql` aplicado en Neon el 18-nov-2026; el cron `/api/sustituciones/cron/envios` se ha eliminado. Probado contra Resend (programar, ver `scheduled`, cancelar) y con tests de `cuandoEnviar`. Falta ver un correo real salir a su hora.
- [x] `sustituciones.ts` puro con los tests de §4.4 en verde (44 tests; 1.483 en total).
- [x] `horarioDeDias` en una tanda (`cargar` en `sustituciones-server.ts`, ~1,2 s); probado contra Neon con un profe de EI, uno de EP y uno de la ESO, un lunes de octubre, un rango de tres días con un festivo y un día de septiembre (primaria con su horario de septiembre; infantil y ESO con el ordinario).
- [x] API `propuesta` y `ausencias` (confirmar) con Zod, guard y la doble comprobación del `409`: la amable (con nombre y hora) y una guarda dentro de la misma transacción con cerrojo. Probado contra Neon: choque con otra ausencia del mismo profe, con un sustituto ya ocupado y **dos confirmaciones simultáneas con el mismo sustituto** (una entra, la otra 409).
- [~] Perfil `sustituciones` envía desde `jeinfyprim@consolacionburriana.com`; los avisos al sustituto incluyen el enlace de confirmación y agradecimiento. Falta probar un envío real (y la delegación de Gmail de ese buzón).
- [x] Disponibilidad automática usada en la propuesta, con «Solo urgencia» fuera de la elección automática.
- [x] Pantallas **Nueva ausencia** (con rango de fechas) y **Ficha** con `loading.tsx`; claro/oscuro, 390/1180 px sin desplazamiento lateral; `diseno:guardia` en verde (pintadas en local con datos de Neon).
- [x] Pantalla **Hoy** con cifras y estado vacío (cambiar de día con `pushState`).
- [x] Tabla maestra de `plataforma.md` y esta ficha al día.

### Fase 2 · después de confirmar

- [x] Cambiar sustituto, añadir y quitar hora, cambiar fechas, editar indicaciones y motivo (con sus correos de cambio). Probado contra Neon sin correo.
- [x] Arreglos de la revisión (rescatados de una rama perdida): «Cambiar sustituto» limpia en la fila las horas parciales, el segundo sustituto y su confirmación; «Indicaciones» solo avisa a horas con aviso programado o fallido (no a ausencias registradas «sin avisar»); el resumen pendiente del ausente solo se cancela cuando se va a rehacer (`cambio.avisar`).
- [x] Anular ausencia con `ConfirmarEnLinea` y correo a todos (sale de las cifras; probado contra Neon).
- [x] Tarjeta del escritorio con las horas sin cubrir de hoy (y la pastilla ámbar).
- [~] **Mis sustituciones** (con el `Aviso` de prueba de concepto), aviso «Tus sustituciones» en «Ahora» y franja en Mi horario, todo detrás de `puedeVerMisSustituciones`; comprobado que un profe sin el módulo no entra (y, poniendo `true` en local, que ve lo suyo y nada más). Hecho; el permiso tiene test, pero **falta comprobarlo en el navegador** con una cuenta de profe.
- [x] **Rejilla de disponibilidad** (Por profe —una rejilla por etapa— y La semana, de todo el claustro) con `sust_disponibilidad`.
- [x] Retoque de disponibilidad desde las casillas «Por profe»; la vista «La semana» sigue siendo un resumen agregado.
- [x] **Ajustes de correos**: plantillas editables en `cfg_ajustes`, vista previa en vivo, prueba y volver al de fábrica.
- [x] Fallitos del 25-nov al 30-nov-2026 (decisión 35): apellido del sustituto, acompañantes de salida y retoques a mano en la lista.
- [~] **Cuadro del centro** (decisión 21): hechos la tabla `hor_cuadro_sustituciones`, el tercer criterio de orden y «En el cuadro: …» en Nueva ausencia y La semana. **Falta leerlo en el importador**: ver el formato en un `.docx` real (pedírselo a Jose Miguel), leerlo en el importador de horarios con tests, `hor_cuadro_sustituciones`, y usarlo en la propuesta y en las dos pantallas.

### Bajas y ajustes del 23-nov-2026

- [x] `edu_bajas` + `edu_sustituciones.baja_id` (`edu-bajas.sql`), aplicado en Neon el 23-nov-2026.
- [x] `bajas.ts` puro con tests (vigencia, alta prevista, estado, quién está de baja un día, fechas de la cobertura, petición).
- [x] Sección **Bajas**: alta, edición, dar el alta y borrar; acoger lo de Educamos. Escritura probada contra Neon con fichas inactivas (crear, solape rechazado, alta → cobertura cerrada el día antes, quitar sustituto → apagada y suelta, borrar) y dejado limpio.
- [x] Propuesta: de baja (con o sin sustituto) fuera de candidatos día a día, y deshabilitados en el desplegable; ausencia bloqueada solo los días con la baja cubierta; «Baja» y sin correo al ausente si está de baja sin sustituto.
- [x] Sustitutos en «Profe que falta» y en Disponibilidad, con su estado de hoy (comprobado contra Neon).
- [x] Sin correos en sábado ni domingo (al lunes a las 8), con tests; «Enviar ya» en Nueva ausencia y en la ficha.
- [x] Huerto como nivel (después de Godly) y retoque a mano también en una clase propia, con tests.
- [x] Disponibilidad por etapa (decisión 24): filtro de etapa en las dos vistas, equipo directivo al final y marcado, `etapasDePersona` y `mapaSemana` con tests; comprobado contra Neon (Bárbara ya solo sale en ESO; Infantil pasa de 9 disponibles a 4 a las 9:00 del martes).
- [ ] Acoger las 6 coberturas de Educamos (Ángela, Elena, Alba, Meritxell, Roberto, Sandra) con sus fechas y motivos (lo hace Jefatura desde Bajas).

### Rediseño del 23-nov-2026

- [x] Calendario semanal (decisión 28): eje de horas a escala, bloques por estado y en columnas si se pisan, salidas y bajas por día, día a día en el móvil, ← → y `N`; datos de una tanda (`datosSemana`). Pintado en local con datos de Neon a 1366 y 390 px, claro y oscuro.
- [x] Panel lateral (variante `lateral` de `Dialog`) para apuntar (buscar quién falta escribiendo, motivo de un toque, propuesta hecha, «Partir la hora» solo cuando hace falta, «Borrador» o «Guardar y avisar a N») y para la ficha. «Nueva ausencia» y «Hoy» desaparecen (redirigen).
- [x] Estados (decisión 29) con `estadoHora`/`contarEstados` y tests; «Avisar a N personas» desde la ficha para los borradores.
- [x] Jefaturas por etapa (decisión 30) en Ajustes del colegio, puestas en Neon; filtro por defecto en todas las secciones.
- [x] Salidas (decisión 25): tabla y SQL aplicados en Neon; `marcarGruposFuera` con tests; probado contra Neon el 23-nov-2026 (salida de 4º ESO A un martes de diciembre: a la acompañante se le preparan 5 horas en borrador y entran primero los profes liberados) y dejado limpio.
- [x] «Mis sustituciones» abierta a todo el claustro (decisión 16): solo de hoy en adelante y lo ya avisado por correo (también «Te cubren», el aviso del escritorio y la franja de Mi horario), con «Confirmar» desde la pantalla.
- [x] Aviso a Jefatura cuando confirman (decisión 26), como respuesta al aviso (`Message-ID` propio en cada envío).
- [x] ⌘K en lenguaje natural (decisión 27): `interpretar` con tests, y Claude para lo que falte (sin nombres).
- [x] Rejilla por etapa por defecto y calendario para Infantil y Primaria o todo el cole, colores por estado o por ciclo/curso, bajas plegadas en «Bajas N» (decisión 31). Pintado en local con datos de Neon (Primaria y ESO, claro y oscuro, 1366 y 390 px).
- [x] Sustituciones de una parte de la hora con atajos y saltos de 5 minutos (decisión 32).
- [x] Importar salidas del módulo Salidas y pagos, con los tutores aparte (decisión 33); probado contra Neon con las convivencias de septiembre.
- [x] Correos de la ESO desde `jesecundaria@` (decisión 34), con la delegación comprobada.

### Fase 3 · cuentas e informe

- [x] Historial con filtros (mes, profe, escolar / personal).
- [x] Números (mes / trimestre / curso; por ausente y quién ha cubierto más, con urgencias).
- [~] Informe mensual por etapa (EI+EP a jeinfyprim, ESO a jesecundaria y conjunto a titular), selector de etapa en Números e idempotencia por mes. Pendiente validar destinatarios con un envío real.
- [~] Envío manual en Números: cuenta activa de Jefatura/Dirección y etapa seleccionable; pendiente probar con cuentas reales.
- [~] Configurar y comprobar la delegación Gmail del remitente `jeinfyprim@consolacionburriana.com` en el entorno de producción.

### Más adelante (ideas, no se hacen sin que David las pida)

- **Que el propio profe avise de que falta** desde Mi horario («Mañana no estoy a 1ª y 2ª, voy al
  médico») y le llegue a Jefatura ya rellenada como propuesta (David, 13-nov-2026 y 23-nov-2026: «para otra vez»).
- **Que cada profe marque su propia rejilla** de disponibilidad y Jefatura la valide.
- **Avisar al tutor del grupo** cuando el ausente es un especialista (sabe quién entra en su clase). **Pendiente de que
  José Miguel lo valide** (David, 23-nov-2026).
- [~] Aviso al profesor sustituido opcional; desactivado por defecto para motivo «Baja».
- [~] Registrar etapa en cada ausencia y ofrecer filtro EI, EP y ESO en Números.
- [~] Confirmación del sustituto por enlace de un solo grupo de sesiones.
- [ ] Aplicar `sustituciones-etapas-confirmacion.sql` en Neon y retirar su nombre de `src/db/sql/pendientes.txt`.

# Horarios · pieza transversal · plan y modelo de datos

Los horarios del centro como **recurso compartido**, no como módulo de nadie. Nacen para
Puntualidad (deducir asignatura y profe del día + hora), pero el motivo de ponerlos en `0x-`
y no en `1x-` es que ya se sabe quién más los va a pedir: **sustituciones** (si un profe
falta, quién tiene guardia a esa hora), **documentación por clase**, y cualquier pantalla
futura que necesite saber qué pasa en un aula un martes a las 10:15.

> **La regla de oro de esta pieza es la separación en tres capas.** El error clásico al
> modelar horarios es meter profe + asignatura + hora en la misma fila (una "celda de Excel"
> por fila). Funciona para pintar el horario y se rompe con todo lo demás: en cuanto entran
> dos profes en un aula, un desdoble, una hora de guardia o una sustitución, hay que
> duplicar filas y ya no se sabe cuál es la buena. Aquí van separadas **la rejilla** (cuándo
> hay sesiones), **la asignación docente** (qué se imparte, quién y a quién) y **la
> colocación** (en qué hueco de la rejilla cae). Cualquier propuesta de cambio se mide con
> esa vara.

---


## Las aulas, cruzadas con Inventario y aulas (16-nov-2026)

Las salas de Horarios (`hor_espacios`) y los espacios de [Inventario y aulas](./33-inventario.md) son
los mismos sitios con **el mismo nombre**: Aula de informática, Aula de plástica, Laboratorio, Taller de
tecnología, Aula Creativa (antes «Aula de Creatividad»), Aula de música (antes «Música») y Pabellón
deportivo (antes «Polideportivo»). Los nombres viven en `CONFIGURACION.horarios.aulasEso.aulas` y se
aplicaron en Neon con `inventario-edificios.sql`. En la pestaña **Aula** del navegador, cada aula dice
dónde está: las salas, su edificio y planta («Pabellón · P2»); el aula propia de cada grupo (`A-1ESOA`),
la puerta que ocupa esa clase el curso del periodo («Puerta 30 · C3»), sacada de `inv_ocupacion`. Y la
ficha de cada espacio en Inventario enlaza con su horario. De paso, `nombreClase('3ESO', 'PDC')` dice ya
«3ESO PDC» (antes se comía la letra y el título de la clase salía «3ESO»).

## Color y rendimiento del navegador (13-sep-2026)

**Por defecto se colorea por MATERIA.** Es el tipo de clase lo que se busca de un vistazo
(«¿cuándo tengo Mates?»), no el aula en la que cae. Antes arrancaba en «Sin color» y había que
ir a encenderlo. «Por clase» (el grupo) sigue a un toque: en el horario de un profe es lo que
enseña cuántas veces entra en cada grupo. Los tonos se reparten sobre el conjunto completo de
categorías ordenado alfabéticamente, así que cada materia conserva su color mientras mires el
mismo horario.

**Las tandas encadenadas eran el problema de velocidad**, no las consultas: un viaje a Neon
cuesta ~127 ms.

| | Antes | Ahora |
|---|---|---|
| `getCeldas()` | ~370 ms | **~260 ms** (profes y grupos ya no van en cadena) |
| `getOpcionesNavegador()` | ~400 ms | **~130 ms** (sus tres consultas, en paralelo) |
| Cabecera de la página | 3 tandas | 2 (`getPeriodoVigente()` volvía a pedir los periodos que ya teníamos: ahora se eligen con `elegirPeriodoVigente()`) |
| Celdas + tramos no lectivos | en cadena | en paralelo |

Y las pestañas **Clase / Profesor / Aula** eran la navegación más lenta y la única sin señal al
tocarla: ahora enseñan su spinner mientras llega la página, igual que los chips de clase.

## Estado: 🟡 Fase 0 hecha (schema + permisos + helpers), sin pantallas

- **Modelo de datos diseñado y razonado** (este documento) y **13 tablas `hor_*` en
  `src/db/schema.ts`**, aditivas. SQL idempotente equivalente en `src/db/sql/horarios.sql`,
  con la semilla del catálogo de actividades (12 tipos de hora).
- **Permisos**: dos módulos, `horarios` y `horarios-profes` (ver decisión 5), más
  `puedeEditarHorarios()`. Con tests.
- **Helpers puros** en `src/lib/horarios.ts` con 264 tests en verde (`pnpm test`): periodo
  vigente por fecha y prioridad, rejilla por ámbito con precedencia, tramo que contiene una
  hora, tramo siguiente, lectiva con override, detección de conflictos y generador de
  rejillas regulares. `pnpm lint` y `pnpm build` pasan.
- **Base de datos aplicada** (2026-09-03): las 13 tablas `hor_*` están en Neon con sus 17
  claves ajenas, 33 índices y la semilla de 12 actividades. Verificado con una prueba de
  humo: periodo + rejilla de ESO + tramos del lunes + una asignación de Matemáticas de
  2ESO B con dos profes reales (titular y PT) colocada en la 3ª; se preguntó lo que
  preguntará Puntualidad —"un alumno llega el lunes 05-10-2026 a las 10:15, ¿a qué llega
  tarde?"— y devolvió la 3ª (09:50-10:45), Matemáticas, aula 14, lectiva, con los dos
  profes y su rol. También se comprobó que junio pisa al ordinario en sus fechas y que
  fuera de curso no hay periodo. Todo borrado después: la base quedó a 0 filas salvo la
  semilla.
- **Adaptador de importación escrito y probado contra los ficheros reales** (2026-09-05):
  `src/lib/horarios-import.ts`, con 60 tests de fixtures inventados **y** una pasada real
  sobre el `.docx` de infantil y primaria: **18/18 clases, 597 sesiones**, 60 con aula, 29
  apoyos de PT/AL y 64 con dos profes en el aula. Solo **2 códigos** de todo el fichero
  quedaron sin reconocer (`Otros` y `AUX`, de infantil), y el adaptador los reporta en vez
  de colarlos. Ver "Los ficheros reales" más abajo.
- **`hor_espacios`** (aulas/pistas/salas) añadida a Neon con sus 3 claves ajenas: el
  navegador tiene que poder ir **por aula**, y los ficheros ya traen el aula en la celda.
- **Infantil y primaria IMPORTADOS en Neon** (2026-09-05) desde el `.docx` real, con
  `pnpm horarios:importar`: **18 clases, 597 sesiones, 270 asignaciones, 85 tramos en 2
  rejillas (EI y EP), 20 materias, 3 espacios y 288 vínculos con el profesorado — ninguno
  sin casar**. Reejecutado dos veces: los números no se mueven (es idempotente).
  Verificado con consultas de las tres vistas: **por clase** (el lunes de 3ºA sale entero,
  con EF en Polideportivo 2 y Música en su aula), **por profesor** y **por aula**.
- **Navegador en `/gestion/horarios`** (2026-09-05): tres vistas (clase · profesor · aula),
  filtro por curso, buscador, selector de periodo, indicador de "hoy" y de la franja en
  curso, recreo y comedor como separadores, y detalle al tocar una celda. **En móvil se ve
  un solo día** con flechas, no la semana. Verificado en el navegador de verdad con los
  datos importados, en escritorio (1280) y en móvil (390).
- **Salas especiales para el profesorado**: acceso desde «Mi horario» a la pestaña Aula, que
  muestra los horarios de las salas sin nombres del profesorado. Las salas especiales se
  pueden seleccionar aunque aún no tengan sesiones. «Aula de Creatividad» (`CREA`) está
  creada y activa en Neon.
- **Importación por pantalla** en `/gestion/horarios/importar`: arrastrar el `.docx` →
  vista previa (qué clases, cuántas sesiones, qué códigos no reconoce, qué notas) →
  confirmar. Solo para quien puede editar (`puedeEditarHorarios`).
- **Falta**: secundaria (David no lo tiene aún) y la demolición de `pun_subjects`
  (ver decisión 1).

## El vocabulario (importa, porque todo el modelo cuelga de aquí)

| Término | Qué es | Ejemplo real del centro |
|---|---|---|
| **Periodo de vigencia** | Un tramo de **fechas** del curso con sus propias rejillas y horarios | "Ordinario 2026-27" (15-sep → 31-may) · "Junio 2027" · "Septiembre 2026" |
| **Rejilla** | La plantilla de huecos: cuántas sesiones hay al día y a qué hora empieza y acaba cada una | "Primaria ordinaria" (6 sesiones de 45', desde las 8:00) · "Secundaria ordinaria" (55') |
| **Tramo** | **Un** hueco concreto de la rejilla: día + orden + hora inicio/fin | "Primaria ordinaria · viernes · 3ª · 09:30-10:10" |
| **Actividad** | Qué clase de hora es | clase · guardia · departamento · reunión · atención a padres · oratorio |
| **Asignación** | Qué se imparte, a qué grupo(s) y por qué profe(s). El "Unterricht" de Untis | "Matemáticas de 2ESO B, la da Ana, aula 14" |
| **Sesión** | Una asignación **colocada** en un tramo. Es la celda del horario | "Matemáticas 2ESO B → martes 3ª" |
| **Apoyo** | Un alumno concreto atendido por PT/AL en un tramo concreto | "A PT le saca a Marc los martes a 3ª de Lengua" |

El concepto de **rejilla es de Educamos** y se conserva tal cual a propósito: es el mismo
nombre que David y jefatura usan, y en Educamos también se pueden definir "distintas sesiones
de la materia para cada rejilla horaria" y "particularizar el profesor para cada sesión".
Untis lo llama *grid structure*; TES exige montarla bien **antes** de construir el horario.
Coincide con el orden de fases de aquí.

---

## Las tres capas, y qué problema resuelve cada una

### Capa 1 · La rejilla — `hor_periodos`, `hor_rejillas`, `hor_tramos`

El problema que resuelve: **primaria 45' desde las 8:00, secundaria 55', junio y septiembre
distintos, y algunos años los viernes de primaria distintos al resto de días.**

Tres decisiones de diseño que hacen que todo eso encaje sin casos especiales:

1. **El periodo de vigencia va por fechas, no por meses.** Nada de un enum
   `'ordinario' | 'junio' | 'septiembre'`: `fecha_inicio` y `fecha_fin` + `prioridad`. Es
   "normalmente junio y septiembre", y "normalmente" en un colegio significa que un año será
   del 1 al 19 de junio y otro año no. Con fechas y prioridad, el día que jefatura decida
   que el horario de junio arranca el 29 de mayo, es cambiar dos fechas en una pantalla, no
   una migración.

2. **Un tramo por (rejilla, día, orden)** — no un tramo por orden compartido entre los cinco
   días. Esto es exactamente lo que hace que "los viernes de primaria las sesiones son más
   largas o más cortas, habiendo el mismo número de sesiones" no sea un caso especial:
   el viernes tiene sus 6 filas con sus horas propias, dentro de la MISMA rejilla, y las
   sesiones del horario siguen refiriéndose al tramo por **orden** (la 3ª), no por hora.
   Un horario no se descoloca porque el viernes la 3ª empiece 10 minutos más tarde.
   El coste es escribir 5× las filas de una rejilla regular, y eso lo resuelve un botón
   ("copiar el lunes al resto de días") en la pantalla, no el modelo.

3. **Quién usa qué rejilla se resuelve por ámbito con precedencia**, en una tabla aparte
   (`hor_rejilla_ambitos`): centro → etapa → curso → curso+letra, y gana el más específico.
   Así lo normal (una rejilla por etapa) son 3 filas, y la excepción ("este año 4ESO sale
   media hora antes los jueves") es una fila más, no una rejilla duplicada.

```
hor_periodos          nombre, academic_year, fecha_inicio, fecha_fin, prioridad,
                      es_ordinario, notas, active
hor_rejillas          periodo_id, nombre, notas, active
hor_rejilla_ambitos   rejilla_id, etapa?, curso?, letra?     ← el más específico gana
hor_tramos            rejilla_id, dia_semana (1=lun..5=vie), orden, etiqueta ('1ª','Patio'),
                      hora_inicio 'HH:mm', hora_fin 'HH:mm',
                      tipo ('sesion'|'recreo'|'comedor'|'entrada'|'salida'|'otro')
                      UNIQUE (rejilla_id, dia_semana, orden)
```

Las horas van en **`text` 'HH:mm'**, no `time` ni `timestamp`: es hora de centro, sin zona
horaria, exactamente como ya se guarda `pun_records.hora` ("sin zona horaria, es hora de
centro"). Coherencia con lo que hay y cero bugs de UTC.

El **recreo es un tramo** (`tipo='recreo'`), no un agujero entre tramos. Cuesta una fila y
a cambio se puede decir "llegó tarde a 3ª, que empieza justo después del patio" y, el día
que Puntualidad quiera registrar retrasos tras el patio (apuntado en
`00-desarrollos-futuros.md`), el límite horario sale de la rejilla en vez de una constante
nueva.

### Capa 2 · La asignación docente — `hor_actividades`, `hor_materias`, `hor_asignaciones` (+2 puentes)

El problema que resuelve: **varios profes en la misma aula, horas que no son clase, horas
lectivas y no lectivas, y desdobles.**

Una **asignación** es "esto se imparte, a este grupo, por esta gente". Es la unidad que se
importa y la que se duplica de un año al siguiente. Los profes y los grupos van en tablas
puente porque los dos son **muchos**:

```
hor_actividades       codigo ('clase'|'guardia'|'departamento'|'reunion'|'tutoria'|
                              'atencion_padres'|'coordinacion'|'apoyo_pt'|'apoyo_al'|
                              'oratorio'|'libre_disposicion'|...),
                      nombre, lectiva (DEFECTO), cubre_sustitucion, requiere_grupo,
                      color, orden, active
hor_materias          nombre, abreviatura ('GEH'), etapa?, orden, active
hor_asignaciones      periodo_id, academic_year, actividad_id, materia_id?,
                      etiqueta?, lectiva? (override), aula?, notas,
                      origen ('importado'|'manual'), import_id?, active
hor_asignacion_grupos asignacion_id, curso, letra?, subgrupo?
hor_asignacion_profes asignacion_id, edu_teacher_id,
                      rol ('titular'|'apoyo'|'pt'|'al'|'practicas'), principal
```

Cuatro cosas que salen gratis de esta forma y no salen si se aplasta todo en una fila:

- **Dos profes en un aula** = dos filas en `hor_asignacion_profes`, con `rol`. No hay que
  decidir cuál de los dos "es" el de la clase: hay un `principal` para cuando haga falta uno
  (el destinatario del aviso de Puntualidad, p. ej.) y los demás siguen ahí.
- **Horas que no son clase**: la hora de guardia, la de departamento y la reunión son
  asignaciones con `actividad` distinta y **sin grupo y sin materia**. No hay tabla aparte
  ni columnas nullables sueltas: el horario de un profe es "sus asignaciones colocadas",
  sean clase o no. Una reunión de varias personas es **una** asignación con varios profes.
- **Lectiva / no lectiva**: `hor_actividades.lectiva` es el defecto del catálogo, y
  `hor_asignaciones.lectiva` (nullable) lo pisa cuando toque. Es exactamente el matiz que
  planteó David: "algunas reuniones no son lectivas, pero otras sí se suceden en horas
  lectivas". Con un solo booleano en el catálogo no se podría decir.
- **Desdobles y agrupaciones**: media clase en Religión y media en Valores son dos
  asignaciones con el mismo `curso`/`letra` y `subgrupo` distinto; una optativa que junta a
  1ESO A y 1ESO B es **una** asignación con dos filas en `hor_asignacion_grupos` (el
  *coupling* de Untis). Los dos casos caen solos.

Los grupos se identifican por **`curso` + `letra` en texto**, como en todo el repo
(`edu_tutorias`, `pun_records`, `abc_*`). No se inventa aquí una tabla `edu_clases`: eso es
territorio de la [fuente única de alumnado](./06-fuente-unica-alumnado.md) y hacerlo por la
puerta de atrás en horarios sería justo el tipo de duplicación que causó los cuatro
incidentes de 2026.

### Capa 3 · La colocación — `hor_sesiones`

```
hor_sesiones          asignacion_id, tramo_id,
                      dia_semana, orden      ← desnormalizados, para pintar la cuadrícula
                      semana?  (null = todas; 'A'/'B' si algún día hay ciclo quincenal)
                      aula?    (override del de la asignación)
                      UNIQUE (asignacion_id, tramo_id)
```

Aquí no hay unicidad por grupo ni por profe **a propósito**: dos sesiones del mismo grupo en
el mismo tramo es un desdoble legítimo, y dos del mismo profe es un error de verdad. La
diferencia la sabe el negocio, no una constraint. Va como **informe de conflictos** en el
importador y en la pantalla (profe en dos sitios · grupo con dos clases sin subgrupo · aula
doblemente ocupada), que además es lo que se necesita para revisar un horario recién
importado.

`semana` está de más hoy (el centro es de ciclo semanal de 5 días) y va igualmente: es una
columna nullable que no molesta a nadie y evita una migración el día que alguien monte algo
quincenal. Los ciclos de 2 semanas son el segundo caso más común en las herramientas de
horarios.

### Capa 4 · Apoyos individuales — `hor_apoyos`

Al confirmar David que **PT y AL vienen en el fichero como profesores normales**, esta capa
se encogió a la mitad, que es justo lo que se quiere. Su horario **son asignaciones
corrientes** de las capas 2-3 (con actividad `apoyo_pt` / `apoyo_al`): entran por el
importador como cualquier otro profe y se ven en la cuadrícula sin nada especial.

Lo que el fichero **no** trae, y por eso es lo único que queda aquí, es **a qué alumnos
concretos** afecta cada una de esas horas. Eso se mete a mano desde orientación:

```
hor_apoyos            asignacion_id, edu_student_id,
                      modalidad ('dentro' = entra al aula | 'fuera' = lo saca del aula),
                      sale_de_asignacion_id?  ← de qué clase se lo llevan
                      fecha_inicio?, fecha_fin?, notas, active
```

El profe y la hora salen de la asignación, así que no se duplican en ninguna parte. Y tres
detalles que valen mucho después: `modalidad` distingue al PT que entra a apoyar dentro del
aula del AL que se lleva al alumno fuera; `sale_de_asignacion_id` dice **qué clase se
pierde** ese alumno, que es la pregunta que hará orientación en junio ("¿a Marc siempre le
estamos quitando Lengua?"); y las fechas están porque estos apoyos se reorganizan a mitad de
curso, con lo que el histórico no se borra al cambiarlos.

Si algún día hay un apoyo que no viene en ningún fichero, no hace falta nada nuevo: se crea
la asignación a mano (`origen='manual'`, que el modelo ya soporta) y se le cuelgan sus
alumnos igual.

---

## Lo que esto habilita (y por qué se modela así ahora)

- **Puntualidad, Fase 4** (ya en su checklist): `fecha` + `hora` → periodo por fecha → rejilla
  del grupo → tramo que contiene la hora → sesión del grupo → materia y profe principal.
  Se apaga la elección de asignatura a mano y se enciende `htmlAvisoProfeAsignatura`, que
  está escrito y esperando.
- **Sustituciones puntuales** ([`32-sustituciones.md`](./32-sustituciones.md)): consumen estas capas
  para proponer quién cubre cada hora, por la prioridad del centro (Codocencia, Tut. indiv., J.E.…,
  mapeada a actividad + rol + etiqueta y comprobada en Neon el 13-nov-2026). Dos lecciones para
  cualquier módulo que pregunte «¿quién está libre a tal hora de tal día?»: **se compara por solape
  de horas, no por tramo** (infantil y primaria tienen rejillas con horas distintas), y **el periodo
  se elige por rejilla** (en septiembre y junio solo primaria tiene rejilla propia). No usan
  `hor_actividades.cubre_sustitucion`: guardan su propia foto en `sust_*` para que reimportar
  horarios no les borre el histórico.
- **Documentación por clase**: "los papeles de 2ESO B" cuelgan de `curso`/`letra` como en el
  resto del repo, y el horario da el contexto (quién entra, cuándo).
- **Duplicar de un año al anterior**: todo cuelga de `hor_periodos`, así que duplicar es
  **copiar un periodo en profundidad** (rejillas + tramos + ámbitos, y opcionalmente
  asignaciones y sesiones) cambiando `academic_year`. Un botón, no un import. Es la petición
  explícita de David ("tiene que ser muy fácil sacarlas del año anterior y duplicarlas") y
  es la razón de que el periodo esté en la raíz del modelo y no como columna suelta.

---

## Los ficheros reales (2026-09-05) y qué formato se adapta

David pasó cuatro ficheros de infantil y primaria. **No dicen lo mismo**, y por eso importa
elegir:

| Fichero | Qué trae | Qué le falta |
|---|---|---|
| **Horario general del colegio** (.xlsx) | Matriz profe × franja de **todo el centro**, y —esto es lo valioso— sus tres primeras filas **son las tres rejillas reales** (infantil, primaria, ESO) con las horas día a día | La celda solo tiene el **grupo** (`2PRIA`): ni materia, ni profe distinto del de la fila, ni aula |
| **Horarios Primaria Sept/Junio** (.xlsx) | Export de Educamos "HORARIO DE CLASE" y "HORARIO DE PROFESOR", una hoja por clase y por profe. Celda `MATERIA - PROFE` + leyendas de códigos | Sin aula. Es el **periodo corto** (4 sesiones + recreo), no el ordinario |
| **Horarios Inf. y Prim.** (.docx) | El **mismo** export de Educamos, del periodo ordinario y **con aula**: `EFI1 - SDOM0 - Poli2`, con leyenda `Aulas:` | Es Word: hay que sacar las tablas, no vale SheetJS |
| El mismo (.pdf) | Para imprimir | Todo. No se parsea |

**Decisión: el adaptador apunta al bloque "HORARIO DE CLASE" de Educamos.** Es el único
formato con materia + profe + aula, y su estructura lógica es **idéntica en .xlsx y en
.docx**: título, fila de días, filas `De HH:MM a HH:MM`, y leyendas al pie. Por eso
`horarios-import.ts` **no lee ficheros**: recibe una cuadrícula de texto (`string[][]`) que
produce quien sepa abrir cada formato, y la normaliza. Un formato nuevo (o la API del día de
mañana) es un **lector** nuevo, no un importador nuevo.

El "Horario general" se queda para lo que sí hace mejor que nadie: **sembrar las rejillas** y
servir de red de seguridad para comprobar que no falta ningún profe.

### Lo que los ficheros enseñaron (y cambió el código)

- ✅ **Las rejillas confirman el diseño.** Primaria y ESO tienen horas distintas, y en ESO el
  **lunes tiene 9 sesiones y el martes 7**, con el patio a las 10:40-11:00 el lunes y
  10:40-11:05 el resto. Un tramo por `(rejilla, día, orden)` no era paranoia. Además el
  `.docx` y el `.xlsx` general **coinciden exactamente** en la rejilla de primaria
  (09:00-09:45 … comedor 13:30-15:30), que es una validación cruzada estupenda.
- ✅ **`edu_teachers.alias` ES el código del export** (`MVER0`, `SDOM0`, `CRAL0`…). Verificado
  contra Neon: casan uno a uno. El profesorado se resuelve por join directo y `hor_alias`
  queda para materias y espacios.
- 🔧 **Una celda puede llevar DOS cosas** (`MAT1 - MVER0` + salto + `PT- MAPI`): una clase y
  un apoyo a la misma hora. El parser fusionaba las dos en una sesión y estaba **mal**; ahora
  devuelve una lista. La regla: una línea que es solo códigos sueltos **continúa** la anterior
  (el segundo profe del aula), y una que empieza por materia conocida o por PT/AL **abre una
  entrada nueva**.
- 🔧 **Las aulas necesitaban tabla propia** (`hor_espacios`). Vienen con código y leyenda
  (`Poli2: Polideportivo 2`), y David quiere navegar por aula. El dato es pobre y sucio en el
  origen (tres códigos, con `POLI` y `Poli2` conviviendo), así que `aula` sigue como texto
  libre al lado: `espacio_id` se rellena cuando el código se reconoce y el texto es la red
  para no perder lo que no.
- ⚠️ **PT y AL son texto libre y sucio**: `PT- MAPI`, `PT. 1ºB`, `AL 5º y 6º`, `AL 4 AÑOS B`
  y —ojo— **`AL Aitana`** y `AL ROBERTO 3ºPDC NAT`, con **nombre de alumno dentro de la
  celda**. El adaptador reconoce la *actividad*, conserva el texto crudo para que alguien lo
  revise, y **no** intenta sacar de ahí ni el grupo ni el alumno; si detecta lo que parece un
  nombre de pila, levanta una incidencia `dato_personal`. A quién afecta un apoyo se sigue
  metiendo a mano en `hor_apoyos`, como estaba decidido.
- ⚠️ **Hay horas no lectivas escritas a mano en las celdas**: `María N. (At. Padres)`,
  `Marisa (At. Padres)`, `Orientación`. Es exactamente lo que David pide poder **editar en el
  horario del profe**, y confirma que el catálogo de actividades tiene que ser abierto.
- ⚠️ **Cosas que no caben en ninguna cuadrícula**: `Taller Pensamiento Computacional: Lunes
  16:15h. **1 sesión mensual**` y otro `1 sesión cada 6 semanas`. No se inventa un motor de
  recurrencias por dos líneas: se guardan como **notas** del bloque y se resuelven a mano.
- ⚠️ **Cuidado con `LCO3` y `LC03`** (letra O y cero) — conviven en el fichero y son materias
  **distintas** (Valencià y Lectura). Nunca normalizar O↔0 en los códigos.
- ⚠️ Solo 2 códigos sin leyenda en todo el fichero: `Otros` y `AUX`. Sembrados como
  actividades (`otros`, `auxiliar`) en vez de tratarlos como error.

### Qué hay que decirle al importar (y qué NO)

- **La etapa NO se pregunta**: sale del código de cada clase (`3INFA`→EI, `2PRIA`→EP,
  `1ESOA`→ESO). Un mismo fichero puede traer varias y cada una monta su rejilla.
- **El curso académico SÍ**, aunque viene propuesto (`academicYearActual()`).
- **El periodo SÍ, pero se sugiere**: el fichero no dice si es el ordinario o el corto, pero
  se nota — el corto no tiene comedor y baja de seis franjas. Lo que el fichero **no puede**
  decir es si el corto es el de septiembre o el de junio: son el mismo horario en dos
  momentos del curso, y eso lo elige la persona.

Los tres periodos (`Ordinario`, `Septiembre`, `Junio`) **se solapan a propósito**: el
ordinario cubre el curso entero (1-sep → 30-jun) y los cortos le recortan por encima con más
prioridad, así que en cada fecha manda el más específico (`periodoVigente()`). Cambiar
"este año el horario de junio empieza el 29 de mayo" es mover una fecha, no rehacer el
calendario. Septiembre y junio son **dos periodos** y no uno porque un periodo tiene una sola
ventana de fechas y estas son dos.

### Cómo se importa hoy

```bash
pnpm horarios:importar <fichero.docx|.xlsx> --dry          # vista previa, no escribe nada
pnpm horarios:importar <fichero.docx> --year 2026-27 --periodo Ordinario \
                       --desde 2026-09-01 --hasta 2027-05-31 --ordinario
```

Tres capas, cada una sin saber de las otras:

- `src/lib/horarios-lectores.ts` — **formatos**: `.docx` y `.xlsx` → cuadrícula de texto.
  Sin dependencias nuevas: SheetJS (que ya estaba para los excels) trae un lector de ZIP en
  `XLSX.CFB`, y un `.docx` es un ZIP con XML dentro. El XML de Word se recorre con un árbol
  mínimo hecho a mano (en Node no hay DOMParser y meter una librería de XML para leer un
  fichero al año no compensa).
- `src/lib/horarios-import.ts` — **horarios**: cuadrícula → sesiones y tramos. No sabe nada
  de ficheros.
- `src/lib/horarios-server.ts` — **BBDD**: el volcado. Es **idempotente por diseño**: borra
  y reescribe el periodo por etapa dentro de la transacción en vez de casar fila a fila,
  porque un horario es la foto completa de un curso, no un diario de cambios. Lo creado a
  mano (`origen='manual'`) se respeta y no se borra nunca.

Cuando llegue la API de Educamos será **un lector más**, y las otras dos capas no se tocan.

### Lo que salió de importar de verdad

- **288 de 288 vínculos con el profesorado resolvieron por `edu_teachers.alias`**, cero sin
  casar. La apuesta de no montar tabla de traducción para profes era correcta.
- **72 códigos de materia → 20 materias**. La identidad de una materia es su **nombre**, no
  su código: `LEN1`, `LEN3` y `LEN5` son la misma Lengua en tres cursos, y el código se
  guarda como abreviatura.
- ⚠️ **Salen materias casi duplicadas**: `Educació Física` y `Educación Física` conviven,
  porque cada clase trae su leyenda en su idioma. No las fusiono a ciegas (fusionar por
  parecido es justo como se cruzan dos fichas); la pantalla de materias de la Fase 1 tendrá
  que ofrecer "fusionar estas dos", que es una decisión de persona.

### Lo que enseñó el fichero de la ESO (2026-09-07) y cambió el código

El `.docx` de secundaria rompió cuatro cosas a la vez. Todas están arregladas, y las cuatro
son de las que vuelven si no quedan escritas:

1. **Los PDC se caían enteros del import, en silencio.** Sus bloques se titulan
   `3º PPDC: 3º ESO-PDC`, con `º` y **con espacio**; ningún otro código del centro los lleva,
   y la clase de caracteres del título los descartaba. El bloque se leía, no encontraba
   título, y se tiraba. Ahora `parsearCodigoGrupo()` los traduce a `3ESO` + letra `PDC`, que
   es como los tiene el resto del repo (`cursoBaseEso()`); son 93 sesiones que no estaban.
2. **Importar la ESO borraba el horario de primaria.** El volcado borraba *el periodo
   entero* antes de reescribir. Cada etapa viene en su fichero, así que ahora se borra por
   **grupos del fichero** (y las rejillas, por **etapas del fichero**) y nada más.
3. **Timeout y "error de json".** Iba asignación por asignación, cuatro viajes a Neon cada
   una: con la ESO se pasaba de los 60 s de la función, la plataforma devolvía un HTML de
   error y el `res.json()` del cliente reventaba con un mensaje que no decía nada. Ahora se
   escribe en INSERTs por lotes con ids generados en el cliente (unos ocho viajes en total),
   y el cliente traduce una respuesta que no sea JSON a lo que de verdad ha pasado.
4. **Jornada continua con dos rejillas dentro de la misma etapa.** 1º y 2º de ESO acaban a
   las 14:00 y 3º y 4º tienen una franja más (14:10-15:05). Con una rejilla por etapa, 1º
   salía con un patio fantasma a las 14:00. Ahora se crea **una rejilla por conjunto de
   cursos con los mismos tramos**, atada a sus cursos por ámbito, y `getTramosNoLectivos()`
   resuelve por `rejillaDeGrupo()` en vez de por etapa.

Y dos que no eran fallos sino modelo incompleto:

- **Las optativas conjuntas.** Cuando 4º A y 4º B hacen la misma optativa a la vez, eso no
  son dos clases simultáneas: es **una clase que se llama "4 ESO"**. Se detecta con un
  argumento físico, no con una heurística: *un profe no puede estar en dos sitios a la vez*,
  así que misma materia + mismo profe + misma hora + mismo curso ⇒ una sola asignación con
  varios `hor_asignacion_grupos`. En el fichero real son 28 asignaciones compartidas.
  `resumirGrupos()` es quien las nombra, y solo resume en el curso si están **todas** sus
  clases: '3ESO A + 3ESO PDC' no es '3ESO' porque falta B, y ahí se enumeran (con el PDC
  nombrado, que si no salen dos filas llamadas '3ESO').

  Toda esta parte —la que tiene criterio— vive en `agruparSesiones()`, en
  `horarios-import.ts` y **sin BBDD**, para poder probarla contra los ficheros reales del
  colegio sin Neon delante. Equivocarse ahí sale caro.
- **Leyendas incompletas.** Los bloques de PDC traen la cuadrícula pero no todas sus
  materias en la leyenda. Se importa en **dos pasadas**: la primera junta las leyendas de
  todo el fichero, la segunda las usa de respaldo (la del propio bloque sigue mandando). Y
  si aun así un código no está, se rescata mirando qué materia da ese mismo profe a esa misma
  hora en otra clase — así entra bien el `NG - MREM0` del fichero, que es un `ING` al que
  Educamos se comió la I.

### El PDC: la celda de dos líneas (2026-09-09, con David)

Lo que parecían códigos sueltos sin resolver (`MATE`, `BG`, `FQ`, `TECNO`) resultó ser otra
cosa, y entenderlo cambió el parser. En **Diversificación las asignaturas oficiales no son
las de siempre: son ámbitos**, y cada ámbito junta varias materias que se reparten las horas
de la semana:

| Ámbito | Código (3º / 4º) | Y dentro, cada hora |
|---|---|---|
| Ámbito Científico | `ACT` / `AC` | Matemáticas · Biología y Geología · Física y Química |
| Ámbito Lingüístico y social | `ALS` / `AL2` | Lengua Castellana · Valencià · Geografía e Historia |
| Ámbito Práctico | `APR1` / `AP` | Tecnología · Digitalización · Plástica (antes FOL) |

Por eso la celda viene en **dos líneas**: `'ACT - MPER0'` y debajo `'MATE'`. La primera es la
materia oficial con su profe; la segunda dice **a qué se dedica esa hora concreta**. El
importador las leía como dos entradas y metía una clase fantasma en el mismo hueco.

La regla nueva es general, no un parche para PDC: *una línea con un solo código que no es ni
materia, ni profe, ni aula, es el **detalle** de la última entrada que sí tiene materia*. Con
eso entra también el **auxiliar de conversación** de primaria (`'ING2 - EMIR0'` + `'AUX'`),
que llevaba diez horas colándose como una clase inventada llamada "AUX". El detalle se
guarda en `hor_asignaciones.etiqueta`, sale en la celda debajo del nombre de la materia (que
es lo que distingue una hora de otra cuando todas se llaman "Ámbito Científico") y es un
hueco más de la plantilla de Mi horario (`{detalle}`).

`NOMBRES_DETALLE` solo le pone nombre bonito al código (`MATE` → 'Matemáticas'). **Nada
depende de que esa tabla esté completa**: un código que no esté se guarda tal cual, así que
si un año cambia el reparto del ámbito práctico —que es el que se mueve— sigue entrando.

Los ámbitos ordenan además dos cosas que ya estaban:

- **Sí se funden** las horas que el PDC hace con su grupo de referencia: Educación Física,
  Música, Religión o el Proyecto interdisciplinar aparecen con **la misma celda literal** en
  3º ESO A y en 3º ESO PDC. Son una clase, y así se guardan.
- **No se funde el inglés**, aunque caiga a la misma hora, porque el profesorado es distinto
  (en 3º, `MPER1+MTIR0` en A y PDC; `MREM0+JGAR0` en B). El profe es la mitad de la clave de
  fusión justamente para esto.

Comprobado contra el fichero real: **0 choques de profesorado** después de agrupar, y las 2
incidencias que quedan son un `0` de maquetación (se ignora) y un `NG - MREM0` al que
Educamos se comió la I (se rescata por profe y hora).

### Las hojas de profesor y el inglés del PDC (5-oct-2026, con David)

Al subir el `.docx` de la ESO 2026-27, David vio que **no se importaba nada de lo que cada profe
escribe a mano en su hoja**: TIC los lunes, innovación los miércoles, pastoral los jueves, COCOPE,
Erasmus, atención a familias y a alumnado, departamento, jefatura… Era verdad: las hojas de
profesor se leían y se tiraban («son la misma información vista del revés»). Lo son para las
clases, pero no para lo demás. Ahora se importan, con el criterio en `prepararImportacion()`
(`horarios-import.ts`, sin BBDD, con tests):

- **Lo que no es clase se reconoce por patrones, no por literales**, porque lo escriben a mano:
  `AT. PADRES`, `AT.PADRES`, `ATE. PADRES`, `At padres` y `ATENCIÓN FAMILIAS` son lo mismo
  (`reconocerHoraProfe()`). Del fichero real salen: atención a familias (19 h), atención a
  alumnado (16), departamento (20), reuniones (TIC, Innovación, Pastoral, COCOPE, Erasmus),
  coordinación (jefatura de estudios, coordinación de pastoral, web), oratorio, «No lectiva» y
  «Refuerzo». **Lo que no se reconoce no se pierde**: entra como «Otros» con su texto y sale
  en la vista previa como aviso.
- **Una reunión a la misma hora es UNA asignación con todos sus profes** (la TIC del lunes a 2ª
  son Amparo, Bárbara y David). La atención a familias de dos profes a la misma hora no se junta.
- **Las celdas con asterisco** (`COCOPE*` + `DPTO`, `TECNO 3ºB*` + `ORATORIO`) son dos cosas en la
  misma hora y entran como **una** hora con las dos: «Departamento | COCOPE». Es como David se lo
  había apuntado a mano en Mi horario («Oratorio | Tecno 3 ESO B»). David lo dio por bueno.
- **Quien se apunta una clase que la hoja de la clase no nombra entra de segundo profe en ella.**
  Emilia Sebastiá no sale en ninguna hoja de clase, pero su hoja dice `MATE 1ºB` a la misma hora
  que 1º B tiene Matemáticas con Montserrat: entra en esas 13 horas como apoyo. Igual Lucía en la
  tutoría de 4º A. **La materia tiene que casar**: su `FIS 2ºA` del martes a 13:05 cae cuando
  2º A tiene Lengua, así que no se la mete en Lengua; entra como hora suya y se avisa (David:
  «viene así, está mal, pero no pasa nada»).
- **Las hojas se casan por nombre**: primero contra las leyendas del fichero y, si no está, contra
  el claustro de la BBDD (`getProfesParaCasar()`), solo con un candidato.
- **Si el profe ya tenía algo anotado a mano a esa hora, gana lo suyo** y lo importado no entra.
  Al reimportar, las horas de profe del import anterior se borran solas (se quedan sin sesiones
  al rehacer la rejilla: `borrarImportadasSinSesiones()`).

**El inglés del PDC** (`repartirProfesPdc()`). Educamos pone en la misma celda a la profe del
grupo de referencia y a la del PDC, **igual en los dos grupos** (4º B y 4º PDC dicen los dos
`ING - MREM0` + `MTIR0`). David: *«en PDC en inglés siempre coge solo a la segunda profe»*. Así
que, cuando una celda del PDC con dos profes está repetida tal cual en un grupo del mismo curso,
el PDC se queda con la segunda y el grupo de referencia con la primera. Esto **corrige lo que se
dijo el 9-sep** («no se funde el inglés»): antes 3º A y 3º PDC se fundían en una sola clase con
las dos profes. Y el `NG` del PDC toma la materia de la celda gemela.

Y tres fallos que salieron por el camino:

- 🔧 **El titular era el primero por orden alfabético**, no el primero de la celda: con Emilia
  (`ESEB0`) de apoyo, salía ella de titular de unas Mates de Montserrat (`MPER0`). Afectaba ya a
  todas las clases con dos profes, y `principal` es a quien avisará Puntualidad.
- 🔧 `AP - NSAB0` + `DIG` en 4º PDC creaba una clase fantasma sin profe: `DIG` es una materia de
  la leyenda (en 4º A y B lo es). Ahora es el detalle de esa hora del Ámbito Práctico.
- 🔧 Los códigos que no están en la leyenda llevan **sugerencia** cuando hay una sola a una letra
  de distancia: «Materia 'NG' no está en la leyenda. ¿Quizá 'ING'?».

**Cerrado con David (5-oct-2026)**: todo lo de arriba está bien tal cual — qué actividad es cada
cosa, Emilia como segunda profe, «Refuerzo» como «Otros», y que el grupo de referencia pierda a la
profe del PDC. Y dos cosas más que pidió:

- **Reunión de etapa** (`CONFIGURACION.horarios.reunionesEtapa`): no suele venir en el fichero, así
  que al importar se pregunta si se añade, **marcada por defecto**. ESO: lunes de 16:00 a 17:00;
  primaria: martes y jueves de 12:30 a 13:30. Va a todo el profesorado de la etapa que sale en el
  fichero, como UNA reunión, salvo a quien ya tenga algo a esa hora. Si la franja no existe en la
  rejilla (la de las 16:00 de la ESO), se añade a la rejilla más larga de la etapa solo ese día.
  Por script: `--sin-reunion-etapa` para no añadirla.
- **Horas seguidas = un evento en Google Calendar** (`unirSesionesSeguidas()`, en `mihorario.ts`):
  la pastoral del jueves de 09:50 a 12:10 (antes y después del patio) se exporta como una reunión
  larga, no como dos. Igual cualquier cosa con dos huecos seguidos (la coordinación de pastoral de
  Marta, una clase doble). El recreo no corta; una hora lectiva en medio, sí. En pantalla se
  siguen viendo por franjas.

### Primaria e infantil 2026-27 (2-nov-2026): ~140 avisos que eran ~5 cosas

Jose Miguel importó el `.docx` de infantil y primaria desde la pantalla y salieron ~140 avisos
(«algo escrito a mano que no se reconoce», «hoja de profesor sin dueño»…). Se reprodujo en local con
`pnpm horarios:importar <docx> --dry` y quedó en **1 aviso**. **Todo es del import de primaria e infantil; los caminos de la ESO no cambian** (los 85
tests de importación de antes siguen igual, y no se ha importado nada: la ESO de Neon está como estaba).

Lo que enseñó el fichero, por orden de importancia — lo primero metía datos mal, lo demás era ruido:

1. **La hora real va entre paréntesis.** Una profe que da en dos etapas lleva su hoja en la rejilla de
   primaria, y lo suyo de infantil o de la ESO cae a otras horas, que apunta debajo: `PAST` +
   `(09:45 - 10:30)`, `REL 1º A ESO` + `(08:55-9:50)`. Eso se leía como una línea «rara» más: salían
   `(09:00 - 10:10)` como «Otros» y las horas reales quedaban mal puestas. Ahora **la hora entre
   paréntesis es la que vale** (`horaAnotada()`): la pastoral de infantil cae sobre la de primaria y es
   UNA reunión de cinco personas. Si esa hora no es ninguna franja del fichero, la celda es de otra
   etapa y no se importa.
2. **Lo de otra etapa no se importa.** Nathan, Vicente, Paula Bort y Salomé llevan en su hoja `REL 2º B
   ESO`, `PATIO ESO`, `R. ESO`, `ETAPA ESO`… Vienen con el fichero de la ESO, que ya está en Neon. Se
   dejaban como «Otros» sueltos (y duplicaban lo de la ESO a una hora que no es). Ahora se ignoran y
   se cuenta en «Arreglado solo» (`deOtraEtapa`). Vale para cualquier etapa que no venga en el fichero.
3. **Las clases de la hoja del profe con aula** (`MYD1: 1PRIB - MUS`, `EFI6: 6PRIB - POLI`,
   `EFI4: 4PRIB -`) no se reconocían como clase y entraban como hora suelta **además** de la clase
   de verdad (la hora duplicada en Mi horario). Igual `LEN3: 3PRIA y B`. Y `COD. LCO5: 5PRIA`
   (**codocencia**) tampoco cruzaba: ahora entra como segundo profe si la clase no lo nombra.
   Y si la clase SÍ lo nombra pero **primero** (`TUT3 - SDOM0` + `CSEO0`) y su hoja dice `COD.`, pasa al final
   (3-dic-2026): el primero de la celda es el titular y el `principal`, y Sustituciones decía de Santi «tiene
   clase» en horas donde solo acompaña. Limitación: `principal` es por asignación; si la misma pareja de profes
   tiene una hora con `COD.` y otra sin él, se juntan y manda el orden de la primera.
4. **Dos profes en la misma línea** (`MAT4 - MGUE0 YCAR0`, sin salto): se leía como un código que no
   está en la leyenda y la celda se quedaba **sin profes**.
5. **Las hojas traen su propia leyenda `Reuniones:`** (`PAST: Pastoral (PBOR0, MRUB0, …)`,
   `INNOV`, `COM`, `ORIE`, `TIC`, `COC`) y se tiraba. Es la fuente buena de las abreviaturas
   (`parsearLeyendaReuniones()`); donde no llega, patrones nuevos: `COORDINACIÓN` (reunión de todo el
   profesorado del martes), `CICLOS`, `EQ. DIRECTIVO`, `R. ETE`, `TUT. INDIV.`, `GODLY`, `HUERTO`,
   `EUCARISTÍA`, `PATIO`, `T. PENS. COMP.` (el Taller de José Miguel: hora suya sin grupo, decisión 5).
6. **`Otros` y `Almuerzo`.** El almuerzo de infantil (10:35-10:45) venía como `Otros` en las clases y
   como `Almuerzo` o `Otros` en las hojas (30 avisos de «código que no está en la leyenda»). `Otros`
   nunca está en una leyenda: es la actividad genérica de Educamos. Ahora entra como hora sin materia, y
   **si dura 15 minutos o menos se llama Almuerzo** (`esFranjaCorta()`).
7. **Alternativas con barra** (`AT. PADRES/R. ESO`, `Lu: 5INFB/GODLY`, `R. ORIENTACIÓN/` + salto +
   `TUT. INDIV.`): dos cosas que se turnan, como las del asterisco: UNA hora con las dos. `AL
   5ºA/5ºB-6ºB` no se parte: es un apoyo con varios grupos.
8. **Hojas de dos personas** (`CRISTINA PARRA FERNÁNDEZ/SANDRA ALBALATE`) se toman como de la que sale
   en las leyendas. Y **«Materias:» y «HORARIO SUSTITUCIONES»** eran los cuadros de aula y de
   sustituciones del final del `.docx` leídos como hojas de profe: el lector los salta.
9. **Datos personales.** La hoja de Paula Bort lleva nombres de alumnos dentro (`AL Aitana 2º ESO A`,
   `AL ROBERTO 3ºPDC NATALIA 2º ESO A`) y se guardaban tal cual en la etiqueta **y en las notas**. En este
   fichero esas líneas son de ESO y ya no se importan (punto 2); si una llega por otro camino, el nombre se
   quita (`AL 2º ESO A`), no va a las notas y se avisa como «posible nombre de alumno». Es la misma regla de
   siempre (docs/04), aplicada a las hojas de profe.

Además la vista previa ahora **dice antes de importar qué horas de profe caen fuera de las franjas** de las
clases (`fueraDeFranja`: las 10 h de Dirección) y entran en una rejilla propia del centro (decisión 8). Y
«apoyos» cuenta solo PT y AL (con los Almuerzos como `otros` se había inflado).

### Lo que Lucía edita a mano en el Word (12-dic-2026): cambios de la ESO 26-27

Lucía toca **la hoja del profe** (a mano) y deja la de la clase como la exportó Educamos, así que
las dos se contradicen. El caso que lo destapó (`CAMBIOS_Horarios_ESO_26-27.docx`): María José
(de baja, con sustituta) ya no da el Francés de 4º y lo da Juanma; la celda de optativas de 4º A,
4º B y 4º PDC sigue diciendo `SLF - MPER1`. Antes salían 8 avisos amarillos; ahora salen 0 (con la
hoja de Emilia casada, 1: una contradicción real, ver abajo). Reglas, todas en `reconciliarClase()`
y `prepararImportacion()`:

- **`FRANCÉS 4º` sin letra** vale para todos los grupos del curso donde haya UNA clase que case (A, B
  y PDC comparten la celda). Con letra, o si en un grupo casan varias, sigue siendo ambiguo y se avisa.
- **Sustitución**: si lo escrito a mano cae en una clase con **un solo profe** y ese profe **ya no la
  lleva en SU hoja** a esa hora (hoja presente en el fichero), el de la hoja pasa a ser el titular.
  Si el otro la sigue llevando, o no tiene hoja en el fichero, o hay dos profes, entra como **segundo
  profe** (lo de siempre). Sale en la lista azul «corregido solo»: «X pasa a dar SLF de 4º A, 4º B… La
  hoja de la clase sigue poniendo a Y, que ya no lo lleva en la suya».
- **`Cod. VALENCIÀ` + `1ºA` en dos líneas** es una sola cosa (codocencia en Valencià de 1º A): se unen si
  la primera no se reconoce sola y la segunda es un grupo a secas. `casaMateria` entiende ahora el
  idioma escrito a mano (`INGLÉS`, `FRANCÉS`, `VALENCIÀ`, `LENGUA` = Castellana).
- **`PERMANENCIA`** se reconoce: hora suya, actividad «Otros» con etiqueta «Permanencia» (igual que
  entraba, sin aviso). Si David quiere que sea otra actividad (guardia), se cambia en `OTRAS_ACTIVIDADES`.
- **El `0` suelto y el `NG` del PDC** ya no avisan: el primero pasa a una línea azul («1 texto suelto
  de maquetación…»), el segundo se quita del amarillo cuando `repartirProfesPdc` rescata la materia.
- **Lo que sigue avisando** (a propósito): una clase a mano que no casa con nada a esa hora. Ahora el
  aviso sugiere la hora en que esa clase sí tiene esa materia («ese día esa clase lo tiene a las 12:10:
  ¿era esa hora?», el `FIS 2ºA` de Emilia del martes, que 2º A tiene a las 12:10 y no a las 13:05).
  Sigue entrando como hora suya sin grupo; no se inventa nada.

### La leyenda es la que desambigua

Una celda es `MATERIA - PROFE` o `MATERIA - PROFE - AULA`, y por regex no hay forma honesta
de saber si `POLI` es un profe o un aula. Pero **cada bloque trae sus propias leyendas**
(`Materias:`, `Profesores:`, `Aulas:`), así que se resuelve mirándolas. Lo que no esté en
ninguna se reporta como incidencia en vez de colarse mal. Es la decisión de diseño que hace
que el adaptador aguante un fichero sucio sin inventarse nada.

## Decisiones cerradas (2026-09-03, con David)

1. **`hor_materias` es el catálogo bueno; `pun_subjects` se muere.** No hay históricos de
   Puntualidad todavía, así que David autoriza cargarse la tabla en vez de arrastrarla.
   **Pero no se hace hasta la Fase 1**, y a propósito: `pun_subjects` alimenta hoy los chips
   del formulario, el panel de asignaturas, el dashboard por asignatura y el CSV (≈90
   referencias en 14 ficheros del módulo). Demolerla antes de que exista la pantalla de
   materias de horarios dejaría a Puntualidad sin catálogo editable unos días, sin ganar
   nada. Orden: primero la pantalla de `hor_materias` (Fase 1), después la migración de
   Puntualidad en su propio commit.
2. **Etapas: EI, EP y ESO activas; BACH, CFGM y CFGS previstas y desactivadas.** *(Actualización 30-sep-2026: BACH ya está activa y forma parte de `Etapa` en `cursos.ts`; CFGM y CFGS siguen previstas.)* Están en
   `ETAPAS_HORARIO` con su `active`. La resolución de etapa para horarios vive en
   `etapaDeCursoHorario()` y **no** en `cursos.ts`: ampliar el tipo `Etapa` compartido
   obligaría a inventar reglas de promoción (`cursoSiguiente`) y de banco de libros
   (`cursoEnBanco`) para etapas que aún no existen, tocando dos módulos en producción por
   nada. Cuando esas etapas lleguen de verdad, se sube con sus reglas.
3. **PT y AL vienen en el fichero como profesores normales.** Esto simplificó el modelo:
   su horario son asignaciones corrientes (con `hor_actividades` 'apoyo_pt' / 'apoyo_al'),
   y `hor_apoyos` se queda solo con lo que el fichero NO trae — **qué alumnos concretos**
   toca cada una, a mano desde orientación. La tabla cuelga de la asignación, así que el
   profe y la hora salen de ahí y no se duplican.
4. **Permisos: dos módulos separados, no uno.** Petición literal de David, y tiene razón:
   - `horarios` → ver el horario de las **clases**. Lo tienen todos los roles del claustro.
   - `horarios-profes` → ver el horario de un **profesor**. Va aparte para poder quitárselo
     a alguien sin quitarle lo anterior ("a mí me has puesto…"). Hoy lo traen dirección,
     jefatura y orientación.
   - **Editar** (rejillas, importar, asignaciones) es cuestión de rol, no de módulo:
     `puedeEditarHorarios()` — dirección, jefatura y TIC. Tener el módulo da vista, no lápiz.

5. **Las actividades sin grupo son de primera clase** (2026-09-05). Sobre el "Taller de
   Pensamiento Computacional": David lo zanjó — *"puedes no ponerlo vinculado a la clase, es
   como la hora de oratorio: el profe tiene esa hora, con quién la hace no es relevante"*.
   Así que una asignación **puede no tener ningún grupo** y eso no es un caso degradado: es
   lo normal en oratorio, guardia, departamento, reunión y talleres. El modelo ya lo
   soporta (los grupos viven en una tabla puente que puede estar vacía) y el importador no
   fuerza grupo. Las líneas sueltas tipo "1 sesión mensual" se siguen guardando como **nota**
   del bloque, sin inventar un motor de recurrencias.
   (19-oct-2026: el taller se planifica ahora desde Oratorios, Godly Play y Talleres, como un
   tipo más — [`26-oratorios.md`](./26-oratorios.md); la nota del horario sigue siendo solo eso.)

### Cerradas con David el 2-nov-2026 (importación de infantil y primaria)

6. **`COORDINACIÓN` (martes 12:30) es una reunión de todo el profesorado**, igual que `CICLO` (jueves):
   UNA reunión con todos, no un cargo. El fichero ya las trae, así que la «reunión de etapa» de EP solo
   se añade a quien no tenga hoja.
7. **Godly Play cuenta como hora de Oratorio** (alimenta «⚡ Desde mi horario»). **El Huerto también**: será
   una sección más de «Oratorios, Godly Play y Talleres» (hay que darla de alta allí como un tipo
   nuevo; en el horario ya entra como `oratorio` con la etiqueta «Huerto»). **Eucaristía** es «Otros».
8. **Las horas de Dirección entran aunque no caigan en ninguna franja** (08:00-09:00 y 13:30-14:30): no
   son de ninguna etapa. Van a una **rejilla propia de ámbito «todo el centro»** (`Ordinario · Centro ·
   EI+EP`, tramos «Fuera de rejilla») y solo las ve quien tiene algo en ella (el horario de un profe
   pinta todas las franjas de sus rejillas: en la de primaria, 25 profes verían una fila vacía a las 8:00).
   Cada fichero rehace la suya por nombre, así que importar la ESO no se lleva la de primaria. La vista
   previa lo dice antes de importar (`fueraDeFranja`).
9. **Yolanda Carda es la PT de infantil, siempre.** Su `INFANTIL 3 AÑOS` / `5ºB` suelto es la celda `PT`
   sin nombre de esa clase a esa hora: entra como PT en ella (no como hora aparte). Se reconoce a la
   PT porque sale en la leyenda de reunión `ORIE: Dpto. Orientación`.
10. **Salomé en 2º B** (y cualquier directora en una clase): es correcto. Las directoras dan algunas
    horas pero no se ponen en el horario de la clase para no marear a los niños si no van; entra como
    segunda profe desde su hoja, que es lo que dice la regla de siempre.
11. **ETE = Equipo de Titularidad** de todos los colegios de la fundación: `R. ETE` y `REUNIONES E.T.E`
    son reuniones del ETE («Reunión ETE»).

### Cerradas con David el 2-nov-2026 (permisos y aulas de la ESO)

12. **El profe raso ve el Aula y el horario de SU tutoría, y nada más** (corregido el 2-nov-2026: primero se
    le había escondido también el Aula). Profe o tutor sin `horarios-profes`: **sí** la pestaña Aula (todas
    las etapas, y ahí solo ve qué clase hay, **no qué profe la da**); **no** la de Profesores, ni otras
    clases. Desde «Mi horario» tiene un enlace directo a las salas especiales. Orientación,
    jefatura, dirección, secretaría y TIC lo ven todo. Se filtra en el servidor
    (`page.tsx`: `horariosSoloSuTutoria()` + `clasesDeTutor()`), no solo en la pantalla, y una clase ajena en la
    URL abre la suya. Sin tutoría, entra directo en Aula. Comunicación no cambia.
13. **Aulas de la ESO por normas del centro** (el export de la ESO no trae ni una: comprobado en
    `Horarios_ESO_26-27`, ni `Aulas:` ni cuadros «HORARIO DE AULA»). Viven en
    `CONFIGURACION.horarios.aulasEso` y las aplica `aulasEsoPorNormas()`. Primero las de David
    (2-nov-2026): **tecnología** → taller de tecnología (también la hora de Tecnología o de Digitalización
    de un ámbito de PDC) · **PIAR I y II, TRDR y el Taller de profundización de 4º** → aula de informática
    · **Educación Física** → el pabellón (`POLI`) · **Música de 1º y 2º → aula de música, siempre** (la
    de primaria, `MUS`) · **el resto** → aula propia del grupo (`A-1ESOA`…, también tutorías y PDC).
14. **El cuadro «Aulas para desdobles y refuerzos 26-27»** (2-nov-2026) añade dos páginas de normas. Se
    cruzó con las sesiones reales de Neon y casa hora a hora: las **13 sesiones de Física y Química** de
    2º a 4º están todas en el **laboratorio** y las **8 de Plástica** de 2º y 3º (y las 3 de Expresión
    Artística de 4º) en el **aula de plástica**; los PDC, en la suya. Y las **optativas**, cada una a su
    aula: Francés de 1º → 1º B, de 3º → 3º PDC, de 4º → 4º PDC; Taller de matemáticas → 1º A / 2º A; Taller
    de valenciano → 2º B; Proyecto I → 3º A; Comunicación Oral → 3º B; y en 4º: CO y Economía → 4º B;
    Proyecto, **Digitalización (no va a informática)**, Biología y Latín → 4º A. Es lo que resuelve «lo de
    4º A y B»: antes esas optativas, al juntar los dos grupos, se quedaban sin aula.
    **Cuatro cosas cambian según el día** y van por sesión (`hor_sesiones.espacio_id`, que pisa al de la
    asignación): Francés de 2º (lunes en el aula de 5º B de primaria, viernes en 3º PDC), **Mates B de 4º A**
    (lunes 4º PDC, martes 4º B, miércoles 3º A, jueves 2º B) y FOL (lunes y miércoles 5º B de primaria,
    jueves 4º B de primaria). Las aulas de primaria (`A-5PRIB`) se crean al aplicar.
    Se aplican al importar la ESO y, sobre lo ya importado, con **`pnpm horarios:aulas`** (`--dry` cuenta
    sin escribir): recalcula el aula de cada clase de ESO y la deja así, también si ya tenía otra (el aula
    de la ESO solo sale de las normas); solo toca lo que difiere, no toca lo creado a mano y es idempotente.
    La pantalla lee el aula de la sesión primero y la de la asignación después, y la pestaña Aula también
    enseña lo que solo aparece por sesión.

### Cerradas con David el 2-nov-2026 (la pestaña Aula)

15. **La pestaña Aula, en tres líneas:** primero las **salas especiales** (taller de tecnología, informática,
    plástica, laboratorio, música, polideportivo), luego las **aulas de las clases de tu etapa** y, aparte, las
    **aulas de otras etapas** (las de primaria que usa la ESO un día). «Tu etapa» es la de la ficha del
    profesor; sin ella, la que más aulas de clase tenga (`agruparEspacios()`).
16. **Tecnología es un taller, no un aula** («Taller de tecnología»). Y **tecnología, plástica y Física y
    Química pueden ser indistintamente en la sala especial o en el aula del grupo**: la sala es la principal
    (`espacio_id`) y la clase **sale también en el aula propia del grupo**, marcada «Puede ser aquí o en
    Taller de tecnología» (`oAulaPropia` en la norma; se calcula al leer, sin duplicar nada en la BBDD). No
    se repite si el aula ya coincide con la del grupo, ni si la clase junta varios grupos (no hay aula propia).

### Sigue pendiente

- 🟡 **Aulas de la ESO: lo que las normas no cubren.** (a) Cuatro clases de grupos juntos sin norma se quedan
  sin aula: Religión de 3º A+PDC y de 4º B+PDC, Música de 3º A+PDC y Valores de 4º B+PDC. (b) El Taller de
  4º usa **a la vez** el aula de tecnología y la de informática («Aula de tecno/inf»): hoy sale solo en
  informática, que es lo que dijo David. (c) El cuadro de desdobles es hora por hora; de él solo se han
  sacado **reglas** (laboratorio, plástica, optativas): un desdoble concreto (una hora en que medio grupo sale
  a otro sitio) no se modela, y el Plástica de 4º PDC del viernes (aula de plástica en el cuadro) sale en su
  aula. (d) Que **el pabellón es el polideportivo** (`POLI`) es una suposición. (e) Cambiar el aula de una
  clase a mano sigue sin tener pantalla (Fase 2): si la norma se equivoca un día, se cambia la norma.
- 🟡 **Días especiales** (un día suelto con rejilla propia: media jornada, día del colegio,
  festivos). Sin respuesta y **no bloquea**: es una tabla chica y aditiva (`hor_dias_especiales`:
  fecha, tipo, rejilla_id?) que se añade el día que se quiera. No la creo por si acaso.
- 📥 **El export real de horarios** de al menos una etapa. Sin él no se escribe la Fase 3.

## Plan técnico

### Datos (`src/db/schema.ts`, prefijo `hor_*`)

| Tabla | Para qué |
|---|---|
| `hor_periodos` | Tramo de fechas con horario propio (ordinario / junio / septiembre), con prioridad |
| `hor_rejillas` | Plantilla de huecos de un periodo |
| `hor_rejilla_ambitos` | A quién aplica cada rejilla (centro / etapa / curso / curso+letra), gana el más específico |
| `hor_tramos` | Un hueco: rejilla + día + orden + horas + tipo (sesión, recreo…) |
| `hor_actividades` | Catálogo de tipos de hora, con `lectiva` y `cubre_sustitucion` |
| `hor_materias` | Catálogo de asignaturas compartido (ver decisión 1) |
| `hor_asignaciones` | Qué se imparte (actividad + materia + aula + periodo) |
| `hor_asignacion_grupos` | A qué grupo(s)/subgrupo(s) va |
| `hor_asignacion_profes` | Qué profe(s), con rol y `principal` |
| `hor_sesiones` | La celda: asignación colocada en un tramo |
| `hor_apoyos` | Qué alumnos concretos toca una asignación de PT/AL (lo único que no viene en el fichero) |
| `hor_espacios` | Aulas, pistas y salas, con `admite_solapes` para los que aceptan varias clases a la vez (polideportivo). El navegador va también **por aula** |
| `hor_alias` | Traducción de códigos del fichero externo a nuestros IDs (materias y espacios; el profesorado casa por `edu_teachers.alias`) |
| `hor_import_runs` | Bitácora de importaciones (como `edu_sync_runs`) |

Las ausencias del día no van aquí: son del módulo Sustituciones, con sus tablas `sust_*` ([`32-sustituciones.md`](./32-sustituciones.md)).

### Código

```
src/lib/horarios.ts             # helpers puros: periodo vigente por fecha, resolución de
                                #   rejilla por ámbito, tramo que contiene una hora,
                                #   detección de conflictos, schemas Zod
src/lib/horarios-server.ts      # queries: horario de un grupo, de un profe, quién libre
src/lib/horarios-import.ts      # normalización matriz/lista larga → sesiones + alias
src/components/horarios/*       # cuadrícula (grupo y profe), editor de rejillas
src/app/gestion/horarios/       # navegador (grupo · profe · rejillas · importar)
src/app/api/horarios/admin/...  # endpoints con guard de módulo
```

La cuadrícula es lo único con enjundia en el front: se pinta desde los **tramos** de la
rejilla (filas) × días (columnas), y las sesiones se colocan por `dia_semana` + `orden`. Por
eso están desnormalizados en `hor_sesiones`: pintar el horario de una clase no debería
necesitar tres joins.

---

## Fases

### Fase 0 · Decisiones y cimientos — ✅
- [x] Confirmar con David las decisiones de arriba (ver "Decisiones cerradas")
- [x] Tablas `hor_*` en `src/db/schema.ts` (aditivas) + SQL idempotente en `src/db/sql/horarios.sql`
- [x] Módulos `horarios` y `horarios-profes` en la matriz de permisos + `puedeEditarHorarios()`, con tests
- [x] Helpers puros con tests: periodo vigente por fecha y prioridad, rejilla por ámbito con
      precedencia, tramo que contiene una hora y el siguiente, lectiva con override,
      conflictos (profe / grupo con desdobles / aula) y generador de rejillas regulares
- [x] Tablas aplicadas en Neon (2026-09-03, vía el conector de Neon). Verificado: 13 tablas,
      17 claves ajenas, 33 índices y 12 actividades, más la prueba de humo de extremo a
      extremo descrita en "Estado". **Ojo**: `psql` no sirve desde una sesión de agente —
      el sandbox solo deja salir por HTTPS y Postgres va por el 5432; hay que usar el
      conector de Neon
- [ ] Ver un export real de horarios de una etapa (CSV/XLSX) y anotar aquí su forma real (**David**)

### Fase 1 · Rejillas y materias — ⬜
- [ ] Pantalla de materias (`hor_materias`) y **migración de `pun_subjects`** (decisión 1)
- [ ] Pantalla de periodos de vigencia (fechas + prioridad + duplicar del año anterior)
- [ ] Editor de rejilla: sesiones, horas, tipo, con "copiar el lunes al resto de días"
- [ ] Ámbitos (a qué etapa/curso aplica cada rejilla) y aviso si un grupo se queda sin rejilla
- [ ] Semillas: primaria (45' desde 8:00) y secundaria (55'), con los datos reales

### Fase 2 · Navegador de horarios — 🟡
- [x] Cuadrícula por clase, por profesor y por aula, con materia, profe(s) y aula
- [x] Filtro por **etapa**, buscador y selector de periodo (era por curso; con infantil,
      primaria y la ESO importadas hay casi treinta clases y lo que se acota primero es la
      etapa, no el curso)
- [x] Estado de carga: la cuadrícula va en su propio `Suspense` con esqueleto, y el chip que
      se toca enseña su spinner mientras Neon responde
- [x] Indicador de **hoy** y de la **franja en curso** (se calcula en cliente y se refresca
      cada minuto: en servidor, que va en UTC, saldría una hora corrido)
- [x] Ventana 08:00-18:00, sin fines de semana, recreo y comedor como separadores
- [x] **Móvil: un solo día** con flechas (una rejilla 5×9 en un teléfono no se lee)
- [x] Detalle al tocar una celda: grupo, profesorado con su rol, aula, lectiva o no
- [x] **Colorear opcional** por clase o por materia (apagado por defecto), con tantos tonos
      como categorías haya
- [x] Nombres cortos del profesorado dentro de la celda ('Núria C.'), todos los que entran
- [ ] Informe de conflictos y de huecos
- [ ] Editar a mano el horario de un profe (horas no lectivas: atención a padres, guardias).
      **Es el hueco real**: solo se importan los horarios de CLASE, así que lo que existe
      únicamente en el horario del profe (guardia, departamento, atención a padres) no entra.
      **Hecho para uno mismo** desde «Mi horario» (ver [`20`](./20-mi-horario.md), Fase 6);
      falta que jefatura pueda editar el de otros
- [x] **El horario de un profe pinta todas las franjas de su rejilla** (4-oct-2026): el recreo y
      las horas en las que no da clase. Antes solo había filas donde había una sesión, y a un
      profe le faltaba el Patio y la hora de 12:10-13:05 (y la siguiente salía numerada una
      menos). `getFranjasDeProfe()` + `construirCuadricula(celdas, franjas)`
- [x] **Las clases simultáneas se funden en una celda** (4-oct-2026): misma materia, mismo
      profe, misma hora y mismo curso en varios grupos = una clase para «3ESO A, B, PDC», no dos
      tarjetas apiladas que parecen un choque (`fusionarSimultaneas()`, con tests). Lo que de
      verdad solapa (otro profe, otra hora, otro curso, un desdoble) sigue apilado para poder
      compararlo. Se hace al pintar porque los datos ya cargados se importaron antes de que el
      importador fundiera; reimportar con el código actual da el mismo resultado de origen
- [x] **Aulas de la ESO** (2-nov-2026): normas del centro aplicadas a las 147 asignaciones de ESO (`pnpm horarios:aulas`)
- [x] **Aula de Creatividad** (`CREA`): alta en Neon y en el catálogo de salas especiales; se mantiene visible aunque todavía no tenga sesiones.
- [~] Acceso directo desde «Mi horario» a la pestaña Aula para que el profesorado consulte
      las salas especiales; pendiente de aprobación y despliegue de esta PR.
- [ ] Pantalla de materias y espacios, para renombrar, fusionar, marcar `admite_solapes` y **cambiar el aula de una clase a mano**
- [ ] **Exportar a Google Calendar**: se ha ido a su propia ficha, [`20-mi-horario.md`](./20-mi-horario.md)

#### Los colores del navegador

Colorear es **opcional y por defecto está apagado**: en el horario de una clase el color no
añade nada por sí solo (todo es la misma clase) y en el de un profe es justo lo que hace
falta. Se colorea **por clase** o **por materia** — todas las horas de Mates de un color,
todas las de Coneixement de otro.

Los tonos se **generan repartiendo el círculo de color entre las categorías que haya**, no
salen de una lista cerrada: da igual que un horario tenga 5 materias o 14, cada una tiene el
suyo y ninguna comparte. La luminosidad y el croma son fijos (y distintos en claro y en
oscuro), que es lo que mantiene todos los tonos igual de legibles sin que uno chille más que
el resto.

El reparto se hace sobre el conjunto completo de categorías, ordenado: cambiar de día en el
móvil no repinta nada. Y el color va como **filete lateral y tinte suave**, nunca en el
texto — el nombre de la materia siempre está escrito, así que el color es una pista visual
y no el que lleva la información.

#### Cómo se unifican los espacios

Mismo problema que con las materias: el fichero llama `POLI` y `Poli2` a **un solo sitio**.
Interesa que sea uno, porque saber que a tercera hay dos grupos en el polideportivo es
información útil — y **no es un choque**: allí caben varios. Por eso `hor_espacios` tiene
`admite_solapes`, y el detector de conflictos mira esa columna en vez de suponer que todo
espacio es exclusivo. En un aula normal, dos clases a la vez **sí** es un error y se sigue
avisando; el profe en dos sitios a la vez, también, esté donde esté.

Se unifican por la **raíz del código** (quitando los dígitos del final, como las materias) y
por **`hor_alias`** (tipo `espacio`), que es el arreglo a mano. Se guarda con la raíz como
código (`POLI`), no con lo que trajo el fichero, para que el siguiente import lo encuentre
venga como venga. Cuando llegue secundaria con sus laboratorios y aulas de informática,
entrarán solos; los que haya que juntar o marcar como compartidos son una fila de alias o un
`admite_solapes`, sin tocar código.

#### Nombres del profesorado

Dentro de una celda, **'Núria C.'**: cabe en una columna estrecha y basta para reconocer a
alguien de tu claustro. Se listan **todos** los que entran a esa hora, no un "+1 profe" que
obligaba a abrir el detalle para saber quién era el otro. En los selectores, nombre y **un
solo apellido** ('Alejandro Sánchez'): identifica igual y cabe el triple de gente. El nombre
completo está en el detalle. Como en la BBDD vienen en mayúsculas, se recapitalizan.

#### Cómo se unifican las materias

El fichero trae un código por curso (`EFI1`, `EFI3`, `EFI5`) y, peor, **el mismo nombre en
dos idiomas según la clase**: `Educación Física` y `Educació Física`, `Religión` y `Religió`,
`Ludiletras` y `Ludilletres`, `Psicomotricidad` y `Psicomotricitat`, y hasta un `TutorIa` mal
escrito. Sin unificar salían **20 materias donde hay 17**. Se juntan con tres señales:

1. **La tabla `hor_alias`** (tipo `materia`), que es el arreglo **a mano** y manda sobre todo.
   Ahí se resuelve lo que ninguna regla pilla: `CEA` ("Crecimiento en Armonía") y `CEH`
   ("Creixement en harmonia") no comparten ni código ni nombre, y van sembrados como alias.
2. **La raíz del código**: `EFI1` y `EFI3` son la misma materia. Se quitan solo los dígitos
   del **final** — `LCO3` (Valencià) y `LC03` (Lectura, con un cero) conviven en el fichero
   real y son distintas; recortar por otro sitio las fusionaría.
3. **El nombre normalizado**: `ENG` e `ING` tienen códigos distintos y los dos son "English".

Del grupo se queda el nombre **más repetido** (a empate, el primero alfabético). Es una
elección arbitraria entre castellano y valencià, pero determinista. Y al terminar, el
importador **borra las materias que no usa nadie**: al cambiar la unificación, la vieja
"Educación Física" se queda a cero y sobra. Solo se van las que no tienen ni asignaciones ni
alias, así que una materia arreglada a mano nunca se pierde.

### Fase 3 · Importación### Fase 3 · Importación — 🟡
- [x] Pantalla de importación con vista previa antes de escribir (`/gestion/horarios/importar`)
- [x] Normalizador del bloque "HORARIO DE CLASE" → lista de sesiones, con tests (60) y
      probado contra el `.docx` real: 18/18 clases, 597 sesiones, 2 códigos sin reconocer
- [x] Parser de rejillas del "Horario general" (corta los días detectando el reinicio de la
      hora, no contando columnas: en ESO el lunes tiene 9 sesiones y el martes 7)
- [x] Lector .xlsx (SheetJS) y lector .docx (`XLSX.CFB` + árbol mínimo de WordprocessingML),
      sin dependencias nuevas
- [x] Volcado a BBDD idempotente (`horarios-server.ts`) + `pnpm horarios:importar` con `--dry`
- [x] Infantil y primaria importados y verificados en Neon (18 clases, 597 sesiones)
- [x] **Secundaria**: adaptador probado contra `Horarios_ESO_2627.docx` (10 clases, PDC
      incluidos, 406 sesiones, jornada continua con dos rejillas dentro de la etapa)
- [ ] Reimportar la ESO en Neon desde `/gestion/horarios/importar` con el código nuevo
      (la anterior se hizo con el volcado que borraba el periodo entero). **Es lo que hace que
      4ESO A y 4ESO B sean UNA asignación en la BBDD**: hoy en Neon son dos (misma materia, mismo
      profe, mismas horas) y solo se ven juntas porque se fusionan al pintar
- [x] **Reimportar conserva lo anotado a mano** (4-oct-2026): al rehacer una rejilla se borran sus
      tramos y con ellos las sesiones; las anotaciones manuales se recolocan por día y hora en
      el tramo nuevo de la misma etapa (`reubicarManuales()`), y las que ya no tengan hueco se
      quitan **y se cuentan** en las notas de la importación
- [x] **PDC**: ámbitos con el detalle de cada hora, y el auxiliar de conversación de primaria
      (ver "El PDC: la celda de dos líneas")
- [x] ~~Pantalla de importación (arrastrar el fichero) en vez del script~~ hecha
- [ ] Resolución de códigos vía `hor_alias`, preguntando solo por los nuevos
- [ ] Vista previa → confirmar, con bitácora en `hor_import_runs`
- [x] **Hojas de profesor** (5-oct-2026): lo escrito a mano (reuniones, atención a familias,
      departamento, jefatura…) entra como horas del profe, y quien se apunta una clase que la hoja
      de la clase no nombra entra de segundo profe. Ver «Las hojas de profesor y el inglés del PDC»
- [x] **Inglés del PDC**: la segunda profe al PDC, la primera al grupo de referencia
- [x] **ESO reimportada en Neon** (5-oct-2026) con `pnpm horarios:importar`: 208 asignaciones,
      320 sesiones de clase y 87 horas de profesorado, 0 profes sin casar y 0 asignaciones
      huérfanas. Antes se borraron las 6 anotaciones de prueba de David. Verificado en la BBDD:
      el inglés de 3º/4º PDC lo da solo MTIR0, Emilia es apoyo (nunca titular) en 7 asignaciones
      de Mates/FyQ y las reuniones de David salen con su hora
- [x] **Primaria e infantil 2026-27** (2-nov-2026): los ~140 avisos del import de Jose Miguel, reducidos a 1
      (ver «Primaria e infantil 2026-27»). **Reimportado en Neon el 2-nov-2026** (Claude, con permiso de
      David): 360 asignaciones, 589 sesiones, las horas «Otros» sueltas pasan de 130 a 19, las 10 h de
      Dirección en su franja del centro y las PT de infantil enlazadas; la ESO sin moverse (209 asignaciones
      / 816 sesiones antes y después). Falta que David mire la pestaña Aula
- [ ] Reconciliación de la hoja de profes sobre las asignaciones ya importadas
- [ ] Importación de rejillas, si el fichero las trae

### Fase 4 · Enganche con Puntualidad — ⬜
- [ ] `materiaYProfeEn(grupo, fecha, hora)` y su uso al registrar un retraso
- [ ] Encender `htmlAvisoProfeAsignatura` (ya escrito) — cierra la Fase 4 de [`17`](./17-puntualidad.md)

### Fase 5 · Apoyos PT/AL — ⬜
- [ ] Alta a mano de alumnos sobre las asignaciones de PT/AL ya importadas, con modalidad
      (dentro/fuera) y de qué clase sale
- [ ] Verlos en la cuadrícula del grupo y en la ficha del alumno

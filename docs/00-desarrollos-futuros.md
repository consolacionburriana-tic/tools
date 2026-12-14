# Desarrollos futuros

Lo que **aún no está decidido o no está hecho**, en una página. Lo decidido vive en la ficha de cada
módulo (`docs/<nn>-<modulo>.md`), no aquí: cuando algo se decide o se hace, se quita de esta lista.

Reglas para quien lo toque (personas o agentes):
- Una línea por cosa, con enlace a su ficha si la tiene. Nada de diarios de sesión ni de tachados.
- Si al construir algo tomas una decisión que David no ha visto y **cambia lo que se ve o lo que se
  guarda**, apúntala aquí en una línea en «Para decidir»; si no, va en la ficha del módulo.

---

## Para decidir (David)

- **Licencias · Informe para secretaría: decisiones tomadas al construirlo (3-dic-2026)** ([`11`](./11-licencias-v2.md), Fase 5c). Revisar: (1) el enlace es **abierto**, sin login: quien lo tenga ve nombres, IDs Educamos e importes hasta que caduca (3 meses) o se anula; (2) es una **foto**: si cambian los pedidos no se actualiza solo, el panel avisa y hay que pulsar «Actualizar datos» (mismo enlace, y lo descargado antes deja de contar); (3) «Anular» **borra la foto** de la BBDD, no solo corta el enlace; (4) una descarga hecha con sesión del claustro también cuenta como descargada (se apunta quién); (5) solo entra un alumno si su pedido tiene importe > 0, y quien no tiene ID Educamos sale en los informes con aviso pero no en el fichero de subida.
- **Dispositivos 1:1 · cómo se cobra** ([`29`](./29-dispositivos.md)): pendiente de secretaría y Jose Miguel. ¿Listado cada mes o una vez al curso (¿10 €/mes de septiembre a junio?), se prorratea un cambio a mitad de curso, y el «pagado / no pagado» se lleva aquí o en Educamos?
- **Dispositivos 1:1 · categorías de iPads del cole** ([`29`](./29-dispositivos.md), decisión 12): ¿hace falta poder **mover** un iPad de una categoría a otra? Hoy no se puede: su código lleva el prefijo.
- **Protección de datos · de dónde salen los noes** ([`21`](./21-alumnado.md)): se arrancó con todo en «sí». Importar la lista de secretaría, preguntarlo a las familias con magic link, o seguir marcando a mano.
- **Tutor personal · más avisos**: ¿el resumen semanal de Puntualidad se parte por tutor personal? ¿El ABC sugiere primero al tutor personal?
- **Identificación de familias · DNI del alumno**: ¿se acepta también el DNI/NIE del propio alumno en las pantallas públicas? (Hoy, documento del tutor o NIA.)
- **Huerto** como tipo nuevo de Oratorios, Godly Play y Talleres ([`26`](./26-oratorios.md)).
- **Horarios · cambiar el aula de una clase a mano** y modelar los desdobles hora a hora ([`07`](./07-horarios.md)).
- **Sustituciones · Horario nuevo de Jose Miguel que «no llega» (27-nov-2026)** ([`32`](./32-sustituciones.md), decisión 21). Revisado el 2-dic-2026: el horario de Infantil y Primaria **sí está en Neon** (importado el 27-nov: Ordinario EI/EP y Septiembre) y el módulo lo lee directo, sin caché. Lo único que no llega es el **cuadro «HORARIO SUSTITUCIONES»** del `.docx`: el importador lo salta (`RE_CUADRO_AJENO`) y `hor_cuadro_sustituciones` está vacía. Falta ver ese cuadro en un `.docx` real para leerlo (pedírselo a Jose Miguel). Si lo que no veía era otra cosa (un profe, una hora, un grupo), que lo diga y se busca ese caso en Neon.
- **Sustituciones · Bajas: decisiones tomadas al construirlo (23-nov-2026)** ([`32`](./32-sustituciones.md), decisión 22). Revisar: (1) el **alta prevista no cierra la baja**: sigue de baja hasta anotar el alta real, con aviso cuando pasa la prevista (lo contrario dejaría a alguien de baja recibiendo sustituciones si se olvida); (2) el **alta** es el primer día de vuelta; (3) una baja sin sustituto sigue con el tope de 15 días lectivos por ausencia (se apunta por tramos); (4) el fin de semana sin correos no incluye los **festivos** (¿también?); (5) una misma pareja sustituto–titular es una sola cobertura: si se repite en otra baja, pasa a la nueva.
- **Sustituciones · Segunda vuelta: decisiones tomadas al construirlo (23-nov-2026)** ([`32`](./32-sustituciones.md), decisiones 31-34). Revisar: (1) José Miguel empieza en la rejilla de **Primaria** (no de Infantil); (2) «Bajas N» cuenta solo las bajas sin sustituto; (3) las salidas para importar son las de hoy a dos meses vista; (4) al importar, van quienes reciben los justificantes menos los tutores de esos grupos, y los tutores se eligen (también si no reciben justificantes); (5) en la rejilla, una hora que no cae en ningún tramo de la etapa va a una fila «Otras».
- **Sustituciones · Rediseño: decisiones tomadas al construirlo (23-nov-2026)** ([`32`](./32-sustituciones.md), decisiones 25-30). Revisar: (1) en el calendario solo salen las horas que piden sustituto (las que solo cuentan, en la ficha); (2) una hora pasada apuntada sin avisar es «Cubierta», no «Borrador»; (3) a un acompañante de salida no se le cuentan como ausencia las horas con su propio grupo de salida (está con ellos), sí el resto de esa franja; (4) quién puede llevar una jefatura: el equipo directivo, TIC y SuperTIC con cuenta activa; (5) el aviso de «confirmada» va a quien lo activa y además es la jefatura de esa etapa o apuntó la ausencia; (6) [resuelto: la ESO sale de `jesecundaria@`, decisión 34]; (7) ⌘K usa el modelo de Ajustes del colegio › IA con esfuerzo bajo, y solo llama a Claude si falta algo tras entenderlo sin IA.
- **Sustituciones · Disponibilidad por etapa: decisiones al construirlo (23-nov-2026)** ([`32`](./32-sustituciones.md), decisión 24). Revisar: (1) «equipo directivo» = roles `direccion` y `jefe` (¿también orientación?); (2) la etapa de cada profe es la de su ficha **más** la de su horario (si alguien tiene una sola hora suelta en otra etapa, sale en las dos: se ve en «Por profe»); (3) un directivo de otra etapa sale marcado pero no cuenta para «va a faltar gente».

- **Educamos · vista previa del import de profes: decisiones tomadas al construirlo (14-dic-2026)** ([`02`](./02-integracion-educamos.md)). Revisar: (1) quien cubre ahora una baja (vigente en Coberturas por baja) y Educamos da de baja sale **sin marcar** para desactivar, el resto marcado; (2) dejarlo activo **no guarda** la fecha de baja de Educamos (la ficha queda como estaba), así que el siguiente import lo vuelve a preguntar; (3) el import de profes sigue **sin «desaparecidos»**: quien no viene en el fichero no se toca (el de alumnos sí los propone).

## Ideas (sin decidir)

- **Horarios · «Cosas que conviene revisar» de la importación, próximamente** (David, 12-dic-2026; [`07`](./07-horarios.md)): hoy el aviso lista una línea por caso y se repite mucho (cuatro «Algo escrito a mano» seguidos de la misma profe). Arreglar: (1) agrupar avisos del mismo tipo y profe; (2) «Clase que solo está en la hoja del profe» (p. ej. FRANCÉS 4º, FIS 2ºA: la hoja de la clase no tiene nada a esa hora) y «Código que no está en la leyenda» (`NG` → ¿`ING`?) deben dejar **elegir o corregir ahí mismo** (asignar grupo, mapear el código) en vez de entrar «tal cual»; (3) el `O` suelto por maquetación del Word no debería ni avisar; (4) textos como «Cod. VALENCIÀ», «Cod. INGLÉS», «PERMANENCIA», «Cod. LENGUA» probablemente son códigos/guardias reconocibles: ver qué son y mapearlos en vez de «Otros». **Primera mirada al `.docx` de cambios** (`CAMBIOS_Horarios_ESO_26-27.docx`, 12-dic-2026): Lucía editó **a mano en las hojas de profe** (Juanma García Izquierdo con «FRANCÉS 3º/4º», «Cod. INGLÉS 3ºA», «Cod. VALENCIÀ»; María José Peris con «Cod. LENGUA», «PERMANENCIA»; Emilia Sebastiá con «FIS 2ºA») pero las **hojas de clase siguen con el reparto antiguo** (en 4ºESO-A el francés sigue siendo de Estefanía Franch), de ahí «solo está en la hoja del profe». Por tanto el importador debe tratar la hoja del profe editada a mano como una **corrección con permiso para ganar** a la de clase (preguntando), y el diff debe enseñar «antes → después» por clase/hora. Por mirar con más calma: cómo entran las sustituciones por baja (María José) y si el texto libre admite un patrón estable («MATERIA Nº[letra]», «Cod. X»). Sin tocar código aún.
- **Alumnado · diff al importar alumnos** (David, 12-dic-2026; [`21`](./21-alumnado.md), [`06`](./06-fuente-unica-alumnado.md)): antes de aplicar una importación, enseñar un buen diff (altas, bajas, cambios de campo, de grupo) y poder **elegir fila a fila** qué se aplica cuando hay «problemitas» (duplicados dudosos, cambios raros, bajas inesperadas), en vez de todo o nada.
- **Módulo nuevo · Incidencias (TIC y mantenimiento), sustituye a Jira** (David, 2-nov-2026; solo apuntado, sin ficha ni código; definición también hablada en interactivo): al arrancar, crear `docs/<nn>-incidencias.md` (plan funcional, técnico, checklist por fases), añadir su fila a la tabla maestra de [`plataforma.md`](./plataforma.md) y **preguntar a David lo no decidido** antes de suponer. Qué tiene que tener: formulario para abrir; aviso por correo o push (¿app de notificaciones?); que entren también **por correo**; filtrado y dashboards muy completos; **TIC y mantenimiento muy separados**; comentarios estilo Jira (preguntas a quien lleva el ticket, notas internas, menciones); vínculo con un **tablero kanban** (la mejor forma de filtrar; que se vea bien en móvil) desde el que abrir y seguir la incidencia ([`27`](./27-tableros.md)); subir imágenes; **móvil primero** (se consultan sobre todo ahí), cuidando iPad (escritorio = iPad; desde iPad se abren); analizar qué más hace Jira básico y mantenerlo; aulas prefijadas (números de aula existentes y curso + letra). **Backend muy cuidado.**
- **Oratorios por rondas**: dar la 1.ª sesión a todas las clases, luego la 2.ª… (diseño pensado en [`26`](./26-oratorios.md)).
- **Robótica · reservas o registro de uso** de los kits ([`33`](./33-inventario.md)).
- **Inventario · que un profe avise de una avería de su aula** y entre como arreglo.
- **Portada · reconocer el magic link** para saludar por familia y enseñar solo sus trámites; aviso de plazo a punto de cerrar.
- **Evaluaciones · a familias con magic link** (propósito `evaluaciones` en `fam_access_tokens`).
- **Salidas · CSV del seguimiento** de una salida.
- **Ajustes del centro editables desde la app** (hoy `configuracion.ts` + redeploy; ver [`09`](./09-parametros-del-centro.md)).
- **Barra de plataforma con selector de módulos** (opción D de [`diseno.md`](./diseno.md)).
- **Revisión de diseño · ¿componentes nativos o propios?** (David, 23-nov-2026): el selector de fecha (`<input type="date">`) y los desplegables (`<select>`, `Selector`) son los del navegador. Revisar si conviene usar piezas propias para que todo sea coherente con el resto de la app y lo más cómodo posible en iPad (empezando por Sustituciones). Para más adelante.

- **Pulido (dic-2026) · decisiones abiertas** (ver `DSB-REPASO.md`): chips de rol de Usuarios con
  tres estados (¿variante «automático» de `Filtro`?); colores de origen de los módulos en Usuarios
  (rol azul, grupo azul claro, a mano negro, quitado rojo tachado) por confirmar; `ChipModalidad` de
  Dispositivos sigue en violeta/verde azulado; raya de color por tono en los comentarios de
  Resultados; en Dispositivos los segmentados de modalidad y estado perdieron su color propio;
  frase de «Nº retraso del curso» en la ficha del alumno de Puntualidad; «Leído hace X» de Cuentas
  con la hora del navegador; `Selector` sin `multiple` (el de Oratorios sigue nativo).

## Limpieza técnica pendiente

- Tabla `teachers` del ABC antiguo, alias `students`/`behaviorReports` en `schema.ts`, `lic_students.educamos_id` y `cuad_plantillas.etapa`: quitar cuando David dé el ok (borrar columnas es con su permiso).
- **Oratorios · huecos por etapa** (2-nov-2026): hoy un hueco se guarda por día + hora de inicio, así
  que una fila de Infantil y otra de Primaria que empiecen igual comparten marca. Guardarlos por
  etapa si hace falta separarlos de verdad ([`26`](./26-oratorios.md)).
- **Oratorios · el cron diario de avisos no ha enviado nunca** (18-nov-2026): en `ora_sesiones.historial`
  todos los «aviso enviado» son de una persona; ninguno del cron. Hay sesiones ya pasadas con el aviso
  aún «programado» (3º B del 5-nov, programado para el 29-oct; 4º B del 12-nov, para el 5-nov). Hay que
  mirar en Vercel si `/api/oratorios/cron/avisos` se ejecuta y si `CRON_SECRET` está puesto (desde la
  cuenta de Claude no se ve el proyecto). Mientras, los avisos salen con «Enviar pendientes».

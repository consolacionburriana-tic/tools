# DSB-REPASO · pulido de Emil (`/dsb-repaso-pulido-emil`)

Modo en masa sobre la app entera: una pantalla (o módulo) cada vez, los 5 pasos (romper ·
saltos · movil · animaciones · criterio), un commit por paso con cambios. Si la sesión se
corta, se sigue por la primera casilla sin marcar.

El paso 2 (saltos) se hace por lectura de código con su `CATALOG.md`: en la nube no hay app
arrancada con sesión ni datos para medir con el script.

## Hecho
- [x] Base común (`src/components/ui/` y `globals.css`) — 8ba5d44
- [x] Escritorio, login, sin acceso y paleta — 2039e31

## Pendiente (de lo más diario a lo menos)
- [x] Sustituciones (gestión, `/sustituciones` y Mis sustituciones)
- [x] Mi horario y Horarios (móvil, animaciones y criterio: sin cambios que hacer)
- [x] Puntualidad (gestión y pública)
- [x] Tareas y Tableros
- [x] Registro ABC (gestión y `/registro-abc`)
- [x] Evaluaciones (gestión y encuesta)
- [x] Salidas (gestión y familias)
- [x] Licencias (gestión, familias y cobro)
- [x] Inventario y Dispositivos
- [x] Banco de libros
- [x] Nouvinguts, Alumnado, Profes, Cuaderno
- [x] Calendarios, Oratorios, Números, Educamos, Autoasm, Cuentas
- [x] Ajustes, Usuarios, Diseño (+ sync y admin)

## Pasadas globales (después de los módulos)
- [x] Piezas nuevas o ampliadas en ui/: Button `partir`, Input `buscar`, Etiqueta con title, Casilla (con `mixta`), Segmentado con `aviso` y que lleva la elegida a la vista; `plural()` en lib/texto
- [x] Todas las casillas sueltas → Casilla; Licencias · Envíos, informe de editoriales y Quién falta con piezas comunes
- [x] «Hoy» en hora de Madrid en Puntualidad y Horarios; min-h-dvh en portada y loading
- [x] Guardia del diseño: reglas nuevas de `vh` y `scale(0)`
- [x] Controles a mano → piezas comunes: Evaluaciones, Dispositivos, Inventario, Horarios, Sustituciones, Usuarios, Oratorios

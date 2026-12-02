-- Dispositivos · los iPads de Sustitución también se pueden dar a profesorado.
-- Fecha: 2026-12-02 (David: «los iPads de sustitución podían ser para profesores: poder asignarse a
-- profesores, no solo a alumnos»).
--
-- La categoría `sustitucion` pasa de `alumno` a `ambos` (alumnado y profesorado). No toca ningún iPad.
-- Idempotente: si ya es `ambos`, no cambia nada.

UPDATE "dis_categorias" SET "titular" = 'ambos', "updated_at" = now()
WHERE "clave" = 'sustitucion' AND "titular" = 'alumno';

UPDATE "dis_categorias" SET "explica" = 'Los de sustitución: se prestan al alumnado para todo el curso o mientras arreglan el suyo, y también se pueden dar a un profe'
WHERE "clave" = 'sustitucion' AND "explica" = 'Los del alumnado: se prestan para todo el curso o se dejan mientras arreglan el de un alumno';

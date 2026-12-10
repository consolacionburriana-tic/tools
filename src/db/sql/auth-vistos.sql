-- Usuarios y roles · lo que cada persona ya ha visto una vez (ficha: docs/01-auth-roles.md)
-- Fecha: 2026-12-10 · equivalente a `pnpm db:push` para la tabla auth_vistos.
--
-- Puramente ADITIVO: crea una tabla nueva y no toca ninguna existente. Idempotente.
-- Una fila por persona y cosa vista («bienvenida:2026-11-02»…): así la bienvenida del escritorio
-- sale una vez por persona, entre en el dispositivo que entre (antes era una cookie por navegador).

CREATE TABLE IF NOT EXISTS "auth_vistos" (
  "email" text NOT NULL,
  "clave" text NOT NULL,
  "visto_at" timestamp DEFAULT now() NOT NULL,
  PRIMARY KEY ("email", "clave")
);

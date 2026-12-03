-- Informe de cobro de licencias para secretaría: enlace abierto con caducidad y registro de descargas.
-- Ficha: docs/11-licencias-v2.md (Fase 3 · cobro). Código: src/lib/licencias-cobro*.ts
-- Aditivo e idempotente, se aplica con `pnpm db:sql --pendientes`.

CREATE TABLE IF NOT EXISTS lic_cobro_informes (
  id uuid PRIMARY KEY,
  campaign_id uuid NOT NULL REFERENCES lic_campaigns(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  datos jsonb,
  generado_at timestamp NOT NULL,
  generado_por text,
  caduca_at timestamp NOT NULL,
  anulado_at timestamp,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lic_cobro_informes_campaign_idx ON lic_cobro_informes (campaign_id, created_at);

CREATE TABLE IF NOT EXISTS lic_cobro_descargas (
  id uuid PRIMARY KEY,
  informe_id uuid NOT NULL REFERENCES lic_cobro_informes(id) ON DELETE CASCADE,
  fichero text NOT NULL,
  por text,
  at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lic_cobro_descargas_informe_idx ON lic_cobro_descargas (informe_id, at);

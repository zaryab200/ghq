-- Administrator-managed system information and rules (FR-ADM-04 "oversee system activities").
-- Key/value store; missing keys fall back to the defaults in services/settings.js.
CREATE TABLE system_settings (
  key         VARCHAR(60) PRIMARY KEY,
  value       JSONB       NOT NULL,
  updated_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

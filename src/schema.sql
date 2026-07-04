-- schema.sql
-- Reference DDL for the identity mirror consumed by the hot authorization path.
-- Clean-room / illustrative. Two invariants are load-bearing:
--   (i)  principal_kind is NOT NULL and DEFAULTS to the non-human 'unknown'
--        (a cache miss or partial snapshot can never surface a human verdict);
--   (ii) as_of drives the staleness fence — a row older than the configured
--        max-age cannot authorize (source silence degrades to denial).

CREATE TABLE IF NOT EXISTS directory_identity (
  -- Platform principal id (the id space the RBAC layer uses), NOT the raw UPN.
  principal_id   TEXT PRIMARY KEY,

  upn            TEXT,
  email          TEXT,

  -- Mirror of accountEnabled; defaults to the safe (non-authorizing) value.
  enabled        BOOLEAN NOT NULL DEFAULT FALSE,

  -- NEVER default-human. An absent kind is 'unknown' (non-human, fail-closed).
  principal_kind TEXT NOT NULL DEFAULT 'unknown'
                 CHECK (principal_kind IN ('human','persona','service','unknown')),

  -- Directory group display names (defense-in-depth for an optional group gate).
  groups         JSONB NOT NULL DEFAULT '[]'::jsonb,

  source         TEXT NOT NULL DEFAULT 'directory',

  -- Snapshot time; the freshness fence compares (now - as_of) against max-age.
  as_of          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Reverse lookup by email / upn (the resolver's fallback path).
CREATE INDEX IF NOT EXISTS idx_directory_identity_email ON directory_identity (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_directory_identity_upn   ON directory_identity (LOWER(upn));

-- Upsert refreshes the snapshot and stamps as_of = now(); an absent kind falls
-- back to the column DEFAULT 'unknown' rather than to any human value.
-- Example:
--   INSERT INTO directory_identity (principal_id, upn, email, enabled, principal_kind, groups, source)
--   VALUES ($1,$2,$3,$4, COALESCE($5,'unknown'), $6::jsonb, $7)
--   ON CONFLICT (principal_id) DO UPDATE SET
--     upn = EXCLUDED.upn, email = EXCLUDED.email, enabled = EXCLUDED.enabled,
--     principal_kind = EXCLUDED.principal_kind, groups = EXCLUDED.groups,
--     source = EXCLUDED.source, as_of = now(), updated_at = now();

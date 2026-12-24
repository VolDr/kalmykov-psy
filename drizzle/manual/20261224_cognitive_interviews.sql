-- Independent additive migration; historical translation migrations 0026–0030
-- are not in the wip-2 journal. This file must be applied explicitly.
BEGIN;

CREATE TABLE IF NOT EXISTS cognitive_interviews (
  id uuid PRIMARY KEY,
  owner text NOT NULL,
  participant_number integer NOT NULL CHECK (participant_number BETWEEN 1 AND 999999),
  form text NOT NULL CHECK (form IN ('M', 'F')),
  form_version text NOT NULL,
  questionnaire jsonb NOT NULL,
  token_digest text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  participant_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  participant_revision integer NOT NULL DEFAULT 0 CHECK (participant_revision >= 0),
  participant_operation uuid,
  participant_updated_at timestamptz,
  finished_at timestamptz,
  interviewer_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  interviewer_revision integer NOT NULL DEFAULT 0 CHECK (interviewer_revision >= 0),
  interviewer_operation uuid
);

CREATE INDEX IF NOT EXISTS cognitive_interviews_owner_created_idx
  ON cognitive_interviews (owner, created_at DESC);

COMMIT;

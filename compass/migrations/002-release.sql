-- Apply to an isolated Compass database before release; do not copy preview rows to production.
-- Run compass/schema.sql first. This migration is additive and does not delete existing records.
BEGIN;
ALTER TABLE compass_sessions
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS magic_scope text,
  ADD COLUMN IF NOT EXISTS assessment_scope text,
  ADD COLUMN IF NOT EXISTS privacy_consent_version text,
  ADD COLUMN IF NOT EXISTS privacy_consented_at timestamptz;
CREATE TABLE IF NOT EXISTS compass_auth_sessions (
  token_hash text PRIMARY KEY, assessment_id uuid NOT NULL REFERENCES compass_sessions(id) ON DELETE CASCADE,
  scope text NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS compass_auth_assessment_idx ON compass_auth_sessions(assessment_id);
CREATE TABLE IF NOT EXISTS compass_rate_limits (
  key text NOT NULL, bucket bigint NOT NULL, hits integer NOT NULL, PRIMARY KEY(key,bucket)
);
CREATE TABLE IF NOT EXISTS compass_research_ledger (
  session_id text PRIMARY KEY, student_name text NOT NULL DEFAULT '',
  report_limit integer NOT NULL DEFAULT 0 CHECK(report_limit BETWEEN 0 AND 2),
  grant_kind text NOT NULL DEFAULT 'preview', reports jsonb NOT NULL DEFAULT '[]'::jsonb,
  job_id text, job_fingerprint text, job_status text NOT NULL DEFAULT 'idle', lease_until timestamptz,
  attempts integer NOT NULL DEFAULT 0, attempt_window timestamptz NOT NULL DEFAULT now(),
  first_completed_at timestamptz, expires_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE compass_research_ledger ADD COLUMN IF NOT EXISTS grant_kind text NOT NULL DEFAULT 'preview';
CREATE TABLE IF NOT EXISTS compass_payment_orders (
  mode text NOT NULL,session_id text NOT NULL,order_id text UNIQUE,payment_id text UNIQUE,
  payment_status text NOT NULL DEFAULT 'created',amount_refunded integer NOT NULL DEFAULT 0,
  lease_token text,lease_until timestamptz,created_at timestamptz NOT NULL DEFAULT now(),paid_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(mode,session_id)
);
CREATE TABLE IF NOT EXISTS compass_payment_events (
  mode text NOT NULL,event_id text NOT NULL,processed_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(mode,event_id)
);
CREATE TABLE IF NOT EXISTS compass_owner_report_outbox (
  report_id text PRIMARY KEY, session_id text NOT NULL, report_number integer NOT NULL,
  account_email text NOT NULL, consent_version text NOT NULL, consented_at timestamptz NOT NULL,
  delivery_environment text NOT NULL, status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0, first_attempt_at timestamptz,
  next_attempt_at timestamptz NOT NULL DEFAULT now(), lease_token text, lease_until timestamptz,
  provider_id text, accepted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS compass_owner_report_pending_idx ON compass_owner_report_outbox(delivery_environment,status,next_attempt_at);
COMMIT;

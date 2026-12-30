-- Phase 2: additive indexes for verified-account recovery and operations.
-- Apply after schema.sql and 002-release.sql in the intended environment only.
BEGIN;
CREATE INDEX IF NOT EXISTS compass_sessions_scope_email_idx ON compass_sessions(assessment_scope,lower(email),updated_at DESC);
CREATE INDEX IF NOT EXISTS compass_sessions_scope_idx ON compass_sessions(assessment_scope);
CREATE INDEX IF NOT EXISTS compass_auth_sessions_expiry_idx ON compass_auth_sessions(expires_at);
CREATE INDEX IF NOT EXISTS compass_research_job_status_idx ON compass_research_ledger(job_status,lease_until);
CREATE INDEX IF NOT EXISTS compass_payment_orders_review_idx ON compass_payment_orders(mode,payment_status,paid_at);
COMMIT;

-- READ-ONLY: run in Neon SQL editor after applying schema.sql and migrations.
-- Run separately against Preview and the fresh, isolated Production database.
-- This output contains no email addresses, report content, tokens or secrets.
BEGIN READ ONLY;
SELECT name AS required_table, to_regclass('public.'||name) IS NOT NULL AS present
FROM (VALUES
 ('compass_sessions'),('compass_auth_sessions'),('compass_rate_limits'),
 ('compass_research_ledger'),('compass_payment_orders'),('compass_payment_events'),
 ('compass_owner_report_outbox')
) AS expected(name);
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema='public' AND table_name='compass_sessions'
  AND column_name IN ('assessment_scope','verified_at','privacy_consent_version','privacy_consented_at','magic_scope')
ORDER BY column_name;
SELECT coalesce(assessment_scope,'legacy/unscoped') AS assessment_scope,
 count(*) AS assessments,
 count(*) FILTER (WHERE verified_at IS NOT NULL) AS verified,
 count(*) FILTER (WHERE privacy_consent_version='compass-adult-pilot-v1' AND privacy_consented_at IS NOT NULL) AS adult_attested
FROM compass_sessions GROUP BY assessment_scope ORDER BY assessment_scope;
SELECT mode,payment_status,count(*) AS orders FROM compass_payment_orders GROUP BY mode,payment_status ORDER BY mode,payment_status;
SELECT grant_kind,job_status,count(*) AS assessments FROM compass_research_ledger GROUP BY grant_kind,job_status ORDER BY grant_kind,job_status;
SELECT delivery_environment,status,count(*) AS outbox_rows FROM compass_owner_report_outbox GROUP BY delivery_environment,status ORDER BY delivery_environment,status;
COMMIT;

# Compass release candidate — launch checklist

Baseline: the current production marketing site, with the Compass application and
server endpoints selectively brought across from evolve-review (baf0e99).
The public Compass marketing page remains a launch-notification page; the
release candidate is for preview testing. Do not merge the entire review branch
or enable live checkout until the gates below are signed off.

## Initial release-candidate work
- [x] Preserve latest production marketing, partnership pages, enquiry-only pricing, notification endpoint and sample report styling.
- [x] Incorporate reviewed five-stage Compass app, test checkout, report history and research ledger.
- [x] Add a separate, unchecked consent option when generating an original or reassessment report.
- [x] On successful generation, store the report and queue a founder copy atomically when the optional consent is affirmative.
- [x] Send to enquire@theevolvefoundation.com only, with full student and parent report, research sources, first name, account email, completed date and original/reassessment distinction. Do not attach raw answers, authentication tokens, payment data or parent's recipient address. Preview subject begins [TEST].
- [x] Record consent version/time and email provider acceptance. A mail outage must not fail research or use another report; retries use a stable Resend idempotency key. No send without affirmative consent. One acceptance record per successfully generated report.
- [x] Mocked owner-copy tests and existing payment/site tests.
- [ ] Verify the new schema and SQL against an isolated Neon preview database. Confirm preview/production DB and credentials are separate. Test with synthetic adults, not real minors, pending approved guardian-consent workflow.
- [x] Owner reported validating the initial release-candidate preview and said it looks good (28 Dec 2026).
- [ ] Record specific inbox-delivery, opt-out, refresh/reopen, reassessment and no-duplicate acceptance evidence; rerun after auth/payment hardening.
- [ ] Verify actual retry after a provider failure and after refresh; configure protected scheduled retry and monitoring before launch. The retry path is available but a scheduler is not installed.

## Owner-copy operations
Preview enables consented test emails by default when RESEND_API_KEY is present.
Set COMPASS_OWNER_REPORT_EMAIL_ENABLED=false to disable. Production is always
disabled unless COMPASS_OWNER_REPORT_EMAIL_ENABLED=true and RESEND_API_KEY is
configured. Uses the existing verified MAIL_FROM (default The Evolve Foundation
<enquire@theevolvefoundation.com>). Student account email comes from the server
session; it is not a verified address until the account-verification gate passes.
Full report copies contain personal information: restrict mailbox access, agree
retention/deletion procedure, and do not use the copy for marketing.

The report outbox is automatically created with the research ledger. It references
the saved report rather than duplicating the report itself. The accepted status
means the email provider accepted it, not guaranteed inbox delivery. Failed
copies remain pending; a returning signed-in student can trigger one retry.
A protected retry route /api/compass/report-delivery accepts a bearer secret
(COMPASS_OWNER_RETRY_SECRET or CRON_SECRET; minimum 32 characters), processes up to
five eligible pending copies and reports aggregate status only. No scheduler is
configured yet. Set an appropriate scheduler before launch based on hosting plan.
Retries stop after six attempts or before Resend's 24-hour deduplication window
expires; aged/exhausted entries need operator review to avoid duplicate sends.
Check the provider's delivery/bounce logs and reconcile outbox records when needed.

## Release hardening — 28 Dec 2026
- [x] Require email verification before checkout; explicit continue action, single-use 30-minute link, opaque hashed browser sessions with expiry and server-side sign-out. Existing preview testers must request a fresh email link once. Separate assessments remain selectable by email links.
- [x] Add persistent rate limits for registration, recovery, verification, payment and parent-report sharing. Reject cross-origin mutations, bind authenticated sessions and new assessments to their environment.
- [x] Add payment-mode configuration with separate preview/test and production/live gates; captured-only reconciliation, signed webhook route, duplicate and refund review states, payment pause that preserves existing access, and test-order migration in preview only.
- [x] Add visible online save status and failure feedback. Apply common-identifier redaction to outgoing AI input, preserving the original assessment and fingerprint.
- [x] Redirect deprecated prototype page URLs to Compass marketing page on release; old prototype code on current main is not changed by preview deployment.
- [x] Add additive database migration file (not yet applied or verified against actual isolated databases).
- [x] Owner decisions: initial launch verified adults only; under-18 access deferred until a parent/guardian consent flow is approved and implemented. Refund captured payment if Compass cannot deliver report; other requests handled case by case. Add checkout notice and policy text to release candidate.
- [ ] Re-test the new verification link and return flow on the actual preview deployment, including expired/reused links, wrong email, same-email sibling separation, revoked cookie, offline save, two devices, original report and reassessment.
- [ ] Connect a test-mode Razorpay webhook; validate actual signed event delivery and status recovery after closing checkout. Test failure, duplicate callback, refund/reconciliation. Establish support workflow below.
- [ ] Review Compass-specific policy text, actual AI/provider handling, retention/deletion process, and adult-only copy before enabling live sales.

## Configuration and operational runbook
**Preview:** use isolated Neon and Resend credentials; use test Razorpay key/secret. New registration sends a verification link; follow that link and explicitly continue, then pay using test mode only. Set a distinct Razorpay webhook secret in Preview. Webhook URL: deployment's `/api/compass/payment?webhook=1`; subscribe to `order.paid`, `payment.captured`, `refund.processed` (optionally `refund.created` and `refund.failed`). Never paste credentials into chat or commit them.

**Production (do not enable now):** demonstrate isolated database/credentials, run `compass/schema.sql`, `compass/migrations/002-release.sql` and `compass/migrations/003-operations.sql` with backups, and configure the dedicated `COMPASS_DATABASE_URL`, validate actual payment and privacy gates, and confirm price/receipt treatment. Configure separate live key/secret and webhook secret. Only after owner approval set `COMPASS_PRODUCTION_DATA_VERIFIED=true`, `COMPASS_PRIVACY_APPROVED=true`, `COMPASS_PUBLIC_APP_ENABLED=true`, and `COMPASS_LIVE_PAYMENTS_ENABLED=true`. Leaving any flag off prevents live checkout. Keep the live-payment flag off while testing; turning it off after launch pauses new purchases without blocking configured payment recovery. Link the public CTA only after pilot and launch sign-off.

**Support without a CRM:** check Razorpay transaction status using the customer's order reference, reconcile captured orders via signed webhook or Check payment status, and respond through enquire@theevolvefoundation.com. If a captured purchase cannot deliver its report, refund in Razorpay after verifying the order and customer; the application observes refund status via webhook/recovery and freezes unused report allowance while retaining completed reports. Other requests require founder review. No automated refund is issued by this code. Monitor provider logs, outbox pending counts, failures and stuck jobs. Confirm a scheduled retry and incident procedure before launch. Do not manually change grant rows or disclose student reports to unverified requesters.

**Privacy:** the verified account link establishes possession of the email, not proof of age. New registrations explicitly attest to being 18 or older and accept the privacy/terms notice; under-18 support must not be opened until guardian consent is implemented. Keep all original responses out of founder emails; staff access and retention/deletion procedure still require owner approval. Account scope is enforced for new registrations. Unscoped legacy rows are recoverable in Preview only; do not migrate preview student data to production. Do not consider mode flags a substitute for physical database separation.

## Report generation connection recovery — 28 Dec 2026
- [x] Owner encountered a browser "Load failed" error at Discover my direction. The prior endpoint demonstrably waited for AI research before responding; exact upstream runtime failure remains unconfirmed without Vercel logs.
- [x] Acknowledge the committed research claim and saved draft with HTTP 202; continue the bounded Vercel invocation using waitUntil. Poll the authenticated ledger and recover after a dropped response without a duplicate purchase or report. Record non-identifying provider status/timing diagnostics.
- [x] Mocked test reproduces slow-provider acknowledgment failure and verifies queued research, existing duplicate protection, saved report, consented email and browser transport-error recovery.
- [ ] Validate on the actual preview with Nikhil's existing assessment, including refresh/reopen, research timeout/retry, delivery and report allowance. Background execution is limited by the existing function deadline; an expired lease remains retryable. Review runtime logs to confirm the underlying failure if it recurs.

## Deployment dependency incident — 29 Dec 2026
- [x] Vercel runtime log confirmed `Cannot find module '@vercel/functions'` at /api/compass/recommend. The root manifest declared the package but the nested API manifest omitted it.
- [x] Declare the dependency in both manifests. Load the background-worker helper only when starting new research; a missing dependency returns a controlled 503 without claiming any report or preventing saved-report access. Regression test reproduces the missing-module crash and verifies both manifests and safe failure.
- [x] Owner confirmed the report is now displayed automatically after sign-in, and the consented owner copy was received. The earlier browser failure did not prevent saved-report access. The original browser sign-in transport error still needs its own request-link log if it recurs.

## Secure-link return experience — 29 Dec 2026
- [x] Keep a neutral loading view visible while checking the verified session; restore the current assessment and preload a matching completed report before opening Step 5. Do not briefly show the public welcome page or regenerate a completed report.
- [x] Provide retry or fresh-link guidance if restoring the account/report fails; do not route a failed report status lookup to checkout. Regression tests cover direct entry, secure return, cache refresh, completed/pending research, reassessment, and interrupted lookups.
- [x] Owner confirmed the revised secure-link return works well on the actual preview deployment.

## Phase 2 hardening
- [x] Bind every browser payment, save, generation and parent-share mutation to the exact verified assessment ID; server rejects same-first-name account confusion. Parent sharing renders only the committed report from that account, not client-submitted report text or identity.
- [x] Fail closed for production if explicit dedicated COMPASS_DATABASE_URL and database approval are missing; production requires recorded adult declaration. Preview remains test-only. Add private-page no-store, no-referrer and frame protection.
- [x] Fence stale/revoked research completion by active lease and purchase grant, including refund freeze. Move returning-student owner-copy retries off the report-read response; retry failed report-status lookups with clear status.
- [x] Add protected, scoped aggregate operations counters to existing delivery-retry endpoint; additive schema indexes and read-only Neon preflight. Add 90-day owner mailbox copy policy as approved.
- [x] Prepare operator and service acceptance instructions in compass/PHASE-2-OPERATIONS.md.
- [ ] Actual Neon migrations, isolated credentials, provider webhook and retry schedule configuration require dashboard access and owner approval. Hosting is currently Hobby; upgrade to commercially suitable hosting before paid launch. No live flags changed.
- [ ] Local Chromium executable unavailable; optional browser fixture suite prepared but not yet executed. Real iPhone/Android and desktop acceptance still required.

## Remaining production blockers
- [ ] Restrict old public prototype routes; never expose simulated-payment shortcuts in production. Keep public CTA in launch-notification mode.
- [ ] Verify actual Razorpay test webhook, confirmed payment/refund and recovery across database and provider; then live configuration and controlled owner-approved purchase. Current deployed configuration intentionally remains test-only.
- [ ] End-to-end acceptance for verified email ownership, cross-device recovery, sibling separation, sign-out/session revocation, cross-account isolation, rate limits and autosave failure status.
- [ ] Approve final privacy text and operating controls, retention/deletion and email access. Guardian workflow is explicitly deferred: no under-18 accounts at initial launch.
- [ ] Actual report quality, source accuracy and relevance across engineering, commerce, humanities, uncertain and constrained personas.
- [ ] Technical baseline: provider timeouts, retries, duplicate reports, failed generation, second and third report entitlements, mobile/accessibility, concurrency, cost, backup/restore, and monitoring.
- [ ] Lightweight support procedure (founder report copies and outbox/payment reconciliation; no CRM dashboard required at launch).
- [ ] Pilot 10–20 students/parents, then owner approval for controlled live payment, production promotion and public CTA update.

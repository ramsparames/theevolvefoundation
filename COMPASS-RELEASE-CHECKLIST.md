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
- [ ] Owner-approved end-to-end preview run: opt in and generate a report; verify inbox delivery and compare the received student and parent sections with the report. Repeat with consent unchecked and confirm no owner email; refresh/reopen; generate one reassessment and verify it is distinguished.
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

## Remaining production blockers
- [ ] Restrict old public prototype routes; never expose simulated-payment shortcuts in production. Keep public CTA in launch-notification mode.
- [ ] Live Razorpay configuration and verified captured-payment ledger, webhook/recovery, duplicate-charge prevention, refund reconciliation and failure tests. Current checkout intentionally remains test-only.
- [ ] Verify email ownership before purchase, account recovery on another device, separate sibling assessments, sign-out/session revocation, cross-account isolation, abuse/rate limits and autosave failure status.
- [ ] Validate student privacy notice, AI-data minimisation, consent/guardian workflow for students under 18, Compass refund/retention terms, mail access and deletion procedure.
- [ ] Actual report quality, source accuracy and relevance across engineering, commerce, humanities, uncertain and constrained personas.
- [ ] Technical baseline: provider timeouts, retries, duplicate reports, failed generation, second and third report entitlements, mobile/accessibility, concurrency, cost, backup/restore, and monitoring.
- [ ] Lightweight support procedure (founder report copies and outbox/payment reconciliation; no CRM dashboard required at launch).
- [ ] Pilot 10–20 students/parents, then owner approval for controlled live payment, production promotion and public CTA update.

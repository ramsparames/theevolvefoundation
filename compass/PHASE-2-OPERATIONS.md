# Compass Phase 2: operator runbook and acceptance
Status: release-candidate only. Do not turn on paid production or public CTA until sign-off.

## Decisions
- Launch adult self-attestation plus verified email only; age is not independently verified. Under-18 parent/guardian consent is a future release.
- ₹999 one-time, original and one complimentary reassessment within 90 days of the first report. Captured payment with unavailable report is refundable; other requests case by case.
- Owner report email opt-in only, full student/parent report plus first name/account email. Retain these service-quality **inbox copies** up to 90 days (longer only for required retention or active support). Student report storage is separate. This is not an automatic mailbox deletion job.
- Keep marketing site unchanged. No CRM. Use Foundation inbox, Neon, Razorpay, Vercel and Resend.
- Vercel Hobby is for personal/noncommercial use (https://vercel.com/legal/terms, section 4). Move to Pro or obtain written hosting permission before onboarding paying customers. Pro advertised US$20/month excluding taxes/usage (https://vercel.com/pricing). Set budget alerts in dashboard; no live sales on Hobby.

## Code and database
1. Preview remains on its existing isolated database, test Razorpay, no live key. The server now prefers COMPASS_DATABASE_URL if present; preview can still use its existing DATABASE_URL.
2. Create a fresh Compass production Neon database/project with confined credentials, separate physically from Preview and any existing Foundation data store. In Vercel set COMPASS_DATABASE_URL only in Production, not a shared DATABASE_URL. Do not copy test data. Compare Neon project/branch host and role in dashboard; connection-string inequality is not proof of separation.
3. Select the correct database in Neon, take a backup/branch and apply `compass/schema.sql`, `compass/migrations/002-release.sql`, then `compass/migrations/003-operations.sql` in sequence. Run `compass/migrations/preflight.sql` in both environments. Paste only the aggregate results (no credentials).
4. Preview must show only test/legacy-preview records. Fresh production must have no preview orders, grants, sessions or email outbox rows. Record backup/restore trial; confirm DB credentials differ. Only then set COMPASS_PRODUCTION_DATA_VERIFIED=true in Production. Keep all other launch flags off.
5. Codes require exact assessment identity on writes and verify email before checkout. Older tabs must refresh or recover their account. An existing test student can reopen with a new email link; no additional payment needed.

## Razorpay test mode (before live)
- Configure test webhook secret (different from key secret) in Vercel Preview as RAZORPAY_WEBHOOK_SECRET. Never paste secrets in chat or repository.
- Razorpay Test dashboard: add URL `https://<stable-preview-host>/api/compass/payment?webhook=1`, events order.paid, payment.captured, refund.processed (optional refund.created and refund.failed). Vercel Preview Deployment Protection may block provider requests: confirm a provider-compatible scoped exception or protected staging hostname; keep app access protected and validate HMAC. Do not put a bypass token in public URLs.
- Synthetic adult account #1: open in two tabs, check checkout has one order; cancel or fail once, then complete test payment. Close before callback; use Check payment status and verify captured payment + signed webhook successful in the provider logs. Repeat event and check one grant.
- Test original + one changed reassessment, keep original, third new generation denied; repeat unchanged evidence returns original without using entitlement. Confirm source quality manually. Test opting into owner copy once and opting out on reassessment; no duplicates after reload.
- From Razorpay Test dashboard refund a separate synthetic paid assessment. Verify previously completed reports remain accessible, unused report entitlement is frozen, no repeat checkout. Do not refund a real customer during this test.
- Do not set live key or live-payment flag in Preview. Production key and distinct webhook secret only in Production, after approval, with canonical public webhook URL. Run one owner-approved live purchase at the end, before public CTA.

## Email and monitoring (no CRM)
1. Set a random 32+ character CRON_SECRET in each Vercel environment, plus existing RESEND_API_KEY and verified MAIL_FROM; configure COMPASS_OWNER_REPORT_EMAIL_ENABLED=true in Production only after privacy approval. A separate COMPASS_OWNER_RETRY_SECRET is optional; if configured, scheduled auth must match it (prefer CRON_SECRET alone).
2. Protected GET/POST `/api/compass/report-delivery` accepts Authorization: Bearer [secret]. Retries up to five eligible owner copies using stable idempotency key; responds with counts only (payment reviews, failed/interrupted research, captured orders with failed/stuck report, pending/needs-review emails). Never paste secret in a URL. Verify a request without bearer gets 401.
3. After hosting approval, configure an authenticated Vercel schedule every 10 minutes using that endpoint and ensure the Authorization header is accepted. For legacy Cron Jobs on Pro, add `"crons":[{"path":"/api/compass/report-delivery","schedule":"*/10 * * * *"}]` to vercel.json at production promotion; do not add a high-frequency legacy cron to Hobby as deployment would fail. New Vercel Schedules are an alternative; verify exact configuration and run history in dashboard. Then confirm retry and monitoring with synthetic failure. No schedule has been enabled by this branch.
4. Check Vercel logs for Compass research failures and aggregate operations warnings; check Razorpay event delivery and Resend bounce/acceptance. Resolve any failed/stuck research, confirmed paid failed report, or needs_review entry. No student data in logs. Do not blindly re-send ambiguous email after provider deduplication window.
5. Create Foundation inbox label Compass – Quality review and apply only to received consented owner copies. Review weekly and delete copies older than 90 days, including forwarded/exported copies and Trash according to Foundation policy. Do not delete customers' own reports or required transaction records. Restrict mailbox access to authorized service-quality reviewer(s). No automatic deletion is configured.
6. For support, verify requester controls registered email, locate order reference in Razorpay, reconcile captured payment, and share only verified account's report. If captured payment cannot deliver report, refund in Razorpay after validation; other refunds case by case. Never send customer details to an unverified requester.
7. For data access/correction/deletion: verify email via a fresh secure link, confirm precise assessment (siblings may share address), explain outstanding obligations or retention needs. Before any database deletion, review associated session, research ledger, outbox, payment and backup records with authorized owner; retain minimum required payment records separately where appropriate. Record fulfilled request and remove mailbox copies. Do not run a destructive SQL script without verification and approval. Agree full student-account retention policy and documented backup expiry separately.
8. Set spending controls for Vercel, Neon, OpenAI and Resend before a pilot; review actual generation latency, success rates, costs and provider usage across the pilot. No guarantee about per-report model cost until measured.

## Acceptance evidence to collect
- [x] Owner confirmed latest secure-link return smooth and report auto-opened; owner recipient received consented copy (previous preview).
- [ ] Fresh secure email link on latest release candidate; original report opens without landing screen flash.
- [ ] Second device using same student; sign out in one browser, revoke session; expired/used links and wrong address; same-name/same-email separate assessment; reject cross-account write.
- [ ] Offline autosave message and recovery; verify answer does not silently disappear before online save; review sequential two-device edits.
- [ ] Actual test capture, webhook, recovery, replay and refund as above.
- [ ] Real provider error/timeout + retry, outbox retry, report preserved; no extra report allowance.
- [ ] iPhone Safari and Android Chrome, small screen checkout, report and parent summary, download and menu, keyboard accessibility.
- [ ] Five representative synthetic personas: engineering, commerce, humanities, uncertain student, geography/budget/academic constraints. Check cited official sources, real eligibility, recommended pathway vs parent summary, concrete 7/30/90-day actions, and no guarantees.
- [ ] Owner approves final policies and student-record retention/deletion operation; adult-only launch explicit.
- [ ] 10–20 consenting adult pilot participants and measured quality/cost; owner signs off public paid launch.

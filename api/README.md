# Student Compass email API

This service sends the completed Student Compass reflection to the student and sends a lead notification to `enquire@theevolvefoundation.com`.

## No database

The service does not write submissions to a database. It calculates the reflection in memory and sends two emails. The only persistent copies are the emails themselves and any normal email-provider delivery logs.

## Deploy on Render

Create a small **Web Service** pointing to this `api` folder (or deploy the API as its own service).

Build command:

```bash
npm install
```

Start command:

```bash
npm start
```

Set these environment variables:

```text
ALLOWED_ORIGIN=https://www.theevolvefoundation.com
ENQUIRY_EMAIL=enquire@theevolvefoundation.com
MAIL_FROM=The Evolve Foundation <enquire@theevolvefoundation.com>
```

Then choose either Resend or SMTP.

### Resend

Set:

```text
RESEND_API_KEY=re_...
```

The `MAIL_FROM` domain must be verified with your email provider.

### SMTP

Set:

```text
SMTP_HOST=...
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=enquire@theevolvefoundation.com
SMTP_PASS=...
```

## Frontend

`student-compass.js` posts to `/api/student-compass/submit` by default. If the API is deployed as a separate Render service, set this before loading the script:

```html
<script>window.STUDENT_COMPASS_API_URL='https://YOUR-API-SERVICE.onrender.com/api/student-compass/submit';</script>
<script defer src="student-compass.js"></script>
```

The endpoint includes a honeypot field, basic validation and a lightweight in-memory rate limit. No visitor data is persisted by this service.

## Compass launch notifications (review branch)

The public Compass page collects a launch-notification email instead of linking to the test checkout. `POST /api/student-compass/submit` with type `compass-launch-notification` uses the existing Vercel/Resend settings (`RESEND_API_KEY`, `MAIL_FROM`, and optional `ENQUIRY_EMAIL`, defaulting to `enquire@theevolvefoundation.com`). Each valid request sends a record of the email and consent to the enquiries inbox. There is no new database, automatic confirmation email or automated launch campaign. The Evolve team should use these requests to notify registrants when Compass is launched; under-18 students are directed to have a parent or guardian request the notification.

Before production publication, verify the preview environment's Resend configuration and perform one owner-approved end-to-end test. Launchpad's existing cohort registration form starts enrolment; the team confirms dates, place and payment details personally. The underlying Compass app and its test-payment routes are unchanged.

Local checks: `node tests/launch-notify.test.js` and `node tests/compass-payment.test.js`.

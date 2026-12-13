# General Clinic Scheduler

A single-clinic guest booking website with separate doctor and administrator workspaces. The existing Node.js and SQLite stack is retained. The frontend is browser-native JavaScript and CSS. No runtime packages or external database service are required.

## Local setup

Use Node.js 26 or newer with built-in SQLite, Temporal and Argon2id support. Run these PowerShell commands from the project directory:

```powershell
Copy-Item .env.example .env
npm.cmd run migrate
$adminSecret = Read-Host "Choose a new admin password (12+ characters)" -AsSecureString
$env:CLINIC_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $adminSecret).Password
try { npm.cmd run admin -- clinic-admin } finally { Remove-Item Env:CLINIC_ADMIN_PASSWORD }
npm.cmd start
```

Open [the clinic homepage](http://127.0.0.1:5182/). Patient booking is at [/book](http://127.0.0.1:5182/book), private booking management at [/manage](http://127.0.0.1:5182/manage), doctor login at [/doctor/login](http://127.0.0.1:5182/doctor/login), and admin login at [/admin/login](http://127.0.0.1:5182/admin/login). Use the same hostname as PUBLIC_ORIGIN for every request.

In the admin workspace open **Clinic settings**. Enter the clinic name, location, contact and urgent contact details, opening hours and time zone. Create an active doctor with a unique ID and password. Review the four initial services and their example durations. A fresh installation needs at least one active doctor before patients can book. For an optional fictional scheduling preview run `npm.cmd run demo`. The two fictional profiles have no sign-in passwords until an admin sets them. No default admin or doctor password is shipped.

## Scheduling

Patients choose a treatment, date and doctor or any available doctor. The displayed slot is rechecked inside a SQLite write transaction before confirmation. Duration overlaps, daily doctor hours and breaks/closures all participate in that check. Default hours apply daily, with date-specific overrides. Set equal opening and closing times for a closed day or block 00:00–24:00 for a holiday. Admins can edit existing services, deactivate doctors and adjust hours without discarding confirmed visits. Conflicting visits are flagged in the calendar list for follow-up.

Patient management URLs put the secret in the URL fragment and pass it to the API in a header. Only its digest is stored. Link lifetime ends one day after the scheduled visit ends. Rescheduling replaces the token, and cancellation revokes it. Patients can request a replacement link at /manage using their reference and booking email. Failed delivery keeps the current link usable. Contact reception after the online change window closes. Doctors can change their own visits, and mark visits completed or no-show after the scheduled start. Admins can handle telephone and in-person bookings and inspect the appointment change log.

The legacy schema migrates on startup or through `npm.cmd run migrate`. Existing visits, date overrides and booking codes are migrated; legacy codes can be entered at /manage. Legacy visits have blank contact/concern fields where the original scheduler collected none. The former shared staff key is superseded by admin and doctor accounts. Back up the SQLite database with the service stopped before upgrading.

## Configuration and email

| Environment variable | Meaning |
| --- | --- |
| PORT, HOST | Defaults to 5182 and loopback. |
| PUBLIC_ORIGIN | Exact external scheme, host and port. Used for origin checks and management links. |
| TRUSTED_PROXY_IPS | Comma-separated IP addresses of trusted immediate proxies. Empty by default for direct connections. |
| NODE_ENV | Set to production behind an HTTPS reverse proxy to require HTTPS origin and Secure cookies. |
| CLINIC_DB | SQLite file path. Use persistent storage, restrictive OS permissions, encrypted storage and protected backups for patient data. |
| RESEND_API_KEY, MAIL_FROM | Resend API credential and verified sender. Both are required for live transactional email. |
| REMINDER_HOURS | Reminder lead time, default 24 hours. The running server polls once per minute. |
| CLINIC_ADMIN_PASSWORD | Temporary environment variable used by the first-admin CLI only. |

Confirmation, reschedule and cancellation emails contain appointment information and clinic contact details. An active management link is included when a booking is created or rescheduled. Passwords, standalone tokens, and patient concerns are omitted. If the provider is unavailable, the booking persists and the UI shows the delivery status. Provider acceptance is reported as sent; inbox delivery is not tracked. Overdue reminders are attempted while the server is running and the appointment is still in the reminder window. Run one server process per installation to avoid duplicate reminder workers. SMS and WhatsApp are future integrations.

## Public content and staff workflows

Migration 005 activates the general clinic starter services and retires the previous specialty catalogue. It retains historical appointments, their booked start/end times and service references. Review the catalogue, descriptions and sample durations before going live. Configure public contact and address in Clinic Settings to enable calling and directions. Add approved HTTPS photo URLs, verified qualifications and areas of practice under Public doctor profile. Fictional sample profiles are for development.

Booking cards preselect the visit or doctor. Patients review the assigned doctor and contact details before submitting. The admin sidebar opens scheduling, services, doctor accounts and patient history. Visit lists open protected details. Reception can record Phone or Walk-in at booking. Use Recurring hours & weekly breaks for weekly rules, Doctor hours on a date for date overrides, and Breaks & holidays for individual leave or clinic closures. Set the booking window in days under Clinic Settings. The dashboard flags existing confirmed appointments affected by schedule changes.

The doctor and admin dashboards are available at /doctor and /admin, with /doctor/dashboard and /admin/dashboard aliases. For local email verification, run the HTTP test suite below. It starts an isolated provider stub with a temporary message capture and never sends mail. For a real inbox test supply a Resend API key, verified sender, and a test recipient. Staff can see notification and reminder results separately on an appointment.

## Checks and production build

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

Lint runs the Node syntax checker on application and test JavaScript. Tests use a temporary database, simulated email responses and an isolated HTTP server. Build assembles the deployable runtime in `dist`. To start the build, supply production environment variables, including an absolute persistent CLINIC_DB and an HTTPS PUBLIC_ORIGIN, then run `node dist/server.mjs`. An HTTPS proxy must forward requests to the configured local listener. Cookies are HttpOnly and SameSite=Strict. The server requires a session-bound CSRF token and matching Origin for writes. Session creation, login, link recovery and guest booking use per-client rate limits.

For a single Nginx proxy on loopback, set `TRUSTED_PROXY_IPS=127.0.0.1` and configure `proxy_set_header X-Real-IP $remote_addr;` in the proxy location. Restrict access to the backend listener to the proxy. Configure only proxies that overwrite incoming X-Real-IP. The server falls back to the socket peer for untrusted peers, missing headers, invalid addresses or address lists. Avoid request-body, authorization-header and URL-fragment logging in deployment tooling.

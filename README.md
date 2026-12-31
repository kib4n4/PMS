# Dime PMS

A multi-tenant property management system for the Kenyan market: M-Pesa
rent collection (FortPesa), platform fee billing, reseller/investor payouts,
WhatsApp tenant communication, maintenance ticketing, and KRA rental-income
filing. Backend is Django/DRF with a django-unfold admin theme, RBAC, a
JWT + OAuth2-client-credentials auth split, and a publicly-documented
OpenAPI schema; frontend is a Next.js app with all five role dashboards
wired to real backend data.

Full architecture and data model: **`CODEBASE_EXPLAINED.md`**.
Full endpoint reference: **`pms-endpoints.md`**.

## Status

Every backend app has real, tested logic behind it — not stubs. What
remains is mostly operational (real credentials, a few Phase 4+ business
rules), not architectural. See `CODEBASE_EXPLAINED.md#status` for the
precise breakdown; in short:

- **Blocked on external dependencies**: real FortPesa/WhatsApp credentials,
  a Meta-approved WhatsApp OTP template, the manual per-landlord
  Safaricom-portal C2B URL registration step.
- **Deliberately deferred (Phase 4+)**: per-landlord fee rates, investor
  revenue-share amount computation, platform B2C float-balance checks.
- **Done**: the Next.js frontend is wired to the real JSON endpoints across
  all five role dashboards; no mock data remains.

Verify locally (from `backend/`, with the venv active):
```bash
python manage.py makemigrations --check   # no pending model changes
python manage.py migrate                  # applies cleanly against sqlite/postgres
python manage.py check                    # 0 issues
python manage.py test                     # full suite
```

## Running locally

```bash
cp .env.example .env   # set POSTGRES_PASSWORD, DJANGO_SECRET_KEY, and CREDENTIAL_ENCRYPTION_KEY
bash scripts/dev-compose.sh up -d --build
```

The development launcher exports the host's LAN IP before Compose resolves
the host/CORS allowlists. The frontend is available at
`http://localhost:3000` or `http://<LAN_IP>:3000`; the backend is at
`http://localhost:8000` or `http://<LAN_IP>:8000`. PostgreSQL and Redis are
published on ports `5432` and `6379` on loopback only. You can set `LAN_IP` in
the shell to override automatic detection. Use the production overlay below
for the bundled edge proxy and TLS termination.

## Production deployment

Provision a TLS certificate directory containing `fullchain.pem` and
`privkey.pem`, then set `TLS_CERT_DIR` to its absolute host path. The
production Nginx proxy requires these files and redirects HTTP to HTTPS.
Configure the `.env` used by Compose with strong values for `POSTGRES_PASSWORD`,
`REDIS_PASSWORD`, `DJANGO_SECRET_KEY` (50+ random characters), `SESSION_SECRET`
(32+ random characters), a valid Fernet `CREDENTIAL_ENCRYPTION_KEY`, and
`FORTPESA_WEBHOOK_SECRET` (24+ random characters), plus `PUBLIC_BASE_URL`,
`DJANGO_ALLOWED_HOSTS`, and an explicit HTTPS `CORS_ALLOWED_ORIGINS`
allowlist. Production containers block startup unless their 10-point checks
pass; the database isolation check runs after migrations.

Do not deploy the production overlay until the migration history is reconciled
with the current FortPesa credential model. Existing Daraja credential and
payment data has no safe automatic mapping; the fail-closed production audit
will reject startup while the current schema is incomplete.

Start the production stack with:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

## One-time setup per environment (after `migrate`)

These are deliberate manual steps, not part of `migrate` — each is an
operational decision (who gets what permissions, when things run), not a
schema change:

```bash
# Grants role=admin staff their baseline Django-admin permissions (view/add/
# change on operational models, no delete on financial records, zero access
# to secret-bearing models — see accounts/management/commands/sync_role_permissions.py).
# Safe to re-run any time; fully replaces the group's permission set each time.
docker compose exec backend python manage.py sync_role_permissions

# Seeds django-celery-beat schedules for fee invoicing, nightly reconciliation,
# reseller/investor payout sweeps, and rent reminders — none of these run on
# any schedule until this has been run once. Idempotent.
docker compose exec backend python manage.py seed_periodic_tasks

# Issues an external-integrator API client (OAuth2 client-credentials grant,
# POST /api/oauth/token/) — the secret is shown once, at creation.
docker compose exec backend python manage.py create_api_client --name "Acme Accounting" --scopes invoices:read

# Rotates an existing client's secret (e.g. after a suspected leak) without
# touching its scopes/landlord binding — new secret is shown once.
docker compose exec backend python manage.py rotate_api_client_secret --client-id pms_xxxxxxxx
```

The Unfold-themed admin is at `/admin/`; a Dime staff user needs
`role=admin` (grants `is_staff` automatically — see
`accounts/signals.py`) or `is_superuser` to log in. API documentation
(Swagger UI) is public, no login required, at `/api/docs/`
(`/api/redoc/` and `/api/schema/` too).

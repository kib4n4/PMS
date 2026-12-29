# backend/integrations/README.md

# FortPesa Payment Integration

Makao processes all payments (tenant rent and platform fee collections)
exclusively through **FortPesa** (`https://fortpesa.co.ke/api/v1`) via:

1. **M-Pesa STK Push** (`POST /api/v1/payments/stk`)
2. **Card Checkout** (`POST /api/v1/payments/card`)

## Authentication

- All requests use `Authorization: Bearer <API_KEY>` (`pb_live_...` or sandbox key).
- Every initiation call passes an `Idempotency-Key` header to prevent duplicate charges.
- `account_reference` is capped at 12 characters (`RENTXXXXXXXX` or `FEEXXXXXXXX`).
- Amounts are whole KES integers (no decimals).

## Webhooks

Configure your FortPesa dashboard webhook URL to point to:

- `POST /webhooks/fortpesa/callback/`

Payloads are verified with HMAC-SHA256 against `PLATFORM_FORTPESA_WEBHOOK_SECRET`
(or the landlord's `LandlordFortPesaCredential.webhook_secret`).
Requests fail closed (`403`) if no webhook secret is configured.

## Service Wallet

FortPesa deducts transaction fees from the prepaid service wallet. If the wallet
balance is insufficient, FortPesa returns `402 INSUFFICIENT_CREDIT`.
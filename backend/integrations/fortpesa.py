# backend/integrations/fortpesa.py

"""
FortPesa v1 API client — the sole payment rail for Makao.
Supports:
  - M-Pesa STK Push (POST /api/v1/payments/stk)
  - Card Checkout (POST /api/v1/payments/card)
  - Transaction Status Polling (GET /api/v1/payments/{uuid})
  - HMAC-SHA256 Webhook signature verification

Both tenant-to-landlord rent payments (via each landlord's own FortPesa
channel and API key) and landlord-to-platform fee collections (via the
platform's own FortPesa API key and channel) go through this client.
"""

import hashlib
import hmac
import logging
import uuid
from dataclasses import dataclass
from typing import Optional

import requests

from credentials.models import PlatformCredentialKey
from credentials.services import get_platform_credential

logger = logging.getLogger(__name__)

DEFAULT_BASE_URL = "https://fortpesa.co.ke/api/v1"
REQUEST_TIMEOUT_SECONDS = 25


class FortPesaError(Exception):
    """Raised when a FortPesa API request fails or returns an error status."""

    def __init__(self, message: str, code: str = "", status_code: Optional[int] = None):
        super().__init__(message)
        self.code = code
        self.status_code = status_code


@dataclass
class PaymentInitiationResult:
    transaction_uuid: str
    reference: str
    method: str  # "stk" | "card"
    status: str
    checkout_url: str = ""
    raw_response: dict = None


class FortPesaClient:
    def __init__(
        self,
        api_key: str,
        channel_id: int,
        webhook_secret: str = "",
        base_url: str = DEFAULT_BASE_URL,
    ):
        self.api_key = api_key
        self.channel_id = int(channel_id) if channel_id else 0
        self.webhook_secret = webhook_secret
        self.base_url = (base_url or DEFAULT_BASE_URL).rstrip("/")

    @classmethod
    def for_landlord(cls, credential) -> "FortPesaClient":
        """Build a client scoped to a landlord's LandlordFortPesaCredential."""
        return cls(
            api_key=credential.api_key,
            channel_id=credential.channel_id,
            webhook_secret=credential.webhook_secret,
            base_url=credential.base_url or DEFAULT_BASE_URL,
        )

    @classmethod
    def for_platform(cls) -> "FortPesaClient":
        """Build a client for the platform's own FortPesa account (fee collection & payouts)."""
        raw_channel = get_platform_credential(PlatformCredentialKey.PLATFORM_FORTPESA_CHANNEL_ID, default="0")
        return cls(
            api_key=get_platform_credential(PlatformCredentialKey.PLATFORM_FORTPESA_API_KEY, default=""),
            channel_id=int(raw_channel or 0),
            webhook_secret=get_platform_credential(PlatformCredentialKey.PLATFORM_FORTPESA_WEBHOOK_SECRET, default=""),
            base_url=get_platform_credential(
                PlatformCredentialKey.PLATFORM_FORTPESA_BASE_URL, default=DEFAULT_BASE_URL
            ),
        )

    def _headers(self, idempotency_key: str = "") -> dict:
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        if idempotency_key:
            headers["Idempotency-Key"] = idempotency_key
        return headers

    def _request(self, method: str, path: str, json_body: Optional[dict] = None, idempotency_key: str = "") -> dict:
        if not self.api_key:
            raise FortPesaError("FortPesa API key is not configured.", code="MISSING_API_KEY")
        url = f"{self.base_url}{path}"
        try:
            response = requests.request(
                method,
                url,
                json=json_body,
                headers=self._headers(idempotency_key=idempotency_key),
                timeout=REQUEST_TIMEOUT_SECONDS,
            )
        except requests.RequestException as exc:
            raise FortPesaError(f"FortPesa {path} request failed: {exc}") from exc

        try:
            data = response.json()
        except ValueError as exc:
            raise FortPesaError(
                f"Non-JSON response from FortPesa {path} ({response.status_code}): {response.text[:200]}",
                status_code=response.status_code,
            ) from exc

        if response.status_code == 402:
            raise FortPesaError(
                "FortPesa service wallet has insufficient credit to initiate this payment.",
                code="INSUFFICIENT_CREDIT",
                status_code=402,
            )
        if not response.ok:
            message = data.get("message") or data.get("error") or str(data)[:200]
            raise FortPesaError(
                f"FortPesa {path} failed ({response.status_code}): {message}",
                code=str(data.get("code", "")),
                status_code=response.status_code,
            )
        return data

    def initiate_stk_push(
        self,
        phone_number: str,
        amount: float | int | str,
        account_reference: str,
        idempotency_key: str = "",
    ) -> PaymentInitiationResult:
        """Initiate an M-Pesa STK Push prompt via FortPesa."""
        if not self.channel_id:
            raise FortPesaError("FortPesa channel_id is not configured.", code="MISSING_CHANNEL_ID")

        whole_kes = int(round(float(amount)))
        if whole_kes <= 0:
            raise FortPesaError("Amount must be a positive whole KES value.", code="INVALID_AMOUNT")

        # FortPesa enforces a 12-character max on account_reference.
        safe_ref = (account_reference or "").strip()[:12]
        idem_key = idempotency_key or f"stk-{safe_ref}-{uuid.uuid4().hex[:12]}"

        payload = {
            "amount": whole_kes,
            "phone": phone_number,
            "account_reference": safe_ref,
            "channel_id": self.channel_id,
        }
        data = self._request("POST", "/payments/stk", json_body=payload, idempotency_key=idem_key)
        tx_uuid = str(data.get("transaction_uuid") or data.get("id") or data.get("uuid") or "")
        return PaymentInitiationResult(
            transaction_uuid=tx_uuid,
            reference=safe_ref,
            method="stk",
            status=str(data.get("status", "pending")),
            raw_response=data,
        )

    def initiate_card_payment(
        self,
        amount: float | int | str,
        account_reference: str,
        customer_email: str = "",
        customer_name: str = "",
        callback_url: str = "",
        idempotency_key: str = "",
    ) -> PaymentInitiationResult:
        """Create a FortPesa hosted card checkout session."""
        if not self.channel_id:
            raise FortPesaError("FortPesa channel_id is not configured.", code="MISSING_CHANNEL_ID")

        whole_kes = int(round(float(amount)))
        if whole_kes <= 0:
            raise FortPesaError("Amount must be a positive whole KES value.", code="INVALID_AMOUNT")

        safe_ref = (account_reference or "").strip()[:12]
        idem_key = idempotency_key or f"card-{safe_ref}-{uuid.uuid4().hex[:12]}"

        payload = {
            "amount": whole_kes,
            "account_reference": safe_ref,
            "channel_id": self.channel_id,
            "method": "card",
            "customer_email": customer_email,
            "customer_name": customer_name,
            "callback_url": callback_url,
        }
        data = self._request("POST", "/payments/card", json_body=payload, idempotency_key=idem_key)
        tx_uuid = str(data.get("transaction_uuid") or data.get("id") or data.get("uuid") or "")
        return PaymentInitiationResult(
            transaction_uuid=tx_uuid,
            reference=safe_ref,
            method="card",
            status=str(data.get("status", "pending")),
            checkout_url=str(data.get("checkout_url") or data.get("payment_url") or ""),
            raw_response=data,
        )

    def get_transaction_status(self, transaction_uuid: str) -> dict:
        """Poll FortPesa for a transaction's current terminal/pending state."""
        return self._request("GET", f"/payments/{transaction_uuid}")

    @staticmethod
    def verify_webhook_signature(raw_body: bytes, signature_header: str, secret: str) -> bool:
        """Verify HMAC-SHA256 webhook signature from FortPesa (fails closed if secret unset)."""
        if not secret or not signature_header:
            return False
        provided = signature_header.strip()
        if provided.lower().startswith("sha256="):
            provided = provided.split("=", 1)[1].strip()
        expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, provided)

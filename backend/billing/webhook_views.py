# backend/billing/webhook_views.py

import json
import logging

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from credentials.models import PlatformCredentialKey
from credentials.services import get_platform_credential
from integrations.fortpesa import FortPesaClient

from .tasks import ingest_stk_callback

logger = logging.getLogger(__name__)


@csrf_exempt
@require_POST
def fortpesa_callback(request):
    """
    Unified HMAC-SHA256-verified FortPesa webhook handler for both M-Pesa
    STK Push and Card checkout events (tenant rent and platform fee invoices).
    Fails closed (403) when the signing secret is missing or the signature
    does not match.
    """
    raw_body = request.body or b""
    signature = request.headers.get("X-FortPesa-Signature") or request.headers.get("X-Signature") or ""
    secret = get_platform_credential(PlatformCredentialKey.PLATFORM_FORTPESA_WEBHOOK_SECRET, default="")

    if not FortPesaClient.verify_webhook_signature(raw_body, signature, secret):
        logger.warning("Rejected FortPesa webhook due to missing/invalid HMAC signature.")
        return JsonResponse({"detail": "Invalid signature."}, status=403)

    try:
        payload = json.loads(raw_body or b"{}")
    except json.JSONDecodeError:
        logger.warning("Malformed FortPesa webhook payload on %s", request.path)
        return JsonResponse({"detail": "Malformed JSON payload."}, status=400)

    ingest_stk_callback.delay(payload)
    return JsonResponse({"received": True})

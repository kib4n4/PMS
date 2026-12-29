# backend/billing/services.py

"""
Shared FortPesa payment-initiation logic — supports STK Push and Card
checkout exclusively through FortPesaClient. Both the authenticated API
(billing/api_views.py) and the WhatsApp tenant flow (messaging/services.py)
route through here so every payment creates an STKPushRequest /
FortPesaPaymentRequest correlation record for /webhooks/fortpesa/callback/.
"""

from integrations.fortpesa import FortPesaClient
from landlords.models import OnboardingStatus

from .models import FeeInvoiceStatus, PaymentChannel, STKPushRequest


class NoFortPesaCredentialError(Exception):
    """Landlord has no LandlordFortPesaCredential configured."""


class LandlordNotReadyError(Exception):
    """Landlord has a credential, but it isn't approved to accept payments yet."""


class InvoiceAlreadyPaidError(Exception):
    pass


class NoPhoneNumberError(Exception):
    """No phone number available to send the FortPesa STK Push to."""


class PaymentMethodDisabledError(Exception):
    """Requested FortPesa payment method (STK or Card) is disabled for this landlord."""


def _validate_landlord_credential(invoice, method: str):
    landlord = invoice.lease.unit.property.landlord
    credential = getattr(landlord, "fortpesa_credential", None)
    if credential is None:
        raise NoFortPesaCredentialError(f"Landlord {landlord.id} has no FortPesa credentials configured.")
    if credential.status not in (OnboardingStatus.LIVE, OnboardingStatus.SANDBOX_TESTING):
        raise LandlordNotReadyError(f"Landlord {landlord.id} FortPesa channel is not ready: {credential.status}")
    if method == PaymentChannel.STK and not credential.stk_enabled:
        raise PaymentMethodDisabledError("M-Pesa STK Push is disabled for this landlord.")
    if method == PaymentChannel.CARD and not credential.card_enabled:
        raise PaymentMethodDisabledError("Card payments are disabled for this landlord.")
    return credential


def initiate_invoice_payment(invoice, phone_number: str, method: str = PaymentChannel.STK) -> STKPushRequest:
    """
    Triggers a FortPesa payment (STK Push or Card checkout) for `invoice`'s
    remaining balance and persists the correlation record.
    """
    credential = _validate_landlord_credential(invoice, method)
    remaining = invoice.amount_due - invoice.amount_paid
    if remaining <= 0:
        raise InvoiceAlreadyPaidError(f"Invoice {invoice.reference} is already fully paid.")

    client = FortPesaClient.for_landlord(credential)
    if method == PaymentChannel.CARD:
        result = client.initiate_card_payment(
            amount=remaining,
            account_reference=invoice.reference,
            customer_name=invoice.lease.tenant.full_name,
        )
    else:
        if not phone_number:
            raise NoPhoneNumberError("phone_number is required for STK Push.")
        result = client.initiate_stk_push(
            phone_number=phone_number,
            amount=remaining,
            account_reference=invoice.reference,
        )

    return STKPushRequest.objects.create(
        invoice=invoice,
        landlord_credential=credential,
        checkout_request_id=result.transaction_uuid,
        merchant_request_id=result.checkout_url or result.reference,
        payment_method=method,
        phone_number=phone_number or "",
        amount=remaining,
    )


def initiate_fee_invoice_payment(
    fee_invoice,
    phone_number: str = "",
    method: str = PaymentChannel.STK,
) -> STKPushRequest:
    """
    Collects a landlord's platform FeeInvoice into the platform's own
    FortPesa channel via STK Push or Card checkout.
    """
    if fee_invoice.status == FeeInvoiceStatus.PAID:
        raise InvoiceAlreadyPaidError(f"FeeInvoice {fee_invoice.reference} is already paid.")

    client = FortPesaClient.for_platform()
    if method == PaymentChannel.CARD:
        result = client.initiate_card_payment(
            amount=fee_invoice.total_amount,
            account_reference=fee_invoice.reference,
            customer_name=fee_invoice.landlord.full_name,
        )
    else:
        phone_number = phone_number or fee_invoice.landlord.user.phone_number
        if not phone_number:
            raise NoPhoneNumberError(f"Landlord {fee_invoice.landlord_id} has no phone number on file.")
        result = client.initiate_stk_push(
            phone_number=phone_number,
            amount=fee_invoice.total_amount,
            account_reference=fee_invoice.reference,
        )

    return STKPushRequest.objects.create(
        fee_invoice=fee_invoice,
        checkout_request_id=result.transaction_uuid,
        merchant_request_id=result.checkout_url or result.reference,
        payment_method=method,
        phone_number=phone_number or "",
        amount=fee_invoice.total_amount,
    )

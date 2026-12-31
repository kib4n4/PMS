# backend/billing/api_views.py

import logging

from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import permissions, serializers, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Role
from accounts.rbac import resolve_actor_scope
from integrations.fortpesa import FortPesaError

from .models import FeeInvoice, FeeLedgerEntry, Invoice, Payment, PaymentChannel
from .pdf import render_invoice_pdf, render_receipt_pdf
from .serializers import FeeInvoiceSerializer, FeeLedgerEntrySerializer, InvoiceSerializer, PaymentSerializer
from .services import (
    InvoiceAlreadyPaidError,
    LandlordNotReadyError,
    NoFortPesaCredentialError,
    NoPhoneNumberError,
    PaymentMethodDisabledError,
    initiate_invoice_payment,
)

logger = logging.getLogger(__name__)

_InitiatePaymentRequestSerializer = inline_serializer(
    "InitiatePaymentRequest",
    {
        "phone_number": serializers.CharField(required=False),
        "method": serializers.ChoiceField(choices=PaymentChannel.choices, required=False, default=PaymentChannel.STK),
    },
)
_InitiatePaymentResponseSerializer = inline_serializer(
    "InitiatePaymentResponse",
    {
        "detail": serializers.CharField(),
        "transaction_uuid": serializers.CharField(),
        "method": serializers.CharField(),
        "checkout_url": serializers.CharField(required=False, allow_blank=True),
    },
)


def _can_access_invoice(user, invoice: Invoice) -> bool:
    if user.is_superuser or user.role == Role.ADMIN:
        return True
    if user.role == Role.LANDLORD and hasattr(user, "landlord_profile"):
        return invoice.lease.unit.property.landlord_id == user.landlord_profile.id
    if user.role == Role.TENANT and hasattr(user, "tenant_profile"):
        return invoice.lease.tenant_id == user.tenant_profile.id
    return False


class InvoicePDFView(APIView):
    """GET /api/billing/invoices/<id>/pdf/ — downloadable standardized invoice PDF."""

    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(summary="Download invoice PDF", responses={200: OpenApiTypes.BINARY})
    def get(self, request, pk):
        invoice = get_object_or_404(
            Invoice.objects.select_related("lease__unit__property__landlord", "lease__tenant"), pk=pk
        )
        if not _can_access_invoice(request.user, invoice):
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        response = HttpResponse(render_invoice_pdf(invoice), content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="invoice-{invoice.reference}.pdf"'
        return response


class PaymentReceiptView(APIView):
    """GET /api/billing/payments/<id>/receipt/ — downloadable standardized payment receipt PDF."""

    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(summary="Download payment receipt PDF", responses={200: OpenApiTypes.BINARY})
    def get(self, request, pk):
        payment = get_object_or_404(
            Payment.objects.select_related("invoice__lease__unit__property__landlord", "invoice__lease__tenant"),
            pk=pk,
        )
        if not _can_access_invoice(request.user, payment.invoice):
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        response = HttpResponse(render_receipt_pdf(payment), content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="receipt-{payment.mpesa_transaction_id}.pdf"'
        return response


class InvoiceInitiatePaymentView(APIView):
    """
    POST /api/billing/invoices/<id>/pay/ {"phone_number"?, "method": "stk"|"card"}
    Triggers a FortPesa payment (M-Pesa STK Push or hosted Card checkout).
    """

    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(
        summary="Initiate FortPesa payment (STK Push or Card) for an invoice",
        request=_InitiatePaymentRequestSerializer,
        responses={202: _InitiatePaymentResponseSerializer},
    )
    def post(self, request, pk):
        invoice = get_object_or_404(
            Invoice.objects.select_related("lease__unit__property__landlord", "lease__tenant__user"), pk=pk
        )
        if not _can_access_invoice(request.user, invoice):
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        method = request.data.get("method") or PaymentChannel.STK
        if method not in (PaymentChannel.STK, PaymentChannel.CARD):
            return Response(
                {"detail": "Only FortPesa 'stk' or 'card' payment methods are supported."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        phone_number = request.data.get("phone_number") or invoice.lease.tenant.user.phone_number or ""
        if method == PaymentChannel.STK and not phone_number:
            return Response({"detail": "phone_number is required for STK Push."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            payment_req = initiate_invoice_payment(invoice, phone_number, method=method)
        except (NoFortPesaCredentialError, LandlordNotReadyError, PaymentMethodDisabledError) as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
        except (InvoiceAlreadyPaidError, NoPhoneNumberError) as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except FortPesaError as exc:
            logger.exception("FortPesa payment initiation failed for invoice %s", invoice.reference)
            code = status.HTTP_402_PAYMENT_REQUIRED if exc.code == "INSUFFICIENT_CREDIT" else status.HTTP_502_BAD_GATEWAY
            return Response({"detail": str(exc)}, status=code)

        detail_msg = (
            "FortPesa STK push sent — enter your M-Pesa PIN to complete payment."
            if method == PaymentChannel.STK
            else "FortPesa card checkout session created."
        )
        return Response(
            {
                "detail": detail_msg,
                "transaction_uuid": payment_req.checkout_request_id,
                "method": method,
                "checkout_url": payment_req.merchant_request_id if method == PaymentChannel.CARD else "",
            },
            status=status.HTTP_202_ACCEPTED,
        )


class InvoiceViewSet(viewsets.ReadOnlyModelViewSet):
    """
    GET /api/billing/invoices/ , /api/billing/invoices/{id}/ — JSON list/
    detail (distinct from InvoicePDFView's binary PDF download above).
    Admin/superuser sees all; a landlord sees their properties' invoices;
    a tenant sees only their own.
    """

    serializer_class = InvoiceSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        scope = resolve_actor_scope(self.request.user)
        qs = Invoice.objects.select_related("lease__unit__property__landlord", "lease__tenant").order_by(
            "-created_at"
        )
        if scope.is_admin:
            return qs
        if scope.landlord_id:
            return qs.filter(lease__unit__property__landlord_id=scope.landlord_id)
        if scope.tenant_id:
            return qs.filter(lease__tenant_id=scope.tenant_id)
        return qs.none()


class PaymentViewSet(viewsets.ReadOnlyModelViewSet):
    """GET /api/billing/payments/ , /api/billing/payments/{id}/ — same
    scoping rule as InvoiceViewSet, via the payment's invoice."""

    serializer_class = PaymentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        scope = resolve_actor_scope(self.request.user)
        qs = Payment.objects.select_related(
            "invoice__lease__unit__property__landlord", "invoice__lease__tenant"
        ).order_by("-received_at")
        if scope.is_admin:
            return qs
        if scope.landlord_id:
            return qs.filter(invoice__lease__unit__property__landlord_id=scope.landlord_id)
        if scope.tenant_id:
            return qs.filter(invoice__lease__tenant_id=scope.tenant_id)
        return qs.none()


class FeeInvoiceViewSet(viewsets.ReadOnlyModelViewSet):
    """
    GET /api/billing/fee-invoices/ , /api/billing/fee-invoices/{id}/ —
    what a landlord owes the platform. Tenants have no reason to see
    these at all, so unlike Invoice/Payment there is no tenant branch.
    """

    serializer_class = FeeInvoiceSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        scope = resolve_actor_scope(self.request.user)
        qs = FeeInvoice.objects.select_related("landlord").order_by("-created_at")
        if scope.is_admin:
            return qs
        if scope.landlord_id:
            return qs.filter(landlord_id=scope.landlord_id)
        return qs.none()


class FeeLedgerEntryViewSet(viewsets.ReadOnlyModelViewSet):
    """
    GET /api/billing/fee-ledger-entries/ , /{id}/ — the per-payment
    platform-fee records a FeeInvoice eventually rolls up. Feeds the
    landlord dashboard's "Revenue vs Platform Fees" chart's fee side.
    """

    serializer_class = FeeLedgerEntrySerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        scope = resolve_actor_scope(self.request.user)
        qs = FeeLedgerEntry.objects.select_related("payment").order_by("-created_at")
        if scope.is_admin:
            return qs
        if scope.landlord_id:
            return qs.filter(payment__landlord_credential__landlord_id=scope.landlord_id)
        return qs.none()

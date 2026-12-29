# backend/landlords/models.py

import hashlib
import hmac
import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

from credentials.fields import EncryptedSecretField


def compute_credential_fingerprint(raw_value: str) -> str:
    """Deterministic HMAC-SHA256 digest used to enforce 1:1 uniqueness on
    encrypted credentials without ever storing plaintext in an indexed column."""
    cleaned = (raw_value or "").strip()
    if not cleaned:
        return ""
    pepper = (getattr(settings, "CREDENTIAL_ENCRYPTION_KEY", "") or settings.SECRET_KEY).encode("utf-8")
    return hmac.new(pepper, cleaned.encode("utf-8"), hashlib.sha256).hexdigest()


class Organization(models.Model):
    """Top-level tenant. The management company (e.g. Makao)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class Landlord(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(
        Organization, on_delete=models.PROTECT, related_name="landlords"
    )
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="landlord_profile"
    )
    full_name = models.CharField(max_length=255)
    # Each landlord may be referred by a Reseller. Nullable —
    # not every landlord comes through a referral.
    referred_by = models.ForeignKey(
        "partners.Reseller",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="referred_landlords",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.full_name


class OnboardingStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    SANDBOX_TESTING = "sandbox_testing", "Sandbox Testing"
    AWAITING_CHANNEL_APPROVAL = (
        "awaiting_channel_approval",
        "Awaiting FortPesa Channel Approval",
    )
    LIVE = "live", "Live"
    SUSPENDED = "suspended", "Suspended"


class LandlordFortPesaCredential(models.Model):
    """
    Strictly ONE landlord per FortPesa API key and channel ID.
    Secret fields are encrypted at rest via EncryptedSecretField, while
    `api_key_fingerprint` enforces database-level uniqueness so two
    landlords can never share the same FortPesa API key.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    landlord = models.OneToOneField(
        Landlord, on_delete=models.CASCADE, related_name="fortpesa_credential"
    )
    channel_id = models.PositiveIntegerField(
        unique=True,
        help_text="Unique FortPesa payment channel ID dedicated to this landlord.",
    )
    environment = models.CharField(
        max_length=10, choices=[("sandbox", "Sandbox"), ("live", "Live")], default="sandbox"
    )
    base_url = models.URLField(
        default="https://fortpesa.co.ke/api/v1",
        help_text="FortPesa API base URL (HTTPS enforced in production).",
    )
    api_key = EncryptedSecretField(
        help_text="Dedicated FortPesa API key (pb_live_...) — encrypted at rest."
    )
    api_key_fingerprint = models.CharField(
        max_length=64,
        unique=True,
        editable=False,
        help_text="HMAC-SHA256 fingerprint enforcing 1 landlord per FortPesa API key.",
    )
    webhook_secret = EncryptedSecretField(
        blank=True,
        help_text="FortPesa HMAC-SHA256 webhook signing secret — encrypted at rest.",
    )
    stk_enabled = models.BooleanField(default=True, help_text="Allow M-Pesa STK Push via FortPesa.")
    card_enabled = models.BooleanField(default=True, help_text="Allow Card checkout via FortPesa.")
    status = models.CharField(
        max_length=40, choices=OnboardingStatus.choices, default=OnboardingStatus.PENDING
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        super().clean()
        if not self.base_url.startswith("https://") and not settings.DEBUG:
            raise ValidationError({"base_url": "FortPesa base URL must use HTTPS in production."})
        fp = compute_credential_fingerprint(self.api_key)
        if not fp:
            raise ValidationError({"api_key": "A dedicated FortPesa API key is required."})
        conflict = (
            LandlordFortPesaCredential.objects.filter(api_key_fingerprint=fp)
            .exclude(pk=self.pk)
            .exists()
        )
        if conflict:
            raise ValidationError(
                {"api_key": "This FortPesa API key is already bound to another landlord. Enforce 1 landlord per key."}
            )
        self.api_key_fingerprint = fp

    def save(self, *args, **kwargs):
        self.api_key_fingerprint = compute_credential_fingerprint(self.api_key)
        self.full_clean()
        return super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.landlord.full_name} — Channel {self.channel_id} ({self.status})"


class LandlordWhatsAppCredential(models.Model):
    """
    Strictly ONE landlord per WhatsApp Business number & phone_number_id.
    Prevents cross-tenant message routing or webhook spoofing between
    landlord portfolios.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    landlord = models.OneToOneField(
        Landlord, on_delete=models.CASCADE, related_name="whatsapp_credential"
    )
    whatsapp_phone_number = models.CharField(
        max_length=20,
        unique=True,
        help_text="Dedicated E.164 WhatsApp number bound strictly to this landlord.",
    )
    environment = models.CharField(
        max_length=10, choices=[("sandbox", "Sandbox"), ("live", "Live")], default="sandbox"
    )
    access_token_secret_ref = models.CharField(
        max_length=255,
        help_text="Secrets-manager key path for the WhatsApp access token",
    )
    phone_number_id_secret_ref = models.CharField(
        max_length=255,
        unique=True,
        help_text="Unique secrets-manager key path for this landlord's WhatsApp phone_number_id.",
    )
    phone_number_id_fingerprint = models.CharField(
        max_length=64,
        unique=True,
        editable=False,
        blank=True,
        help_text="HMAC-SHA256 fingerprint enforcing 1 landlord per WhatsApp phone_number_id.",
    )
    status = models.CharField(
        max_length=40, choices=OnboardingStatus.choices, default=OnboardingStatus.PENDING
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        super().clean()
        if not self.whatsapp_phone_number.startswith("+"):
            raise ValidationError(
                {"whatsapp_phone_number": "WhatsApp number must be in E.164 format (e.g. +2547XXXXXXXX)."}
            )
        fp = compute_credential_fingerprint(self.phone_number_id_secret_ref)
        conflict = (
            LandlordWhatsAppCredential.objects.filter(phone_number_id_fingerprint=fp)
            .exclude(pk=self.pk)
            .exists()
        )
        if conflict:
            raise ValidationError(
                {"phone_number_id_secret_ref": "This WhatsApp phone_number_id is already assigned to another landlord."}
            )
        self.phone_number_id_fingerprint = fp

    def save(self, *args, **kwargs):
        self.phone_number_id_fingerprint = compute_credential_fingerprint(self.phone_number_id_secret_ref)
        self.full_clean()
        return super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.landlord.full_name} — {self.whatsapp_phone_number} ({self.status})"

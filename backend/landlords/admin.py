from django.contrib import admin
from unfold.admin import ModelAdmin

from credentials.admin_utils import SecretWidgetMixin

from .models import Landlord, LandlordFortPesaCredential, LandlordWhatsAppCredential, Organization


@admin.register(Organization)
class OrganizationAdmin(ModelAdmin):
    list_display = ("name", "created_at")
    search_fields = ("name",)


@admin.register(Landlord)
class LandlordAdmin(ModelAdmin):
    list_display = ("full_name", "organization", "referred_by", "created_at")
    list_filter = ("organization",)
    autocomplete_fields = ("organization", "user", "referred_by")
    search_fields = ("full_name",)


@admin.register(LandlordFortPesaCredential)
class LandlordFortPesaCredentialAdmin(SecretWidgetMixin, ModelAdmin):
    secret_fields = ("api_key", "webhook_secret")

    list_display = (
        "landlord",
        "channel_id",
        "short_fingerprint",
        "environment",
        "stk_enabled",
        "card_enabled",
        "status",
    )
    list_filter = ("environment", "status", "stk_enabled", "card_enabled")
    readonly_fields = ("api_key_fingerprint", "created_at", "updated_at")
    autocomplete_fields = ("landlord",)
    search_fields = ("channel_id", "landlord__full_name")

    @admin.display(description="Key Fingerprint")
    def short_fingerprint(self, obj):
        return f"{obj.api_key_fingerprint[:12]}…" if obj.api_key_fingerprint else "—"


@admin.register(LandlordWhatsAppCredential)
class LandlordWhatsAppCredentialAdmin(ModelAdmin):
    list_display = ("landlord", "whatsapp_phone_number", "environment", "status")
    list_filter = ("environment", "status")
    readonly_fields = ("phone_number_id_fingerprint", "created_at", "updated_at")
    autocomplete_fields = ("landlord",)
    search_fields = ("whatsapp_phone_number", "landlord__full_name")

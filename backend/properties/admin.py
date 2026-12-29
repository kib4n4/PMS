from django.contrib import admin
from unfold.admin import ModelAdmin, TabularInline

from .models import Property, Unit


class UnitInline(TabularInline):
    model = Unit
    extra = 0
    fields = ("label", "unit_type", "floor", "monthly_rent", "deposit_amount", "status")


@admin.register(Property)
class PropertyAdmin(ModelAdmin):
    list_display = ("name", "landlord", "created_at")
    list_filter = ("landlord",)
    inlines = [UnitInline]
    autocomplete_fields = ("landlord",)
    search_fields = ("name", "address")


@admin.register(Unit)
class UnitAdmin(ModelAdmin):
    list_display = ("label", "property", "unit_type", "floor", "monthly_rent", "status")
    list_filter = ("unit_type", "status")
    autocomplete_fields = ("property",)
    search_fields = ("label", "property__name")
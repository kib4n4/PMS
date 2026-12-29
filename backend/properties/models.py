# backend/properties/models.py

import uuid

from django.core.validators import MinValueValidator
from django.db import models


class UnitType(models.TextChoices):
    SINGLE_ROOM = "single_room", "Single Room"
    BEDSITTER = "bedsitter", "Bedsitter"
    STUDIO = "studio", "Studio"
    ONE_BEDROOM = "one_bedroom", "1 Bedroom"
    TWO_BEDROOM = "two_bedroom", "2 Bedroom"
    THREE_BEDROOM = "three_bedroom", "3 Bedroom"
    HOUSE = "house", "House / Villa"
    COMMERCIAL = "commercial", "Shop / Commercial"


class Property(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    landlord = models.ForeignKey(
        "landlords.Landlord", on_delete=models.CASCADE, related_name="properties"
    )
    name = models.CharField(max_length=255)
    address = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class UnitStatus(models.TextChoices):
    VACANT = "vacant", "Vacant"
    OCCUPIED = "occupied", "Occupied"
    MAINTENANCE = "maintenance", "Under Maintenance"


class Unit(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="units")
    label = models.CharField(max_length=50, help_text="e.g. 'BS-04', 'A3', 'House 12'")
    unit_type = models.CharField(
        max_length=24,
        choices=UnitType.choices,
        default=UnitType.ONE_BEDROOM,
        help_text="Covers bedsitters, studios, 1BR, 2BR, 3BR, single rooms, houses, and shops.",
    )
    monthly_rent = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        help_text="Standard monthly rent in KES.",
    )
    deposit_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        help_text="Refundable security deposit in KES.",
    )
    floor = models.CharField(max_length=32, blank=True, help_text="e.g. 'Ground', '1st', '2nd'")
    status = models.CharField(max_length=20, choices=UnitStatus.choices, default=UnitStatus.VACANT)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("property", "label")

    def __str__(self):
        return f"{self.property.name} — {self.label} ({self.get_unit_type_display()})"
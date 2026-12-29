# backend/properties/serializers.py

from rest_framework import serializers

from .models import Property, Unit


class UnitSerializer(serializers.ModelSerializer):
    unit_type_display = serializers.CharField(source="get_unit_type_display", read_only=True)

    class Meta:
        model = Unit
        fields = [
            "id",
            "label",
            "unit_type",
            "unit_type_display",
            "monthly_rent",
            "deposit_amount",
            "floor",
            "status",
        ]
        read_only_fields = fields


class PropertySerializer(serializers.ModelSerializer):
    units = UnitSerializer(many=True, read_only=True)

    class Meta:
        model = Property
        fields = ["id", "name", "address", "landlord", "units", "created_at"]
        read_only_fields = fields

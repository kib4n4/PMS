from datetime import date
from types import SimpleNamespace
from unittest.mock import patch

from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework import serializers

from accounts.models import Role, User
from landlords.models import Landlord, Organization
from properties.models import Property, Unit

from .models import Lease, LeaseStatus, Tenant
from .serializers import TenantOnboardSerializer


class TenantOnboardingIntegrityTests(TestCase):
    def setUp(self):
        user = User.objects.create_user(username="leasing-landlord", role=Role.LANDLORD)
        organization = Organization.objects.create(name="Leasing tests")
        self.landlord = Landlord.objects.create(
            user=user, organization=organization, full_name="Test Landlord"
        )
        property_record = Property.objects.create(landlord=self.landlord, name="Test Property")
        self.unit = Unit.objects.create(property=property_record, label="A1")

    def _serializer(self, **overrides):
        data = {
            "phone_number": "+254711222333",
            "full_name": "Test Tenant",
            "unit": str(self.unit.pk),
            "rent_amount": "1000.00",
            "billing_day": 1,
            "start_date": date.today().isoformat(),
        }
        data.update(overrides)
        return TenantOnboardSerializer(
            data=data,
            context={"request": SimpleNamespace(user=self.landlord.user)},
        )

    def test_negative_rent_and_deposit_are_rejected(self):
        rent_serializer = self._serializer(rent_amount="-1.00")
        deposit_serializer = self._serializer(deposit_amount="-1.00")

        self.assertFalse(rent_serializer.is_valid())
        self.assertFalse(deposit_serializer.is_valid())

    def test_active_lease_is_unique_per_unit(self):
        tenant_user = User.objects.create_user(
            username="existing-tenant", role=Role.TENANT, phone_number="+254711222334"
        )
        tenant = Tenant.objects.create(user=tenant_user, full_name="Existing Tenant")
        Lease.objects.create(
            unit=self.unit,
            tenant=tenant,
            rent_amount=1000,
            billing_day=1,
            start_date=date.today(),
            status=LeaseStatus.ACTIVE,
        )

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Lease.objects.create(
                    unit=self.unit,
                    tenant=tenant,
                    rent_amount=1000,
                    billing_day=1,
                    start_date=date.today(),
                    status=LeaseStatus.ACTIVE,
                )

    def test_failed_lease_insert_rolls_back_new_tenant_identity(self):
        serializer = self._serializer()
        self.assertTrue(serializer.is_valid(), serializer.errors)

        with patch("leasing.serializers.Lease.save", side_effect=IntegrityError("constraint race")):
            with self.assertRaises(serializers.ValidationError):
                serializer.save()

        self.assertFalse(User.objects.filter(phone_number="+254711222333").exists())
        self.assertFalse(Tenant.objects.filter(user__phone_number="+254711222333").exists())
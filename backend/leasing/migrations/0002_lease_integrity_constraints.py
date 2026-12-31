from django.db import migrations, models
from django.db.models import Q


class Migration(migrations.Migration):

    dependencies = [
        ("leasing", "0001_initial"),
    ]

    operations = [
        migrations.AddConstraint(
            model_name="lease",
            constraint=models.UniqueConstraint(
                fields=("unit",),
                condition=Q(status="active"),
                name="leasing_one_active_lease_unit",
            ),
        ),
        migrations.AddConstraint(
            model_name="lease",
            constraint=models.CheckConstraint(
                condition=Q(rent_amount__gte=0), name="lease_rent_nonnegative"
            ),
        ),
        migrations.AddConstraint(
            model_name="lease",
            constraint=models.CheckConstraint(
                condition=Q(deposit_amount__gte=0), name="lease_deposit_nonnegative"
            ),
        ),
    ]
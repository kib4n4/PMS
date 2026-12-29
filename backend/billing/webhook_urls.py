# backend/billing/webhook_urls.py

from django.urls import path

from . import webhook_views

urlpatterns = [
    path("fortpesa/callback/", webhook_views.fortpesa_callback, name="fortpesa-callback"),
]

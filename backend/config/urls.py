# backend/config/urls.py

from django.conf import settings
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView

from landlords.api_views import AdminSecurityScoreView


def healthz(request):
    return JsonResponse({"status": "ok", "env": settings.APP_ENV})


urlpatterns = [
    path('admin/', admin.site.urls),
    path('healthz/', healthz),
    path('accounts/', include('accounts.urls')),
    path('api/auth/', include('accounts.urls')),
    path('api/admin/security-score/', AdminSecurityScoreView.as_view(), name='admin-security-score'),
    path('api/', include('leasing.urls')),
    path('api/', include('billing.urls')),
    path('api/', include('partners.urls')),
    path('api/', include('taxes.urls')),
    path('api/', include('api_auth.urls')),
    path('api/', include('properties.urls')),
    path('api/', include('maintenance.urls')),
    path('api/', include('caretakers.urls')),
    path('api/', include('landlords.urls')),
    # Public webhooks — HMAC-verified & isolated for strict reverse-proxy limits.
    path('webhooks/', include('billing.webhook_urls')),
    path('webhooks/', include('messaging.webhook_urls')),
]

# Hide OpenAPI/Swagger documentation in production unless explicitly enabled.
if settings.ENABLE_PUBLIC_API_DOCS:
    urlpatterns += [
        path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
        path('api/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
        path('api/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),
    ]
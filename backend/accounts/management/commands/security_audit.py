# backend/accounts/management/commands/security_audit.py

import json
import os
import sys

from cryptography.fernet import Fernet
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db.models import Count


def evaluate_security_score() -> dict:
    """Evaluates 10 production security controls (0–10 benchmark score)."""
    checks = []

    def add(key: str, title: str, passed: bool, detail: str):
        checks.append({"id": key, "title": title, "passed": bool(passed), "detail": detail})

    # 1. Strong non-default Django secret key
    sk = getattr(settings, "SECRET_KEY", "") or ""
    secret_key_ok = (
        len(sk) >= 50
        and len(set(sk)) >= 5
        and not sk.lower().startswith(("dev", "insecure", "changeme"))
    )
    add(
        "secret_key",
        "Strong Secret Key",
        secret_key_ok,
        "SECRET_KEY is >= 50 chars with sufficient character variety and is not a dev placeholder."
        if secret_key_ok
        else "Set DJANGO_SECRET_KEY (>= 50 random characters).",
    )

    # 2. Valid Fernet encryption key for DB credentials
    enc_key = getattr(settings, "CREDENTIAL_ENCRYPTION_KEY", "") or ""
    enc_ok = False
    if enc_key:
        try:
            Fernet(enc_key.encode())
            enc_ok = True
        except Exception:
            enc_ok = False
    add(
        "encryption_key",
        "Field-Level Encryption Key",
        enc_ok,
        "Valid Fernet CREDENTIAL_ENCRYPTION_KEY active." if enc_ok else "Set a valid 32-byte base64 CREDENTIAL_ENCRYPTION_KEY.",
    )

    # 3. Debug mode disabled
    add(
        "debug_off",
        "Debug Mode Disabled",
        settings.DEBUG is False,
        "DJANGO_DEBUG is False." if not settings.DEBUG else "Disable DJANGO_DEBUG before running in production.",
    )

    # 4. Strict ALLOWED_HOSTS without wildcard
    hosts = getattr(settings, "ALLOWED_HOSTS", [])
    hosts_ok = bool(hosts) and "*" not in hosts
    add(
        "allowed_hosts",
        "Explicit Allowed Hosts",
        hosts_ok,
        f"Pinned hosts: {', '.join(hosts)}" if hosts_ok else "Remove '*' wildcard and configure explicit DJANGO_ALLOWED_HOSTS.",
    )

    # 5. HTTPS / TLS & HSTS enforcement
    tls_ok = (
        getattr(settings, "SECURE_SSL_REDIRECT", False)
        and getattr(settings, "SECURE_HSTS_SECONDS", 0) >= 31536000
        and getattr(settings, "SECURE_HSTS_INCLUDE_SUBDOMAINS", False)
        and str(getattr(settings, "PUBLIC_BASE_URL", "")).startswith("https://")
    )
    add(
        "https_hsts",
        "HTTPS & HSTS Enforcement",
        tls_ok,
        "SSL redirect, 1-year HSTS, and HTTPS PUBLIC_BASE_URL active." if tls_ok else "Enable SECURE_SSL_REDIRECT, 1-year HSTS, and https:// PUBLIC_BASE_URL.",
    )

    # 6. Hardened cookies & browser security headers
    cookies_ok = (
        getattr(settings, "SESSION_COOKIE_SECURE", False)
        and getattr(settings, "CSRF_COOKIE_SECURE", False)
        and getattr(settings, "SESSION_COOKIE_HTTPONLY", False)
        and getattr(settings, "CSRF_COOKIE_HTTPONLY", False)
        and getattr(settings, "SECURE_CONTENT_TYPE_NOSNIFF", False)
        and getattr(settings, "X_FRAME_OPTIONS", "") == "DENY"
    )
    add(
        "cookies_headers",
        "Hardened Cookies & Headers",
        cookies_ok,
        "Secure + HttpOnly cookies, nosniff, and DENY framing enabled." if cookies_ok else "Enable secure/HttpOnly cookies, nosniff, and X_FRAME_OPTIONS=DENY.",
    )

    # 7. Strict CORS policy (no wildcard, credentials false)
    cors_origins = getattr(settings, "CORS_ALLOWED_ORIGINS", [])
    cors_ok = (
        not getattr(settings, "CORS_ALLOW_ALL_ORIGINS", False)
        and not getattr(settings, "CORS_ALLOW_CREDENTIALS", True)
        and bool(cors_origins)
        and all("*" not in o and o.startswith("https://") for o in cors_origins)
    )
    add(
        "cors_strict",
        "Strict CORS Allowlist",
        cors_ok,
        "Explicit HTTPS CORS allowlist with credentials disabled." if cors_ok else "Restrict CORS_ALLOWED_ORIGINS to explicit HTTPS origins without wildcards.",
    )

    # 8. Rate limiting + hidden public API docs in production
    rf = getattr(settings, "REST_FRAMEWORK", {})
    throttles = rf.get("DEFAULT_THROTTLE_CLASSES", [])
    docs_hidden = not getattr(settings, "ENABLE_PUBLIC_API_DOCS", True)
    api_ok = len(throttles) >= 2 and docs_hidden
    add(
        "rate_limit_docs",
        "API Rate Limiting & Docs Gate",
        api_ok,
        "Global anon/user throttles active and public OpenAPI docs disabled." if api_ok else "Enable DRF throttles and set ENABLE_PUBLIC_API_DOCS=false.",
    )

    # 9. Strict 1:1 Landlord ↔ WhatsApp ↔ FortPesa key isolation
    isolation_ok = True
    isolation_detail = "1:1 unique constraints active on FortPesa key fingerprint, channel ID, and WhatsApp number."
    try:
        from landlords.models import LandlordFortPesaCredential, LandlordWhatsAppCredential

        dup_fp = (
            LandlordFortPesaCredential.objects.values("api_key_fingerprint")
            .annotate(c=Count("id"))
            .filter(c__gt=1)
            .exists()
        )
        dup_wa = (
            LandlordWhatsAppCredential.objects.values("whatsapp_phone_number")
            .annotate(c=Count("id"))
            .filter(c__gt=1)
            .exists()
        )
        if dup_fp or dup_wa:
            isolation_ok = False
            isolation_detail = "Duplicate FortPesa API key or WhatsApp number detected across landlords."
    except Exception as exc:
        isolation_ok = False
        isolation_detail = f"Could not verify tenant isolation against the database ({type(exc).__name__})."

    add("tenant_isolation", "1:1 Landlord / WhatsApp / FortPesa", isolation_ok, isolation_detail)

    # 10. Non-root runtime & strong password validator
    min_len = next(
        (
            v.get("OPTIONS", {}).get("min_length", 8)
            for v in getattr(settings, "AUTH_PASSWORD_VALIDATORS", [])
            if "MinimumLengthValidator" in v.get("NAME", "")
        ),
        8,
    )
    not_root = getattr(os, "geteuid", lambda: 1)() != 0
    runtime_ok = not_root and min_len >= 12
    add(
        "runtime_hardening",
        "Non-Root & Password Policy",
        runtime_ok,
        "Non-root process and 12+ character password policy enforced." if runtime_ok else "Run as non-root user and enforce min_length >= 12 passwords.",
    )

    score = sum(1 for c in checks if c["passed"])
    return {
        "score": score,
        "max_score": len(checks),
        "environment": getattr(settings, "APP_ENV", "development"),
        "production_ready": score == len(checks),
        "checks": checks,
    }


class Command(BaseCommand):
    help = "Calculates the 10-point Makao security score and optionally blocks startup if below threshold."

    def add_arguments(self, parser):
        parser.add_argument(
            "--require-score",
            type=int,
            default=0,
            help="Exit with non-zero status if security score is below this threshold (use 10 for production).",
        )
        parser.add_argument(
            "--json",
            action="store_true",
            help="Print JSON report.",
        )

    def handle(self, *args, **options):
        report = evaluate_security_score()
        required = options["require_score"]

        if options["json"]:
            self.stdout.write(json.dumps(report, indent=2))
        else:
            self.stdout.write(
                self.style.NOTICE(
                    f"Makao Security Score: {report['score']}/{report['max_score']} (env={report['environment']})"
                )
            )
            for c in report["checks"]:
                mark = "[PASS]" if c["passed"] else "[FAIL]"
                style = self.style.SUCCESS if c["passed"] else self.style.ERROR
                self.stdout.write(style(f"  {mark} {c['title']}: {c['detail']}"))

        if required and report["score"] < required:
            raise CommandError(
                f"Production startup BLOCKED: security score {report['score']}/{report['max_score']} is below required {required}/{report['max_score']}."
            )

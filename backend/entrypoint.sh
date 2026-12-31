#!/bin/sh
set -e

APP_ENV="${APP_ENV:-development}"
SECURITY_MIN_SCORE="${SECURITY_MIN_SCORE:-10}"

if [ "$APP_ENV" = "production" ]; then
  echo "[security-gate] Running mandatory ${SECURITY_MIN_SCORE}/10 startup security audit..."
  python manage.py security_audit --require-score "$SECURITY_MIN_SCORE"
else
  echo "[security-gate] Development mode — printing advisory security score..."
  python manage.py security_audit || true
fi

exec "$@"

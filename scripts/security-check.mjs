#!/usr/bin/env node
// scripts/security-check.mjs
// Zero-dependency startup security-score gate (0-10 benchmark).
// Blocks production startup (exit 1) when APP_ENV=production and score < SECURITY_MIN_SCORE.

const env = (process.env.APP_ENV || "development").trim().toLowerCase();
const isProd = env === "production";
const minScore = Number(process.env.SECURITY_MIN_SCORE || (isProd ? 10 : 0));

const checks = [];
function add(id, title, passed, detail) {
  checks.push({ id, title, passed: Boolean(passed), detail });
}

// 1. Session secret strength
const sessionSecret = process.env.SESSION_SECRET || "";
add(
  "session_secret",
  "Strong Session Signing Secret",
  !isProd || (sessionSecret.length >= 32 && !/^(dev|insecure|changeme)/i.test(sessionSecret)),
  isProd ? "SESSION_SECRET must be >= 32 random chars in production." : "Dev mode uses ephemeral in-memory random secret.",
);

// 2. Django secret key
const djangoSecret = process.env.DJANGO_SECRET_KEY || "";
add(
  "django_secret",
  "Django Secret Key",
  !isProd || (djangoSecret.length >= 50 && new Set(djangoSecret).size >= 5 && !/^(dev|insecure|changeme)/i.test(djangoSecret)),
  isProd ? "DJANGO_SECRET_KEY must be >= 50 random chars." : "Advisory check in development.",
);

// 3. Encryption key for stored credentials
const encKey = process.env.CREDENTIAL_ENCRYPTION_KEY || "";
add(
  "encryption_key",
  "Credential Encryption Key",
  !isProd || encKey.length >= 40,
  isProd ? "CREDENTIAL_ENCRYPTION_KEY (Fernet 32-byte base64) required." : "Advisory check in development.",
);

// 4. Debug disabled in production
const debugFlag = (process.env.DJANGO_DEBUG || (isProd ? "false" : "true")).toLowerCase() === "true";
add(
  "debug_off",
  "Debug Mode Disabled",
  !isProd || !debugFlag,
  !debugFlag ? "DJANGO_DEBUG is disabled." : "Disable DJANGO_DEBUG for production.",
);

// 5. Explicit HTTPS public base URL
const publicUrl = process.env.PUBLIC_BASE_URL || "";
add(
  "https_public_url",
  "HTTPS Public Origin",
  !isProd || publicUrl.startsWith("https://"),
  publicUrl.startsWith("https://") ? `Using ${publicUrl}` : "Set PUBLIC_BASE_URL to an https:// domain.",
);

// 6. Strict ALLOWED_HOSTS (no wildcard)
const allowedHosts = (process.env.DJANGO_ALLOWED_HOSTS || "").split(",").map((s) => s.trim()).filter(Boolean);
add(
  "allowed_hosts",
  "Explicit Allowed Hosts",
  !isProd || (allowedHosts.length > 0 && !allowedHosts.includes("*")),
  "Wildcard host '*' is forbidden in production.",
);

// 7. Strict HTTPS CORS origins
const corsOrigins = (process.env.CORS_ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
add(
  "cors_strict",
  "Strict HTTPS CORS Allowlist",
  !isProd || (corsOrigins.length > 0 && corsOrigins.every((o) => o.startsWith("https://") && !o.includes("*"))),
  "CORS origins must be explicit HTTPS domains without wildcards.",
);

// 8. FortPesa webhook signing secret present
const fpWebhookSecret = process.env.FORTPESA_WEBHOOK_SECRET || "";
add(
  "fortpesa_webhook_hmac",
  "FortPesa Webhook HMAC Secret",
  !isProd || fpWebhookSecret.length >= 24,
  isProd ? "FORTPESA_WEBHOOK_SECRET (>= 24 chars) required for fail-closed callbacks." : "Advisory check in development.",
);

// 9. Database & Redis credentials set (no empty/default passwords)
const pgPassword = process.env.POSTGRES_PASSWORD || "";
const redisPassword = process.env.REDIS_PASSWORD || "";
add(
  "infra_passwords",
  "Database & Redis Passwords",
  !isProd || (pgPassword.length >= 16 && redisPassword.length >= 16 && !/^(pms|postgres|password)$/i.test(pgPassword)),
  isProd ? "Strong POSTGRES_PASSWORD and REDIS_PASSWORD (>= 16 chars) required." : "Advisory check in development.",
);

// 10. Non-root runtime & public API docs disabled
const docsEnabled = (process.env.ENABLE_PUBLIC_API_DOCS || (isProd ? "false" : "true")).toLowerCase() === "true";
const isRoot = typeof process.getuid === "function" && process.getuid() === 0;
add(
  "runtime_isolation",
  "Non-Root & Hidden Docs",
  !isProd || (!docsEnabled && !isRoot),
  isRoot ? "Container must run as a non-root user." : docsEnabled ? "Set ENABLE_PUBLIC_API_DOCS=false in production." : "Non-root user and hidden OpenAPI docs verified.",
);

const score = checks.filter((c) => c.passed).length;
const maxScore = checks.length;

console.log(`[security-gate] Makao Startup Security Score: ${score}/${maxScore} (APP_ENV=${env})`);
for (const c of checks) {
  console.log(`  [${c.passed ? "PASS" : "FAIL"}] ${c.title}: ${c.detail}`);
}

if (isProd && score < minScore) {
  console.error(`[security-gate] BLOCKED: score ${score}/${maxScore} is below required ${minScore}/${maxScore} for production startup.`);
  process.exit(1);
}

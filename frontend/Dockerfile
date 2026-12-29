# frontend/Dockerfile — multi-stage Dockerfile for local dev AND production
# Build context is the workspace root (`.`) so `bun.lock` and workspace
# scripts (including the startup security gate) are cleanly available.

FROM oven/bun:1.2-slim AS deps
WORKDIR /app
COPY package.json bun.lock ./
COPY frontend/package.json ./frontend/package.json
RUN bun install --frozen-lockfile

# ---- dev target: hot-reload local development server ----
FROM oven/bun:1.2-slim AS dev
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
WORKDIR /app/frontend
ENV NODE_ENV=development \
    PORT=3000 \
    HOSTNAME=0.0.0.0
EXPOSE 3000
CMD ["bun", "run", "dev"]

# ---- builder target: production standalone Next.js build ----
FROM node:22-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY frontend ./frontend
COPY scripts ./scripts
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run --workspace=pms-frontend build

# ---- runner target: minimal non-root production image ----
FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN groupadd -r nodejs && useradd -r -g nodejs -m nextjs

COPY --from=builder --chown=nextjs:nodejs /app/frontend/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/frontend/.next/static ./frontend/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/frontend/public ./frontend/public
COPY --from=builder --chown=nextjs:nodejs /app/scripts/security-check.mjs ./scripts/security-check.mjs

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD node -e "fetch('http://localhost:3000/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Run 10/10 startup security gate in production before booting server.js
CMD ["sh", "-c", "node ./scripts/security-check.mjs && exec node ./frontend/server.js"]

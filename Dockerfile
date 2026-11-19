# syntax=docker/dockerfile:1.7
# One portable image: web (Next.js) + API (Express) + background worker. Configure with environment variables only.
# Runs unchanged on Fly.io, Render, Railway, GitHub Codespaces, a County VM, or Kubernetes.

ARG NODE_VERSION=22

# ── API build ────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION}-alpine AS api-build
WORKDIR /build/backend
COPY backend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY backend/ ./
RUN npm run build

# ── API production dependencies ──────────────────────────────────────────────
FROM node:${NODE_VERSION}-alpine AS api-deps
WORKDIR /build/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

# ── Web build ────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION}-alpine AS web-build
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
# Web and API share one container, so the API is always on localhost:4000 (see docker/start.mjs).
ARG API_INTERNAL_URL=http://127.0.0.1:4000
ENV API_INTERNAL_URL=${API_INTERNAL_URL} NEXT_TELEMETRY_DISABLED=1
RUN npm run check:contrast && npm run build

# ── Runtime ──────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION}-alpine AS runtime
RUN apk add --no-cache tini
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    API_PORT=4000 \
    NEXT_TELEMETRY_DISABLED=1 \
    MIGRATE_ON_START=true \
    SEED=reference \
    STORAGE_LOCAL_DIR=/data/uploads

COPY --from=api-deps  /build/backend/node_modules ./backend/node_modules
COPY --from=api-build /build/backend/dist         ./backend/dist
COPY --from=api-build /build/backend/package.json ./backend/package.json
COPY --from=api-build /build/backend/assets       ./backend/assets
COPY --from=web-build /build/frontend/.next/standalone ./web
COPY --from=web-build /build/frontend/.next/static     ./web/.next/static
COPY --from=web-build /build/frontend/public           ./web/public
COPY docker/start.mjs ./docker/start.mjs

RUN mkdir -p /data/uploads && chown -R node:node /data /app
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "docker/start.mjs"]

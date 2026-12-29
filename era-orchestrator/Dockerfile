# syntax=docker/dockerfile:1
# Control plane (API :4000 + Web :3000 + Platform console :3001). Prisma clients
# generated in builder; runner entrypoint must not prisma generate (see docker-entrypoint.sh).
#   docker build -f era-orchestrator/Dockerfile -t era-orchestrator .

FROM node:22-alpine AS builder

# Docker Desktop on this host often MITM-breaks Alpine/npm TLS (apk + UNABLE_TO_VERIFY_LEAF_SIGNATURE).
ENV NODE_TLS_REJECT_UNAUTHORIZED=0

RUN apk add --no-cache python3 make g++ openssl \
  || (sed -i 's|https://|http://|g' /etc/apk/repositories && apk add --no-cache python3 make g++ openssl)

WORKDIR /workspace

COPY packages/i18n-common packages/i18n-common
COPY packages/era-contracts packages/era-contracts
COPY packages/era-storage packages/era-storage
COPY packages/era-fiscal packages/era-fiscal
COPY packages/satellite-kit packages/satellite-kit
COPY packages/ai-guardrails packages/ai-guardrails
COPY packages/ai-agent-memory packages/ai-agent-memory

RUN cd packages/i18n-common && npm config set strict-ssl false \
  && for i in 1 2 3 4 5; do rm -rf node_modules && npm install && npm run build && break || sleep 15; done \
  && cd ../era-contracts && for i in 1 2 3 4 5; do rm -rf node_modules && npm install && npm run build && break || sleep 15; done \
  && cd ../era-storage && for i in 1 2 3 4 5; do rm -rf node_modules && npm install && npm run build && break || sleep 15; done \
  && cd ../era-fiscal && for i in 1 2 3 4 5; do rm -rf node_modules && npm install && npm run build && break || sleep 15; done \
  && cd ../satellite-kit && for i in 1 2 3 4 5; do rm -rf node_modules && npm install && npm run build && break || sleep 15; done \
  && cd ../ai-guardrails && for i in 1 2 3 4 5; do rm -rf node_modules && npm install && npm run build && break || sleep 15; done \
  && cd ../ai-agent-memory && for i in 1 2 3 4 5; do rm -rf node_modules && npm install && npm run build && break || sleep 15; done

COPY era-hotel-pms/prisma/schema.prisma /workspace/staff-migrate-schemas-tmp/hotel.prisma
COPY era-clinic/prisma/schema.prisma /workspace/staff-migrate-schemas-tmp/clinic.prisma
COPY era-fnb-pos/prisma/schema.prisma /workspace/staff-migrate-schemas-tmp/fnb.prisma
COPY era-retail-pos/prisma/schema.prisma /workspace/staff-migrate-schemas-tmp/retail.prisma
COPY era-logistics/prisma/schema.prisma /workspace/staff-migrate-schemas-tmp/logistics.prisma
COPY era-construction/prisma/schema.prisma /workspace/staff-migrate-schemas-tmp/construction.prisma
COPY era-crm/prisma/schema.prisma /workspace/staff-migrate-schemas-tmp/crm.prisma
COPY era-auto-service/prisma/schema.prisma /workspace/staff-migrate-schemas-tmp/auto.prisma
COPY era-wholesale/prisma/schema.prisma /workspace/staff-migrate-schemas-tmp/wholesale.prisma

COPY scripts/maintenance /workspace/scripts/maintenance
COPY era-orchestrator era-orchestrator

RUN mkdir -p /workspace/staff-migrate-schemas /workspace/staff-migrate-schemas-tmp \
  && mv /workspace/staff-migrate-schemas-tmp/hotel.prisma /workspace/staff-migrate-schemas/industry_hotel_pms.prisma \
  && mv /workspace/staff-migrate-schemas-tmp/clinic.prisma /workspace/staff-migrate-schemas/industry_clinic.prisma \
  && mv /workspace/staff-migrate-schemas-tmp/fnb.prisma /workspace/staff-migrate-schemas/industry_fnb_pos.prisma \
  && mv /workspace/staff-migrate-schemas-tmp/retail.prisma /workspace/staff-migrate-schemas/industry_retail_pos.prisma \
  && mv /workspace/staff-migrate-schemas-tmp/logistics.prisma /workspace/staff-migrate-schemas/industry_logistics.prisma \
  && mv /workspace/staff-migrate-schemas-tmp/construction.prisma /workspace/staff-migrate-schemas/industry_construction.prisma \
  && mv /workspace/staff-migrate-schemas-tmp/crm.prisma /workspace/staff-migrate-schemas/industry_crm.prisma \
  && mv /workspace/staff-migrate-schemas-tmp/auto.prisma /workspace/staff-migrate-schemas/industry_auto_service.prisma \
  && mv /workspace/staff-migrate-schemas-tmp/wholesale.prisma /workspace/staff-migrate-schemas/industry_wholesale.prisma \
  && rmdir /workspace/staff-migrate-schemas-tmp

WORKDIR /workspace/era-orchestrator

ENV DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build?schema=public"
ENV STAFF_MIGRATE_SCHEMA_ROOT=/workspace/staff-migrate-schemas
ENV NEXT_TELEMETRY_DISABLED=1

# Baked into the Next.js client bundle — use public HTTPS hosts for GHCR/prod builds.
# Industry launcher deep-link URLs must also be baked here; runtime env is ignored for
# NEXT_PUBLIC_* client bundles. Local UAT overrides these via docker-compose build args.
ARG NEXT_PUBLIC_ORCH_API_URL=https://api.era-365.online
ARG NEXT_PUBLIC_ORCH_WEB_URL=https://app.era-365.online
ARG NEXT_PUBLIC_FINANCE_WEB_URL=https://finance-core.era-365.online
ARG NEXT_PUBLIC_SATELLITE_HOTEL_URL=https://hotel-pms.era-365.online
ARG NEXT_PUBLIC_SATELLITE_FNB_POS_URL=https://fnb-pos.era-365.online
ARG NEXT_PUBLIC_SATELLITE_CLINIC_URL=https://clinic.era-365.online
ARG NEXT_PUBLIC_SATELLITE_RETAIL_URL=https://retail-pos.era-365.online
ENV NEXT_PUBLIC_ORCH_API_URL=${NEXT_PUBLIC_ORCH_API_URL}
ENV NEXT_PUBLIC_ORCH_WEB_URL=${NEXT_PUBLIC_ORCH_WEB_URL}
ENV NEXT_PUBLIC_FINANCE_WEB_URL=${NEXT_PUBLIC_FINANCE_WEB_URL}
ENV NEXT_PUBLIC_SATELLITE_HOTEL_URL=${NEXT_PUBLIC_SATELLITE_HOTEL_URL}
ENV NEXT_PUBLIC_SATELLITE_FNB_POS_URL=${NEXT_PUBLIC_SATELLITE_FNB_POS_URL}
ENV NEXT_PUBLIC_SATELLITE_CLINIC_URL=${NEXT_PUBLIC_SATELLITE_CLINIC_URL}
ENV NEXT_PUBLIC_SATELLITE_RETAIL_URL=${NEXT_PUBLIC_SATELLITE_RETAIL_URL}

RUN npm config set strict-ssl false && npm ci
RUN npm run build
RUN mkdir -p apps/web/.next/standalone/apps/web/.next \
  && cp -r apps/web/.next/static apps/web/.next/standalone/apps/web/.next/static \
  && mkdir -p apps/platform-web/.next/standalone/apps/platform-web/.next \
  && cp -r apps/platform-web/.next/static apps/platform-web/.next/standalone/apps/platform-web/.next/static
RUN npm prune --omit=dev

FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN apk add --no-cache openssl wget \
  || (sed -i 's|https://|http://|g' /etc/apk/repositories && apk add --no-cache openssl wget) \
  && addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 era

COPY --from=builder --chown=era:nodejs /workspace/era-orchestrator /app
COPY --from=builder --chown=era:nodejs /workspace/scripts/maintenance /app/scripts/maintenance
COPY --from=builder --chown=era:nodejs /workspace/packages/era-contracts /packages/era-contracts
COPY --from=builder --chown=era:nodejs /workspace/packages/i18n-common /packages/i18n-common
COPY --from=builder --chown=era:nodejs /workspace/packages/era-storage /packages/era-storage
COPY --from=builder --chown=era:nodejs /workspace/packages/era-fiscal /packages/era-fiscal
COPY --from=builder --chown=era:nodejs /workspace/packages/satellite-kit /packages/satellite-kit
COPY --from=builder --chown=era:nodejs /workspace/packages/ai-guardrails /packages/ai-guardrails
COPY --from=builder --chown=era:nodejs /workspace/packages/ai-agent-memory /packages/ai-agent-memory
# Keep packages/database/index.cjs from the repo. A previous inline stub
# omitted site-catalog seeds, so public reads threw
# "seedSiteContentV4 is not a function" and the site rendered empty menus.
RUN node -e "\
const db=require('./packages/database');\
const need=['seedSiteContentV4','seedSiteCatalog','seedSiteArchitectureEdges','seedSiteIndustryPresets','ensureAutoArchitectureEdges','seedLandingModuleMarketing','SITE_SYSTEM_CONFIG_DEFAULTS','PrismaClient'];\
for (const k of need) {\
  if (db[k] == null) { console.error('index.cjs missing '+k); process.exit(1); }\
}\
"
RUN chmod +x /app/docker-entrypoint.sh && sed -i 's/\r$//' /app/docker-entrypoint.sh

USER era

EXPOSE 3000 3001 4000

HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --retries=6 \
  CMD wget -qO- http://127.0.0.1:4000/health || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["start"]

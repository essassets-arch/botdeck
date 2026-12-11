FROM node:22-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/api/package.json ./apps/api/package.json
COPY apps/website/package.json ./apps/website/package.json
COPY apps/dashboard/package.json ./apps/dashboard/package.json
COPY apps/admin/package.json ./apps/admin/package.json
COPY workers/broadcast-worker/package.json ./workers/broadcast-worker/package.json
COPY workers/membership-worker/package.json ./workers/membership-worker/package.json

RUN npm install --no-audit --no-fund
COPY apps/website ./apps/website

ENV NODE_ENV=production
RUN npm run build --workspace=@botdeck/shared-types \
 && npm run build --workspace=@botdeck/validation \
 && npm run build --workspace=@botdeck/ui \
 && npm run build --workspace=@botdeck/website

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

COPY --from=builder /app/apps/website/.next/standalone ./
COPY --from=builder /app/apps/website/.next/static ./apps/website/.next/static
COPY --from=builder /app/apps/website/public ./apps/website/public

EXPOSE 3000
CMD ["node", "apps/website/server.js"]

FROM node:22-alpine AS builder
RUN apk add --no-cache openssl
WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY prisma ./prisma
COPY packages ./packages
COPY apps/api/package.json ./apps/api/package.json
COPY apps/website/package.json ./apps/website/package.json
COPY apps/dashboard/package.json ./apps/dashboard/package.json
COPY apps/admin/package.json ./apps/admin/package.json
COPY workers/broadcast-worker/package.json ./workers/broadcast-worker/package.json
COPY workers/membership-worker/package.json ./workers/membership-worker/package.json

RUN npm install --no-audit --no-fund
COPY workers/membership-worker ./workers/membership-worker

RUN npx prisma generate --schema=prisma/schema.prisma
RUN npm run build --workspace=@botdeck/configuration \
 && npm run build --workspace=@botdeck/membership-worker

FROM node:22-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/configuration/package.json ./packages/configuration/package.json
COPY --from=builder /app/packages/configuration/dist ./packages/configuration/dist
COPY --from=builder /app/workers/membership-worker/package.json ./workers/membership-worker/package.json
COPY --from=builder /app/workers/membership-worker/dist ./workers/membership-worker/dist

CMD ["node", "workers/membership-worker/dist/index.js"]

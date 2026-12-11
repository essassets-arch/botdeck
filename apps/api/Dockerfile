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
COPY apps/api ./apps/api

RUN npx prisma generate --schema=prisma/schema.prisma
RUN npm run build --workspace=@botdeck/shared-types \
 && npm run build --workspace=@botdeck/configuration \
 && npm run build --workspace=@botdeck/validation \
 && npm run build --workspace=@botdeck/api

FROM node:22-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/packages/shared-types/package.json ./packages/shared-types/package.json
COPY --from=builder /app/packages/shared-types/dist ./packages/shared-types/dist
COPY --from=builder /app/packages/configuration/package.json ./packages/configuration/package.json
COPY --from=builder /app/packages/configuration/dist ./packages/configuration/dist
COPY --from=builder /app/packages/validation/package.json ./packages/validation/package.json
COPY --from=builder /app/packages/validation/dist ./packages/validation/dist
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder /app/apps/api/dist ./apps/api/dist

EXPOSE 4000
CMD ["sh", "-c", "npx prisma db push --schema=prisma/schema.prisma --skip-generate && npx tsx prisma/seed.ts && node apps/api/dist/main.js"]

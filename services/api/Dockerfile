FROM node:22-alpine AS deps
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY services/api/package.json services/api/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile --filter @judolhunter/api...

FROM node:22-alpine AS runner
WORKDIR /repo
ENV NODE_ENV=production
RUN corepack enable
COPY --from=deps /repo/node_modules ./node_modules
COPY --from=deps /repo/services/api/node_modules ./services/api/node_modules
COPY package.json pnpm-workspace.yaml ./
COPY services/api ./services/api
COPY packages/shared ./packages/shared
WORKDIR /repo/services/api
RUN pnpm exec prisma generate && pnpm build
EXPOSE 4000
CMD ["sh", "-c", "pnpm exec prisma db push && node dist/src/main.js"]

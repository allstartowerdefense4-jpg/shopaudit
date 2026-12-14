FROM mcr.microsoft.com/playwright:v1.58.0-noble AS base
WORKDIR /app

RUN corepack enable || npm install -g pnpm@10

FROM base AS builder
COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/cli/package.json packages/cli/package.json
COPY apps/web/package.json apps/web/package.json

RUN pnpm install

COPY . .
RUN pnpm build

FROM base AS runner
ENV NODE_ENV=production
WORKDIR /app

COPY --from=builder /app ./

EXPOSE 3000
CMD ["pnpm", "--filter", "@shopaudit/web", "start"]

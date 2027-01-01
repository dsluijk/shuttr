# Build Stage 1
FROM node:24-alpine AS build
WORKDIR /app

RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm i --frozen-lockfile

COPY . ./
RUN pnpm run build

# Build Stage 2
FROM node:24-alpine
WORKDIR /app

COPY ./drizzle.config.ts ./
COPY ./server/database/migrations ./server/database/migrations
COPY --from=build /app/.output/ ./

# Default location for the `file` storage type, writable by the node user.
RUN mkdir storage && chown node:node storage

ENV PORT=8080
ENV HOST=0.0.0.0

USER node
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -q --spider "http://127.0.0.1:${PORT}/api/health" || exit 1

CMD ["node", "./server/index.mjs"]

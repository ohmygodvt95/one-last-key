# syntax=docker/dockerfile:1
# Builds the web vault and serves it with Caddy (TLS + reverse proxy). Context: repository root.
FROM node:22-alpine AS build
WORKDIR /app
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps/web ./apps/web
RUN pnpm install --frozen-lockfile --filter "web..."
RUN pnpm --filter web build
# The extension is not in this image: the site links to it on the Chrome Web Store (apps/web/src/links.ts).

FROM caddy:2.10-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/web/dist /srv

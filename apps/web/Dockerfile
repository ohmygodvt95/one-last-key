# syntax=docker/dockerfile:1
# Builds the web vault (and the extension zip it offers) and serves it with Caddy (TLS + reverse proxy). Context: repository root.
FROM node:22-alpine AS build
WORKDIR /app
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps/web ./apps/web
COPY apps/extension ./apps/extension
RUN pnpm install --frozen-lockfile --filter "web..." --filter "extension..."
RUN pnpm --filter web build
# The browser extension as a zip file, which the site itself offers for download
# (apps/web/src/links.ts): there is no other public place to get it from.
RUN apk add --no-cache zip \
 && pnpm --filter extension build \
 && mkdir -p apps/web/dist/downloads \
 && (cd apps/extension/dist && zip -qr ../../web/dist/downloads/one-last-key-extension.zip .)

FROM caddy:2.10-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/web/dist /srv

FROM node:24.14.1-alpine AS base
WORKDIR /app
ENV NODE_ENV=production
LABEL org.opencontainers.image.title="brevly-server" \
      org.opencontainers.image.description="Brev.ly API (Fastify + Drizzle + Postgres)" \
      org.opencontainers.image.source="https://github.com/BrunoRaposoo/ftr-brevly"

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --include=dev --ignore-scripts

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && npm ci --omit=dev --ignore-scripts

FROM base AS release
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/package.json ./package.json
EXPOSE 3333
HEALTHCHECK CMD wget -qO- http://127.0.0.1:3333/health || exit 1
USER node
CMD ["node", "dist/server.js"]

FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && apt-get clean
COPY package.json package-lock.json ./
COPY frontend/package.json frontend/package.json
COPY backend/package.json backend/package.json
RUN npm ci --workspace backend --include-workspace-root
COPY backend backend
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm run db:generate
RUN npm run build -w backend
RUN npm prune --omit=dev --workspace backend --include-workspace-root

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && apt-get clean
ENV NODE_ENV=production
COPY --from=build --chown=node:node /app/package*.json ./
COPY --from=build --chown=node:node /app/frontend/package.json frontend/package.json
COPY --from=build --chown=node:node /app/backend/package.json backend/package.json
COPY --from=build --chown=node:node /app/backend/dist backend/dist
COPY --from=build --chown=node:node /app/backend/prisma backend/prisma
COPY --from=build --chown=node:node /app/backend/prisma.config.ts backend/prisma.config.ts
COPY --from=build --chown=node:node /app/node_modules node_modules
USER node
WORKDIR /app/backend
EXPOSE 4000
CMD ["node", "dist/server.js"]

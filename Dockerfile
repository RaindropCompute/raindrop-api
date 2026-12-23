FROM node:22.23.4-bookworm-slim@sha256:5ec23b7c622b00547753bc6ffd78085dd868a68aeb41c8e0a1418f033e13d96d AS base
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

FROM base AS build
RUN corepack enable
WORKDIR /opt/api
COPY .yarn .yarn
COPY .yarnrc.yml package.json yarn.lock ./
RUN yarn --immutable
COPY . .
RUN yarn prisma generate \
    && yarn build \
    && yarn workspaces focus --production

FROM base AS runtime
# The service only runs node; keep the package-manager toolchain out of production.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-* \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
             /usr/local/bin/yarn /usr/local/bin/yarnpkg
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /opt/api
COPY --from=build /opt/api/package.json ./
COPY --from=build /opt/api/node_modules ./node_modules
COPY --from=build /opt/api/dist ./dist
ENTRYPOINT ["node", "dist/index.js"]

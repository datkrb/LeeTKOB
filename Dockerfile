# The LeeTKOB server and the judge worker (same image, different command).
# The worker also needs the docker CLI: it starts one sandbox container per test run on the
# host's engine. The sandbox itself (Dockerfile.sandbox) gets no socket, no mount, no env.
FROM node:22-alpine

RUN apk add --no-cache docker-cli tini

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY src ./src
COPY public ./public
COPY load/accounts.mjs ./load/accounts.mjs
ARG BUILD_SHA=development
ENV BUILD_SHA=$BUILD_SHA

ENV NODE_ENV=production DB_PATH=/data/leetkob.db PORT=3007
EXPOSE 3007
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "src/server.js"]

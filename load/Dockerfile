FROM node:22-alpine
WORKDIR /runner
COPY --chown=node:node *.mjs ./
COPY --chown=node:node fixtures/ ./fixtures/
USER node
CMD ["node","run.mjs"]

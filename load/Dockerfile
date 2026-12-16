FROM node:22-alpine
WORKDIR /runner
COPY *.mjs ./
COPY fixtures/ ./fixtures/
USER node
CMD ["node","run.mjs"]

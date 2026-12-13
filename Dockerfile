FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node . .
RUN node scripts/build.mjs && mkdir -p /app/var && chown node:node /app/var
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173 SETU_STATIC=dist SETU_DB=/app/var/setu.sqlite
USER node
EXPOSE 4173
CMD ["node", "server.mjs"]

FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app/server

COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --chown=node:node server/ ./
RUN mkdir -p uploads && chown -R node:node /app/server

USER node
EXPOSE 3000

CMD ["sh", "-c", "node scripts/migrate.js && exec npm start"]

FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node . .
USER node
EXPOSE 3500
CMD ["node", "server.mjs"]

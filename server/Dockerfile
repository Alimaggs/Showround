# The publishing server. Built from the repository root, because it uses the
# player and tour format in /src as well as what is in /server:
#
#   Dockerfile path   server/Dockerfile
#   Docker context    .
#
FROM node:22-alpine
WORKDIR /app

# /src is written as ES modules, which Node only knows from a package.json.
RUN echo '{"type":"module"}' > package.json

COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev

COPY server/*.js ./server/
COPY src/export-player.js src/pin-icons.js src/pin-colors.js src/tour-format.js ./src/

ENV NODE_ENV=production
USER node
CMD ["node", "server/index.js"]

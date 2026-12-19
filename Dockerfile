# Async backend (server.js) as a container image - used by Railway (railway.json).
# The static site itself is deployed to S3 by .github/workflows/deploy-s3.yml; this image is
# only the Node API + WebSocket (Wisp) server.
FROM node:22-slim

ENV NODE_ENV=production \
    PORT=3000 \
    ASYNC_VM_CACHE_DIR=/data/vm-cache

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

COPY server.js ./
COPY api ./api
COPY lib ./lib
COPY routes ./routes
COPY scripts ./scripts
COPY data ./data
COPY mirrors ./mirrors
COPY public ./public

# Persistent data lives on the Railway volume mounted at /data:
#   /data/uploads        chat screenshots / avatars (routes/asyncChat.js -> data/uploads)
#   /data/chat-local.json  guest profiles + local chat store
#   /data/vm-cache       Firefox-in-WASM engine (~52 MB, downloaded on first start)
RUN mkdir -p /data/uploads /data/vm-cache /app/data/uploads \
 && rm -rf /app/data/uploads \
 && ln -s /data/uploads /app/data/uploads \
 && rm -f /app/data/chat-local.json \
 && ln -s /data/chat-local.json /app/data/chat-local.json

EXPOSE 3000

# prestart equivalent: fetch the VM engine if it is not on the volume yet, then run the server.
CMD ["sh", "-c", "node scripts/ensure-firefox-vm.mjs && exec node server.js"]

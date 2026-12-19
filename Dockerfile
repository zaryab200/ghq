# ---- Build the React client ------------------------------------------------
FROM node:22-alpine AS client
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# ---- API server (also serves the built client) -----------------------------
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server/ ./
COPY --from=client /app/client/dist /app/client/dist
EXPOSE 5000
# Start the API right away (hosts such as Vercel need the port open within ~30 s), and in
# parallel apply pending migrations and load sample data once if SEED_IF_EMPTY=true.
CMD ["sh", "-c", "node src/index.js & node src/db/deploy.js; wait"]

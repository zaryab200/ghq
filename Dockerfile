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
# Apply pending migrations, load sample data once if SEED_IF_EMPTY=true, then start the API
CMD ["npm", "run", "start:prod"]

# Stage 1: Build Stage
FROM node:20-alpine AS builder

WORKDIR /app

# Install build dependencies for native modules (bcrypt, pg)
RUN apk add --no-cache python3 make g++

# Copy package files first for better layer caching
COPY package*.json ./

# Install all dependencies
RUN npm ci

# Copy TypeScript config
COPY tsconfig.json ./

# Copy source code
COPY src/ ./src/
COPY knexfile.cjs ./

# Generate Prisma client / Run build
RUN npm run build

# Stage 2: Production Stage
FROM node:20-alpine AS production

WORKDIR /app

# Set production environment
ENV NODE_ENV=production
# Force IPv4 for DNS resolution to avoid Supabase/IPv6 connectivity issues
ENV NODE_OPTIONS=--dns-result-order=ipv4first

# Install dumb-init and netcat for proper signal handling and entrypoint script
RUN apk add --no-cache dumb-init netcat-openbsd

# Copy package files
COPY package*.json ./

# Install production dependencies only
RUN npm install --omit=dev --ignore-scripts

# Copy built artifacts from builder
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist/migrations ./migrations
COPY --from=builder /app/knexfile.cjs ./

# Copy seeds for development
COPY seeds/ ./seeds/

# Copy entrypoint script
COPY docker-entrypoint.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# Expose port
EXPOSE 5000

# Use dumb-init as entrypoint for proper signal handling
ENTRYPOINT ["dumb-init", "--"]

# Run the entrypoint script which handles migrations
CMD ["docker-entrypoint.sh", "node", "dist/index.js"]

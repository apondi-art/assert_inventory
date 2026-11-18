# Stage 1: Build Stage
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files first for better layer caching
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Accept backend URL as a build argument
ARG NEXT_PUBLIC_BACKEND_URL
# Set it as an environment variable for the build process
ENV NEXT_PUBLIC_BACKEND_URL=$NEXT_PUBLIC_BACKEND_URL

# Build the Next.js application
RUN npm run build

# Stage 2: Production Stage
FROM node:20-alpine AS production

WORKDIR /app

# Copy standalone output (includes node_modules)
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# Expose port
EXPOSE 3000

# Set production environment
ENV NODE_ENV=production
ENV PORT=3000

# Start the Next.js server
CMD ["node", "server.js"]

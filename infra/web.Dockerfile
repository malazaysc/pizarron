FROM node:22-alpine AS builder

WORKDIR /app

# Copy root package files
COPY ../../package.json ../../pnpm-workspace.yaml ./
COPY ../../pnpm-lock.yaml ./

# Copy all workspace packages
COPY ../../packages ./packages
COPY . ./apps/web

# Install pnpm
RUN npm install -g pnpm

# Install dependencies
RUN pnpm install --frozen-lockfile

# Build
WORKDIR /app/apps/web
RUN pnpm build

# Production image
FROM node:22-alpine

WORKDIR /app

# Copy built app
COPY --from=builder /app/apps/web/.next ./.next
COPY --from=builder /app/apps/web/public ./public
COPY --from=builder /app/apps/web/package.json ./
COPY --from=builder /app/apps/web/next.config.js ./

# Install production dependencies only
RUN npm install --production

EXPOSE 3000

CMD ["npm", "start"]

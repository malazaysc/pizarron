FROM node:22-alpine

WORKDIR /app

# Copy package files
COPY package.json ./
COPY tsconfig.json ./

# Install dependencies
RUN npm install --production=false

# Copy source
COPY src ./src

# Build
RUN npm run build

# Remove dev dependencies
RUN npm prune --production

# Expose WebSocket port
EXPOSE 4001

# Start server
CMD ["node", "dist/server.js"]

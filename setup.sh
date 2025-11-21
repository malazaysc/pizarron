#!/bin/bash

set -e

echo "🎨 Setting up Pizarron..."

# Install dependencies
echo "📦 Installing dependencies..."
pnpm install

# Build shared packages
echo "🔨 Building shared packages..."
pnpm --filter @pizarron/types build
pnpm --filter @pizarron/lib build
pnpm --filter ws build

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
  echo "⚠️  Docker is not running. Please start Docker and try again."
  exit 1
fi

# Start PostgreSQL
echo "🐘 Starting PostgreSQL..."
cd infra
docker-compose up db -d

# Wait for PostgreSQL to be ready
echo "⏳ Waiting for database to be ready..."
sleep 5

# Check if database is running
if docker-compose ps | grep -q "db.*Up"; then
  echo "✅ Database is running"
else
  echo "❌ Failed to start database"
  exit 1
fi

cd ..

echo ""
echo "✨ Setup complete!"
echo ""
echo "To start the development servers, run:"
echo "  pnpm dev"
echo ""
echo "Or start them individually:"
echo "  pnpm dev:ws    # WebSocket server"
echo "  pnpm dev:web   # Next.js app"
echo ""
echo "Then open http://localhost:3000"

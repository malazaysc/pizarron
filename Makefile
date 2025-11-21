.PHONY: help install dev dev-mprocs dev-web dev-ws db-up db-down db-reset build build-web build-ws clean docker-up docker-down docker-build logs

.DEFAULT_GOAL := help

help: ## Show this help message
	@echo 'Usage: make [target]'
	@echo ''
	@echo 'Available targets:'
	@awk 'BEGIN {FS = ":.*?## "} /^[a-zA-Z_-]+:.*?## / {printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

install: ## Install dependencies
	pnpm install

dev: db-up ## Start full development stack (database + web + websocket)
	@echo "Starting development stack..."
	@echo "Web: http://localhost:3000"
	@echo "WebSocket: ws://localhost:4001"
	pnpm dev

dev-mprocs: ## Start development stack with mprocs (TUI process manager)
	@test -f node_modules/.bin/mprocs || { echo "mprocs not installed. Run: pnpm install"; exit 1; }
	pnpm exec mprocs

dev-web: ## Start only web app (Next.js)
	pnpm dev:web

dev-ws: ## Start only WebSocket server
	pnpm dev:ws

db-up: ## Start database (PostgreSQL)
	@echo "Starting PostgreSQL database..."
	docker compose -f infra/docker-compose.yml up db -d
	@echo "Waiting for database to be ready..."
	@sleep 2
	@echo "Database ready at localhost:5432"

db-down: ## Stop database
	docker compose -f infra/docker-compose.yml down

db-reset: db-down ## Reset database (stop and remove volumes)
	docker compose -f infra/docker-compose.yml down -v
	@echo "Database reset complete"

build: ## Build all packages
	pnpm build

build-web: ## Build web app only
	pnpm build:web

build-ws: ## Build WebSocket server only
	pnpm build:ws

clean: ## Clean node_modules and build artifacts
	rm -rf node_modules
	rm -rf apps/web/node_modules apps/web/.next
	rm -rf apps/ws/node_modules apps/ws/dist
	rm -rf packages/*/node_modules packages/*/dist
	@echo "Clean complete"

docker-up: ## Start full stack with Docker Compose
	docker compose -f infra/docker-compose.yml up -d
	@echo "Full stack running:"
	@echo "  Web: http://localhost:3000"
	@echo "  WebSocket: ws://localhost:4001"
	@echo "  Database: localhost:5432"

docker-down: ## Stop Docker Compose stack
	docker compose -f infra/docker-compose.yml down

docker-build: ## Rebuild Docker images
	docker compose -f infra/docker-compose.yml build

logs: ## Show logs from Docker Compose services
	docker compose -f infra/docker-compose.yml logs -f

logs-web: ## Show web app logs
	docker compose -f infra/docker-compose.yml logs -f web

logs-ws: ## Show WebSocket server logs
	docker compose -f infra/docker-compose.yml logs -f ws

logs-db: ## Show database logs
	docker compose -f infra/docker-compose.yml logs -f db

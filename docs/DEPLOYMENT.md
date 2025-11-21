# Pizarron Deployment Guide

Complete guide for deploying Pizarron to production environments.

## Table of Contents

1. [Deployment Options](#deployment-options)
2. [Docker Deployment](#docker-deployment)
3. [Environment Configuration](#environment-configuration)
4. [Database Setup](#database-setup)
5. [Production Checklist](#production-checklist)
6. [Monitoring & Logging](#monitoring--logging)
7. [Scaling Considerations](#scaling-considerations)
8. [Backup & Recovery](#backup--recovery)
9. [Security Hardening](#security-hardening)
10. [Troubleshooting](#troubleshooting)

## Deployment Options

Pizarron can be deployed in several ways:

| Method | Best For | Complexity | Cost |
|--------|----------|------------|------|
| Docker Compose | Small-medium deployments | Low | Low |
| Kubernetes | Large-scale production | High | Medium-High |
| Vercel + Separate WS | Quick frontend deploy | Medium | Low-Medium |
| VPS (DigitalOcean, etc.) | Full control | Medium | Low-Medium |

## Docker Deployment

### Prerequisites

- Docker Engine 20.10+
- Docker Compose v2.0+
- Domain name (recommended)
- SSL certificate (recommended)

### Quick Deploy

```bash
# 1. Clone repository
git clone https://github.com/yourusername/pizarron.git
cd pizarron

# 2. Create production environment files
cp apps/web/.env.local.example apps/web/.env.local
cp apps/ws/.env.example apps/ws/.env

# 3. Edit environment files with production values
nano apps/web/.env.local
nano apps/ws/.env

# 4. Start all services
cd infra
docker-compose up -d --build

# 5. Check status
docker-compose ps
docker-compose logs -f
```

### Docker Compose Configuration

The `infra/docker-compose.yml` defines three services:

```yaml
services:
  db:        # PostgreSQL database
  ws:        # WebSocket server
  web:       # Next.js application
```

**Service Details**:

| Service | Port | Image | Purpose |
|---------|------|-------|---------|
| db | 5432 | postgres:15 | Database |
| ws | 4001 | Custom (ws.Dockerfile) | Real-time sync |
| web | 3000 | Custom (web.Dockerfile) | Web frontend |

### Production Docker Compose

Create `docker-compose.prod.yml`:

```yaml
version: '3.8'

services:
  db:
    image: postgres:15
    restart: always
    environment:
      POSTGRES_DB: collab
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: ${DB_PASSWORD}  # Use strong password
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./init.sql:/docker-entrypoint-initdb.d/init.sql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - pizarron-network

  ws:
    build:
      context: ..
      dockerfile: infra/ws.Dockerfile
    restart: always
    ports:
      - "4001:4001"
    environment:
      WS_PORT: 4001
      DATABASE_URL: postgres://postgres:${DB_PASSWORD}@db:5432/collab
      NODE_ENV: production
    depends_on:
      db:
        condition: service_healthy
    networks:
      - pizarron-network

  web:
    build:
      context: ..
      dockerfile: infra/web.Dockerfile
    restart: always
    ports:
      - "3000:3000"
    environment:
      NEXT_PUBLIC_WS_URL: wss://your-domain.com/ws  # Use WSS in production
      DATABASE_URL: postgres://postgres:${DB_PASSWORD}@db:5432/collab
      NODE_ENV: production
    depends_on:
      - ws
      - db
    networks:
      - pizarron-network

volumes:
  postgres_data:

networks:
  pizarron-network:
    driver: bridge
```

**Deploy**:
```bash
# Set DB password
export DB_PASSWORD="your-strong-password"

# Deploy
docker-compose -f docker-compose.prod.yml up -d --build

# View logs
docker-compose -f docker-compose.prod.yml logs -f
```

### Container Management

```bash
# View running containers
docker-compose ps

# View logs
docker-compose logs -f web
docker-compose logs -f ws
docker-compose logs -f db

# Restart specific service
docker-compose restart web

# Stop all services
docker-compose down

# Stop and remove volumes (caution: deletes data)
docker-compose down -v

# Update and redeploy
git pull
docker-compose up -d --build

# Execute commands in container
docker-compose exec web sh
docker-compose exec db psql -U postgres -d collab
```

## Environment Configuration

### Web App Environment Variables

**Required** (`apps/web/.env.local`):

```env
# WebSocket URL (use wss:// in production)
NEXT_PUBLIC_WS_URL=wss://your-domain.com/ws

# Database connection
DATABASE_URL=postgres://username:password@host:5432/database

# Node environment
NODE_ENV=production
```

**Optional**:

```env
# Next.js specific
NEXT_TELEMETRY_DISABLED=1

# Future: Authentication
NEXTAUTH_URL=https://your-domain.com
NEXTAUTH_SECRET=your-secret-key
```

### WebSocket Server Environment Variables

**Required** (`apps/ws/.env`):

```env
# WebSocket server port
WS_PORT=4001

# Database connection
DATABASE_URL=postgres://username:password@host:5432/database

# Node environment
NODE_ENV=production
```

**Optional**:

```env
# Logging level
LOG_LEVEL=info

# Autosave interval (ms)
AUTOSAVE_INTERVAL=30000
```

### Database Environment Variables

```env
POSTGRES_DB=collab
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your-strong-password
```

**Security**: Never commit `.env` files to Git. Use environment-specific files:
- `.env.development` (local dev)
- `.env.staging` (staging)
- `.env.production` (production)

## Database Setup

### Local PostgreSQL

If running PostgreSQL outside Docker:

```bash
# 1. Install PostgreSQL 15+
# macOS: brew install postgresql@15
# Ubuntu: apt install postgresql-15

# 2. Create database
createdb collab

# 3. Run schema
psql -d collab -f infra/init.sql

# 4. Create user (optional)
psql -d collab -c "CREATE USER pizarron WITH PASSWORD 'password';"
psql -d collab -c "GRANT ALL PRIVILEGES ON DATABASE collab TO pizarron;"
```

### Managed Database (AWS RDS, DigitalOcean, etc.)

1. **Create Database Instance**:
   - Engine: PostgreSQL 15+
   - Instance size: t3.micro or larger
   - Storage: 20GB+ SSD
   - Enable automatic backups

2. **Run Schema**:
   ```bash
   psql -h your-db-host.rds.amazonaws.com -U postgres -d collab -f infra/init.sql
   ```

3. **Update Environment Variables**:
   ```env
   DATABASE_URL=postgres://username:password@your-db-host:5432/collab
   ```

### Database Migrations (Future)

Currently using `init.sql` for schema. Future improvements:

```bash
# Example with node-pg-migrate
pnpm add -D node-pg-migrate

# Create migration
pnpm migrate create add-users-table

# Run migrations
pnpm migrate up
```

## Production Checklist

### Before Deploying

- [ ] Update environment variables with production values
- [ ] Change default database password
- [ ] Set `NODE_ENV=production`
- [ ] Use `wss://` (secure WebSocket) instead of `ws://`
- [ ] Configure domain and SSL certificate
- [ ] Set up database backups
- [ ] Configure monitoring and logging
- [ ] Test build locally: `pnpm build`
- [ ] Review security settings (see [Security Hardening](#security-hardening))

### After Deploying

- [ ] Verify all services are running
- [ ] Test creating a board
- [ ] Test real-time collaboration with multiple clients
- [ ] Test reconnection after network interruption
- [ ] Verify database persistence
- [ ] Check logs for errors
- [ ] Monitor resource usage (CPU, memory, network)
- [ ] Set up health check endpoints
- [ ] Configure automated backups
- [ ] Document deployment for team

## Monitoring & Logging

### Container Logs

```bash
# View logs
docker-compose logs -f

# Filter by service
docker-compose logs -f web

# Last N lines
docker-compose logs --tail=100 ws

# Save logs to file
docker-compose logs > deployment.log
```

### Application Logging

**WebSocket Server** (apps/ws/src/server.ts):

```typescript
// Add structured logging
const log = {
  info: (msg: string, meta?: any) =>
    console.log(JSON.stringify({ level: 'info', msg, ...meta, timestamp: new Date() })),
  error: (msg: string, error?: any) =>
    console.error(JSON.stringify({ level: 'error', msg, error, timestamp: new Date() }))
};

log.info('WebSocket server started', { port: WS_PORT });
```

**Next.js**:

Next.js logs to stdout by default. In production:

```typescript
// apps/web/next.config.js
module.exports = {
  logging: {
    fetches: {
      fullUrl: true,
    },
  },
};
```

### External Monitoring Tools

**Recommended**:

1. **Sentry** - Error tracking
   ```bash
   pnpm add @sentry/nextjs @sentry/node
   ```

2. **Prometheus + Grafana** - Metrics
   - Track WebSocket connections
   - Monitor database queries
   - CPU/memory usage

3. **Logtail** - Log aggregation
   - Centralized logging
   - Search and filtering
   - Alerts on errors

4. **Uptime Robot** - Uptime monitoring
   - HTTP endpoint checks
   - WebSocket health checks
   - Email/SMS alerts

### Health Check Endpoints

Add to Next.js (`apps/web/src/app/api/health/route.ts`):

```typescript
import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';

export async function GET() {
  try {
    // Check database
    await sql`SELECT 1`;

    return NextResponse.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        database: 'ok',
        web: 'ok'
      }
    });
  } catch (error) {
    return NextResponse.json({
      status: 'error',
      error: error.message
    }, { status: 503 });
  }
}
```

Add to WebSocket server (`apps/ws/src/server.ts`):

```typescript
// HTTP health check endpoint
app.get('/health', (res) => {
  res.writeStatus('200 OK')
     .writeHeader('Content-Type', 'application/json')
     .end(JSON.stringify({ status: 'ok', timestamp: Date.now() }));
});
```

## Scaling Considerations

### Current Limits (Single Instance)

- **Concurrent Users**: ~1000 per WebSocket server
- **Boards**: Limited by database storage
- **Latency**: <100ms (same region)

### Horizontal Scaling

To scale beyond single instance:

#### 1. Load Balancer for Web App

```
                ┌──────────┐
                │   Nginx  │
                │  (Load   │
                │ Balancer)│
                └────┬─────┘
                     │
        ┌────────────┼────────────┐
        │            │            │
   ┌────▼───┐   ┌───▼────┐   ┌───▼────┐
   │ Web #1 │   │ Web #2 │   │ Web #3 │
   └────────┘   └────────┘   └────────┘
```

**Nginx Config**:
```nginx
upstream web_servers {
  server web1:3000;
  server web2:3000;
  server web3:3000;
}

server {
  listen 80;
  server_name your-domain.com;

  location / {
    proxy_pass http://web_servers;
  }
}
```

#### 2. WebSocket Server Clustering

**Challenge**: Sticky sessions required (clients must connect to same WS server)

**Solutions**:

**Option A**: Sticky sessions with load balancer
```nginx
upstream ws_servers {
  ip_hash;  # Sticky sessions based on IP
  server ws1:4001;
  server ws2:4001;
}
```

**Option B**: Redis for shared state (recommended)
```typescript
// Use Redis adapter for Yjs
import { RedisAdapter } from 'y-redis';

const adapter = new RedisAdapter(ydoc, {
  host: 'redis-host',
  port: 6379
});
```

#### 3. Database Scaling

**Read Replicas**:
- Read from replicas
- Write to primary

**Connection Pooling**:
```typescript
import { Pool } from 'pg';

const pool = new Pool({
  host: 'db-host',
  database: 'collab',
  max: 20,  // Max connections
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});
```

### Vertical Scaling

Increase resources for single instance:

| Component | Minimum | Recommended | High Load |
|-----------|---------|-------------|-----------|
| CPU | 1 core | 2 cores | 4+ cores |
| Memory | 1GB | 2GB | 4GB+ |
| Storage | 10GB | 20GB | 50GB+ |

## Backup & Recovery

### Database Backups

#### Automated Backups (Docker)

```bash
# Create backup script
cat > backup.sh << 'EOF'
#!/bin/bash
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="/backups"
mkdir -p $BACKUP_DIR

docker-compose exec -T db pg_dump -U postgres collab | gzip > $BACKUP_DIR/collab_$DATE.sql.gz

# Keep last 7 days
find $BACKUP_DIR -name "collab_*.sql.gz" -mtime +7 -delete

echo "Backup completed: collab_$DATE.sql.gz"
EOF

chmod +x backup.sh

# Run daily with cron
crontab -e
# Add: 0 2 * * * /path/to/backup.sh
```

#### Manual Backup

```bash
# Backup
docker-compose exec -T db pg_dump -U postgres collab > backup.sql

# Backup with compression
docker-compose exec -T db pg_dump -U postgres collab | gzip > backup.sql.gz
```

#### Restore from Backup

```bash
# Restore from SQL file
docker-compose exec -T db psql -U postgres collab < backup.sql

# Restore from compressed
gunzip -c backup.sql.gz | docker-compose exec -T db psql -U postgres collab
```

### Cloud Backups

Upload backups to S3, Google Cloud Storage, etc.:

```bash
# Example: S3
aws s3 cp backup.sql.gz s3://your-bucket/backups/
```

## Security Hardening

### Environment Security

1. **Use Strong Passwords**:
   ```bash
   # Generate strong password
   openssl rand -base64 32
   ```

2. **Secure Environment Variables**:
   - Never commit `.env` files
   - Use secret managers (AWS Secrets Manager, etc.)
   - Rotate secrets regularly

### Network Security

1. **Enable HTTPS/WSS**:
   ```nginx
   server {
     listen 443 ssl;
     server_name your-domain.com;

     ssl_certificate /path/to/cert.pem;
     ssl_certificate_key /path/to/key.pem;

     location /ws {
       proxy_pass http://ws_server:4001;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection "Upgrade";
     }
   }
   ```

2. **Firewall Rules**:
   ```bash
   # Only allow necessary ports
   ufw allow 80/tcp    # HTTP
   ufw allow 443/tcp   # HTTPS
   ufw deny 5432/tcp   # Block external DB access
   ufw enable
   ```

### Application Security

1. **Rate Limiting** (Future):
   ```typescript
   // Limit WebSocket messages per client
   const rateLimiter = new RateLimiter({
     points: 100,  // 100 messages
     duration: 1,  // per second
   });
   ```

2. **Input Validation**:
   - Validate board IDs
   - Sanitize user names
   - Limit element count per board

3. **CORS Configuration**:
   ```typescript
   // apps/web/next.config.js
   module.exports = {
     async headers() {
       return [
         {
           source: '/api/:path*',
           headers: [
             { key: 'Access-Control-Allow-Origin', value: 'https://your-domain.com' },
           ],
         },
       ];
     },
   };
   ```

### Database Security

1. **Least Privilege**:
   ```sql
   CREATE USER pizarron WITH PASSWORD 'password';
   GRANT SELECT, INSERT, UPDATE ON sessions TO pizarron;
   ```

2. **SSL Connections**:
   ```env
   DATABASE_URL=postgres://user:pass@host:5432/db?sslmode=require
   ```

3. **Regular Updates**:
   ```bash
   # Keep PostgreSQL updated
   docker pull postgres:15
   docker-compose up -d db
   ```

## Troubleshooting

### Common Production Issues

#### High CPU Usage

**Cause**: Too many WebSocket connections or inefficient syncing

**Solutions**:
1. Check connection count:
   ```bash
   docker-compose exec ws sh
   # Add logging to count connections
   ```

2. Optimize sync frequency
3. Scale horizontally

#### Database Connection Errors

**Error**: `too many connections`

**Solution**:
```sql
-- Increase max connections
ALTER SYSTEM SET max_connections = 100;
SELECT pg_reload_conf();
```

Or use connection pooling.

#### WebSocket Disconnections

**Cause**: Load balancer timeout, network issues

**Solution**:
1. Increase timeout in load balancer
2. Implement heartbeat/ping-pong
3. Ensure sticky sessions

#### Out of Memory

**Cause**: Memory leak, too many Yjs documents in memory

**Solution**:
1. Monitor memory usage
2. Implement room cleanup for inactive boards
3. Increase container memory limit

### Debugging in Production

```bash
# View container stats
docker stats

# Execute commands in container
docker-compose exec web sh
docker-compose exec ws sh

# Check environment variables
docker-compose exec web env

# Database connection test
docker-compose exec db psql -U postgres -d collab -c "SELECT 1"
```

---

## Deployment Platforms

### Vercel (Frontend) + Custom WS Server

**Frontend** (Vercel):
```bash
# Install Vercel CLI
pnpm add -g vercel

# Deploy
cd apps/web
vercel
```

**WebSocket Server** (DigitalOcean App Platform, Fly.io, etc.):
- Deploy WS server separately
- Update `NEXT_PUBLIC_WS_URL` to WS server URL

### DigitalOcean App Platform

Create `app.yaml`:

```yaml
name: pizarron
services:
  - name: web
    dockerfile_path: infra/web.Dockerfile
    github:
      repo: yourusername/pizarron
      branch: main
    envs:
      - key: NEXT_PUBLIC_WS_URL
        value: wss://pizarron-ws.ondigitalocean.app
      - key: DATABASE_URL
        value: ${db.DATABASE_URL}

  - name: ws
    dockerfile_path: infra/ws.Dockerfile
    github:
      repo: yourusername/pizarron
      branch: main
    envs:
      - key: DATABASE_URL
        value: ${db.DATABASE_URL}

databases:
  - name: db
    engine: PG
    version: "15"
```

---

For more information:
- [Architecture Documentation](./ARCHITECTURE.md)
- [Development Guide](./DEVELOPMENT.md)
- [API Documentation](./API.md)

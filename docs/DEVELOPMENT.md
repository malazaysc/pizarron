# Pizarron Development Guide

Complete guide for setting up, developing, and contributing to Pizarron.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Quick Start](#quick-start)
3. [Development Setup](#development-setup)
4. [Project Structure](#project-structure)
5. [Development Workflow](#development-workflow)
6. [Testing](#testing)
7. [Debugging](#debugging)
8. [Common Tasks](#common-tasks)
9. [Troubleshooting](#troubleshooting)
10. [Contributing](#contributing)

## Prerequisites

### Required Software

- **Node.js**: v20.0.0 or higher
  ```bash
  node --version  # Should be v20+
  ```

- **pnpm**: v9.0.0 or higher
  ```bash
  npm install -g pnpm
  pnpm --version  # Should be 9+
  ```

- **Docker & Docker Compose**: For local PostgreSQL database
  ```bash
  docker --version
  docker-compose --version
  ```

### Recommended Tools

- **mprocs**: Terminal UI for managing multiple processes (included as dev dependency)
- **VS Code**: With recommended extensions (see [.vscode/extensions.json](#vscode-setup))
- **Git**: For version control

### Operating System

- macOS, Linux, or WSL2 on Windows
- Native Windows support available but WSL2 recommended

## Quick Start

### Automated Setup

The fastest way to get started:

```bash
# 1. Clone repository
git clone https://github.com/yourusername/pizarron.git
cd pizarron

# 2. Run setup script (sets up everything)
./setup.sh

# 3. Start development stack
make dev
```

Open http://localhost:3000 in your browser.

### What the Setup Script Does

The `setup.sh` script automates:
1. ✓ Checks Node.js and pnpm versions
2. ✓ Installs all dependencies
3. ✓ Starts PostgreSQL via Docker
4. ✓ Waits for database to be ready
5. ✓ Builds shared packages (@pizarron/types, @pizarron/lib)
6. ✓ Creates environment files from examples
7. ✓ Verifies setup is complete

## Development Setup

### Manual Setup (Alternative)

If you prefer step-by-step setup:

#### 1. Install Dependencies

```bash
# Install all workspace dependencies
pnpm install
```

This installs dependencies for all apps and packages in the monorepo.

#### 2. Start Database

```bash
# Start PostgreSQL container
cd infra
docker-compose up db -d

# Verify database is running
docker-compose ps

# Check logs if needed
docker-compose logs db
```

**Database Details**:
- Host: `localhost`
- Port: `5432`
- Database: `collab`
- User: `postgres`
- Password: `password`

#### 3. Environment Variables

**Web App** (`apps/web/.env.local`):
```env
NEXT_PUBLIC_WS_URL=ws://localhost:4001
DATABASE_URL=postgres://postgres:password@localhost:5432/collab
```

**WebSocket Server** (`apps/ws/.env`):
```env
WS_PORT=4001
DATABASE_URL=postgres://postgres:password@localhost:5432/collab
```

Copy from examples:
```bash
cp apps/web/.env.local.example apps/web/.env.local
cp apps/ws/.env.example apps/ws/.env
```

#### 4. Build Packages

Build shared packages that other apps depend on:

```bash
# Build types package
pnpm --filter @pizarron/types build

# Build lib package
pnpm --filter @pizarron/lib build

# Or build all at once
pnpm build
```

#### 5. Start Development Servers

Choose one of the following methods:

**Option A: Using Make (Recommended)**
```bash
make dev
```

**Option B: Using mprocs (TUI)**
```bash
make dev-mprocs
# Or directly: pnpm exec mprocs
```

**Option C: Using pnpm**
```bash
pnpm dev
```

**Option D: Individual servers**
```bash
# Terminal 1: WebSocket server
pnpm dev:ws

# Terminal 2: Web app
pnpm dev:web
```

## Project Structure

### Monorepo Layout

```
pizarron/
├── apps/
│   ├── web/                   # Next.js frontend application
│   │   ├── src/
│   │   │   ├── app/          # Next.js App Router pages
│   │   │   ├── components/   # React components
│   │   │   ├── lib/          # Utilities, providers, clients
│   │   │   └── server/       # Server-side code (tRPC, DB)
│   │   ├── public/           # Static assets
│   │   ├── next.config.js
│   │   ├── tailwind.config.ts
│   │   └── package.json
│   │
│   └── ws/                    # WebSocket server
│       ├── src/
│       │   ├── server.ts     # Main entry point
│       │   ├── yjs-ws.ts     # Room management & Yjs sync
│       │   └── db.ts         # Database operations
│       └── package.json
│
├── packages/
│   ├── types/                # Shared TypeScript types
│   │   └── src/index.ts
│   │
│   ├── lib/                  # Shared utility functions
│   │   └── src/index.ts
│   │
│   └── ui/                   # Future: shared UI components
│
├── infra/                    # Infrastructure & Docker
│   ├── docker-compose.yml
│   ├── init.sql              # Database schema
│   ├── web.Dockerfile
│   └── ws.Dockerfile
│
├── docs/                     # Documentation
│   ├── ARCHITECTURE.md
│   ├── API.md
│   ├── DEVELOPMENT.md       # This file
│   └── DEPLOYMENT.md
│
├── Makefile                  # Development commands
├── mprocs.yaml              # Process manager config
├── setup.sh                 # Setup automation script
├── pnpm-workspace.yaml      # Monorepo configuration
├── claude.md                # AI assistant guidance
├── ROADMAP.md               # Feature roadmap
└── README.md                # Quick start guide
```

### Key Files

| File | Purpose |
|------|---------|
| `apps/web/src/components/CollaborativeBoard.tsx` | Main collaboration logic |
| `apps/web/src/lib/yjs-provider.ts` | Custom WebSocket provider |
| `apps/web/src/server/router.ts` | tRPC API endpoints |
| `apps/ws/src/yjs-ws.ts` | Room management & sync |
| `infra/init.sql` | Database schema |
| `packages/types/src/index.ts` | Shared type definitions |

## Development Workflow

### Available Commands

#### Make Commands

```bash
make help          # Show all available commands
make dev           # Start full dev stack (db + web + ws)
make dev-mprocs    # Start with mprocs TUI
make dev-web       # Start only web app
make dev-ws        # Start only WebSocket server
make db-up         # Start database only
make db-down       # Stop database
make db-reset      # Reset database (drop and recreate)
make build         # Build all packages
make build-web     # Build web app
make build-ws      # Build WebSocket server
make clean         # Clean all node_modules and build artifacts
make docker-up     # Start full stack with Docker
make docker-down   # Stop Docker stack
```

#### pnpm Scripts

```bash
# Development
pnpm dev           # Start web + ws servers
pnpm dev:web       # Start Next.js dev server
pnpm dev:ws        # Start WebSocket dev server

# Build
pnpm build         # Build all packages
pnpm build:web     # Build web app
pnpm build:ws      # Build WebSocket server

# Type checking
pnpm typecheck     # Check types across all packages

# Linting (if configured)
pnpm lint          # Lint all packages
```

### Development Servers

When running `make dev`, the following services start:

| Service | Port | URL | Purpose |
|---------|------|-----|---------|
| PostgreSQL | 5432 | - | Database |
| WebSocket Server | 4001 | ws://localhost:4001 | Real-time sync |
| Next.js Dev Server | 3000 | http://localhost:3000 | Web application |

### Hot Reload

**Frontend (Next.js)**:
- Changes to `.tsx`, `.ts`, `.css` files trigger automatic reload
- Fast Refresh preserves component state when possible
- Configuration changes require manual restart

**Backend (WebSocket Server)**:
- Uses `tsx --watch` for automatic restart on file changes
- Active WebSocket connections will disconnect and need to reconnect

**Shared Packages**:
- Changes require rebuild: `pnpm --filter @pizarron/types build`
- Dependent apps will pick up changes after package rebuild

### Working with the Monorepo

#### Running Commands in Specific Workspaces

```bash
# Run command in specific package
pnpm --filter web dev              # Start web app
pnpm --filter ws dev               # Start ws server
pnpm --filter @pizarron/types build  # Build types package

# Install dependency in specific package
pnpm --filter web add react-icons
pnpm --filter ws add express
```

#### Adding Shared Dependencies

```bash
# Add to root (affects all workspaces)
pnpm add -D typescript -w

# Add to all packages
pnpm add lodash --workspace-root
```

#### Workspace Dependencies

Always use `workspace:*` protocol for internal dependencies:

```json
{
  "dependencies": {
    "@pizarron/types": "workspace:*",
    "@pizarron/lib": "workspace:*"
  }
}
```

## Testing

### Manual Testing

#### Test Real-time Collaboration

1. Start dev stack: `make dev`
2. Open http://localhost:3000 in **two browser tabs**
3. Create new board in tab 1
4. Copy URL and open in tab 2
5. Draw in tab 1 → should appear in tab 2 immediately
6. Draw in tab 2 → should appear in tab 1 immediately

#### Test Reconnection

1. Join a board
2. Stop WebSocket server: `Ctrl+C` in ws terminal
3. Observe "Disconnected" status in UI
4. Restart ws server: `pnpm dev:ws`
5. UI should show "Connected" and resync automatically

#### Test Persistence

1. Create board and draw something
2. Close all browser tabs
3. Restart servers (optional)
4. Reopen board URL
5. Previous drawings should be restored

### Automated Testing (Future)

Currently, Pizarron doesn't have automated tests. Planned:

**Unit Tests**:
- Yjs sync logic
- tRPC resolvers
- Utility functions

**Integration Tests**:
- WebSocket protocol
- Database operations
- End-to-end collaboration flow

**E2E Tests** (Playwright):
- Multi-user collaboration
- Reconnection scenarios
- UI interactions

## Debugging

### Frontend Debugging

#### React DevTools

1. Install [React Developer Tools](https://react.dev/learn/react-developer-tools)
2. Open DevTools → Components tab
3. Inspect component state and props

#### Next.js Debugging

```bash
# Enable debug logging
DEBUG=* pnpm dev:web

# VS Code debugging (create .vscode/launch.json)
{
  "type": "node",
  "request": "attach",
  "name": "Next.js",
  "port": 9229
}
```

#### Inspecting Yjs State

```typescript
// In browser console (when on board page)
// Access Yjs doc from window (if exposed)
console.log(ydoc.toJSON());

// Or add to component:
useEffect(() => {
  console.log('Yjs elements:', yElements.toArray());
  console.log('Full doc:', ydoc.toJSON());
}, [yElements, ydoc]);
```

#### WebSocket Messages

1. Open DevTools → Network tab
2. Filter by "WS" (WebSocket)
3. Click on connection
4. View **Messages** tab
5. Messages are binary - use decoder to inspect:

```javascript
// Decode binary message
import * as decoding from 'lib0/decoding';

const decoder = decoding.createDecoder(messageData);
const type = decoding.readVarUint(decoder);
console.log('Message type:', type); // 0 = sync, 1 = awareness
```

### Backend Debugging

#### WebSocket Server Logs

```typescript
// Add logging in apps/ws/src/yjs-ws.ts
handleMessage(ws: WebSocket, message: Uint8Array) {
  console.log('[WS] Received message:', {
    sessionId: this.sessionId,
    messageLength: message.length,
    clientCount: this.clients.size
  });
  // ... rest of handler
}
```

#### Database Inspection

```bash
# Connect to database
docker exec -it pizarron-db psql -U postgres -d collab

# Query sessions
SELECT
  id,
  created_at,
  updated_at,
  octet_length(snapshot) as snapshot_size_bytes,
  pg_size_pretty(octet_length(snapshot)) as snapshot_size
FROM sessions
ORDER BY updated_at DESC;

# View raw snapshot (hex)
SELECT encode(snapshot, 'hex') FROM sessions WHERE id = 'board-abc123';

# Count total sessions
SELECT COUNT(*) FROM sessions;

# Exit
\q
```

#### VS Code Debugging (WebSocket Server)

Create `.vscode/launch.json`:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug WS Server",
      "runtimeExecutable": "pnpm",
      "runtimeArgs": ["--filter", "ws", "dev"],
      "skipFiles": ["<node_internals>/**"],
      "console": "integratedTerminal"
    }
  ]
}
```

### Logging Best Practices

```typescript
// Use structured logging
console.log('[Component]', 'Event description', { data });

// Examples:
console.log('[CollaborativeBoard]', 'Yjs update', { elements: yElements.length });
console.log('[Room]', 'Client joined', { sessionId, clientCount: this.clients.size });
console.error('[Provider]', 'Connection failed', { error });
```

## Common Tasks

### Adding a New Shared Type

1. Edit `packages/types/src/index.ts`:
   ```typescript
   export interface NewType {
     field: string;
   }
   ```

2. Rebuild types package:
   ```bash
   pnpm --filter @pizarron/types build
   ```

3. Use in apps:
   ```typescript
   import type { NewType } from '@pizarron/types';
   ```

### Adding a tRPC Endpoint

1. Edit `apps/web/src/server/router.ts`:
   ```typescript
   export const appRouter = router({
     session: router({
       // Existing endpoints...

       myNewEndpoint: publicProcedure
         .input(z.object({ id: z.string() }))
         .query(async ({ input }) => {
           // Your logic here
           return { data: 'result' };
         })
     })
   });
   ```

2. Use in components:
   ```typescript
   const { data } = trpc.session.myNewEndpoint.useQuery({ id: 'test' });
   ```

### Modifying Database Schema

1. Edit `infra/init.sql`:
   ```sql
   ALTER TABLE sessions ADD COLUMN new_field TEXT;
   ```

2. Reset database:
   ```bash
   make db-reset
   ```

3. **Production**: Create proper migration script (future)

### Adding a UI Component

1. Create component file:
   ```bash
   touch apps/web/src/components/MyComponent.tsx
   ```

2. Implement component:
   ```typescript
   'use client';

   export function MyComponent() {
     return <div>My Component</div>;
   }
   ```

3. Import and use:
   ```typescript
   import { MyComponent } from '@/components/MyComponent';
   ```

### Extending Awareness State

1. Update type in `packages/types/src/index.ts`:
   ```typescript
   export interface AwarenessState {
     user: {
       name: string;
       color: string;
       clientID: number;
       cursor?: { x: number; y: number };  // New field
     };
   }
   ```

2. Set awareness in client:
   ```typescript
   provider.awareness.setLocalState({
     user: {
       name: userName,
       color: userColor,
       clientID: ydoc.clientID,
       cursor: { x: 100, y: 200 }
     }
   });
   ```

3. Read awareness from others:
   ```typescript
   const states = Array.from(provider.awareness.getStates().values());
   ```

## Troubleshooting

### Common Issues

#### "Port already in use"

**Error**: `EADDRINUSE: address already in use :::3000`

**Solution**:
```bash
# Find process using the port
lsof -i :3000  # or :4001, :5432

# Kill the process
kill -9 <PID>
```

#### "Database connection failed"

**Error**: `Error: connect ECONNREFUSED 127.0.0.1:5432`

**Solution**:
```bash
# Check if database is running
docker ps

# If not, start it
cd infra && docker-compose up db -d

# Check logs
docker-compose logs db
```

#### "WebSocket connection failed"

**Error**: WebSocket connection to 'ws://localhost:4001/...' failed

**Solution**:
1. Check WS server is running:
   ```bash
   lsof -i :4001
   ```

2. Verify `NEXT_PUBLIC_WS_URL` in `apps/web/.env.local`:
   ```env
   NEXT_PUBLIC_WS_URL=ws://localhost:4001
   ```

3. Restart both servers

#### "Module not found: @pizarron/types"

**Error**: Cannot find module '@pizarron/types'

**Solution**:
```bash
# Build the types package
pnpm --filter @pizarron/types build

# Verify it's in node_modules
ls node_modules/@pizarron/types
```

#### Yjs sync not working

**Symptoms**: Changes don't appear in other clients

**Debug**:
1. Check WebSocket connection in DevTools Network tab
2. Add logging in `CollaborativeBoard.tsx`:
   ```typescript
   useEffect(() => {
     yElements.observe((event) => {
       console.log('Yjs update received:', event);
     });
   }, []);
   ```

3. Check server logs for broadcast messages

#### Build errors after `git pull`

**Solution**:
```bash
# Clean and reinstall
pnpm clean
pnpm install

# Rebuild packages
pnpm build
```

### Getting Help

1. Check [Documentation](../README.md)
2. Search [GitHub Issues](https://github.com/yourusername/pizarron/issues)
3. Open a new issue with:
   - Error message
   - Steps to reproduce
   - Environment info (OS, Node version, etc.)

## Contributing

### Workflow

1. **Fork and clone**:
   ```bash
   git clone https://github.com/yourfork/pizarron.git
   ```

2. **Create feature branch**:
   ```bash
   git checkout -b feature/my-feature
   ```

3. **Make changes and test**:
   ```bash
   make dev
   # Test your changes manually
   ```

4. **Commit with clear messages**:
   ```bash
   git add .
   git commit -m "feat: add cursor tracking to awareness state"
   ```

5. **Push and create PR**:
   ```bash
   git push origin feature/my-feature
   ```

### Commit Message Convention

Use [Conventional Commits](https://www.conventionalcommits.org/):

```
type(scope): description

[optional body]
[optional footer]
```

**Types**:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `refactor`: Code refactoring
- `test`: Adding tests
- `chore`: Build/tooling changes

**Examples**:
```
feat(collaboration): add real-time cursor tracking
fix(websocket): handle reconnection edge case
docs(api): update WebSocket protocol documentation
refactor(yjs): extract sync logic to separate module
```

### Code Style

- **TypeScript**: Strict mode enabled
- **Formatting**: Use Prettier (if configured)
- **Naming**:
  - Components: PascalCase (`CollaborativeBoard`)
  - Functions: camelCase (`handleChange`)
  - Constants: UPPER_SNAKE_CASE (`MESSAGE_SYNC`)

### Pull Request Guidelines

- Include description of changes
- Link related issues
- Ensure no console errors
- Test collaboration with multiple clients
- Update documentation if needed

---

## VS Code Setup

Recommended extensions (`.vscode/extensions.json`):

```json
{
  "recommendations": [
    "dbaeumer.vscode-eslint",
    "esbenp.prettier-vscode",
    "bradlc.vscode-tailwindcss",
    "yoavbls.pretty-ts-errors"
  ]
}
```

Settings (`.vscode/settings.json`):

```json
{
  "typescript.tsdk": "node_modules/typescript/lib",
  "editor.formatOnSave": true,
  "editor.defaultFormatter": "esbenp.prettier-vscode"
}
```

---

For more information:
- [Architecture Documentation](./ARCHITECTURE.md)
- [API Documentation](./API.md)
- [Deployment Guide](./DEPLOYMENT.md)
- [Project Roadmap](../ROADMAP.md)

# Claude.md - Pizarron Development Guide for AI Assistants

This document provides context, conventions, and guidance for AI assistants working on the Pizarron codebase.

## Project Overview

**Pizarron** (Spanish for "whiteboard") is a real-time collaborative whiteboard application that enables multiple users to draw, sketch, and collaborate simultaneously on shared canvases.

### Core Purpose
- Enable real-time collaborative drawing similar to Google Docs but for visual content
- Provide conflict-free synchronization using CRDTs (Yjs)
- Maintain persistent sessions with automatic saving
- Handle unreliable network conditions with automatic reconnection

## Architecture

### Monorepo Structure

```
pizarron/
├── apps/
│   ├── web/          # Next.js 15 frontend (App Router)
│   └── ws/           # WebSocket server (uWebSockets.js)
├── packages/
│   ├── types/        # Shared TypeScript types
│   ├── lib/          # Shared utility functions
│   └── ui/           # Reserved for future shared UI components
└── infra/            # Docker & database configuration
```

**Important**: This is a pnpm workspace monorepo. Always use workspace protocol for internal dependencies (`workspace:*`).

### Tech Stack Philosophy

1. **Frontend**: Next.js App Router (not Pages Router)
2. **State Sync**: Yjs for CRDT-based collaboration (not Operational Transform)
3. **API**: tRPC for type-safe APIs (not REST)
4. **Database**: PostgreSQL for persistence (stores binary Yjs snapshots)
5. **WebSocket**: uWebSockets.js for performance (not ws library)
6. **Package Manager**: pnpm (not npm or yarn)

## Key Implementation Patterns

### 1. Real-Time Synchronization (apps/web/src/components/CollaborativeBoard.tsx)

**Critical Pattern**: Bidirectional sync between Excalidraw and Yjs

```typescript
// Excalidraw → Yjs (local changes)
const handleChange = (elements, appState, files) => {
  if (isSyncingRef.current) return; // Prevent loops

  yElements.doc?.transact(() => {
    yElements.delete(0, yElements.length);
    yElements.insert(0, elements);
  }, "local"); // ← Origin tracking prevents infinite loops
};

// Yjs → Excalidraw (remote changes)
yElements.observe((event) => {
  if (event.transaction.origin === "local") return; // Skip own changes

  isSyncingRef.current = true;
  excalidrawAPI.updateScene({ elements: yElements.toArray() });
  isSyncingRef.current = false;
});
```

**Rules**:
- Always use `isSyncingRef` flag to prevent update loops
- Use transaction origin `"local"` for local changes
- Check transaction origin in observers to skip own updates
- Never directly mutate Yjs arrays/maps - use transactions

### 2. WebSocket Provider (apps/web/src/lib/yjs-provider.ts)

**Custom Implementation**: We use a custom WebSocket provider instead of y-websocket library.

**Why**: Better control over reconnection, status events, and message handling.

**Key Features**:
- Automatic reconnection with exponential backoff
- Binary message protocol using lib0 encoding
- Status events: connecting/connected/disconnected
- Proper cleanup on destroy

**Reconnection Logic**:
```typescript
maxReconnectAttempts: 10
reconnectDelay: Math.min(1000 * Math.pow(2, attempts), 30000)
```

**Rules**:
- Always call `provider.destroy()` in cleanup functions
- Listen to status events for UI connection indicators
- Never hardcode WebSocket URLs - use `NEXT_PUBLIC_WS_URL`

### 3. Room Management (apps/ws/src/yjs-ws.ts)

**Pattern**: One Yjs document per room, managed by Room class

**Lifecycle**:
1. Room created on first client connection
2. Load snapshot from database if exists
3. Manage connected clients and broadcast updates
4. Autosave every 30 seconds (debounced)
5. Save final snapshot and destroy when last client disconnects

**Rules**:
- Never share Yjs documents between rooms
- Always save snapshot before destroying room
- Use `Set<WebSocket>` for client management
- Broadcast to all clients except sender for awareness updates

### 4. Database Persistence

**Schema**:
```sql
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  snapshot BYTEA  -- Yjs state as binary
);
```

**Storage Format**: Yjs state snapshots are stored as binary (`bytea`) in PostgreSQL.

**Rules**:
- Use `Y.encodeStateAsUpdate()` to serialize Yjs docs
- Use `Y.applyUpdate()` to restore from snapshots
- Never store individual elements - always store full CRDT state
- Snapshots are append-only - each save is a full state update

## Coding Conventions

### TypeScript

1. **Strict mode enabled** - Always provide types, avoid `any`
2. **Shared types** - Use `@pizarron/types` for cross-app types
3. **Import paths**:
   ```typescript
   // Good
   import { AwarenessState } from '@pizarron/types';
   import { generateSessionId } from '@pizarron/lib';

   // Bad
   import { AwarenessState } from '../../packages/types/src';
   ```

### React Patterns (Next.js App Router)

1. **Use Server Components by default**
   ```typescript
   // No 'use client' unless needed
   export default function Page() { ... }
   ```

2. **Mark Client Components explicitly**
   ```typescript
   'use client';  // ← When using hooks, events, or browser APIs
   ```

3. **Environment Variables**:
   - Server-side: `process.env.DATABASE_URL`
   - Client-side: `process.env.NEXT_PUBLIC_WS_URL` (must have NEXT_PUBLIC_ prefix)

### File Organization

```
apps/web/src/
├── app/                 # Next.js App Router pages
│   ├── page.tsx        # Routes as page.tsx files
│   └── layout.tsx      # Layouts
├── components/          # React components
├── lib/                 # Utilities, clients, providers
└── server/              # Server-side code (tRPC, DB)
```

**Rules**:
- Server-only code in `src/server/`
- Shared utilities in `src/lib/`
- Components are client-side by default in `components/`
- Keep page components thin - extract logic to separate files

## Development Workflow

### Making Changes

1. **Start dev stack**: `make dev` or `./setup.sh && make dev`
2. **Check types**: TypeScript strict mode catches errors early
3. **Test collaboration**: Open multiple browser tabs
4. **Check WebSocket**: Monitor `apps/ws` logs for sync messages

### Adding New Features

**Before implementing**:
- Check if it affects sync protocol (breaking changes require careful migration)
- Consider impact on existing sessions in database
- Plan for backward compatibility if changing message format

**Common Tasks**:

1. **Adding a new shared type**:
   ```bash
   # Edit packages/types/src/index.ts
   pnpm --filter @pizarron/types build
   ```

2. **Adding a tRPC endpoint**:
   ```typescript
   // apps/web/src/server/router.ts
   export const appRouter = router({
     session: router({
       myNewEndpoint: publicProcedure
         .input(z.object({ ... }))
         .query(async ({ input }) => { ... })
     })
   });
   ```

3. **Modifying WebSocket protocol**:
   - Update `apps/ws/src/yjs-ws.ts` (server)
   - Update `apps/web/src/lib/yjs-provider.ts` (client)
   - Ensure backward compatibility or plan migration

### Database Changes

**Schema migrations**: Currently using direct SQL in `infra/init.sql`

**Process**:
1. Modify `infra/init.sql`
2. Reset database: `make db-reset`
3. Consider migration strategy for production

## Common Pitfalls & Solutions

### 1. Infinite Update Loops

**Problem**: Yjs observer triggers Excalidraw update, which triggers Yjs update, repeat.

**Solution**: Use `isSyncingRef` flag and transaction origins as shown above.

### 2. WebSocket Connection Issues

**Problem**: Provider connects but no sync happens.

**Check**:
- `NEXT_PUBLIC_WS_URL` is set correctly
- WebSocket server is running (`pnpm dev:ws`)
- Browser console for errors
- Server logs for connection messages

### 3. Stale Data After Reconnection

**Problem**: User reconnects but sees old state.

**Solution**: Provider automatically requests full sync on reconnect - ensure this logic isn't broken.

### 4. Memory Leaks

**Problem**: Yjs observers, WebSocket connections not cleaned up.

**Solution**: Always use cleanup functions:
```typescript
useEffect(() => {
  const observer = () => { ... };
  yDoc.on('update', observer);

  return () => {
    yDoc.off('update', observer);
    provider.destroy();
  };
}, []);
```

## Environment & Configuration

### Required Environment Variables

**apps/web/.env.local**:
```env
NEXT_PUBLIC_WS_URL=ws://localhost:4001
DATABASE_URL=postgres://postgres:password@localhost:5432/collab
```

**apps/ws/.env**:
```env
WS_PORT=4001
DATABASE_URL=postgres://postgres:password@localhost:5432/collab
```

### Port Assignments
- `3000` - Next.js web app
- `4001` - WebSocket server
- `5432` - PostgreSQL database

## Testing Collaboration

**Manual Testing**:
1. Start dev stack: `make dev`
2. Open http://localhost:3000 in two browser tabs
3. Create new board in tab 1
4. Copy URL and paste in tab 2
5. Draw in tab 1 - should appear in tab 2 in real-time
6. Test reconnection: Kill WebSocket server, restart, verify auto-reconnect

**What to Test**:
- ✓ Real-time drawing syncs between users
- ✓ New users see existing content
- ✓ Reconnection works after network interruption
- ✓ State persists after all users disconnect
- ✓ No conflicts when multiple users edit simultaneously

## Code Style Preferences

1. **Functional components** over class components
2. **Named exports** for components (not default exports for components)
3. **Explicit types** over inference where it improves clarity
4. **Early returns** over deep nesting
5. **Descriptive variable names** over abbreviations
   - Good: `yElements`, `awarenessState`, `sessionId`
   - Bad: `yEl`, `state`, `id`

## Future Considerations

The codebase is designed to support these upcoming features:

1. **User Avatars**: Awareness state already includes user info (name, color)
2. **Presence Indicators**: Can extend awareness to include online status
3. **Real-time Cursors**: Yjs awareness can track cursor positions
4. **Chat/Comments**: Can add new Yjs data types (Y.Array for messages)
5. **User Authentication**: Currently no auth - session based on client ID only

**When implementing these**:
- Extend `AwarenessState` type in `@pizarron/types`
- Add new Yjs data structures to shared document
- Update WebSocket protocol if needed
- Consider privacy/permissions model

## Debugging Tips

1. **Yjs State Inspector**:
   ```typescript
   console.log('Yjs doc:', ydoc.toJSON());
   console.log('Elements:', yElements.toArray());
   ```

2. **WebSocket Messages**:
   - Check browser DevTools → Network → WS tab
   - Binary messages are encoded with lib0 - not human-readable

3. **Database Contents**:
   ```bash
   docker exec -it pizarron-db psql -U postgres -d collab
   SELECT id, created_at, octet_length(snapshot) FROM sessions;
   ```

4. **Component Re-renders**:
   ```typescript
   useEffect(() => {
     console.log('Component rendered');
   });
   ```

## Questions to Ask When Stuck

1. Is this a client-side or server-side issue?
2. Is the WebSocket connection established?
3. Is Yjs receiving updates?
4. Is the database persisting correctly?
5. Are there any errors in browser console or server logs?
6. Does it work with a fresh database?

## Getting Help

- Check `docs/` folder for detailed documentation
- Read `ROADMAP.md` for planned features and priorities
- Review Git history for context on implementation decisions
- Test changes with multiple clients to verify collaboration works

---

**Remember**: The core value of Pizarron is reliable, conflict-free real-time collaboration. Any changes should preserve or enhance this guarantee.

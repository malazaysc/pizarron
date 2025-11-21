# Pizarron Architecture

This document provides a comprehensive overview of Pizarron's system architecture, design decisions, and technical implementation.

## Table of Contents

1. [System Overview](#system-overview)
2. [Tech Stack](#tech-stack)
3. [Architecture Diagram](#architecture-diagram)
4. [Data Flow](#data-flow)
5. [Synchronization Strategy](#synchronization-strategy)
6. [WebSocket Protocol](#websocket-protocol)
7. [Persistence Layer](#persistence-layer)
8. [Frontend Architecture](#frontend-architecture)
9. [Backend Architecture](#backend-architecture)
10. [Security Considerations](#security-considerations)
11. [Performance Optimizations](#performance-optimizations)
12. [Design Decisions](#design-decisions)

## System Overview

Pizarron is a real-time collaborative whiteboard application built on a client-server architecture with the following key components:

- **Web Frontend**: Next.js application serving the user interface
- **WebSocket Server**: uWebSockets.js server handling real-time communication
- **Database**: PostgreSQL storing persistent session data
- **CRDT Layer**: Yjs providing conflict-free collaborative editing

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Client Browser                        │
│  ┌────────────────┐  ┌──────────────┐  ┌────────────────┐  │
│  │   React UI     │  │ Excalidraw   │  │  Yjs Provider  │  │
│  │  (Next.js)     │  │   Canvas     │  │  (WebSocket)   │  │
│  └────────────────┘  └──────────────┘  └────────────────┘  │
└───────────────────────────────┬─────────────────────────────┘
                                │ WebSocket (Binary Protocol)
                                │
┌───────────────────────────────▼─────────────────────────────┐
│                     WebSocket Server                         │
│  ┌──────────────────────────────────────────────────────┐   │
│  │           uWebSockets.js (apps/ws)                   │   │
│  │  ┌────────────┐  ┌───────────────┐  ┌────────────┐ │   │
│  │  │  Room      │  │  Yjs Document │  │  Clients   │ │   │
│  │  │  Manager   │  │   (CRDT)      │  │   Set      │ │   │
│  │  └────────────┘  └───────────────┘  └────────────┘ │   │
│  └──────────────────────────────────────────────────────┘   │
└───────────────────────────────┬─────────────────────────────┘
                                │ postgres client
                                │
┌───────────────────────────────▼─────────────────────────────┐
│                      PostgreSQL Database                     │
│                    (Docker Container)                        │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  sessions table                                      │   │
│  │  - id (TEXT)                                         │   │
│  │  - snapshot (BYTEA) ← Yjs state                      │   │
│  │  - created_at, updated_at (TIMESTAMPTZ)              │   │
│  └──────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

## Tech Stack

### Frontend

| Component | Technology | Version | Purpose |
|-----------|-----------|---------|---------|
| Framework | Next.js | 15.1.3 | React framework with App Router |
| UI Library | React | 19.0.0 | Component-based UI |
| Language | TypeScript | 5.3.3 | Type-safe development |
| Styling | TailwindCSS | 3.4.1 | Utility-first CSS |
| Canvas | Excalidraw | 0.18.0 | Drawing and whiteboard UI |
| CRDT | Yjs | 13.6.18 | Conflict-free replication |
| API Client | tRPC | 11.0.0-rc.592 | Type-safe API calls |
| State Management | TanStack Query | 5.62.8 | Server state caching |

### Backend

| Component | Technology | Version | Purpose |
|-----------|-----------|---------|---------|
| WebSocket Server | uWebSockets.js | 20.44.0 | High-performance WS |
| Runtime | Node.js | 20+ | JavaScript runtime |
| Language | TypeScript | 5.3.3 | Type safety |
| CRDT | Yjs | 13.6.10 | Document state management |
| Database Client | postgres | 3.4.3 | PostgreSQL client |
| API | tRPC | 11.0.0-rc.592 | Type-safe endpoints |

### Infrastructure

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Database | PostgreSQL | 15 | Persistent storage |
| Container | Docker | Development & deployment |
| Package Manager | pnpm | 9+ | Monorepo workspace management |
| Process Manager | mprocs | 0.7.3 | Development workflow |

## Architecture Diagram

### Component Interaction Flow

```
┌──────────────────────────────────────────────────────────────┐
│                         User Actions                          │
└──────────────────┬───────────────────────────────────────────┘
                   │
                   ▼
┌──────────────────────────────────────────────────────────────┐
│                    Excalidraw Component                       │
│  User draws/edits elements on canvas                         │
└──────────────────┬───────────────────────────────────────────┘
                   │ onChange event
                   ▼
┌──────────────────────────────────────────────────────────────┐
│              CollaborativeBoard Component                     │
│  1. Receives elements from Excalidraw                        │
│  2. Updates Yjs document (Y.Array)                           │
│  3. Marks transaction origin as "local"                      │
└──────────────────┬───────────────────────────────────────────┘
                   │ Yjs update
                   ▼
┌──────────────────────────────────────────────────────────────┐
│                    Yjs Provider (Custom)                      │
│  1. Encodes Yjs update to binary (lib0)                      │
│  2. Sends via WebSocket                                      │
└──────────────────┬───────────────────────────────────────────┘
                   │ Binary message
                   ▼
┌──────────────────────────────────────────────────────────────┐
│                    WebSocket Server                           │
│  1. Receives binary message                                  │
│  2. Applies update to server-side Yjs doc                    │
│  3. Broadcasts to all other clients in room                  │
│  4. Schedules autosave (debounced 30s)                       │
└──────────────────┬───────────────────────────────────────────┘
                   │ Broadcast
                   ▼
┌──────────────────────────────────────────────────────────────┐
│              Other Clients' Yjs Providers                     │
│  1. Receive binary update                                    │
│  2. Apply to local Yjs document                              │
│  3. Trigger observer                                         │
└──────────────────┬───────────────────────────────────────────┘
                   │ Yjs observe event
                   ▼
┌──────────────────────────────────────────────────────────────┐
│         Other Clients' CollaborativeBoard                     │
│  1. Check transaction origin (not "local")                   │
│  2. Extract elements from Yjs                                │
│  3. Update Excalidraw via API                                │
└──────────────────┬───────────────────────────────────────────┘
                   │ updateScene()
                   ▼
┌──────────────────────────────────────────────────────────────┐
│              Other Users See Changes                          │
│  Canvas updates in real-time                                 │
└──────────────────────────────────────────────────────────────┘
```

## Data Flow

### Session Creation Flow

```
User → Web App → tRPC API → Database
  1. User clicks "Create New Board"
  2. Frontend calls session.create mutation
  3. Server generates unique board ID
  4. Inserts new row in sessions table
  5. Returns board ID to client
  6. Client redirects to /board/[id]/join
```

### Join Session Flow

```
User → Web App → WebSocket Server → Database
  1. User enters name and joins board
  2. Name & color stored in sessionStorage
  3. WebSocket connection established
  4. Server creates/joins room for board ID
  5. Server loads snapshot from database (if exists)
  6. Server sends initial sync (SyncStep1)
  7. Client responds with its state (SyncStep2)
  8. Bidirectional sync established
```

### Synchronization Flow

```
┌─────────────┐         ┌──────────────┐         ┌─────────────┐
│  Client A   │         │   WS Server  │         │  Client B   │
└──────┬──────┘         └──────┬───────┘         └──────┬──────┘
       │                       │                        │
       │  1. User draws        │                        │
       │     ↓                 │                        │
       │  2. Update Yjs doc    │                        │
       │     ↓                 │                        │
       │  3. Binary message    │                        │
       ├──────────────────────→│                        │
       │                       │                        │
       │                       │  4. Apply to server    │
       │                       │     Yjs doc            │
       │                       │     ↓                  │
       │                       │  5. Broadcast          │
       │                       ├───────────────────────→│
       │                       │                        │
       │                       │                        │  6. Apply update
       │                       │                        │     ↓
       │                       │                        │  7. Update canvas
       │                       │                        │
       │                       │  8. Save to DB         │
       │                       │     (after 30s)        │
       │                       │                        │
```

## Synchronization Strategy

### CRDT-Based Conflict Resolution

Pizarron uses **Yjs** (Yet Another Merge) as its CRDT implementation. This provides:

1. **Conflict-Free Merging**: Multiple users can edit simultaneously without conflicts
2. **Eventual Consistency**: All clients converge to the same state
3. **Causality Preservation**: Operations maintain causal relationships
4. **Efficient Encoding**: Binary delta updates minimize network traffic

### Yjs Document Structure

```typescript
const ydoc = new Y.Doc();

// Main data structures
const yElements = ydoc.getArray("elements");  // Drawing elements
const yAppState = ydoc.getMap("appState");    // App state (future use)
const yFiles = ydoc.getMap("files");          // Embedded files (future use)
```

### Sync Protocol (Yjs)

**Step 1: Initial Sync**
- Server sends SyncStep1 (its current state vector)
- Client calculates missing updates

**Step 2: State Exchange**
- Client sends SyncStep2 (missing updates from its perspective)
- Server applies updates and responds with its missing updates

**Step 3: Continuous Sync**
- Clients send incremental updates as changes occur
- Server broadcasts to all other clients
- Each client maintains full document state

### Loop Prevention

**Problem**: Bidirectional sync can cause infinite loops:
```
User edits → Yjs update → Excalidraw update → onChange → Yjs update → ...
```

**Solution**: Transaction origin tracking + sync flag
```typescript
// In apps/web/src/components/CollaborativeBoard.tsx

const isSyncingRef = useRef(false);

// Excalidraw → Yjs
const handleChange = (elements) => {
  if (isSyncingRef.current) return; // Skip if syncing

  yElements.doc?.transact(() => {
    yElements.delete(0, yElements.length);
    yElements.insert(0, elements);
  }, "local"); // Mark as local
};

// Yjs → Excalidraw
yElements.observe((event) => {
  if (event.transaction.origin === "local") return; // Skip own updates

  isSyncingRef.current = true;
  excalidrawAPI.updateScene({ elements: yElements.toArray() });
  isSyncingRef.current = false;
});
```

## WebSocket Protocol

### Connection Establishment

**URL Format**:
```
ws://localhost:4001/{sessionId}?name={userName}&color={userColor}
```

**Example**:
```
ws://localhost:4001/board-abc123xyz?name=Alice&color=%230ea5e9
```

### Message Types

Pizarron uses Yjs protocol messages encoded with lib0:

| Message Type | Value | Purpose |
|-------------|-------|---------|
| MESSAGE_SYNC | 0 | Yjs state synchronization |
| MESSAGE_AWARENESS | 1 | User presence updates |

### Message Format

All messages are binary, encoded using lib0:

```typescript
// Encoding (client or server)
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';

const encoder = encoding.createEncoder();
encoding.writeVarUint(encoder, MESSAGE_SYNC); // Message type
encoding.writeVarUint8Array(encoder, update); // Payload
const message = encoding.toUint8Array(encoder);
ws.send(message);

// Decoding (client or server)
const decoder = decoding.createDecoder(message);
const messageType = decoding.readVarUint(decoder);
const payload = decoding.readVarUint8Array(decoder);
```

### Sync Message Sub-types

| Sub-type | Purpose |
|----------|---------|
| SyncStep1 | Request state vector (what I have) |
| SyncStep2 | Send missing updates |
| Update | Incremental update |

### Awareness Messages

Awareness tracks ephemeral user state:

```typescript
interface AwarenessState {
  user: {
    name: string;
    color: string;
    clientID: number;
  };
}
```

## Persistence Layer

### Database Schema

```sql
-- Main sessions table
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  snapshot BYTEA  -- Yjs state encoded as binary
);

-- Index for cleanup queries
CREATE INDEX idx_sessions_updated_at ON sessions(updated_at);

-- Auto-update trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_sessions_updated_at
  BEFORE UPDATE ON sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
```

### Snapshot Storage Strategy

**Encoding**:
```typescript
import * as Y from 'yjs';

// Create snapshot
const stateAsUpdate = Y.encodeStateAsUpdate(ydoc);
// stateAsUpdate is Uint8Array, stored as BYTEA
```

**Restoration**:
```typescript
// Load from database
const snapshot = await getSessionSnapshot(sessionId); // Uint8Array

// Apply to new Yjs document
const ydoc = new Y.Doc();
if (snapshot) {
  Y.applyUpdate(ydoc, snapshot);
}
```

### Autosave Strategy

**Triggers**:
1. **Periodic**: Every 30 seconds after last update (debounced)
2. **On Close**: When last client disconnects from room

**Implementation** (apps/ws/src/yjs-ws.ts):
```typescript
class Room {
  private saveTimeout: NodeJS.Timeout | null = null;

  scheduleSave() {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }

    this.saveTimeout = setTimeout(() => {
      this.saveSnapshot();
    }, 30000); // 30 seconds
  }

  async saveSnapshot() {
    const update = Y.encodeStateAsUpdate(this.doc);
    await saveSessionSnapshot(this.sessionId, update);
  }
}
```

## Frontend Architecture

### Next.js App Router Structure

```
apps/web/src/app/
├── layout.tsx                 # Root layout
├── page.tsx                   # Home page (create/join)
├── providers.tsx              # React Query & tRPC providers
├── board/
│   └── [id]/
│       ├── page.tsx           # Board page
│       └── join/
│           └── page.tsx       # Name entry page
└── api/
    └── trpc/
        └── [trpc]/
            └── route.ts       # tRPC HTTP handler
```

### Component Architecture

**CollaborativeBoard** (apps/web/src/components/CollaborativeBoard.tsx):
- Main collaboration orchestrator
- Manages Yjs document lifecycle
- Connects Excalidraw to Yjs
- Handles WebSocket provider
- Implements sync logic

**Key Responsibilities**:
1. Initialize Yjs document and provider
2. Set up awareness (user presence)
3. Bidirectional sync (Excalidraw ↔ Yjs)
4. Connection status UI
5. Cleanup on unmount

### State Management

**Server State**: Managed by TanStack Query + tRPC
- Session data fetching
- Optimistic updates
- Cache invalidation

**Collaborative State**: Managed by Yjs
- Canvas elements
- User awareness
- Real-time updates

**Local State**: React useState/useRef
- UI state (connection status)
- Sync flags (isSyncingRef)
- Excalidraw API reference

## Backend Architecture

### WebSocket Server Structure

```
apps/ws/src/
├── server.ts        # Main entry point, uWebSockets.js setup
├── yjs-ws.ts        # Room management, Yjs sync logic
└── db.ts            # Database operations
```

### Room Management

Each board session has one **Room** instance:

```typescript
class Room {
  sessionId: string;
  doc: Y.Doc;              // CRDT document
  awareness: Awareness;    // User presence
  clients: Set<WebSocket>; // Connected clients

  constructor(sessionId: string) { ... }

  addClient(ws: WebSocket) { ... }
  removeClient(ws: WebSocket) { ... }
  handleMessage(ws: WebSocket, message: Uint8Array) { ... }
  broadcastUpdate(update: Uint8Array, sender: WebSocket) { ... }
  scheduleSave() { ... }
  destroy() { ... }
}
```

**Lifecycle**:
1. Created on first client connection
2. Loads snapshot from database
3. Manages all clients for that session
4. Broadcasts updates between clients
5. Saves periodically and on last disconnect
6. Destroys when empty

### Message Handling

```typescript
// In apps/ws/src/yjs-ws.ts

handleMessage(ws: WebSocket, message: Uint8Array) {
  const decoder = decoding.createDecoder(message);
  const messageType = decoding.readVarUint(decoder);

  switch (messageType) {
    case MESSAGE_SYNC:
      // Handle Yjs sync protocol
      const syncType = decoding.readVarUint(decoder);

      if (syncType === SYNC_STEP_1) {
        // Client requests state
        this.sendSyncStep2(ws);
      } else if (syncType === SYNC_STEP_2) {
        // Client sends its updates
        this.applyUpdate(message);
      } else {
        // Incremental update
        this.applyUpdate(message);
        this.broadcastUpdate(message, ws);
      }
      break;

    case MESSAGE_AWARENESS:
      // Broadcast awareness to all clients
      this.broadcastAwareness(message, ws);
      break;
  }
}
```

## Security Considerations

### Current State (v0.1.0)

**No Authentication**:
- Anyone with board URL can join
- No user accounts or permissions
- Session data stored client-side only

**Vulnerabilities**:
- Board IDs are guessable (10 random chars)
- No rate limiting on WebSocket messages
- No input validation on canvas elements
- No CSRF protection (tRPC uses POST by default, which helps)

### Planned Security (v0.4.0+)

1. **Authentication**
   - Email/password or OAuth
   - Session management with httpOnly cookies
   - JWT tokens for API authentication

2. **Authorization**
   - Board ownership model
   - Permission levels (owner, editor, viewer)
   - Private vs public boards

3. **Rate Limiting**
   - Limit WebSocket messages per client
   - Throttle API requests
   - Prevent spam and DoS

4. **Input Validation**
   - Validate canvas element structure
   - Sanitize user-generated content
   - Limit board size and element count

5. **Network Security**
   - HTTPS/WSS in production
   - CORS configuration
   - CSP headers

## Performance Optimizations

### Current Optimizations

1. **Binary Protocol**
   - lib0 encoding reduces message size by ~60% vs JSON
   - Efficient delta updates (only changes sent)

2. **Debounced Saves**
   - Autosave throttled to 30 seconds
   - Prevents database write spikes

3. **Client-Side Caching**
   - TanStack Query caches API responses
   - SessionStorage for user data

4. **Efficient Broadcasting**
   - Messages sent to all clients except sender
   - Avoids echo back to originator

### Future Optimizations

1. **Lazy Loading**
   - Load only visible canvas region
   - Paginate large element arrays

2. **Compression**
   - gzip/brotli for WebSocket messages
   - Compress database snapshots

3. **Connection Pooling**
   - Database connection pooling
   - Reduce connection overhead

4. **Caching Layer**
   - Redis for session data
   - Cache frequently accessed boards

5. **CDN Integration**
   - Serve static assets from CDN
   - Edge caching for board previews

## Design Decisions

### Why Yjs over Operational Transform?

**Yjs (CRDT)**:
- ✓ No central server required for conflict resolution
- ✓ Better offline support
- ✓ Simpler to reason about
- ✓ No transformation functions needed
- ✗ Larger state size

**OT**:
- ✓ Smaller state size
- ✗ Complex transformation functions
- ✗ Requires central server
- ✗ Difficult to implement correctly

**Decision**: Yjs for simplicity and decentralization potential.

### Why uWebSockets.js over ws?

**uWebSockets.js**:
- 10x faster throughput
- Lower memory usage
- Better for high concurrency

**ws**:
- Simpler API
- Better documentation
- More middleware options

**Decision**: uWebSockets.js for performance at scale.

### Why Custom Provider vs y-websocket?

**Custom Provider**:
- ✓ Full control over reconnection logic
- ✓ Custom status events
- ✓ Tailored to our needs
- ✗ More code to maintain

**y-websocket**:
- ✓ Battle-tested
- ✓ Less code
- ✗ Less flexibility
- ✗ Generic implementation

**Decision**: Custom provider for flexibility and learning.

### Why Binary Snapshots vs JSON?

**Binary (Yjs snapshots)**:
- ✓ 60-70% smaller storage
- ✓ Exact CRDT state preservation
- ✓ Fast encoding/decoding
- ✗ Not human-readable

**JSON**:
- ✓ Human-readable
- ✓ Easy debugging
- ✗ Larger storage
- ✗ Requires serialization logic

**Decision**: Binary for efficiency and accuracy.

### Why Next.js App Router vs Pages Router?

**App Router**:
- ✓ Server Components by default
- ✓ Better performance
- ✓ Nested layouts
- ✓ Future of Next.js
- ✗ Steeper learning curve

**Pages Router**:
- ✓ Simpler mental model
- ✓ More examples/tutorials
- ✗ Being phased out
- ✗ Less efficient

**Decision**: App Router for future-proofing and performance.

## Conclusion

Pizarron's architecture prioritizes real-time collaboration, conflict-free synchronization, and developer experience. The use of CRDTs (Yjs) provides strong eventual consistency guarantees, while the binary WebSocket protocol ensures efficient communication. The monorepo structure with pnpm workspaces enables code sharing and type safety across frontend and backend.

Future enhancements will focus on security (authentication, authorization), performance (caching, lazy loading), and features (cursors, chat, templates) while maintaining the core architectural principles.

---

For more details:
- [API Documentation](./API.md)
- [Development Guide](./DEVELOPMENT.md)
- [Deployment Guide](./DEPLOYMENT.md)

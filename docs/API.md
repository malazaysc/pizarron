# Pizarron API Documentation

This document describes all APIs in Pizarron, including tRPC endpoints, WebSocket protocol, and database schema.

## Table of Contents

1. [tRPC API](#trpc-api)
2. [WebSocket API](#websocket-api)
3. [Database Schema](#database-schema)
4. [Data Types](#data-types)
5. [Error Handling](#error-handling)
6. [Examples](#examples)

## tRPC API

Pizarron uses [tRPC](https://trpc.io/) for type-safe API communication between frontend and backend.

### Base URL

**Local Development**: `http://localhost:3000/api/trpc`

**Production**: `https://your-domain.com/api/trpc`

### Router Definition

Located in: `apps/web/src/server/router.ts`

### Endpoints

#### `session.create`

Create a new board session.

**Type**: Mutation

**Input**: None

**Output**:
```typescript
{
  id: string;  // Board ID (e.g., "board-abc123xyz")
}
```

**Example**:
```typescript
const result = await trpc.session.create.mutate();
// result: { id: "board-abc123xyz" }
```

**Implementation**:
- Generates unique board ID using `generateSessionId()` from `@pizarron/lib`
- Inserts new row in `sessions` table with generated ID
- Returns the board ID for client to join

**Error Cases**:
- Database connection failure
- Duplicate ID collision (retry internally)

---

#### `session.get`

Retrieve session data including CRDT snapshot.

**Type**: Query

**Input**:
```typescript
{
  id: string;  // Board ID
}
```

**Output**:
```typescript
{
  id: string;
  snapshot: Uint8Array | null;  // Yjs state as binary
  created_at: Date;
  updated_at: Date;
}
```

**Example**:
```typescript
const session = await trpc.session.get.query({ id: "board-abc123xyz" });
// session: { id: "board-abc123xyz", snapshot: Uint8Array([...]), ... }
```

**Error Cases**:
- Session not found (returns null snapshot)
- Database connection failure
- Invalid board ID format

---

#### `session.saveSnapshot`

Save CRDT state snapshot to database.

**Type**: Mutation

**Input**:
```typescript
{
  id: string;          // Board ID
  update: Uint8Array;  // Yjs state update
}
```

**Output**:
```typescript
{
  success: boolean;
}
```

**Example**:
```typescript
const update = Y.encodeStateAsUpdate(ydoc);
const result = await trpc.session.saveSnapshot.mutate({
  id: "board-abc123xyz",
  update: update
});
// result: { success: true }
```

**Implementation**:
- Upserts session row with new snapshot
- Updates `updated_at` timestamp automatically (via trigger)

**Error Cases**:
- Database write failure
- Invalid board ID
- Corrupted snapshot data

---

### Client Usage

#### Setting up tRPC Client

Located in: `apps/web/src/lib/trpc.ts`

```typescript
import { createTRPCReact } from '@trpc/react-query';
import type { AppRouter } from '../server/router';

export const trpc = createTRPCReact<AppRouter>();
```

#### Using in Components

```typescript
'use client';

import { trpc } from '@/lib/trpc';

function MyComponent() {
  // Query
  const { data, isLoading, error } = trpc.session.get.useQuery({
    id: "board-abc123xyz"
  });

  // Mutation
  const createSession = trpc.session.create.useMutation({
    onSuccess: (data) => {
      console.log('Created session:', data.id);
    },
    onError: (error) => {
      console.error('Failed to create:', error);
    }
  });

  return (
    <button onClick={() => createSession.mutate()}>
      Create Board
    </button>
  );
}
```

---

## WebSocket API

Pizarron uses a custom WebSocket protocol for real-time collaboration based on Yjs sync protocol.

### Connection

**URL Format**:
```
ws://{host}:{port}/{sessionId}?name={userName}&color={userColor}
```

**Example**:
```
ws://localhost:4001/board-abc123xyz?name=Alice&color=%230ea5e9
```

**Query Parameters**:
- `name` (required): User's display name (URL-encoded)
- `color` (required): User's color in hex format (URL-encoded, e.g., `%230ea5e9`)

### Connection Lifecycle

```typescript
// 1. Connect
const ws = new WebSocket(
  `ws://localhost:4001/${sessionId}?name=${encodeURIComponent(name)}&color=${encodeURIComponent(color)}`
);

// 2. Connection established
ws.onopen = () => {
  console.log('Connected');
  // Server automatically sends SyncStep1
};

// 3. Receive messages
ws.onmessage = (event) => {
  const data = new Uint8Array(event.data);
  // Handle binary message
};

// 4. Handle errors
ws.onerror = (error) => {
  console.error('WebSocket error:', error);
};

// 5. Handle close
ws.onclose = () => {
  console.log('Disconnected');
  // Implement reconnection logic
};
```

### Message Protocol

All messages are **binary** and encoded using [lib0](https://github.com/dmonad/lib0).

#### Message Types

| Type | Value | Direction | Purpose |
|------|-------|-----------|---------|
| `MESSAGE_SYNC` | 0 | Bidirectional | Yjs state synchronization |
| `MESSAGE_AWARENESS` | 1 | Bidirectional | User presence updates |

#### Message Structure

```
┌──────────────────┬────────────────────────┐
│  Message Type    │  Payload               │
│  (varuint)       │  (type-specific)       │
└──────────────────┴────────────────────────┘
```

### Sync Messages (Type 0)

Sync messages follow the Yjs sync protocol v1:

#### Sync Message Sub-types

| Sub-type | Value | Purpose |
|----------|-------|---------|
| SyncStep1 | 0 | Request state (send state vector) |
| SyncStep2 | 1 | Send missing updates |
| Update | 2 | Incremental update |

#### SyncStep1: Request State

**Sent by**: Client on connect, Server on first client

**Payload**:
```
┌──────────────┬──────────────────┐
│ Sync Type    │  State Vector    │
│ (0)          │  (Uint8Array)    │
└──────────────┴──────────────────┘
```

**State Vector**: Compressed representation of what the sender has

**Purpose**: "Here's what I have, send me what I'm missing"

#### SyncStep2: Send Updates

**Sent by**: In response to SyncStep1

**Payload**:
```
┌──────────────┬──────────────────┐
│ Sync Type    │  State Update    │
│ (1)          │  (Uint8Array)    │
└──────────────┴──────────────────┘
```

**State Update**: All operations missing from requester

**Purpose**: "Here's everything you don't have"

#### Update: Incremental Change

**Sent by**: Any client making changes

**Payload**:
```
┌──────────────┬──────────────────┐
│ Sync Type    │  Update          │
│ (2)          │  (Uint8Array)    │
└──────────────┴──────────────────┘
```

**Update**: Binary encoded Yjs operations

**Purpose**: "Here's my latest change"

### Awareness Messages (Type 1)

Awareness messages broadcast ephemeral user state (cursor, presence, etc.).

**Payload**:
```
┌──────────────────────────────────────┐
│  Awareness Update (Uint8Array)       │
│  - client ID                         │
│  - awareness state (JSON)            │
└──────────────────────────────────────┘
```

**Awareness State**:
```typescript
{
  user: {
    name: string;
    color: string;
    clientID: number;
  }
}
```

### Encoding/Decoding Messages

#### Encoding (Client)

```typescript
import * as encoding from 'lib0/encoding';
import * as syncProtocol from 'y-protocols/sync';

// Create encoder
const encoder = encoding.createEncoder();

// Write message type
encoding.writeVarUint(encoder, MESSAGE_SYNC);

// Write sync data
syncProtocol.writeSyncStep1(encoder, ydoc);

// Convert to Uint8Array and send
const message = encoding.toUint8Array(encoder);
ws.send(message);
```

#### Decoding (Client or Server)

```typescript
import * as decoding from 'lib0/decoding';
import * as syncProtocol from 'y-protocols/sync';

// Create decoder from message
const decoder = decoding.createDecoder(message);

// Read message type
const messageType = decoding.readVarUint(decoder);

if (messageType === MESSAGE_SYNC) {
  syncProtocol.readSyncMessage(decoder, encoder, ydoc, this);
} else if (messageType === MESSAGE_AWARENESS) {
  awarenessProtocol.applyAwarenessUpdate(
    awareness,
    decoding.readVarUint8Array(decoder),
    this
  );
}
```

### Server-Side Message Handling

Located in: `apps/ws/src/yjs-ws.ts`

```typescript
class Room {
  handleMessage(ws: WebSocket, message: Uint8Array) {
    const decoder = decoding.createDecoder(message);
    const encoder = encoding.createEncoder();
    const messageType = decoding.readVarUint(decoder);

    switch (messageType) {
      case MESSAGE_SYNC:
        // Handle sync protocol
        syncProtocol.readSyncMessage(
          decoder,
          encoder,
          this.doc,
          ws
        );

        // Send response if encoder has data
        const response = encoding.toUint8Array(encoder);
        if (response.length > 1) {
          ws.send(response);
        }

        // Broadcast update to other clients
        this.broadcastUpdate(message, ws);

        // Schedule autosave
        this.scheduleSave();
        break;

      case MESSAGE_AWARENESS:
        // Broadcast awareness to all clients
        this.clients.forEach((client) => {
          if (client !== ws && client.readyState === WebSocket.OPEN) {
            client.send(message);
          }
        });
        break;
    }
  }
}
```

---

## Database Schema

### Sessions Table

Located in: `infra/init.sql`

```sql
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  snapshot BYTEA
);
```

#### Columns

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | TEXT | No | - | Unique board ID (e.g., "board-abc123xyz") |
| `created_at` | TIMESTAMPTZ | No | NOW() | Session creation timestamp |
| `updated_at` | TIMESTAMPTZ | No | NOW() | Last update timestamp |
| `snapshot` | BYTEA | Yes | NULL | Yjs CRDT state (binary) |

#### Indexes

```sql
-- Index for potential cleanup queries
CREATE INDEX IF NOT EXISTS idx_sessions_updated_at
  ON sessions(updated_at);
```

#### Triggers

```sql
-- Auto-update updated_at on row modification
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

#### Sample Data

```sql
-- Example row
INSERT INTO sessions (id, snapshot) VALUES (
  'board-abc123xyz',
  E'\\x010001...'  -- Binary Yjs snapshot
);

-- Query sessions
SELECT
  id,
  created_at,
  updated_at,
  octet_length(snapshot) as snapshot_size_bytes
FROM sessions
ORDER BY updated_at DESC
LIMIT 10;
```

---

## Data Types

### Shared Types

Located in: `packages/types/src/index.ts`

#### AwarenessState

```typescript
export interface AwarenessState {
  user: {
    name: string;
    color: string;
    clientID: number;
  };
}
```

**Usage**: User presence information broadcast via awareness protocol

**Example**:
```typescript
const awarenessState: AwarenessState = {
  user: {
    name: "Alice",
    color: "#0ea5e9",
    clientID: 123456789
  }
};
```

#### WSMessage

```typescript
export interface WSMessage {
  type: 'sync' | 'awareness';
  data: Uint8Array;
}
```

**Usage**: Internal type for WebSocket message handling

#### Session

```typescript
export interface Session {
  id: string;
  created_at: Date;
  updated_at: Date;
  snapshot: Uint8Array | null;
}
```

**Usage**: Database session record

### Excalidraw Types

Pizarron uses types from `@excalidraw/excalidraw` package:

#### ExcalidrawElement

```typescript
import type { ExcalidrawElement } from '@excalidraw/excalidraw/types/element/types';

// Example element
{
  id: "element-123",
  type: "rectangle",
  x: 100,
  y: 100,
  width: 200,
  height: 150,
  angle: 0,
  strokeColor: "#000000",
  backgroundColor: "#ffffff",
  fillStyle: "solid",
  strokeWidth: 2,
  // ... many more properties
}
```

#### AppState

```typescript
import type { AppState } from '@excalidraw/excalidraw/types/types';

// Example app state
{
  viewBackgroundColor: "#ffffff",
  currentItemStrokeColor: "#000000",
  currentItemBackgroundColor: "transparent",
  zoom: { value: 1 },
  // ... many more properties
}
```

---

## Error Handling

### tRPC Errors

```typescript
import { TRPCError } from '@trpc/server';

// Throwing errors in tRPC procedures
throw new TRPCError({
  code: 'NOT_FOUND',
  message: 'Session not found',
});
```

**Error Codes**:
- `BAD_REQUEST`: Invalid input
- `NOT_FOUND`: Resource doesn't exist
- `INTERNAL_SERVER_ERROR`: Server error
- `UNAUTHORIZED`: Not authenticated (future)
- `FORBIDDEN`: Not authorized (future)

### WebSocket Errors

**Connection Errors**:
```typescript
ws.onerror = (error) => {
  console.error('WebSocket error:', error);
  // Implement reconnection logic
};

ws.onclose = (event) => {
  if (!event.wasClean) {
    console.error('Connection lost, reconnecting...');
    // Reconnect with exponential backoff
  }
};
```

**Protocol Errors**:
- Invalid message format → ignored
- Decode failure → connection closed
- Unknown message type → ignored

### Database Errors

```typescript
try {
  const result = await sql`
    INSERT INTO sessions (id) VALUES (${id})
  `;
} catch (error) {
  if (error.code === '23505') {
    // Unique violation (duplicate ID)
    throw new TRPCError({
      code: 'CONFLICT',
      message: 'Session ID already exists',
    });
  }
  throw error;
}
```

---

## Examples

### Full Client Implementation

#### 1. Create Session

```typescript
'use client';

import { trpc } from '@/lib/trpc';
import { useRouter } from 'next/navigation';

function CreateBoard() {
  const router = useRouter();
  const createSession = trpc.session.create.useMutation();

  const handleCreate = async () => {
    try {
      const { id } = await createSession.mutateAsync();
      router.push(`/board/${id}/join`);
    } catch (error) {
      console.error('Failed to create board:', error);
    }
  };

  return (
    <button onClick={handleCreate} disabled={createSession.isLoading}>
      {createSession.isLoading ? 'Creating...' : 'Create New Board'}
    </button>
  );
}
```

#### 2. Join Session with WebSocket

```typescript
'use client';

import { useEffect, useState } from 'react';
import * as Y from 'yjs';
import { YjsProvider } from '@/lib/yjs-provider';

function CollaborativeBoard({ sessionId }: { sessionId: string }) {
  const [ydoc] = useState(() => new Y.Doc());
  const [provider, setProvider] = useState<YjsProvider | null>(null);
  const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');

  useEffect(() => {
    const userName = sessionStorage.getItem('userName') || 'Anonymous';
    const userColor = sessionStorage.getItem('userColor') || '#0ea5e9';

    const wsUrl = `${process.env.NEXT_PUBLIC_WS_URL}/${sessionId}`;
    const provider = new YjsProvider(wsUrl, ydoc, {
      params: { name: userName, color: userColor }
    });

    provider.on('status', (event: { status: string }) => {
      setStatus(event.status as any);
    });

    setProvider(provider);

    return () => {
      provider.destroy();
    };
  }, [sessionId, ydoc]);

  return (
    <div>
      <div>Status: {status}</div>
      {/* Excalidraw canvas here */}
    </div>
  );
}
```

#### 3. Sync Excalidraw with Yjs

```typescript
const yElements = ydoc.getArray<ExcalidrawElement>('elements');
const excalidrawAPIRef = useRef<ExcalidrawImperativeAPI | null>(null);
const isSyncingRef = useRef(false);

// Excalidraw → Yjs
const handleChange = useCallback((elements: readonly ExcalidrawElement[]) => {
  if (isSyncingRef.current) return;

  yElements.doc?.transact(() => {
    yElements.delete(0, yElements.length);
    yElements.insert(0, elements as ExcalidrawElement[]);
  }, 'local');
}, [yElements]);

// Yjs → Excalidraw
useEffect(() => {
  const observer = (event: Y.YArrayEvent<ExcalidrawElement>) => {
    if (event.transaction.origin === 'local') return;

    const elements = yElements.toArray();
    if (excalidrawAPIRef.current) {
      isSyncingRef.current = true;
      excalidrawAPIRef.current.updateScene({ elements });
      isSyncingRef.current = false;
    }
  };

  yElements.observe(observer);
  return () => yElements.unobserve(observer);
}, [yElements]);
```

### Full Server Implementation

#### WebSocket Server Setup

```typescript
import uWS from 'uWebSockets.js';
import { Room } from './yjs-ws';

const rooms = new Map<string, Room>();

uWS.App()
  .ws('/:sessionId', {
    open: (ws) => {
      const sessionId = ws.sessionId;
      const name = ws.name;
      const color = ws.color;

      let room = rooms.get(sessionId);
      if (!room) {
        room = new Room(sessionId);
        rooms.set(sessionId, room);
      }

      room.addClient(ws);
    },

    message: (ws, message) => {
      const sessionId = ws.sessionId;
      const room = rooms.get(sessionId);

      if (room) {
        room.handleMessage(ws, new Uint8Array(message));
      }
    },

    close: (ws) => {
      const sessionId = ws.sessionId;
      const room = rooms.get(sessionId);

      if (room) {
        room.removeClient(ws);

        if (room.clients.size === 0) {
          room.destroy();
          rooms.delete(sessionId);
        }
      }
    }
  })
  .listen(4001, (socket) => {
    if (socket) {
      console.log('WebSocket server listening on port 4001');
    }
  });
```

---

## Testing APIs

### Testing tRPC Endpoints

```bash
# Using curl (create session)
curl -X POST http://localhost:3000/api/trpc/session.create \
  -H "Content-Type: application/json" \
  -d '{}'

# Response: { "result": { "data": { "id": "board-abc123xyz" } } }
```

### Testing WebSocket Connection

```javascript
// Browser console
const ws = new WebSocket('ws://localhost:4001/board-test123?name=Alice&color=%230ea5e9');

ws.onopen = () => console.log('Connected');
ws.onmessage = (e) => console.log('Message:', e.data);
ws.onerror = (e) => console.error('Error:', e);
ws.onclose = () => console.log('Disconnected');
```

### Testing Database Directly

```bash
# Connect to database
docker exec -it pizarron-db psql -U postgres -d collab

# Query sessions
SELECT id, created_at, octet_length(snapshot) as size
FROM sessions
ORDER BY created_at DESC;

# Delete test sessions
DELETE FROM sessions WHERE id LIKE 'board-test%';
```

---

For more information:
- [Architecture Documentation](./ARCHITECTURE.md)
- [Development Guide](./DEVELOPMENT.md)
- [Yjs Documentation](https://docs.yjs.dev/)
- [tRPC Documentation](https://trpc.io/)

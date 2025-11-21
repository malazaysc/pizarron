import * as Y from "yjs";
import * as awarenessProtocol from "y-protocols/awareness";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import * as syncProtocol from "y-protocols/sync";
import type { WebSocket } from "uWebSockets.js";
import { loadSnapshot, saveSnapshot } from "./db.js";

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;

type WSUserData = any;

export class Room {
  public doc: Y.Doc;
  public awareness: awarenessProtocol.Awareness;
  public clients = new Set<WebSocket<WSUserData>>();
  private sessionId: string;
  private autosaveTimer: NodeJS.Timeout | null = null;

  constructor(sessionId: string) {
    this.sessionId = sessionId;
    this.doc = new Y.Doc();
    this.awareness = new awarenessProtocol.Awareness(this.doc);

    // Initialize Excalidraw structure
    this.doc.getArray("elements");
    this.doc.getMap("appState");
    this.doc.getMap("files");

    // Listen to awareness changes
    this.awareness.on("change", () => {
      this.broadcastAwareness();
    });

    // Listen to document updates
    this.doc.on("update", () => {
      this.scheduleAutosave();
    });

    // Load initial snapshot
    this.loadInitialState();

    console.log(`[${sessionId}] Room created`);
  }

  private async loadInitialState() {
    try {
      const snapshot = await loadSnapshot(this.sessionId);
      if (snapshot) {
        Y.applyUpdate(this.doc, snapshot);
        console.log(`[${this.sessionId}] Loaded snapshot`);
      }
    } catch (error) {
      console.error(`[${this.sessionId}] Failed to load snapshot:`, error);
    }
  }

  private scheduleAutosave() {
    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
    }

    this.autosaveTimer = setTimeout(async () => {
      try {
        const update = Y.encodeStateAsUpdate(this.doc);
        await saveSnapshot(this.sessionId, update);
        console.log(`[${this.sessionId}] Autosaved`);
      } catch (error) {
        console.error(`[${this.sessionId}] Autosave failed:`, error);
      }
    }, 30000); // 30 seconds
  }

  public addClient(ws: WebSocket<WSUserData>, userData: { name: string; color: string }) {
    this.clients.add(ws);
    (ws as any).room = this;

    // Set awareness state for this client
    const clientId = Math.random().toString(36).substring(7);
    (ws as any).clientId = clientId;

    this.awareness.setLocalStateField("user", {
      name: userData.name,
      color: userData.color,
      clientId,
    });

    // Send initial sync
    const encoder = encoding.createEncoder();
    syncProtocol.writeSyncStep1(encoder, this.doc);
    this.sendMessage(ws, new Uint8Array([MESSAGE_SYNC, ...encoding.toUint8Array(encoder)]));

    // Send awareness states
    this.sendAwarenessToClient(ws);

    console.log(`[${this.sessionId}] Client added (${this.clients.size} total)`);
  }

  public handleMessage(ws: WebSocket<WSUserData>, message: ArrayBuffer) {
    const uint8 = new Uint8Array(message);
    const messageType = uint8[0];

    if (messageType === MESSAGE_SYNC) {
      const decoder = decoding.createDecoder(uint8.slice(1));
      const encoder = encoding.createEncoder();
      syncProtocol.readSyncMessage(decoder, encoder, this.doc, null);

      if (encoding.length(encoder) > 0) {
        this.sendMessage(ws, new Uint8Array([MESSAGE_SYNC, ...encoding.toUint8Array(encoder)]));
      }

      // Broadcast update to other clients
      const update = uint8.slice(1);
      this.broadcast(new Uint8Array([MESSAGE_SYNC, ...update]), ws);
    } else if (messageType === MESSAGE_AWARENESS) {
      this.broadcastAwareness(ws);
    }
  }

  public handleClose(ws: WebSocket<WSUserData>) {
    this.clients.delete(ws);

    const clientId = (ws as any).clientId;
    if (clientId) {
      this.awareness.setLocalState(null);
    }

    console.log(`[${this.sessionId}] Client removed (${this.clients.size} remaining)`);

    if (this.clients.size === 0) {
      this.saveAndCleanup();
    }
  }

  private async saveAndCleanup() {
    console.log(`[${this.sessionId}] Room empty, saving and cleaning up`);

    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
    }

    try {
      const update = Y.encodeStateAsUpdate(this.doc);
      await saveSnapshot(this.sessionId, update);
      console.log(`[${this.sessionId}] Final save complete`);
    } catch (error) {
      console.error(`[${this.sessionId}] Final save failed:`, error);
    }

    this.doc.destroy();
    this.awareness.destroy();
  }

  private sendMessage(ws: WebSocket<WSUserData>, message: Uint8Array) {
    ws.send(message, true);
  }

  private broadcast(message: Uint8Array, excludeWs?: WebSocket<WSUserData>) {
    this.clients.forEach((client) => {
      if (client !== excludeWs) {
        this.sendMessage(client, message);
      }
    });
  }

  private sendAwarenessToClient(ws: WebSocket<WSUserData>) {
    const encoder = awarenessProtocol.encodeAwarenessUpdate(
      this.awareness,
      Array.from(this.awareness.getStates().keys())
    );
    this.sendMessage(ws, new Uint8Array([MESSAGE_AWARENESS, ...encoder]));
  }

  private broadcastAwareness(excludeWs?: WebSocket<WSUserData>) {
    const encoder = awarenessProtocol.encodeAwarenessUpdate(
      this.awareness,
      Array.from(this.awareness.getStates().keys())
    );
    this.broadcast(new Uint8Array([MESSAGE_AWARENESS, ...encoder]), excludeWs);
  }
}

export function setupWSConnection(
  ws: WebSocket<WSUserData>,
  sessionId: string,
  userData: { name: string; color: string },
  rooms: Map<string, Room>
) {
  let room = rooms.get(sessionId);

  if (!room) {
    room = new Room(sessionId);
    rooms.set(sessionId, room);

    // Clean up room when empty
    const originalHandleClose = room.handleClose.bind(room);
    room.handleClose = (ws: WebSocket<WSUserData>) => {
      originalHandleClose(ws);
      if (room!.clients.size === 0) {
        rooms.delete(sessionId);
      }
    };
  }

  room.addClient(ws, userData);
}

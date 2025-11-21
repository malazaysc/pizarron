import * as Y from "yjs";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import * as syncProtocol from "y-protocols/sync";
import * as awarenessProtocol from "y-protocols/awareness";

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;

type StatusEvent = {
  status: "connecting" | "connected" | "disconnected";
};

export class YjsWebSocketProvider {
  private doc: Y.Doc;
  private ws: WebSocket | null = null;
  private url: string;
  private listeners = new Map<string, Set<Function>>();
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private shouldReconnect = true;
  public awareness: awarenessProtocol.Awareness;

  constructor(url: string, doc: Y.Doc) {
    this.url = url;
    this.doc = doc;
    this.awareness = new awarenessProtocol.Awareness(doc);

    this.connect();

    // Listen to document updates
    this.doc.on("update", this.handleDocUpdate);

    // Listen to awareness changes and broadcast them
    this.awareness.on("update", this.handleAwarenessUpdate);
  }

  private connect() {
    if (!this.shouldReconnect) return;

    this.emit("status", { status: "connecting" });

    try {
      this.ws = new WebSocket(this.url);
      this.ws.binaryType = "arraybuffer";

      this.ws.onopen = () => {
        console.log("WebSocket connected");
        this.reconnectAttempts = 0;
        this.emit("status", { status: "connected" });

        // Send initial sync
        this.sendSyncStep1();
      };

      this.ws.onmessage = (event) => {
        this.handleMessage(new Uint8Array(event.data));
      };

      this.ws.onerror = (error) => {
        console.error("WebSocket error:", error);
      };

      this.ws.onclose = () => {
        console.log("WebSocket closed");
        this.emit("status", { status: "disconnected" });
        this.ws = null;

        // Attempt to reconnect
        if (this.shouldReconnect && this.reconnectAttempts < this.maxReconnectAttempts) {
          this.reconnectAttempts++;
          const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
          console.log(`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);

          this.reconnectTimeout = setTimeout(() => {
            this.connect();
          }, delay);
        }
      };
    } catch (error) {
      console.error("Failed to create WebSocket:", error);
      this.emit("status", { status: "disconnected" });
    }
  }

  private sendSyncStep1() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const encoder = encoding.createEncoder();
    syncProtocol.writeSyncStep1(encoder, this.doc);
    const message = new Uint8Array([MESSAGE_SYNC, ...encoding.toUint8Array(encoder)]);
    this.ws.send(message);
  }

  private handleMessage(message: Uint8Array) {
    const messageType = message[0];

    if (messageType === MESSAGE_SYNC) {
      const decoder = decoding.createDecoder(message.slice(1));
      const encoder = encoding.createEncoder();

      syncProtocol.readSyncMessage(decoder, encoder, this.doc, this);

      // Send sync response if needed
      const response = encoding.toUint8Array(encoder);
      if (response.length > 0) {
        this.send(new Uint8Array([MESSAGE_SYNC, ...response]));
      }
    } else if (messageType === MESSAGE_AWARENESS) {
      // Handle awareness updates from other clients
      awarenessProtocol.applyAwarenessUpdate(
        this.awareness,
        message.slice(1),
        this
      );
    }
  }

  private handleAwarenessUpdate = ({ added, updated, removed }: any) => {
    const changedClients = added.concat(updated).concat(removed);
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(this.awareness, changedClients)
    );
    this.send(encoding.toUint8Array(encoder));
  };

  private handleDocUpdate = (update: Uint8Array, origin: any) => {
    // Don't send updates that came from the network
    if (origin === this) return;

    // Encode and send the update
    const encoder = encoding.createEncoder();
    syncProtocol.writeUpdate(encoder, update);
    this.send(new Uint8Array([MESSAGE_SYNC, ...encoding.toUint8Array(encoder)]));
  };

  private send(message: Uint8Array) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(message);
    }
  }

  public on(event: string, callback: (data: any) => void) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
  }

  public off(event: string, callback: (data: any) => void) {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.delete(callback);
    }
  }

  private emit(event: string, data: any) {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.forEach((callback) => callback(data));
    }
  }

  public destroy() {
    this.shouldReconnect = false;

    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
    }

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    this.doc.off("update", this.handleDocUpdate);
    this.awareness.off("update", this.handleAwarenessUpdate);
    this.awareness.destroy();
    this.listeners.clear();
  }
}

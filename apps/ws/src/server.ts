import dotenv from "dotenv";
import { App, DEDICATED_COMPRESSOR_3KB, type HttpRequest } from "uWebSockets.js";
import { setupWSConnection, Room } from "./yjs-ws.js";

// Load environment variables
dotenv.config();

const PORT = parseInt(process.env.WS_PORT || "4001", 10);

const rooms = new Map<string, Room>();

const app = App()
  .ws("/:sessionId", {
    compression: DEDICATED_COMPRESSOR_3KB,
    maxPayloadLength: 16 * 1024 * 1024,
    idleTimeout: 60,

    upgrade: (res, req, context) => {
      const url = req.getUrl();
      const query = req.getQuery();
      const sessionId = url.split("/")[1];

      if (!sessionId) {
        res.close();
        return;
      }

      const params = new URLSearchParams(query);
      const name = params.get("name") || "Anonymous";
      const color = params.get("color") || "#000000";

      // Store user data for the upgrade
      res.upgrade(
        { sessionId, name, color },
        req.getHeader("sec-websocket-key"),
        req.getHeader("sec-websocket-protocol"),
        req.getHeader("sec-websocket-extensions"),
        context
      );
    },

    open: (ws) => {
      const userData = ws.getUserData() as { sessionId: string; name: string; color: string };
      console.log(`[${userData.sessionId}] Client connected: ${userData.name}`);
      setupWSConnection(ws, userData.sessionId, { name: userData.name, color: userData.color }, rooms);
    },

    message: (ws, message) => {
      const room = (ws as any).room as Room | undefined;
      if (room) {
        room.handleMessage(ws, message);
      }
    },

    close: (ws) => {
      const room = (ws as any).room as Room | undefined;
      if (room) {
        room.handleClose(ws);
      }
    },
  })
  .listen(PORT, (token) => {
    if (token) {
      console.log(`WebSocket server listening on port ${PORT}`);
    } else {
      console.error("Failed to listen on port", PORT);
    }
  });

console.log("WebSocket server started");

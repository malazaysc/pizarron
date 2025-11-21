"use client";

import { useEffect, useState, useRef } from "react";
import dynamic from "next/dynamic";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import * as Y from "yjs";
import { YjsWebSocketProvider } from "@/lib/yjs-provider";
import { trpc } from "@/lib/trpc";
import { ConnectedUsers } from "@/components/ConnectedUsers";
import "@excalidraw/excalidraw/index.css";

// Dynamically import Excalidraw to avoid SSR issues
const Excalidraw = dynamic(
  async () => (await import("@excalidraw/excalidraw")).Excalidraw,
  {
    ssr: false,
  }
);

interface Props {
  sessionId: string;
  userName: string;
  userColor: string;
}

export function CollaborativeBoard({ sessionId, userName, userColor }: Props) {
  const [excalidrawAPI, setExcalidrawAPI] = useState<ExcalidrawImperativeAPI | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const providerRef = useRef<YjsWebSocketProvider | null>(null);
  const ydocRef = useRef<Y.Doc | null>(null);
  const isSyncingRef = useRef(false);

  const sessionQuery = trpc.session.get.useQuery({ id: sessionId });
  const saveSnapshot = trpc.session.saveSnapshot.useMutation();

  // Initialize Yjs document and WebSocket connection
  useEffect(() => {
    if (!sessionQuery.data || !excalidrawAPI) return;

    console.log("Initializing Yjs and WebSocket for session:", sessionId);

    const ydoc = new Y.Doc();
    ydocRef.current = ydoc;

    const yElements = ydoc.getArray("elements");
    const yAppState = ydoc.getMap("appState");

    // Load initial snapshot if available
    if (sessionQuery.data.snapshot) {
      try {
        Y.applyUpdate(ydoc, sessionQuery.data.snapshot);
        console.log("Loaded snapshot from database");
      } catch (error) {
        console.error("Failed to apply snapshot:", error);
      }
    }

    // WebSocket URL
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:4001";
    const wsFullUrl = `${wsUrl}/${sessionId}?name=${encodeURIComponent(userName)}&color=${encodeURIComponent(userColor)}`;

    // Create WebSocket provider
    const provider = new YjsWebSocketProvider(wsFullUrl, ydoc);
    providerRef.current = provider;

    provider.on("status", (event: { status: "connecting" | "connected" | "disconnected" }) => {
      console.log("WebSocket status:", event.status);
      setConnectionStatus(event.status);

      // Set local user awareness when connected
      if (event.status === "connected") {
        provider.awareness.setLocalStateField("user", {
          name: userName,
          color: userColor,
        });
      }
    });

    // Sync Yjs to Excalidraw (when remote changes come in)
    const syncToExcalidraw = () => {
      if (isSyncingRef.current) {
        console.log("Skipping sync to Excalidraw (already syncing)");
        return;
      }

      isSyncingRef.current = true;

      try {
        const elements = yElements.toArray();
        console.log("Syncing to Excalidraw:", elements.length, "elements");

        // Only update scene if we have elements, don't interfere with empty state
        if (elements.length > 0) {
          excalidrawAPI.updateScene({
            elements: elements as any,
          });
        }
      } catch (error) {
        console.error("Error syncing to Excalidraw:", error);
      }

      setTimeout(() => {
        isSyncingRef.current = false;
      }, 100);
    };

    // Observer that only syncs REMOTE changes to Excalidraw
    const yElementsObserver = (event: Y.YArrayEvent<any>, transaction: Y.Transaction) => {
      // Ignore local changes - only sync remote changes
      if (transaction.origin === "local") {
        console.log("Ignoring local Yjs change");
        return;
      }

      console.log("Remote Yjs change detected, syncing to Excalidraw");
      syncToExcalidraw();
    };

    // Sync Excalidraw to Yjs (when local changes happen)
    const unsubscribe = excalidrawAPI.onChange((elements, appState) => {
      if (isSyncingRef.current) return;

      console.log("Excalidraw onChange:", elements.length, "elements");

      try {
        // Mark this as a local change so we don't sync it back to Excalidraw
        isSyncingRef.current = true;

        ydoc.transact(() => {
          // Update elements
          const currentElements = yElements.toArray();

          // Only update if there's an actual difference
          if (JSON.stringify(currentElements) !== JSON.stringify(elements)) {
            yElements.delete(0, yElements.length);
            yElements.push(elements.map((el: any) => ({ ...el })));
          }
        }, "local"); // Mark transaction origin as "local"

        // Reset the flag after a short delay
        setTimeout(() => {
          isSyncingRef.current = false;
        }, 50);
      } catch (error) {
        console.error("Error syncing from Excalidraw:", error);
        isSyncingRef.current = false;
      }
    });

    // Flag to track if observer is set up
    let isObserverSetup = false;

    // Only observe remote changes after initial load
    const observerTimeout = setTimeout(() => {
      console.log("Setting up Yjs observers");
      yElements.observe(yElementsObserver);
      isObserverSetup = true;

      // Load initial data if we have a snapshot
      if (sessionQuery.data.snapshot && yElements.length > 0) {
        syncToExcalidraw();
      }
    }, 500); // Give Excalidraw time to fully initialize

    // Autosave every 30 seconds
    const autosaveInterval = setInterval(() => {
      try {
        const update = Y.encodeStateAsUpdate(ydoc);
        saveSnapshot.mutate({
          id: sessionId,
          update: new Uint8Array(update),
        });
        console.log("Autosaved snapshot");
      } catch (error) {
        console.error("Autosave failed:", error);
      }
    }, 30000);

    // Cleanup
    return () => {
      console.log("Cleaning up WebSocket and Yjs");
      clearTimeout(observerTimeout);
      clearInterval(autosaveInterval);
      unsubscribe();

      // Only unobserve if we actually set up the observer
      if (isObserverSetup) {
        yElements.unobserve(yElementsObserver);
      }

      provider.destroy();
      ydoc.destroy();
    };
  }, [sessionQuery.data, excalidrawAPI, sessionId, userName, userColor, saveSnapshot]);

  if (sessionQuery.isLoading) {
    return (
      <div className="h-full flex items-center justify-center bg-gray-50">
        <div className="text-gray-600">Loading board...</div>
      </div>
    );
  }

  if (sessionQuery.isError) {
    return (
      <div className="h-full flex items-center justify-center bg-gray-50">
        <div className="text-red-600">Error loading board</div>
      </div>
    );
  }

  return (
    <div className="h-full w-full relative">
      {/* Connected Users Display */}
      <ConnectedUsers
        awareness={providerRef.current?.awareness || null}
        currentUserName={userName}
      />

      {/* Connection status indicator */}
      <div className="absolute top-4 right-4 z-10">
        <div
          className={`px-3 py-2 rounded-lg text-sm font-medium ${
            connectionStatus === "connected"
              ? "bg-green-100 text-green-800"
              : connectionStatus === "connecting"
              ? "bg-yellow-100 text-yellow-800"
              : "bg-red-100 text-red-800"
          }`}
        >
          {connectionStatus === "connected"
            ? "Connected"
            : connectionStatus === "connecting"
            ? "Connecting..."
            : "Disconnected"}
        </div>
      </div>

      <Excalidraw
        excalidrawAPI={(api) => setExcalidrawAPI(api)}
        isCollaborating={true}
        initialData={{
          appState: {
            viewBackgroundColor: "#ffffff",
          },
        }}
      />
    </div>
  );
}

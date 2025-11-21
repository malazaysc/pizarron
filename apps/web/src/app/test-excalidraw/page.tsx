"use client";

import dynamic from "next/dynamic";
import "@excalidraw/excalidraw/index.css";

const Excalidraw = dynamic(
  async () => (await import("@excalidraw/excalidraw")).Excalidraw,
  { ssr: false }
);

export default function TestExcalidrawPage() {
  return (
    <div style={{ height: "100vh", width: "100vw" }}>
      <h1 style={{
        position: "absolute",
        top: "16px",
        left: "16px",
        zIndex: 10,
        background: "white",
        padding: "8px 16px",
        borderRadius: "4px",
        boxShadow: "0 2px 4px rgba(0,0,0,0.1)"
      }}>
        Simple Excalidraw Test
      </h1>
      <Excalidraw />
    </div>
  );
}

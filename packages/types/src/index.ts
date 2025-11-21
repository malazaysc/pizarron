export type AwarenessState = {
  clientId: string;
  name: string;
  color: string;
  cursor: { x: number; y: number } | null;
};

export type WSMessage =
  | { type: "sync"; payload: string } // base64 encoded Uint8Array
  | { type: "awareness"; payload: AwarenessState };

export type WSMessageToClient =
  | { type: "sync"; payload: string }
  | { type: "awareness"; payload: AwarenessState[] }
  | { type: "initial-state"; payload: string };

export type Session = {
  id: string;
  created_at: Date;
  updated_at: Date;
  snapshot: Buffer | null;
};

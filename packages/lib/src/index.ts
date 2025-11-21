import { randomBytes } from "crypto";

export function generateSessionId(): string {
  const id = randomBytes(5).toString("base64url").substring(0, 10);
  return `board-${id}`;
}

export const COLOR_PALETTE = [
  "#ff4d4f",
  "#40a9ff",
  "#73d13d",
  "#9254de",
  "#faad14",
  "#13c2c2",
];

export function getRandomColor(): string {
  return COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)];
}

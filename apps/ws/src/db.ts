import postgres from "postgres";
import dotenv from "dotenv";

// Load environment variables
dotenv.config();

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("ERROR: DATABASE_URL environment variable is not set");
  console.error("Make sure apps/ws/.env exists with:");
  console.error("DATABASE_URL=postgres://postgres:password@localhost:5432/collab");
  process.exit(1);
}

export const sql = postgres(DATABASE_URL, {
  max: 10,
  idle_timeout: 20,
  connect_timeout: 10,
});

export async function loadSnapshot(sessionId: string): Promise<Uint8Array | null> {
  const [row] = await sql<{ snapshot: Buffer | null }[]>`
    SELECT snapshot FROM sessions WHERE id = ${sessionId}
  `;

  if (!row || !row.snapshot) {
    return null;
  }

  return new Uint8Array(row.snapshot);
}

export async function saveSnapshot(sessionId: string, update: Uint8Array): Promise<void> {
  await sql`
    UPDATE sessions
    SET snapshot = ${Buffer.from(update)}, updated_at = NOW()
    WHERE id = ${sessionId}
  `;
}

import { initTRPC } from "@trpc/server";
import superjson from "superjson";
import { z } from "zod";
import { sql } from "@/lib/db";
import { generateSessionId } from "@pizarron/lib";
import type { Session } from "@pizarron/types";

const t = initTRPC.create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;

export const appRouter = router({
  session: router({
    create: publicProcedure.mutation(async () => {
      const id = generateSessionId();

      await sql`
        INSERT INTO sessions (id, created_at, updated_at)
        VALUES (${id}, NOW(), NOW())
      `;

      return { id };
    }),

    get: publicProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input }) => {
        const [session] = await sql<Session[]>`
          SELECT id, created_at, updated_at, snapshot
          FROM sessions
          WHERE id = ${input.id}
        `;

        if (!session) {
          throw new Error("Session not found");
        }

        return {
          id: session.id,
          snapshot: session.snapshot ? new Uint8Array(session.snapshot) : null,
        };
      }),

    saveSnapshot: publicProcedure
      .input(
        z.object({
          id: z.string(),
          update: z.instanceof(Uint8Array),
        })
      )
      .mutation(async ({ input }) => {
        await sql`
          UPDATE sessions
          SET snapshot = ${input.update}, updated_at = NOW()
          WHERE id = ${input.id}
        `;

        return { success: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;

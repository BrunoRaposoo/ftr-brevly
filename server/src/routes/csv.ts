import { randomUUID } from "node:crypto";
import { type FastifyInstance } from "fastify";
import { type Db } from "../db/client.js";
import { links } from "../db/schema.js";
import { buildCsv } from "../lib/csv.js";
import { type R2 } from "../storage/r2.js";

const FRONTEND_URL = process.env.VITE_FRONTEND_URL ?? "http://localhost:5173";

export function csvRoutes(
  app: FastifyInstance,
  opts: { db: Db; r2: R2 | null; publicUrl: string }
): void {
  app.get("/links/export/csv", async (_request, reply) => {
    if (!opts.r2) {
      return reply.status(500).send({ error: "Armazenamento não configurado" });
    }
    const rows = await opts.db.select().from(links);
    const csv = buildCsv(
      rows.map((row) => ({
        originalUrl: row.originalUrl,
        shortUrl: `${FRONTEND_URL}/${row.shortUrl}`,
        accessCount: row.accessCount,
        createdAt: row.createdAt,
      }))
    );
    const key = `${randomUUID()}.csv`;
    try {
      await opts.r2.upload(key, csv);
    } catch {
      return reply.status(500).send({ error: "Falha ao gerar CSV" });
    }
    return { url: `${opts.publicUrl}/${key}` };
  });
}

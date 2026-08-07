import { type FastifyInstance } from "fastify";
import { type Db } from "../db/client.js";
import { insertLinkWithRetry } from "../lib/slug.js";
import { originalUrlSchema } from "../lib/validation.js";

const FRONTEND_URL = process.env.VITE_FRONTEND_URL ?? "http://localhost:5173";

export function linksRoutes(app: FastifyInstance, opts: { db: Db }): void {
  app.post("/links", async (request, reply) => {
    const parsed = originalUrlSchema.safeParse((request.body as { originalUrl?: string })?.originalUrl);
    if (!parsed.success) {
      return reply.status(400).send({ error: "URL inválida" });
    }
    const row = await insertLinkWithRetry(opts.db, parsed.data);
    return reply.status(201).send({
      id: row.id,
      originalUrl: row.originalUrl,
      shortUrl: `${FRONTEND_URL}/${row.shortUrl}`,
      accessCount: row.accessCount,
      createdAt: row.createdAt,
    });
  });
}

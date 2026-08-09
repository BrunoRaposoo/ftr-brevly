import { type FastifyInstance } from "fastify";
import { count, desc, eq, sql } from "drizzle-orm";
import { type Db } from "../db/client.js";
import { links } from "../db/schema.js";
import { insertLinkWithRetry } from "../lib/slug.js";
import { idSchema, originalUrlSchema, slugSchema } from "../lib/validation.js";

const FRONTEND_URL = process.env.VITE_FRONTEND_URL ?? "http://localhost:5173";

function toLinkResponse(row: typeof links.$inferSelect) {
  return {
    id: row.id,
    originalUrl: row.originalUrl,
    shortUrl: `${FRONTEND_URL}/${row.shortUrl}`,
    accessCount: row.accessCount,
    createdAt: row.createdAt,
  };
}

export function linksRoutes(app: FastifyInstance, opts: { db: Db }): void {
  app.post("/links", async (request, reply) => {
    const parsed = originalUrlSchema.safeParse((request.body as { originalUrl?: string })?.originalUrl);
    if (!parsed.success) {
      return reply.status(400).send({ error: "URL inválida" });
    }
    const row = await insertLinkWithRetry(opts.db, parsed.data);
    return reply.status(201).send(toLinkResponse(row));
  });

  app.get("/links", async (request) => {
    const query = request.query as { page?: string; pageSize?: string };
    const page = Math.max(1, Math.trunc(Number(query.page)) || 1);
    const pageSize = Math.min(100, Math.max(1, Math.trunc(Number(query.pageSize)) || 10));

    const [row] = await opts.db.select({ value: count() }).from(links);
    const total = Number(row.value);
    const rows = await opts.db
      .select()
      .from(links)
      .orderBy(desc(links.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return {
      data: rows.map(toLinkResponse),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  });

  app.get("/links/:slug", async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const parsed = slugSchema.safeParse(slug);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Slug inválido" });
    }
    const [row] = await opts.db.select().from(links).where(eq(links.shortUrl, parsed.data));
    if (!row) {
      return reply.status(404).send({ error: "Link não encontrado" });
    }
    return toLinkResponse(row);
  });

  app.post("/links/:id/access", async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = idSchema.safeParse(id);
    if (!parsed.success) {
      return reply.status(400).send({ error: "ID inválido" });
    }
    const [row] = await opts.db
      .update(links)
      .set({ accessCount: sql`${links.accessCount} + 1` })
      .where(eq(links.id, parsed.data))
      .returning({ id: links.id, accessCount: links.accessCount });
    if (!row) {
      return reply.status(404).send({ error: "Link não encontrado" });
    }
    return row;
  });

  app.delete("/links/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = idSchema.safeParse(id);
    if (!parsed.success) {
      return reply.status(400).send({ error: "ID inválido" });
    }
    const [row] = await opts.db.delete(links).where(eq(links.id, parsed.data)).returning({ id: links.id });
    if (!row) {
      return reply.status(404).send({ error: "Link não encontrado" });
    }
    return reply.status(204).send();
  });
}

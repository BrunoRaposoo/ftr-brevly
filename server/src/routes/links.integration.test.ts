import "dotenv/config";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { buildApp } from "../app.js";
import { createDb, type Db } from "../db/client.js";
import { links } from "../db/schema.js";
import type { FastifyInstance } from "fastify";

let app: FastifyInstance;
let db: Db;
let sql: ReturnType<typeof createDb>["sql"];

beforeAll(async () => {
  const url = process.env.DATABASE_URL_TEST;
  if (!url) throw new Error("DATABASE_URL_TEST is required");
  ({ db, sql } = createDb(url));
  app = buildApp({ db });
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await sql.end();
});

beforeEach(async () => {
  await db.delete(links);
});

describe("POST /links (integration)", () => {
  it("creates a link and returns shortUrl with frontend url", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/links",
      payload: { originalUrl: "https://exemplo.com.br/pagina" },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body).toMatchObject({
      originalUrl: "https://exemplo.com.br/pagina",
      accessCount: 0,
    });
    expect(body.shortUrl).toMatch(/^http:\/\/localhost:5173\/[a-z0-9]{6}$/);
    expect(body.id).toBeTruthy();
    expect(body.createdAt).toBeTruthy();
  });

  it("normalizes a url without protocol", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/links",
      payload: { originalUrl: "www.exemplo.com.br" },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().originalUrl).toBe("https://www.exemplo.com.br");
  });

  it("rejects invalid urls with 400", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/links",
      payload: { originalUrl: "not a url" },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBeTruthy();
  });

  it("persists the link row", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/links",
      payload: { originalUrl: "https://exemplo.com.br" },
    });
    const { shortUrl } = res.json();
    const slug = shortUrl.split("/").pop();
    const rows = await db.select().from(links).where(eq(links.shortUrl, slug));
    expect(rows).toHaveLength(1);
    expect(rows[0].originalUrl).toBe("https://exemplo.com.br");
  });
});

describe("GET /links (integration)", () => {
  it("returns an empty page shape when there are no links", async () => {
    const res = await app.inject({ method: "GET", url: "/links" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ data: [], total: 0, page: 1, pageSize: 10, totalPages: 1 });
  });

  it("returns shortUrl prefixed with the frontend url", async () => {
    await db.insert(links).values({ originalUrl: "https://exemplo.com.br", shortUrl: "abc123", accessCount: 3 });
    const res = await app.inject({ method: "GET", url: "/links" });
    const body = res.json();
    expect(body.data).toHaveLength(1);
    expect(body.data[0].shortUrl).toBe("http://localhost:5173/abc123");
    expect(body.data[0].accessCount).toBe(3);
  });

  it("paginates with page and pageSize", async () => {
    for (let i = 0; i < 5; i += 1) {
      await db.insert(links).values({
        originalUrl: `https://exemplo.com.br/${i}`,
        shortUrl: `abc${String(i).padStart(3, "0")}`,
        accessCount: i,
        createdAt: new Date(2026, 0, 1, 0, 0, i),
      });
    }
    const page1 = await app.inject({ method: "GET", url: "/links?page=1&pageSize=2" });
    expect(page1.json()).toMatchObject({ total: 5, page: 1, pageSize: 2, totalPages: 3 });
    expect(page1.json().data).toHaveLength(2);

    const page3 = await app.inject({ method: "GET", url: "/links?page=3&pageSize=2" });
    expect(page3.json().data).toHaveLength(1);
  });

  it("orders links by most recent first", async () => {
    await db.insert(links).values([
      { originalUrl: "https://a.com", shortUrl: "aaaaaa", createdAt: new Date(2026, 0, 1, 10, 0, 0) },
      { originalUrl: "https://c.com", shortUrl: "cccccc", createdAt: new Date(2026, 0, 1, 12, 0, 0) },
      { originalUrl: "https://b.com", shortUrl: "bbbbbb", createdAt: new Date(2026, 0, 1, 11, 0, 0) },
    ]);
    const res = await app.inject({ method: "GET", url: "/links" });
    const slugs = res.json().data.map((d: { shortUrl: string }) => d.shortUrl.split("/").pop());
    expect(slugs).toEqual(["cccccc", "bbbbbb", "aaaaaa"]);
  });

  it("clamps page and pageSize bounds", async () => {
    const clamped = await app.inject({ method: "GET", url: "/links?page=0&pageSize=0" });
    expect(clamped.statusCode).toBe(200);
    expect(clamped.json()).toMatchObject({ page: 1, pageSize: 10 });

    const capped = await app.inject({ method: "GET", url: "/links?pageSize=1000" });
    expect(capped.statusCode).toBe(200);
    expect(capped.json()).toMatchObject({ pageSize: 100 });

    const fractional = await app.inject({ method: "GET", url: "/links?page=2.25&pageSize=1.5" });
    expect(fractional.statusCode).toBe(200);
    expect(fractional.json()).toMatchObject({ page: 2, pageSize: 1 });
  });
});

describe("GET /links/:slug (integration)", () => {
  it("returns the link for an existing slug", async () => {
    await db.insert(links).values({ originalUrl: "https://exemplo.com.br", shortUrl: "abc123", accessCount: 2 });
    const res = await app.inject({ method: "GET", url: "/links/abc123" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      originalUrl: "https://exemplo.com.br",
      shortUrl: "http://localhost:5173/abc123",
      accessCount: 2,
    });
  });

  it("returns 404 for an unknown slug", async () => {
    const res = await app.inject({ method: "GET", url: "/links/zzzzzz" });
    expect(res.statusCode).toBe(404);
    expect(res.json().error).toBeTruthy();
  });

  it("returns 400 for an invalid slug format", async () => {
    const res = await app.inject({ method: "GET", url: "/links/ABC123" });
    expect(res.statusCode).toBe(400);
  });
});

describe("POST /links/:id/access (integration)", () => {
  it("increments access count atomically and persists", async () => {
    const [row] = await db.insert(links).values({ originalUrl: "https://exemplo.com.br", shortUrl: "abc123" }).returning();
    const res = await app.inject({ method: "POST", url: `/links/${row.id}/access` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ id: row.id, accessCount: 1 });

    const [updated] = await db.select().from(links).where(eq(links.id, row.id));
    expect(updated.accessCount).toBe(1);
  });

  it("returns 404 for an unknown id", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/links/00000000-0000-0000-0000-000000000000/access",
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 400 for a non-uuid id", async () => {
    const res = await app.inject({ method: "POST", url: "/links/not-a-uuid/access" });
    expect(res.statusCode).toBe(400);
  });
});

describe("DELETE /links/:id (integration)", () => {
  it("deletes an existing link and removes the row", async () => {
    const [row] = await db
      .insert(links)
      .values({ originalUrl: "https://exemplo.com.br", shortUrl: "abc123" })
      .returning();
    const res = await app.inject({ method: "DELETE", url: `/links/${row.id}` });
    expect(res.statusCode).toBe(204);

    const rows = await db.select().from(links).where(eq(links.id, row.id));
    expect(rows).toHaveLength(0);
  });

  it("returns 404 for an unknown id", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: "/links/00000000-0000-0000-0000-000000000000",
    });
    expect(res.statusCode).toBe(404);
    expect(res.json().error).toBeTruthy();
  });

  it("returns 400 for a non-uuid id", async () => {
    const res = await app.inject({ method: "DELETE", url: "/links/not-a-uuid" });
    expect(res.statusCode).toBe(400);
  });
});

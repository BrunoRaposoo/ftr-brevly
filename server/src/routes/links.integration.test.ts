import "dotenv/config";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { buildApp } from "../app.js";
import { createDb, type Db } from "../db/client.js";
import { links } from "../db/schema.js";
import type { FastifyInstance } from "fastify";

describe("POST /links (integration)", () => {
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

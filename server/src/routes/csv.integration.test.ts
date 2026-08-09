import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import { createDb, type Db } from "../db/client.js";
import { links } from "../db/schema.js";
import type { FastifyInstance } from "fastify";
import type { R2 } from "../storage/r2.js";

let app: FastifyInstance;
let db: Db;
let sql: ReturnType<typeof createDb>["sql"];
let r2: R2;

beforeAll(async () => {
  const url = process.env.DATABASE_URL_TEST;
  if (!url) throw new Error("DATABASE_URL_TEST is required");
  ({ db, sql } = createDb(url));
  r2 = { upload: vi.fn().mockResolvedValue(undefined) };
  app = buildApp({ db, r2, publicUrl: "https://pub.exemplo.com" });
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await sql.end();
});

beforeEach(async () => {
  await db.delete(links);
  vi.mocked(r2.upload).mockClear();
  vi.mocked(r2.upload).mockResolvedValue(undefined);
});

function uploadedCsv(): string {
  const upload = vi.mocked(r2.upload);
  const [, body] = upload.mock.calls[0] as [string, string];
  return body;
}

describe("GET /links/export/csv (integration)", () => {
  it("uploads a header-only csv when there are no links", async () => {
    const res = await app.inject({ method: "GET", url: "/links/export/csv" });
    expect(res.statusCode).toBe(200);
    const { url } = res.json() as { url: string };
    expect(url).toMatch(/^https:\/\/pub\.exemplo\.com\/.+\.csv$/);
    expect(r2.upload).toHaveBeenCalledTimes(1);
    expect(uploadedCsv()).toBe("originalUrl,shortUrl,accessCount,createdAt");
  });

  it("uploads a csv containing the link rows with full short urls", async () => {
    await db.insert(links).values([
      { originalUrl: "https://exemplo.com.br/1", shortUrl: "abc123", accessCount: 3 },
      { originalUrl: "https://exemplo.com.br/2", shortUrl: "def456", accessCount: 0 },
    ]);
    const res = await app.inject({ method: "GET", url: "/links/export/csv" });
    expect(res.statusCode).toBe(200);
    const csv = uploadedCsv();
    expect(csv.split("\n")).toHaveLength(3);
    expect(csv).toContain("https://exemplo.com.br/1,http://localhost:5173/abc123,3,");
    expect(csv).toContain("https://exemplo.com.br/2,http://localhost:5173/def456,0,");
  });

  it("returns 500 when the upload fails", async () => {
    await db.insert(links).values({ originalUrl: "https://exemplo.com.br", shortUrl: "abc123" });
    vi.mocked(r2.upload).mockRejectedValueOnce(new Error("boom"));
    const res = await app.inject({ method: "GET", url: "/links/export/csv" });
    expect(res.statusCode).toBe(500);
    expect(res.json().error).toBe("Falha ao gerar CSV");
  });

  it("returns 500 when storage is not configured", async () => {
    const nullApp = buildApp({ db, r2: null, publicUrl: "https://pub.exemplo.com" });
    await nullApp.ready();
    try {
      const res = await nullApp.inject({ method: "GET", url: "/links/export/csv" });
      expect(res.statusCode).toBe(500);
      expect(res.json().error).toBe("Armazenamento não configurado");
    } finally {
      await nullApp.close();
    }
  });
});

import { describe, expect, it, vi } from "vitest";
import { generateSlug, insertLinkWithRetry } from "./slug.js";
import { type Db } from "../db/client.js";

describe("generateSlug", () => {
  it("returns 6 characters from [a-z0-9]", () => {
    const slug = generateSlug();
    expect(slug).toMatch(/^[a-z0-9]{6}$/);
  });

  it("produces varied output across calls", () => {
    const slugs = new Set(Array.from({ length: 100 }, () => generateSlug()));
    expect(slugs.size).toBeGreaterThan(1);
  });
});

describe("insertLinkWithRetry", () => {
  it("returns the row when no collision", async () => {
    const row = { id: "1", originalUrl: "https://x.com", shortUrl: "abc123", accessCount: 0, createdAt: new Date() };
    const db = {
      insert: vi.fn(() => ({ values: vi.fn(() => ({ returning: vi.fn().mockResolvedValue([row]) })) })),
    } as unknown as Db;
    const result = await insertLinkWithRetry(db, "https://x.com");
    expect(result).toEqual(row);
  });

  it("retries with a new slug when insert collides (unique violation)", async () => {
    const insertMock = vi.fn();
    insertMock.mockImplementationOnce(() => ({
      values: vi.fn(() => ({ returning: vi.fn().mockRejectedValue(Object.assign(new Error("duplicate"), { code: "23505" })) })),
    }));
    insertMock.mockImplementationOnce(() => ({
      values: vi.fn(() => ({ returning: vi.fn().mockResolvedValue([{ id: "1", shortUrl: "zzz999" }]) })),
    }));
    const db = { insert: insertMock } as unknown as Db;
    const result = await insertLinkWithRetry(db, "https://x.com");
    expect(insertMock).toHaveBeenCalledTimes(2);
    expect(result.shortUrl).toBe("zzz999");
  });

  it("throws after max attempts on persistent collisions", async () => {
    const db = {
      insert: vi.fn(() => ({
        values: vi.fn(() => ({ returning: vi.fn().mockRejectedValue(Object.assign(new Error("duplicate"), { code: "23505" })) })),
      })),
    } as unknown as Db;
    await expect(insertLinkWithRetry(db, "https://x.com")).rejects.toThrow();
  });
});

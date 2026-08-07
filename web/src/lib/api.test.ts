import { afterEach, describe, expect, it, vi } from "vitest";
import { createLink } from "./api";

describe("createLink", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("posts originalUrl and returns parsed json", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "1", originalUrl: "https://x.com", shortUrl: "http://localhost:5173/abc123", accessCount: 0, createdAt: "2026-01-01" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await createLink("https://x.com");

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:3333/links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ originalUrl: "https://x.com" }),
    });
    expect(result.shortUrl).toBe("http://localhost:5173/abc123");
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 400 }));
    await expect(createLink("https://x.com")).rejects.toThrow();
  });
});

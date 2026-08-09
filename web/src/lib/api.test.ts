import { afterEach, describe, expect, it, vi } from "vitest";
import { createLink, deleteLink, exportCsv, incrementAccess, listLinks, resolveLink } from "./api";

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

describe("listLinks", () => {
  it("fetches /links with page params and returns parsed json", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [],
        total: 0,
        page: 1,
        pageSize: 4,
        totalPages: 1,
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await listLinks(2, 4);

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:3333/links?page=2&pageSize=4");
    expect(result.totalPages).toBe(1);
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(listLinks(1, 4)).rejects.toThrow();
  });
});

describe("resolveLink", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches /links/:slug and returns the link", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "1", originalUrl: "https://x.com", shortUrl: "http://localhost:5173/abc123", accessCount: 0, createdAt: "2026-01-01" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await resolveLink("abc123");

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:3333/links/abc123");
    expect(result.originalUrl).toBe("https://x.com");
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    await expect(resolveLink("zzzzzz")).rejects.toThrow();
  });
});

describe("incrementAccess", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts /links/:id/access and returns the new count", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "1", accessCount: 4 }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await incrementAccess("1");

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:3333/links/1/access", { method: "POST" });
    expect(result.accessCount).toBe(4);
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(incrementAccess("1")).rejects.toThrow();
  });
});

describe("deleteLink", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("deletes /links/:id with the DELETE method", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 });
    vi.stubGlobal("fetch", fetchMock);

    await deleteLink("1");

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:3333/links/1", { method: "DELETE" });
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(deleteLink("1")).rejects.toThrow();
  });
});

describe("exportCsv", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches /links/export/csv and returns the public url", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ url: "https://pub.exemplo.com/abc.csv" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const url = await exportCsv();

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:3333/links/export/csv");
    expect(url).toBe("https://pub.exemplo.com/abc.csv");
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(exportCsv()).rejects.toThrow();
  });
});

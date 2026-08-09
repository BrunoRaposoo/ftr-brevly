import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "./app.js";

describe("GET /health", () => {
  afterEach(() => {
    vi.resetModules();
  });

  it("returns 200 with status ok", async () => {
    const app = buildApp();
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
    await app.close();
  });

  it("enables CORS for the frontend origin", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "OPTIONS",
      url: "/health",
      headers: { origin: "http://localhost:5173", "access-control-request-method": "GET" },
    });
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    await app.close();
  });
});

describe("CORS preflight for links routes", () => {
  afterEach(() => {
    vi.resetModules();
  });

  it("allows the DELETE method", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "OPTIONS",
      url: "/links/00000000-0000-0000-0000-000000000000",
      headers: { origin: "http://localhost:5173", "access-control-request-method": "DELETE" },
    });
    expect(res.statusCode).toBe(204);
    expect(res.headers["access-control-allow-methods"]).toContain("DELETE");
    await app.close();
  });
});

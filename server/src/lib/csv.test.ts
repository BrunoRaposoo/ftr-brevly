import { describe, expect, it } from "vitest";
import { buildCsv } from "./csv.js";

describe("buildCsv", () => {
  it("writes only the header when there are no rows", () => {
    expect(buildCsv([])).toBe("originalUrl,shortUrl,accessCount,createdAt");
  });

  it("writes one line per link with ISO date", () => {
    const csv = buildCsv([
      {
        originalUrl: "https://exemplo.com.br/pagina",
        shortUrl: "http://localhost:5173/abc123",
        accessCount: 3,
        createdAt: new Date("2026-08-09T10:00:00.000Z"),
      },
    ]);
    const lines = csv.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe(
      "https://exemplo.com.br/pagina,http://localhost:5173/abc123,3,2026-08-09T10:00:00.000Z"
    );
  });

  it("escapes fields containing commas, quotes and newlines", () => {
    const csv = buildCsv([
      {
        originalUrl: 'https://a.com/x,"y"\nz',
        shortUrl: "http://localhost:5173/abc123",
        accessCount: 0,
        createdAt: new Date("2026-08-09T10:00:00.000Z"),
      },
    ]);
    expect(csv).toContain('"https://a.com/x,""y""\nz"');
  });
});

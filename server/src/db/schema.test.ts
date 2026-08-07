import { Column } from "drizzle-orm/column";
import { describe, expect, it } from "vitest";
import { links } from "./schema.js";

describe("links schema", () => {
  it("defines the expected columns in order", () => {
    const columnNames = (Object.keys(links) as Array<keyof typeof links>).filter(
      (key) => links[key] instanceof Column,
    );
    expect(columnNames).toEqual([
      "id",
      "originalUrl",
      "shortUrl",
      "accessCount",
      "createdAt",
    ]);
  });

  it("defines shortUrl with max length 6", () => {
    expect(links.shortUrl.getSQLType()).toBe("varchar(6)");
  });

  it("defines the correct SQL types", () => {
    expect(links.id.getSQLType()).toContain("uuid");
    expect(links.originalUrl.getSQLType()).toContain("text");
    expect(links.shortUrl.getSQLType()).toContain("varchar");
    expect(links.accessCount.getSQLType()).toContain("integer");
    expect(links.createdAt.getSQLType()).toContain("timestamp");
  });
});

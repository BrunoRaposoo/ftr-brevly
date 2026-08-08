import { describe, expect, it } from "vitest";
import { idSchema, originalUrlSchema, slugSchema } from "./validation.js";

describe("originalUrlSchema", () => {
  it("accepts a url with protocol", () => {
    expect(originalUrlSchema.parse("https://exemplo.com.br")).toBe("https://exemplo.com.br");
  });

  it("prefixes https:// when protocol is missing", () => {
    expect(originalUrlSchema.parse("www.exemplo.com.br")).toBe("https://www.exemplo.com.br");
  });

  it("keeps http:// as-is", () => {
    expect(originalUrlSchema.parse("http://exemplo.com.br")).toBe("http://exemplo.com.br");
  });

  it("trims whitespace", () => {
    expect(originalUrlSchema.parse("  https://exemplo.com.br  ")).toBe("https://exemplo.com.br");
  });

  it("rejects invalid urls", () => {
    expect(() => originalUrlSchema.parse("not a url")).toThrow();
  });
});

describe("slugSchema", () => {
  it("accepts 6 lowercase alphanumeric chars", () => {
    expect(slugSchema.parse("abc123")).toBe("abc123");
  });

  it("rejects invalid slugs", () => {
    expect(() => slugSchema.parse("ABC123")).toThrow();
    expect(() => slugSchema.parse("abc12")).toThrow();
  });
});

describe("idSchema", () => {
  it("accepts a uuid", () => {
    expect(idSchema.parse("11111111-1111-4111-8111-111111111111")).toBeTruthy();
  });

  it("rejects non-uuid ids", () => {
    expect(() => idSchema.parse("abc")).toThrow();
  });
});

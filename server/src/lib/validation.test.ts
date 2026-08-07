import { describe, expect, it } from "vitest";
import { originalUrlSchema } from "./validation.js";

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

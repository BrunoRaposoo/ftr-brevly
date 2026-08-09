import { describe, expect, it } from "vitest";
import css from "../index.css?raw";
import fonts from "./fonts.css?raw";

describe("design tokens", () => {
  it("defines the primary palette from Figma", () => {
    expect(css).toContain("--color-primary: #2c46b1");
    expect(css).toContain("--color-primary-hover: #2c4091");
  });

  it("defines the grayscale base", () => {
    expect(css).toContain("--color-foreground: #1f2025");
    expect(css).toContain("--color-surface: #f9f9fb");
  });

  it("defines the error color", () => {
    expect(css).toContain("--color-error: #b12c4d");
  });

  it("defines the error hover color for destructive buttons", () => {
    expect(css).toContain("--color-error-hover: #8f2343");
  });

  it("loads Open Sans and Quicksand", () => {
    expect(fonts).toContain("Open+Sans");
    expect(fonts).toContain("Quicksand");
  });
});

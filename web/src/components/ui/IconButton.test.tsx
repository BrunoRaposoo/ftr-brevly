import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { IconButton } from "./IconButton";

describe("IconButton", () => {
  it("renders an accessible button with the icon", () => {
    render(
      <IconButton aria-label="Copiar link">
        <span data-testid="icon" />
      </IconButton>
    );
    expect(screen.getByRole("button", { name: /copiar link/i })).toBeInTheDocument();
    expect(screen.getByTestId("icon")).toBeInTheDocument();
  });

  it("renders with a pointer cursor", () => {
    render(
      <IconButton aria-label="Copiar link">
        <span />
      </IconButton>
    );
    expect(screen.getByRole("button", { name: /copiar link/i }).className).toContain("cursor-pointer");
  });

  it("renders disabled state", () => {
    render(
      <IconButton aria-label="Excluir link" disabled>
        <span />
      </IconButton>
    );
    expect(screen.getByRole("button", { name: /excluir link/i })).toBeDisabled();
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";

describe("Button", () => {
  it("renders primary variant with label", () => {
    render(<Button variant="primary">Encurtar link</Button>);
    const btn = screen.getByRole("button", { name: /encurtar link/i });
    expect(btn).toBeInTheDocument();
    expect(btn.className).toContain("bg-primary");
    expect(btn.className).toContain("text-white");
  });

  it("renders secondary variant", () => {
    render(<Button variant="secondary">Copiar</Button>);
    const btn = screen.getByRole("button", { name: /copiar/i });
    expect(btn.className).toContain("bg-border-soft");
  });

  it("renders danger variant", () => {
    render(<Button variant="danger">Excluir</Button>);
    const btn = screen.getByRole("button", { name: /excluir/i });
    expect(btn.className).toContain("bg-error");
    expect(btn.className).toContain("text-white");
  });

  it("renders with a pointer cursor", () => {
    render(<Button>Encurtar link</Button>);
    expect(screen.getByRole("button", { name: /encurtar link/i }).className).toContain("cursor-pointer");
  });

  it("is disabled when disabled", () => {
    render(<Button disabled>Salvar</Button>);
    expect(screen.getByRole("button")).toBeDisabled();
  });

  it("fires onClick", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Clicar</Button>);
    await userEvent.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

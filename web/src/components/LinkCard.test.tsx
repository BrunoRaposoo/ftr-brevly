import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LinkCard } from "./LinkCard";

const link = {
  id: "1",
  originalUrl: "https://exemplo.com.br/pagina",
  shortUrl: "http://localhost:5173/abc123",
  accessCount: 30,
};

describe("LinkCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders short url, original url and access count", () => {
    render(<LinkCard link={link} />);
    expect(screen.getByText("http://localhost:5173/abc123")).toBeInTheDocument();
    expect(screen.getByText("https://exemplo.com.br/pagina")).toBeInTheDocument();
    expect(screen.getByText("30 acessos")).toBeInTheDocument();
  });

  it("renders the short url in primary color (blue-base)", () => {
    render(<LinkCard link={link} />);
    expect(screen.getByText("http://localhost:5173/abc123")).toHaveClass("text-primary");
  });

  it("places the access count aligned with the action buttons", () => {
    const { container } = render(<LinkCard link={link} />);
    const accessCount = screen.getByText("30 acessos");
    const copyButton = screen.getByRole("button", { name: /copiar link/i });
    const rowActions = accessCount.closest("div");
    expect(rowActions).not.toBeNull();
    expect(rowActions).toContainElement(copyButton);
    expect(rowActions).toContainElement(screen.getByRole("button", { name: /excluir link/i }));
    expect(container.firstElementChild).not.toBeNull();
  });

  it("copies the short url to clipboard and shows feedback", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

    render(<LinkCard link={link} />);
    await user.click(screen.getByRole("button", { name: /copiar link/i }));

    expect(writeText).toHaveBeenCalledWith("http://localhost:5173/abc123");
    expect(screen.getByRole("button", { name: /copiado/i })).toBeInTheDocument();
  });

  it("keeps the delete button disabled (T5)", () => {
    render(<LinkCard link={link} />);
    expect(screen.getByRole("button", { name: /excluir link/i })).toBeDisabled();
  });
});

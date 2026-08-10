import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LinkCard } from "./LinkCard";
import { useDeleteLink } from "../hooks/useDeleteLink";

vi.mock("../hooks/useDeleteLink", () => ({
  useDeleteLink: vi.fn(),
}));

const link = {
  id: "1",
  originalUrl: "https://exemplo.com.br/pagina",
  shortUrl: "http://localhost:5173/abc123",
  accessCount: 30,
};

function mockUseDeleteLink(overrides: Record<string, unknown> = {}) {
  const mocks = {
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: null,
    reset: vi.fn(),
    ...overrides,
  };
  vi.mocked(useDeleteLink).mockReturnValue(mocks as unknown as ReturnType<typeof useDeleteLink>);
  return mocks;
}

describe("LinkCard", () => {
  beforeEach(() => {
    mockUseDeleteLink();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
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

  it("opens the confirmation dialog when the delete button is clicked", async () => {
    const user = userEvent.setup();
    render(<LinkCard link={link} />);
    await user.click(screen.getByRole("button", { name: /excluir link/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/deseja excluir/i)).toBeInTheDocument();
  });

  it("deletes the link when confirming the dialog", async () => {
    const user = userEvent.setup();
    const { mutate } = mockUseDeleteLink();
    render(<LinkCard link={link} />);
    await user.click(screen.getByRole("button", { name: /excluir link/i }));
    await user.click(screen.getByRole("button", { name: /^excluir$/i }));
    expect(mutate).toHaveBeenCalledWith("1", expect.anything());
  });

  it("closes the dialog without deleting when cancelling", async () => {
    const user = userEvent.setup();
    const { mutate } = mockUseDeleteLink();
    render(<LinkCard link={link} />);
    await user.click(screen.getByRole("button", { name: /excluir link/i }));
    await user.click(screen.getByRole("button", { name: /cancelar/i }));
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes the dialog after a successful delete", async () => {
    const user = userEvent.setup();
    const { mutate } = mockUseDeleteLink();
    mutate.mockImplementation((_id: string, options?: { onSuccess?: () => void }) => options?.onSuccess?.());
    render(<LinkCard link={link} />);
    await user.click(screen.getByRole("button", { name: /excluir link/i }));
    await user.click(screen.getByRole("button", { name: /^excluir$/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the dialog open and shows the error when the delete fails", async () => {
    const user = userEvent.setup();
    const { mutate } = mockUseDeleteLink({ isError: true, error: new Error("Falha ao excluir link") });
    render(<LinkCard link={link} />);
    await user.click(screen.getByRole("button", { name: /excluir link/i }));
    expect(screen.getByRole("alert")).toHaveTextContent("Falha ao excluir link");
    await user.click(screen.getByRole("button", { name: /^excluir$/i }));
    expect(mutate).toHaveBeenCalledWith("1", expect.anything());
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("resets the mutation state before opening the dialog", async () => {
    const user = userEvent.setup();
    const { reset } = mockUseDeleteLink({ isError: true, error: new Error("Falha ao excluir link") });
    render(<LinkCard link={link} />);
    await user.click(screen.getByRole("button", { name: /excluir link/i }));
    expect(reset).toHaveBeenCalled();
  });

  it("disables the dialog buttons while the delete is pending", async () => {
    const user = userEvent.setup();
    mockUseDeleteLink({ isPending: true });
    render(<LinkCard link={link} />);
    await user.click(screen.getByRole("button", { name: /excluir link/i }));
    expect(screen.getByRole("button", { name: /cancelar/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^excluir$/i })).toBeDisabled();
  });
});

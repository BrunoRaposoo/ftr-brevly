import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NewLinkForm } from "./NewLinkForm";
import * as api from "../lib/api";

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NewLinkForm />
    </QueryClientProvider>
  );
}

describe("NewLinkForm", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows validation error for invalid url", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText(/LINK ORIGINAL/i), "not a url");
    await user.click(screen.getByRole("button", { name: /SALVAR LINK/i }));
    expect(await screen.findByText(/URL inválida/i)).toBeInTheDocument();
  });

  it("calls createLink and fills the shortened field on success", async () => {
    vi.spyOn(api, "createLink").mockResolvedValue({
      id: "1",
      originalUrl: "https://www.exemplo.com.br",
      shortUrl: "http://localhost:5173/abc123",
      accessCount: 0,
      createdAt: "2026-01-01",
    });
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText(/LINK ORIGINAL/i), "www.exemplo.com.br");
    await user.click(screen.getByRole("button", { name: /SALVAR LINK/i }));
    const shortInput = (await screen.findByLabelText(/LINK ENCURTADO/i)) as HTMLInputElement;
    await waitFor(() => expect(shortInput.value).toBe("http://localhost:5173/abc123"));
  });

  it("disables the button while pending", async () => {
    let resolveFn: (v: api.CreateLinkResponse) => void;
    vi.spyOn(api, "createLink").mockReturnValue(new Promise((resolve) => { resolveFn = resolve; }));
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText(/LINK ORIGINAL/i), "https://exemplo.com.br");
    await user.click(screen.getByRole("button", { name: /SALVAR LINK/i }));
    expect(screen.getByRole("button")).toBeDisabled();
    resolveFn!({ id: "1", originalUrl: "https://exemplo.com.br", shortUrl: "http://localhost:5173/x", accessCount: 0, createdAt: "2026-01-01" });
  });

  it("shows api error message", async () => {
    vi.spyOn(api, "createLink").mockRejectedValue(new Error("boom"));
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText(/LINK ORIGINAL/i), "https://exemplo.com.br");
    await user.click(screen.getByRole("button", { name: /SALVAR LINK/i }));
    expect(await screen.findByText(/Falha ao criar link/i)).toBeInTheDocument();
  });
});

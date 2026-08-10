import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RedirectPage } from "./RedirectPage";
import * as api from "../lib/api";

const link = {
  id: "11111111-1111-4111-8111-111111111111",
  originalUrl: "https://exemplo.com.br/pagina",
  shortUrl: "http://localhost:5173/abc123",
  accessCount: 0,
  createdAt: "2026-01-01",
};

function stubLocation() {
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  return assign;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/abc123"]}>
        <Routes>
          <Route path="/:slug" element={<RedirectPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("RedirectPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows the spinner while resolving", () => {
    vi.spyOn(api, "resolveLink").mockImplementation(() => new Promise(() => {}));
    renderPage();
    expect(screen.getByRole("status", { name: /carregando/i })).toBeInTheDocument();
  });

  it("resolves the slug, increments access and redirects", async () => {
    const assignSpy = stubLocation();
    const resolveSpy = vi.spyOn(api, "resolveLink").mockResolvedValue(link);
    const incrementSpy = vi.spyOn(api, "incrementAccess").mockResolvedValue({ id: link.id, accessCount: 1 });

    renderPage();

    expect(resolveSpy).toHaveBeenCalledWith("abc123");
    await waitFor(() => expect(incrementSpy).toHaveBeenCalledWith(link.id));
    await waitFor(() => expect(assignSpy).toHaveBeenCalledWith("https://exemplo.com.br/pagina"));
  });

  it("redirects even when the increment fails", async () => {
    const assignSpy = stubLocation();
    vi.spyOn(api, "resolveLink").mockResolvedValue(link);
    vi.spyOn(api, "incrementAccess").mockRejectedValue(new Error("boom"));

    renderPage();

    await waitFor(() => expect(assignSpy).toHaveBeenCalledWith("https://exemplo.com.br/pagina"));
  });

  it("renders the not found page when the slug does not exist", async () => {
    vi.spyOn(api, "resolveLink").mockRejectedValue(new Error("not found"));
    renderPage();
    expect(await screen.findByRole("heading", { name: /página não encontrada/i })).toBeInTheDocument();
  });
});

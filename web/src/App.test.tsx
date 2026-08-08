import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import * as api from "./lib/api";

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

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  );
}

describe("App", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    window.history.pushState({}, "", "/");
  });

  it("renders the Home page with form and empty list at /", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 4, totalPages: 1 });
    renderApp();
    expect(screen.getByText("Novo link")).toBeInTheDocument();
    expect(screen.getByLabelText(/LINK ORIGINAL/i)).toBeInTheDocument();
    expect(await screen.findByText(/ainda não existem links cadastrados/i)).toBeInTheDocument();
  });

  it("renders the not found page for unknown routes", () => {
    window.history.pushState({}, "", "/foo/bar");
    renderApp();
    expect(screen.getByRole("heading", { name: /página não encontrada/i })).toBeInTheDocument();
  });

  it("renders the redirect page for a short link path", async () => {
    window.history.pushState({}, "", "/abc123");
    vi.spyOn(api, "resolveLink").mockResolvedValue(link);
    vi.spyOn(api, "incrementAccess").mockResolvedValue({ id: link.id, accessCount: 1 });
    const assignSpy = stubLocation();

    renderApp();

    await waitFor(() => expect(assignSpy).toHaveBeenCalledWith("https://exemplo.com.br/pagina"));
  });
});

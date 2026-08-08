import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import * as api from "./lib/api";

describe("App", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the Home page with form and empty list", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 4, totalPages: 1 });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>
    );
    expect(screen.getByText("Novo link")).toBeInTheDocument();
    expect(screen.getByLabelText(/LINK ORIGINAL/i)).toBeInTheDocument();
    expect(await screen.findByText(/ainda não existem links cadastrados/i)).toBeInTheDocument();
  });
});

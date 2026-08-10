import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LinksList } from "./LinksList";
import * as api from "../lib/api";

function renderList() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LinksList />
    </QueryClientProvider>
  );
}

function link(id: string, slug: string) {
  return {
    id,
    originalUrl: `https://exemplo.com.br/${id}`,
    shortUrl: `http://localhost:5173/${slug}`,
    accessCount: 3,
    createdAt: "2026-01-01",
  };
}

describe("LinksList", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the empty state when there are no links", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 4, totalPages: 1 });
    renderList();
    expect(await screen.findByText(/ainda não existem links cadastrados/i)).toBeInTheDocument();
  });

  it("enables the export csv button (T6)", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 4, totalPages: 1 });
    renderList();
    const exportBtn = await screen.findByRole("button", { name: /exportar csv/i });
    expect(exportBtn).toBeEnabled();
  });

  it("calls the export when clicking the button (T6)", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 4, totalPages: 1 });
    const exportSpy = vi.spyOn(api, "exportCsv").mockResolvedValue("https://pub.exemplo.com/abc.csv");
    vi.spyOn(window, "open").mockReturnValue(null);
    const user = userEvent.setup();

    renderList();
    const exportBtn = await screen.findByRole("button", { name: /exportar csv/i });
    await user.click(exportBtn);

    expect(exportSpy).toHaveBeenCalledTimes(1);
  });

  it("disables the export button while exporting (T6)", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 4, totalPages: 1 });
    let resolveExport!: (value: string) => void;
    vi.spyOn(api, "exportCsv").mockReturnValue(
      new Promise<string>((resolve) => {
        resolveExport = resolve;
      })
    );
    vi.spyOn(window, "open").mockReturnValue(null);
    const user = userEvent.setup();

    renderList();
    const exportBtn = await screen.findByRole("button", { name: /exportar csv/i });
    await user.click(exportBtn);

    expect(exportBtn).toBeDisabled();

    await act(async () => {
      resolveExport("https://pub.exemplo.com/abc.csv");
    });
  });

  it("shows an error message when the export fails (T6)", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 4, totalPages: 1 });
    vi.spyOn(api, "exportCsv").mockRejectedValue(new Error("boom"));
    const user = userEvent.setup();

    renderList();
    const exportBtn = await screen.findByRole("button", { name: /exportar csv/i });
    await user.click(exportBtn);

    expect(await screen.findByRole("alert")).toHaveTextContent(/falha ao exportar csv/i);
  });

  it("renders the link rows", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({
      data: [link("1", "abc123"), link("2", "def456")],
      total: 2,
      page: 1,
      pageSize: 4,
      totalPages: 1,
    });
    renderList();
    expect(await screen.findByText("http://localhost:5173/abc123")).toBeInTheDocument();
    expect(await screen.findByText("http://localhost:5173/def456")).toBeInTheDocument();
  });

  it("loads more pages when clicking the button", async () => {
    vi.spyOn(api, "listLinks").mockImplementation(async (page) => ({
      data: page === 1 ? [link("1", "abc123")] : [link("2", "def456")],
      total: 2,
      page,
      pageSize: 4,
      totalPages: 2,
    }));
    const user = userEvent.setup();

    renderList();
    const loadMore = await screen.findByRole("button", { name: /carregar mais/i });
    await user.click(loadMore);

    expect(await screen.findByText("http://localhost:5173/def456")).toBeInTheDocument();
  });

  it("shows an error message on failure", async () => {
    vi.spyOn(api, "listLinks").mockRejectedValue(new Error("boom"));
    renderList();
    expect(await screen.findByRole("alert")).toHaveTextContent(/falha ao carregar links/i);
  });
});

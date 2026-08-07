import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useLinks } from "./useLinks";
import * as api from "../lib/api";

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe("useLinks", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads the first page and appends the next on fetchNextPage", async () => {
    vi.spyOn(api, "listLinks").mockImplementation(async (page) => ({
      data: page === 1
        ? [{ id: "1", originalUrl: "https://a.com", shortUrl: "http://localhost:5173/aaaaaa", accessCount: 0, createdAt: "2026-01-01" }]
        : [{ id: "2", originalUrl: "https://b.com", shortUrl: "http://localhost:5173/bbbbbb", accessCount: 0, createdAt: "2026-01-02" }],
      total: 2,
      page,
      pageSize: 4,
      totalPages: 2,
    }));

    const { result } = renderHook(() => useLinks(4), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.data?.pages).toHaveLength(1));
    expect(result.current.hasNextPage).toBe(true);

    result.current.fetchNextPage();
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
    expect(result.current.data?.pages.flatMap((p) => p.data)).toHaveLength(2);
  });
});

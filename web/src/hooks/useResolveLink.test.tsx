import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useResolveLink } from "./useResolveLink";
import * as api from "../lib/api";

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe("useResolveLink", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("resolves the link for a slug", async () => {
    const resolveSpy = vi.spyOn(api, "resolveLink").mockResolvedValue({
      id: "1",
      originalUrl: "https://exemplo.com.br",
      shortUrl: "http://localhost:5173/abc123",
      accessCount: 0,
      createdAt: "2026-01-01",
    });

    const { result } = renderHook(() => useResolveLink("abc123"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(resolveSpy).toHaveBeenCalledWith("abc123");
    expect(result.current.data?.originalUrl).toBe("https://exemplo.com.br");
  });

  it("reports an error when the slug does not exist", async () => {
    vi.spyOn(api, "resolveLink").mockRejectedValue(new Error("not found"));

    const { result } = renderHook(() => useResolveLink("zzzzzz"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useCreateLink } from "./useCreateLink";
import * as api from "../lib/api";

describe("useCreateLink", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("invalidates the links query after success", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    vi.spyOn(api, "createLink").mockResolvedValue({
      id: "1",
      originalUrl: "https://a.com",
      shortUrl: "http://localhost:5173/abc123",
      accessCount: 0,
      createdAt: "2026-01-01",
    });

    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useCreateLink(), { wrapper });

    act(() => {
      result.current.mutate("https://a.com");
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["links"] });
  });
});

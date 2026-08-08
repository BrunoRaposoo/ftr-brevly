import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useIncrementAccess } from "./useIncrementAccess";
import * as api from "../lib/api";

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe("useIncrementAccess", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("increments access for the given id", async () => {
    const incrementSpy = vi.spyOn(api, "incrementAccess").mockResolvedValue({ id: "1", accessCount: 4 });

    const { result } = renderHook(() => useIncrementAccess(), { wrapper: createWrapper() });

    act(() => {
      result.current.mutate("1");
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(incrementSpy).toHaveBeenCalledWith("1");
    expect(result.current.data?.accessCount).toBe(4);
  });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useExportCsv } from "./useExportCsv";
import * as api from "../lib/api";

describe("useExportCsv", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls exportCsv and opens the returned url in a new tab", async () => {
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
    vi.spyOn(api, "exportCsv").mockResolvedValue("https://pub.exemplo.com/abc.csv");

    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useExportCsv(), { wrapper });

    act(() => {
      result.current.mutate();
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(openSpy).toHaveBeenCalledWith("https://pub.exemplo.com/abc.csv", "_blank", "noopener");
  });
});

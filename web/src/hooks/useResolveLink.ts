import { useQuery } from "@tanstack/react-query";
import { resolveLink } from "../lib/api";

export function useResolveLink(slug: string) {
  return useQuery({
    queryKey: ["link", slug],
    queryFn: () => resolveLink(slug),
    retry: false,
  });
}

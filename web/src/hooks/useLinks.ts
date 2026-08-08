import { useInfiniteQuery } from "@tanstack/react-query";
import { listLinks } from "../lib/api";

export function useLinks(pageSize = 4) {
  return useInfiniteQuery({
    queryKey: ["links"],
    queryFn: ({ pageParam }) => listLinks(pageParam, pageSize),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined,
  });
}

import { useMutation } from "@tanstack/react-query";
import { incrementAccess, type IncrementAccessResponse } from "../lib/api";

export function useIncrementAccess() {
  return useMutation<IncrementAccessResponse, Error, string>({
    mutationFn: (id) => incrementAccess(id),
  });
}

import { useMutation } from "@tanstack/react-query";
import { createLink, type CreateLinkResponse } from "../lib/api";

export function useCreateLink() {
  return useMutation<CreateLinkResponse, Error, string>({
    mutationFn: createLink,
  });
}

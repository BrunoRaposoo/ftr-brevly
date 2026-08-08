import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createLink, type CreateLinkResponse } from "../lib/api";

export function useCreateLink() {
  const queryClient = useQueryClient();
  return useMutation<CreateLinkResponse, Error, string>({
    mutationFn: createLink,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["links"] });
    },
  });
}

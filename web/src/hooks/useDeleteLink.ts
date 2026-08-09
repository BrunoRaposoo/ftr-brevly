import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteLink } from "../lib/api";

export function useDeleteLink() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: deleteLink,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["links"] });
    },
  });
}

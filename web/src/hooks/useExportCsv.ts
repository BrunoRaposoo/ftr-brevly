import { useMutation } from "@tanstack/react-query";
import { exportCsv } from "../lib/api";

export function useExportCsv() {
  return useMutation<string, Error, void>({
    mutationFn: () => exportCsv(),
    onSuccess: (url) => {
      window.open(url, "_blank", "noopener");
    },
  });
}

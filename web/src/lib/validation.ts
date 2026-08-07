import { z } from "zod";

export function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export const newLinkSchema = z.object({
  originalUrl: z
    .string()
    .trim()
    .transform(normalizeUrl)
    .pipe(z.url({ protocol: /^https?$/, message: "URL inválida" }))
    .transform((url) => url.replace(/\/$/, "")),
});

export type NewLinkFormValues = z.input<typeof newLinkSchema>;
export type NewLinkOutput = z.output<typeof newLinkSchema>;

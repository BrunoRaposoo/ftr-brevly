import { z } from "zod";

export function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export const originalUrlSchema = z
  .string()
  .trim()
  .transform(normalizeUrl)
  .pipe(z.url({ protocol: /^https?$/ }));

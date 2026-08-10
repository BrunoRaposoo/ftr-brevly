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

export const slugSchema = z.string().regex(/^[a-z0-9]{6}$/);
export const idSchema = z.string().uuid();

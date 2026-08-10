import { type Db } from "../db/client.js";
import { links, type NewLink } from "../db/schema.js";

const CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";
const SLUG_LENGTH = 6;
const MAX_ATTEMPTS = 5;

export function generateSlug(): string {
  let slug = "";
  for (let i = 0; i < SLUG_LENGTH; i += 1) {
    slug += CHARS[Math.floor(Math.random() * CHARS.length)];
  }
  return slug;
}

export async function insertLinkWithRetry(
  db: Db,
  originalUrl: string
): Promise<typeof links.$inferSelect> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const slug = generateSlug();
    try {
      const [row] = await db
        .insert(links)
        .values({ originalUrl, shortUrl: slug } satisfies NewLink)
        .returning();
      return row;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== "23505") throw err;
    }
  }
  throw new Error("Unable to generate a unique slug");
}

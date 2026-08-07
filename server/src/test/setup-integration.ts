import "dotenv/config";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDb } from "../db/client.js";

export default async function setup() {
  const url = process.env.DATABASE_URL_TEST;
  if (!url) return;
  const { db, sql } = createDb(url);
  try {
    await migrate(db, { migrationsFolder: "./drizzle" });
  } finally {
    await sql.end();
  }
}

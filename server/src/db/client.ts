import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

export type Db = PostgresJsDatabase<typeof schema>;

export function createDb(connectionString: string): { db: Db; sql: postgres.Sql } {
  const sql = postgres(connectionString);
  return { db: drizzle(sql, { schema }), sql };
}

export const schema_ = schema;

import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { linksRoutes } from "./routes/links.js";
import { csvRoutes } from "./routes/csv.js";
import { createDb, type Db } from "./db/client.js";
import { createR2, type R2 } from "./storage/r2.js";

const FRONTEND_ORIGIN = process.env.VITE_FRONTEND_URL ?? "http://localhost:5173";

export interface AppOptions {
  db?: Db;
  r2?: R2 | null;
  publicUrl?: string;
}

export function buildApp(opts: AppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: false });
  const db =
    opts.db ?? createDb(process.env.DATABASE_URL ?? "postgres://brevly:brevly@localhost:5435/brevly").db;
  const r2 = opts.r2 !== undefined ? opts.r2 : createR2(process.env);
  const publicUrl = opts.publicUrl ?? process.env.CLOUDFLARE_PUBLIC_URL ?? "";

  app.register(cors, {
    origin: FRONTEND_ORIGIN,
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE"],
  });

  app.get("/health", async () => ({ status: "ok" }));

  app.register(async (instance) => {
    linksRoutes(instance, { db });
    csvRoutes(instance, { db, r2, publicUrl });
  });

  return app;
}

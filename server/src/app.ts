import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { linksRoutes } from "./routes/links.js";
import { createDb, type Db } from "./db/client.js";

const FRONTEND_ORIGIN = process.env.VITE_FRONTEND_URL ?? "http://localhost:5173";

export interface AppOptions {
  db?: Db;
}

export function buildApp(opts: AppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: false });
  const db =
    opts.db ?? createDb(process.env.DATABASE_URL ?? "postgres://brevly:brevly@localhost:5435/brevly").db;

  app.register(cors, {
    origin: FRONTEND_ORIGIN,
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE"],
  });

  app.get("/health", async () => ({ status: "ok" }));

  app.register(async (instance) => {
    linksRoutes(instance, { db });
  });

  return app;
}

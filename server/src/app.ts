import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";

const FRONTEND_ORIGIN = process.env.VITE_FRONTEND_URL ?? "http://localhost:5173";

export function buildApp(): FastifyInstance {
  const app = Fastify({ logger: false });

  app.register(cors, {
    origin: FRONTEND_ORIGIN,
  });

  app.get("/health", async () => ({ status: "ok" }));

  return app;
}

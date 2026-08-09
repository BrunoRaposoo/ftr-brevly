import "dotenv/config";
import { buildApp } from "./app.js";
import { createDb } from "./db/client.js";

const PORT = Number(process.env.PORT ?? 3333);

const db = createDb(process.env.DATABASE_URL ?? "postgres://brevly:brevly@localhost:5435/brevly").db;
const app = buildApp({ db });

app.listen({ port: PORT, host: "0.0.0.0" }, (err) => {
  if (err) {
    app.log.error(err);
    process.exit(1);
  }
});

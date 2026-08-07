import { buildApp } from "./app.js";

const PORT = Number(process.env.PORT ?? 3333);

const app = buildApp();

app.listen({ port: PORT, host: "0.0.0.0" }, (err) => {
  if (err) {
    app.log.error(err);
    process.exit(1);
  }
});

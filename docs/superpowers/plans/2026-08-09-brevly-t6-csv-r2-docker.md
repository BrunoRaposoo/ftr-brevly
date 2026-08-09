# T6 — CSV + R2 + Docker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Exportar os links em CSV, enviar ao Cloudflare R2 (bucket público, nome único `<uuid>.csv`) e habilitar o botão "Exportar CSV" no web (abre a URL pública em nova aba). Finalizar o deploy: `server/Dockerfile` (corrigido), `web/Dockerfile` (nginx + fallback SPA), `docker-compose.prod.yml` e `docs/devops.md`.

**Architecture:** Server adiciona `GET /links/export/csv`: consulta todos os links → `buildCsv` (builder puro) → upload via adapter `storage/r2.ts` (envolve `@aws-sdk/client-s3`, injetável nos testes como `db`) → retorna `{ url }` (`CLOUDFLARE_PUBLIC_URL/<key>`). Web adiciona `exportCsv()` no api client, hook `useExportCsv` (mutation + `window.open` em `onSuccess`) e habilita o botão no `LinksList` (loading/erro). Docker: copiar `drizzle/` na imagem server, imagem nginx para o web com `try_files $uri /index.html;`, compose de produção web+server+postgres e doc DevOps.

**Tech Stack:** Fastify 5, Drizzle ORM, postgres-js, `@aws-sdk/client-s3` (R2, S3-compatível), Vitest, React 19, React Query 5 (`useMutation`), Tailwind 4, nginx, Docker Compose.

**Branch:** `feat/t6-csv-r2-docker` (criada de `dev`). TDD em cada task: teste → falha → implementa → passa → commit.

---

## File Structure

**Server (novos):**
- `server/src/lib/csv.ts` + `csv.test.ts` — builder puro (RFC 4180)
- `server/src/storage/r2.ts` + `r2.test.ts` — adapter S3/R2
- `server/src/routes/csv.ts` — rota `GET /links/export/csv`
- `server/src/routes/csv.integration.test.ts` — integração com R2 mock
- `server/.dockerignore`

**Server (modificar):**
- `server/package.json` — dependência `@aws-sdk/client-s3`
- `server/src/app.ts` — injetar `r2` + `publicUrl`, registrar `csvRoutes`
- `server/vitest.config.ts` — `fileParallelism: false` (2 arquivos de integração compartilham o mesmo DB de teste)
- `server/Dockerfile` — copiar `drizzle/` na release

**Web (novos):**
- `web/.dockerignore`
- `web/Dockerfile` — node build → nginx
- `web/nginx.conf` — fallback SPA

**Web (modificar):**
- `web/src/lib/api.ts` + `api.test.ts` — `exportCsv()`
- `web/src/hooks/useExportCsv.ts` + `useExportCsv.test.tsx`
- `web/src/components/LinksList.tsx` + `LinksList.test.tsx` — habilitar botão + estados

**Infra/docs:**
- `docker-compose.prod.yml` — web + server + postgres
- `docs/devops.md` — build/run, env vars, R2, migrate, deploy VPS
- `.github/workflows/ci.yml` — `npm run build` no job server

> **Pré-requisito para testes de integração do server:** Postgres de teste rodando — `docker compose up -d` (postgres-test na porta 5433, `DATABASE_URL_TEST` em `server/.env`). Migrations rodam no `globalSetup` automaticamente.

---

### Task 1: Server — `lib/csv.ts` (builder puro, TDD)

**Files:**
- Create: `server/src/lib/csv.ts`
- Create: `server/src/lib/csv.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `server/src/lib/csv.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildCsv } from "./csv.js";

describe("buildCsv", () => {
  it("writes only the header when there are no rows", () => {
    expect(buildCsv([])).toBe("originalUrl,shortUrl,accessCount,createdAt");
  });

  it("writes one line per link with ISO date", () => {
    const csv = buildCsv([
      {
        originalUrl: "https://exemplo.com.br/pagina",
        shortUrl: "http://localhost:5173/abc123",
        accessCount: 3,
        createdAt: new Date("2026-08-09T10:00:00.000Z"),
      },
    ]);
    const lines = csv.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe(
      "https://exemplo.com.br/pagina,http://localhost:5173/abc123,3,2026-08-09T10:00:00.000Z"
    );
  });

  it("escapes fields containing commas, quotes and newlines", () => {
    const csv = buildCsv([
      {
        originalUrl: 'https://a.com/x,"y"\nz',
        shortUrl: "http://localhost:5173/abc123",
        accessCount: 0,
        createdAt: new Date("2026-08-09T10:00:00.000Z"),
      },
    ]);
    const lines = csv.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('"https://a.com/x,""y""\nz"');
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- --run src/lib/csv.test.ts` (workdir `server/`)
Expected: FAIL — cannot find module `./csv.js` / `buildCsv` not defined.

- [ ] **Step 3: Implement `buildCsv`**

Create `server/src/lib/csv.ts`:

```ts
export interface CsvRow {
  originalUrl: string;
  shortUrl: string;
  accessCount: number;
  createdAt: Date;
}

const HEADER = "originalUrl,shortUrl,accessCount,createdAt";

function escapeField(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildCsv(rows: CsvRow[]): string {
  const lines = [HEADER];
  for (const row of rows) {
    lines.push(
      [row.originalUrl, row.shortUrl, String(row.accessCount), row.createdAt.toISOString()]
        .map(escapeField)
        .join(",")
    );
  }
  return lines.join("\n");
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test -- --run src/lib/csv.test.ts` (workdir `server/`)
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add server/src/lib/csv.ts server/src/lib/csv.test.ts
git commit -m "feat(server): csv builder"
```

---

### Task 2: Server — `storage/r2.ts` (adapter S3/R2, TDD)

**Files:**
- Modify: `server/package.json` (nova dependência)
- Create: `server/src/storage/r2.ts`
- Create: `server/src/storage/r2.test.ts`

- [ ] **Step 1: Install the AWS SDK dependency**

Run: `npm install @aws-sdk/client-s3` (workdir `server/`)
Expected: package.json ganha `@aws-sdk/client-s3` e `package-lock.json` é atualizado.

- [ ] **Step 2: Write the failing tests**

Create `server/src/storage/r2.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from "vitest";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createR2, type R2Env } from "./r2.js";

function fullEnv(): R2Env {
  return {
    CLOUDFLARE_ACCOUNT_ID: "account",
    CLOUDFLARE_ACCESS_KEY_ID: "key",
    CLOUDFLARE_SECRET_ACCESS_KEY: "secret",
    CLOUDFLARE_BUCKET: "brevly",
  };
}

describe("createR2", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns null when any required env var is missing", () => {
    expect(createR2({})).toBeNull();
    expect(
      createR2({
        CLOUDFLARE_ACCOUNT_ID: "account",
        CLOUDFLARE_ACCESS_KEY_ID: "key",
        CLOUDFLARE_SECRET_ACCESS_KEY: "secret",
      })
    ).toBeNull();
  });

  it("returns an r2 object with an upload method when env is complete", () => {
    const r2 = createR2(fullEnv());
    expect(r2).not.toBeNull();
    expect(typeof r2!.upload).toBe("function");
  });

  it("uploads with bucket, key, content-type and attachment disposition", async () => {
    const sendMock = vi.spyOn(S3Client.prototype, "send").mockResolvedValue({});
    const r2 = createR2(fullEnv())!;

    await r2.upload("file.csv", "originalUrl,shortUrl");

    expect(sendMock).toHaveBeenCalledTimes(1);
    const command = sendMock.mock.calls[0][0] as PutObjectCommand;
    expect(command.input).toMatchObject({
      Bucket: "brevly",
      Key: "file.csv",
      Body: "originalUrl,shortUrl",
      ContentType: "text/csv",
      ContentDisposition: 'attachment; filename="links.csv"',
    });
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npm test -- --run src/storage/r2.test.ts` (workdir `server/`)
Expected: FAIL — cannot find module `./r2.js`.

- [ ] **Step 4: Implement `createR2`**

Create `server/src/storage/r2.ts`:

```ts
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

export interface R2Env {
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_ACCESS_KEY_ID?: string;
  CLOUDFLARE_SECRET_ACCESS_KEY?: string;
  CLOUDFLARE_BUCKET?: string;
}

export interface R2 {
  upload(key: string, body: string): Promise<void>;
}

export function createR2(env: R2Env): R2 | null {
  const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_ACCESS_KEY_ID, CLOUDFLARE_SECRET_ACCESS_KEY, CLOUDFLARE_BUCKET } =
    env;
  if (
    !CLOUDFLARE_ACCOUNT_ID ||
    !CLOUDFLARE_ACCESS_KEY_ID ||
    !CLOUDFLARE_SECRET_ACCESS_KEY ||
    !CLOUDFLARE_BUCKET
  ) {
    return null;
  }
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: CLOUDFLARE_ACCESS_KEY_ID,
      secretAccessKey: CLOUDFLARE_SECRET_ACCESS_KEY,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  return {
    async upload(key, body) {
      await client.send(
        new PutObjectCommand({
          Bucket: CLOUDFLARE_BUCKET,
          Key: key,
          Body: body,
          ContentType: "text/csv",
          ContentDisposition: 'attachment; filename="links.csv"',
        })
      );
    },
  };
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npm test -- --run src/storage/r2.test.ts` (workdir `server/`)
Expected: PASS (3 tests).

- [ ] **Step 6: Commit**

```bash
git add server/package.json server/package-lock.json server/src/storage/r2.ts server/src/storage/r2.test.ts
git commit -m "feat(server): r2 storage adapter"
```

---

### Task 3: Server — `GET /links/export/csv` (rota + wiring + integração, TDD)

**Files:**
- Create: `server/src/routes/csv.ts`
- Create: `server/src/routes/csv.integration.test.ts`
- Modify: `server/src/app.ts`
- Modify: `server/vitest.config.ts`

- [ ] **Step 1: Write the failing integration tests**

Create `server/src/routes/csv.integration.test.ts`:

```ts
import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import { createDb, type Db } from "../db/client.js";
import { links } from "../db/schema.js";
import type { FastifyInstance } from "fastify";
import type { R2 } from "../storage/r2.js";

let app: FastifyInstance;
let db: Db;
let sql: ReturnType<typeof createDb>["sql"];
let r2: R2;

beforeAll(async () => {
  const url = process.env.DATABASE_URL_TEST;
  if (!url) throw new Error("DATABASE_URL_TEST is required");
  ({ db, sql } = createDb(url));
  r2 = { upload: vi.fn().mockResolvedValue(undefined) };
  app = buildApp({ db, r2, publicUrl: "https://pub.exemplo.com" });
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await sql.end();
});

beforeEach(async () => {
  await db.delete(links);
  vi.mocked(r2.upload).mockClear();
  vi.mocked(r2.upload).mockResolvedValue(undefined);
});

function uploadedCsv(): string {
  const upload = vi.mocked(r2.upload);
  const [, body] = upload.mock.calls[0] as [string, string];
  return body;
}

describe("GET /links/export/csv (integration)", () => {
  it("uploads a header-only csv when there are no links", async () => {
    const res = await app.inject({ method: "GET", url: "/links/export/csv" });
    expect(res.statusCode).toBe(200);
    const { url } = res.json() as { url: string };
    expect(url).toMatch(/^https:\/\/pub\.exemplo\.com\/.+\.csv$/);
    expect(r2.upload).toHaveBeenCalledTimes(1);
    expect(uploadedCsv()).toBe("originalUrl,shortUrl,accessCount,createdAt");
  });

  it("uploads a csv containing the link rows with full short urls", async () => {
    await db.insert(links).values([
      { originalUrl: "https://exemplo.com.br/1", shortUrl: "abc123", accessCount: 3 },
      { originalUrl: "https://exemplo.com.br/2", shortUrl: "def456", accessCount: 0 },
    ]);
    const res = await app.inject({ method: "GET", url: "/links/export/csv" });
    expect(res.statusCode).toBe(200);
    const csv = uploadedCsv();
    expect(csv.split("\n")).toHaveLength(3);
    expect(csv).toContain("https://exemplo.com.br/1,http://localhost:5173/abc123,3,");
    expect(csv).toContain("https://exemplo.com.br/2,http://localhost:5173/def456,0,");
  });

  it("returns 500 when the upload fails", async () => {
    await db.insert(links).values({ originalUrl: "https://exemplo.com.br", shortUrl: "abc123" });
    vi.mocked(r2.upload).mockRejectedValueOnce(new Error("boom"));
    const res = await app.inject({ method: "GET", url: "/links/export/csv" });
    expect(res.statusCode).toBe(500);
    expect(res.json().error).toBe("Falha ao gerar CSV");
  });

  it("returns 500 when storage is not configured", async () => {
    const nullApp = buildApp({ db, r2: null, publicUrl: "https://pub.exemplo.com" });
    await nullApp.ready();
    try {
      const res = await nullApp.inject({ method: "GET", url: "/links/export/csv" });
      expect(res.statusCode).toBe(500);
      expect(res.json().error).toBe("Armazenamento não configurado");
    } finally {
      await nullApp.close();
    }
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- --run src/routes/csv.integration.test.ts` (workdir `server/`)
Expected: FAIL — cannot find module `../routes/csv.js` (import in `app.ts`).

- [ ] **Step 3: Implement the route**

Create `server/src/routes/csv.ts`:

```ts
import { randomUUID } from "node:crypto";
import { type FastifyInstance } from "fastify";
import { type Db } from "../db/client.js";
import { links } from "../db/schema.js";
import { buildCsv } from "../lib/csv.js";
import { type R2 } from "../storage/r2.js";

const FRONTEND_URL = process.env.VITE_FRONTEND_URL ?? "http://localhost:5173";

export function csvRoutes(
  app: FastifyInstance,
  opts: { db: Db; r2: R2 | null; publicUrl: string }
): void {
  app.get("/links/export/csv", async (_request, reply) => {
    if (!opts.r2) {
      return reply.status(500).send({ error: "Armazenamento não configurado" });
    }
    const rows = await opts.db.select().from(links);
    const csv = buildCsv(
      rows.map((row) => ({
        originalUrl: row.originalUrl,
        shortUrl: `${FRONTEND_URL}/${row.shortUrl}`,
        accessCount: row.accessCount,
        createdAt: row.createdAt,
      }))
    );
    const key = `${randomUUID()}.csv`;
    try {
      await opts.r2.upload(key, csv);
    } catch {
      return reply.status(500).send({ error: "Falha ao gerar CSV" });
    }
    return { url: `${opts.publicUrl}/${key}` };
  });
}
```

- [ ] **Step 4: Wire it into `app.ts`**

Modify `server/src/app.ts` — replace the whole file:

```ts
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
```

- [ ] **Step 5: Serialize integration test files**

Modify `server/vitest.config.ts` — add `fileParallelism: false`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    exclude: ["dist/**", "node_modules/**"],
    globalSetup: ["./src/test/setup-integration.ts"],
    fileParallelism: false,
  },
});
```

> Motivo: `links.integration.test.ts` e `csv.integration.test.ts` compartilham o mesmo banco de teste (`DATABASE_URL_TEST`) e o `beforeEach` de um faz `db.delete(links)`; com `fileParallelism: true` (padrão) eles rodariam em paralelo e zerariam os dados um do outro. Serializar arquivos evita a corrida.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `npm test` (workdir `server/`) — roda unit + os 2 arquivos de integração.
Expected: ALL PASS.

- [ ] **Step 7: Typecheck and commit**

Run: `npm run typecheck` (workdir `server/`)
Expected: no errors.

```bash
git add server/src/routes/csv.ts server/src/routes/csv.integration.test.ts server/src/app.ts server/vitest.config.ts
git commit -m "feat(server): export csv route with r2 upload"
```

---

### Task 4: Web — `exportCsv()` no api client (TDD)

**Files:**
- Modify: `web/src/lib/api.ts`
- Modify: `web/src/lib/api.test.ts`

- [ ] **Step 1: Write the failing tests**

Append to `web/src/lib/api.test.ts` (e atualize o import para incluir `exportCsv`):

```ts
describe("exportCsv", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches /links/export/csv and returns the public url", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ url: "https://pub.exemplo.com/abc.csv" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const url = await exportCsv();

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:3333/links/export/csv");
    expect(url).toBe("https://pub.exemplo.com/abc.csv");
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(exportCsv()).rejects.toThrow();
  });
});
```

Troque a primeira linha do arquivo por:

```ts
import { createLink, deleteLink, exportCsv, incrementAccess, listLinks, resolveLink } from "./api";
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- --run src/lib/api.test.ts` (workdir `web/`)
Expected: FAIL — `exportCsv is not defined`.

- [ ] **Step 3: Implement `exportCsv`**

Append to `web/src/lib/api.ts`:

```ts
export async function exportCsv(): Promise<string> {
  const res = await fetch(`${BACKEND_URL}/links/export/csv`);
  if (!res.ok) {
    throw new Error("Falha ao exportar CSV");
  }
  const body = (await res.json()) as { url: string };
  return body.url;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test -- --run src/lib/api.test.ts` (workdir `web/`)
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/api.ts web/src/lib/api.test.ts
git commit -m "feat(web): export csv api client"
```

---

### Task 5: Web — `useExportCsv` hook (TDD)

**Files:**
- Create: `web/src/hooks/useExportCsv.ts`
- Create: `web/src/hooks/useExportCsv.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `web/src/hooks/useExportCsv.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useExportCsv } from "./useExportCsv";
import * as api from "../lib/api";

describe("useExportCsv", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls exportCsv and opens the returned url in a new tab", async () => {
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
    vi.spyOn(api, "exportCsv").mockResolvedValue("https://pub.exemplo.com/abc.csv");

    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useExportCsv(), { wrapper });

    act(() => {
      result.current.mutate();
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(openSpy).toHaveBeenCalledWith("https://pub.exemplo.com/abc.csv", "_blank", "noopener");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- --run src/hooks/useExportCsv.test.tsx` (workdir `web/`)
Expected: FAIL — cannot find module `./useExportCsv`.

- [ ] **Step 3: Implement the hook**

Create `web/src/hooks/useExportCsv.ts`:

```ts
import { useMutation } from "@tanstack/react-query";
import { exportCsv } from "../lib/api";

export function useExportCsv() {
  return useMutation<string, Error, void>({
    mutationFn: () => exportCsv(),
    onSuccess: (url) => {
      window.open(url, "_blank", "noopener");
    },
  });
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- --run src/hooks/useExportCsv.test.tsx` (workdir `web/`)
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/hooks/useExportCsv.ts web/src/hooks/useExportCsv.test.tsx
git commit -m "feat(web): useExportCsv hook"
```

---

### Task 6: Web — habilitar botão "Exportar CSV" no `LinksList` (TDD)

**Files:**
- Modify: `web/src/components/LinksList.tsx`
- Modify: `web/src/components/LinksList.test.tsx`

- [ ] **Step 1: Write the failing tests**

Em `web/src/components/LinksList.test.tsx`, **substitua** o teste `"renders a disabled export csv button in the header (T6)"` por:

```tsx
  it("enables the export csv button (T6)", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 4, totalPages: 1 });
    renderList();
    const exportBtn = await screen.findByRole("button", { name: /exportar csv/i });
    expect(exportBtn).toBeEnabled();
  });

  it("calls the export when clicking the button (T6)", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 4, totalPages: 1 });
    const exportSpy = vi.spyOn(api, "exportCsv").mockResolvedValue("https://pub.exemplo.com/abc.csv");
    vi.spyOn(window, "open").mockReturnValue(null);
    const user = userEvent.setup();

    renderList();
    const exportBtn = await screen.findByRole("button", { name: /exportar csv/i });
    await user.click(exportBtn);

    expect(exportSpy).toHaveBeenCalledTimes(1);
  });

  it("disables the export button while exporting (T6)", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 4, totalPages: 1 });
    let resolveExport!: (value: string) => void;
    vi.spyOn(api, "exportCsv").mockReturnValue(
      new Promise<string>((resolve) => {
        resolveExport = resolve;
      })
    );
    vi.spyOn(window, "open").mockReturnValue(null);
    const user = userEvent.setup();

    renderList();
    const exportBtn = await screen.findByRole("button", { name: /exportar csv/i });
    await user.click(exportBtn);

    expect(exportBtn).toBeDisabled();

    await act(async () => {
      resolveExport("https://pub.exemplo.com/abc.csv");
    });
  });

  it("shows an error message when the export fails (T6)", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 4, totalPages: 1 });
    vi.spyOn(api, "exportCsv").mockRejectedValue(new Error("boom"));
    const user = userEvent.setup();

    renderList();
    const exportBtn = await screen.findByRole("button", { name: /exportar csv/i });
    await user.click(exportBtn);

    expect(await screen.findByRole("alert")).toHaveTextContent(/falha ao exportar csv/i);
  });
```

Atualize o import de `@testing-library/react` no topo do arquivo:

```tsx
import { act, render, screen } from "@testing-library/react";
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- --run src/components/LinksList.test.tsx` (workdir `web/`)
Expected: FAIL — botão ainda `disabled`; `exportCsv` não usado.

- [ ] **Step 3: Implement the button wiring**

Modifique `web/src/components/LinksList.tsx` — substitua o conteúdo por:

```tsx
import { DownloadSimple } from "@phosphor-icons/react";
import { Button } from "./ui/Button";
import { Spinner } from "./ui/Spinner";
import { EmptyState } from "./EmptyState";
import { LinkCard } from "./LinkCard";
import { useLinks } from "../hooks/useLinks";
import { useExportCsv } from "../hooks/useExportCsv";
import { cn } from "../lib/cn";

interface LinksListProps {
  className?: string;
}

export function LinksList({ className }: LinksListProps) {
  const { data, isPending, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useLinks();
  const { mutate, isPending: isExporting, isError: isExportError } = useExportCsv();

  const items = data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <section className={cn("flex w-full max-w-[580px] flex-col gap-4 rounded-lg bg-surface p-6 lg:gap-5 lg:p-8", className)}>
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-foreground">Meus links</h2>
        <Button variant="secondary" onClick={() => mutate()} disabled={isExporting}>
          {isExporting ? (
            <Spinner className="h-4 w-4" />
          ) : (
            <DownloadSimple size={16} aria-hidden="true" />
          )}
          Exportar CSV
        </Button>
      </header>

      {isExportError ? (
        <p role="alert" className="text-xs text-error">
          Falha ao exportar CSV. Tente novamente.
        </p>
      ) : null}

      {isPending ? (
        <Spinner className="self-center" />
      ) : isError ? (
        <div className="flex flex-col items-center gap-4" role="alert">
          <p className="text-xs text-error">Falha ao carregar links.</p>
          <Button variant="secondary" onClick={() => refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : items.length === 0 ? (
        <EmptyState />
      ) : (
        <ul className="flex flex-col gap-4 divide-y divide-border-soft">
          {items.map((link) => (
            <li key={link.id}>
              <LinkCard link={link} />
            </li>
          ))}
        </ul>
      )}

      {!isPending && !isError && hasNextPage ? (
        <Button
          variant="secondary"
          className="self-center"
          disabled={isFetchingNextPage}
          onClick={() => fetchNextPage()}
        >
          {isFetchingNextPage ? "Carregando..." : "Carregar mais"}
        </Button>
      ) : null}
    </section>
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test -- --run src/components/LinksList.test.tsx` (workdir `web/`)
Expected: PASS (todos os testes, incluindo os 4 novos).

- [ ] **Step 5: Typecheck and commit**

Run: `npm run typecheck` (workdir `web/`)
Expected: no errors.

```bash
git add web/src/components/LinksList.tsx web/src/components/LinksList.test.tsx
git commit -m "feat(web): enable export csv button"
```

---

### Task 7: `server/Dockerfile` — copiar `drizzle/` + `.dockerignore`

**Files:**
- Modify: `server/Dockerfile`
- Create: `server/.dockerignore`

- [ ] **Step 1: Create `.dockerignore`**

Create `server/.dockerignore`:

```gitignore
node_modules
dist
.env
```

- [ ] **Step 2: Fix the Dockerfile**

Modifique `server/Dockerfile` — adicione a linha `COPY --from=build /app/drizzle ./drizzle` na etapa `release` (a migration em produção usa `./drizzle`):

```dockerfile
FROM node:24-alpine AS base
WORKDIR /app
ENV NODE_ENV=production

FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm install --include=dev

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build
RUN npm prune --omit=dev

FROM base AS release
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/package.json ./package.json
EXPOSE 3333
CMD ["node", "dist/server.js"]
```

- [ ] **Step 3: Verify the image builds**

Run: `docker build -t brevly-server .` (workdir `server/`)
Expected: build succeeds; a imagem final contém `dist/` e `drizzle/` (o `tsc` gera `dist/db/migrate.js`).

- [ ] **Step 4: Commit**

```bash
git add server/Dockerfile server/.dockerignore
git commit -m "chore(server): ship drizzle migrations in docker image"
```

---

### Task 8: `web/Dockerfile` (nginx + fallback SPA) + `.dockerignore`

**Files:**
- Create: `web/Dockerfile`
- Create: `web/nginx.conf`
- Create: `web/.dockerignore`

- [ ] **Step 1: Create `.dockerignore`**

Create `web/.dockerignore`:

```gitignore
node_modules
dist
.env
```

- [ ] **Step 2: Create the nginx config**

Create `web/nginx.conf`:

```nginx
server {
  listen 80;
  server_name _;
  root /usr/share/nginx/html;
  index index.html;

  location / {
    try_files $uri $uri/ /index.html;
  }
}
```

> O `try_files $uri $uri/ /index.html;` garante que rotas como `/:slug` (ex.: `/abc123`) caiam no `index.html` — necessário para o `BrowserRouter` do React redirecionar/404 via SPA.

- [ ] **Step 3: Create the Dockerfile**

Create `web/Dockerfile`:

```dockerfile
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install
COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS release
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

- [ ] **Step 4: Verify the image builds**

Run: `docker build -t brevly-web .` (workdir `web/`)
Expected: build succeeds (`npm run build` gera `dist/`).

- [ ] **Step 5: Commit**

```bash
git add web/Dockerfile web/nginx.conf web/.dockerignore
git commit -m "chore(web): nginx dockerfile with spa fallback"
```

---

### Task 9: `docker-compose.prod.yml`

**Files:**
- Create: `docker-compose.prod.yml`

- [ ] **Step 1: Create the production compose file**

Create `docker-compose.prod.yml` na raiz do repositório:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: brevly
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-brevly}
      POSTGRES_DB: brevly
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U brevly -d brevly"]
      interval: 5s
      timeout: 5s
      retries: 5

  server:
    build: ./server
    restart: unless-stopped
    env_file: ./server/.env
    environment:
      DATABASE_URL: postgres://brevly:${POSTGRES_PASSWORD:-brevly}@postgres:5432/brevly
    command: sh -c "node dist/db/migrate.js && node dist/server.js"
    ports:
      - "3333:3333"
    depends_on:
      postgres:
        condition: service_healthy

  web:
    build: ./web
    restart: unless-stopped
    ports:
      - "80:80"
    depends_on:
      - server

volumes:
  postgres_data:
```

> Notas:
> - `environment` sobrescreve `env_file`: `DATABASE_URL` aponta para o serviço `postgres` interno; as variáveis R2 e `VITE_FRONTEND_URL` vêm de `server/.env`.
> - O comando roda a migration compilada (`node dist/db/migrate.js`) antes de subir o servidor — o `tsx` (dev) não existe na imagem release.

- [ ] **Step 2: Validate the compose file**

Run: `docker compose -f docker-compose.prod.yml config --quiet`
Expected: exit 0, sem erros.

- [ ] **Step 3: Commit**

```bash
git add docker-compose.prod.yml
git commit -m "chore: production docker compose"
```

---

### Task 10: `docs/devops.md`

**Files:**
- Create: `docs/devops.md`

- [ ] **Step 1: Write the DevOps documentation**

Create `docs/devops.md`:

```markdown
# Brev.ly — DevOps

Guia de build, configuração e deploy em VPS com Docker Compose.

## Requisitos

- Node 24 (build) ou Docker (recomendado)
- Docker + Docker Compose na VPS
- Bucket Cloudflare R2 público

## Variáveis de ambiente (server/.env)

| Variável | Obrigatória | Descrição |
|---|---|---|
| `PORT` | sim | Porta do servidor (3333) |
| `DATABASE_URL` | sim | Connection string Postgres (compose sobrescreve para o serviço interno) |
| `DATABASE_URL_TEST` | não (dev) | Usada só nos testes locais |
| `VITE_FRONTEND_URL` | sim | URL pública do web (prefixo do shortUrl, ex.: `https://brev.ly`) |
| `CLOUDFLARE_ACCOUNT_ID` | sim (CSV) | ID da conta Cloudflare |
| `CLOUDFLARE_ACCESS_KEY_ID` | sim (CSV) | Access Key da API R2 |
| `CLOUDFLARE_SECRET_ACCESS_KEY` | sim (CSV) | Secret Key da API R2 |
| `CLOUDFLARE_BUCKET` | sim (CSV) | Nome do bucket R2 |
| `CLOUDFLARE_PUBLIC_URL` | sim (CSV) | URL pública do bucket (ex.: `https://pub-<hash>.r2.dev` ou domínio próprio) |

## Setup do bucket R2

1. No dashboard Cloudflare → R2 → Create bucket (ex.: `brevly-csv`).
2. Settings → *Public access* → gerar `https://pub-<hash>.r2.dev` (ou vincular um domínio próprio).
3. R2 → Manage R2 API Tokens → criar token com permissão **Object Read & Write** no bucket.
4. Preencher `server/.env` com `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_ACCESS_KEY_ID`, `CLOUDFLARE_SECRET_ACCESS_KEY`, `CLOUDFLARE_BUCKET` e `CLOUDFLARE_PUBLIC_URL`.
5. (Opcional) Lifecycle rule no bucket para expirar CSVs antigos (ex.: 7 dias).

## Build das imagens

```bash
docker build -t brevly-server ./server
docker build -t brevly-web ./web
```

## Deploy (VPS com compose)

1. Copiar o repositório para a VPS (`git pull`).
2. Preencher `server/.env` (tabela acima) e opcionalmente exportar `POSTGRES_PASSWORD`.
3. Subir a stack:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

4. Acompanhar:

```bash
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs -f server
```

5. A primeira subida roda `node dist/db/migrate.js` (migrations) antes de iniciar o servidor.

## URLs

- Web: `http://<vps>:80`
- API: `http://<vps>:3333`
- Exportar CSV: `GET /links/export/csv` → gera o arquivo no R2 e retorna `{ "url": "<CLOUDFLARE_PUBLIC_URL>/<uuid>.csv" }`

## Produção — próximos passos (fora do escopo atual)

- Reverse proxy (Caddy/nginx) com TLS para `web` e `server`.
- Deploy automatizado via GitHub Actions.
```

- [ ] **Step 2: Commit**

```bash
git add docs/devops.md
git commit -m "docs: devops deployment guide"
```

---

### Task 11: CI — build do server

**Files:**
- Modify: `.github/workflows/ci.yml`

- [ ] **Step 1: Add the build step**

Modifique o job `server` de `.github/workflows/ci.yml` — adicione `npm run build` após `npm test`:

```yaml
      - run: npm install
      - run: npm run typecheck
      - run: npm test
      - run: npm run build
```

- [ ] **Step 2: Commit**

```bash
git add .github/workflows/ci.yml
git commit -m "ci: build server in pipeline"
```

---

## Validação final (antes do PR)

- [ ] `npm test` (server) — ALL PASS
- [ ] `npm run typecheck` (server) — sem erros
- [ ] `npm test` (web) — ALL PASS
- [ ] `npm run typecheck` (web) — sem erros
- [ ] `docker build -t brevly-server ./server` — sucesso
- [ ] `docker build -t brevly-web ./web` — sucesso
- [ ] `docker compose -f docker-compose.prod.yml config --quiet` — sem erros

## Verificação real (R2) — com o usuário

Depois de implementado, o usuário preenche as credenciais em `server/.env` e testa manualmente: o botão "Exportar CSV" gera o arquivo no bucket R2 e a URL pública baixa o CSV.

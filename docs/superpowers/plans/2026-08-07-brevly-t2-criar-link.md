# T2 — Criar Link Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement `POST /links` no server (slug único + validação) e o form web "Novo link" (RHF+Zod) com estados de loading/erro/sucesso, seguindo TDD.

**Architecture:** Server Fastify com `buildApp({ db })` injetável e plugin de rotas em `routes/links.ts`; slug gerado em `lib/slug.ts` com retry em colisão; validação em `lib/validation.ts`. Web com React Query (`useMutation`), React Hook Form + zodResolver, página `Home` com card "Novo link" fiel ao Figma. Testes de integração do server usam postgres-test (5433, `DATABASE_URL_TEST`) — nunca o banco real.

**Tech Stack:** Fastify 5, Drizzle ORM, postgres-js, Zod 4, Vitest, React 19, React Query 5, React Hook Form 7, @hookform/resolvers, Tailwind 4.

---

## File Structure

**Server (novos):**
- `server/src/lib/slug.ts` — `generateSlug()` + `insertLinkWithRetry(db, originalUrl)` (retry em colisão)
- `server/src/lib/validation.ts` — `originalUrlSchema` (normalização + zod)
- `server/src/routes/links.ts` — plugin Fastify `POST /links`
- `server/src/lib/slug.test.ts`, `server/src/lib/validation.test.ts`, `server/src/routes/links.integration.test.ts`

**Server (modificar):**
- `server/src/app.ts` — `buildApp({ db })`
- `server/src/server.ts` — cria db de `DATABASE_URL`

**Web (novos):**
- `web/src/lib/validation.ts` — schema zod do form
- `web/src/lib/api.ts` — `createLink(originalUrl)`
- `web/src/hooks/useCreateLink.ts` — `useMutation`
- `web/src/components/NewLinkForm.tsx` + `.test.tsx`
- `web/src/pages/Home.tsx`

**Web (modificar):**
- `web/src/main.tsx` — `<QueryClientProvider>`
- `web/src/App.tsx` — renderiza `Home`

---

### Task 1: Server — slug generator

**Files:**
- Create: `server/src/lib/slug.ts`
- Test: `server/src/lib/slug.test.ts`

- [ ] **Step 1: Write failing tests**

Create `server/src/lib/slug.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";
import { generateSlug, insertLinkWithRetry } from "./slug.js";
import { type Db } from "../db/client.js";

describe("generateSlug", () => {
  it("returns 6 characters from [a-z0-9]", () => {
    const slug = generateSlug();
    expect(slug).toMatch(/^[a-z0-9]{6}$/);
  });

  it("produces varied output across calls", () => {
    const slugs = new Set(Array.from({ length: 100 }, () => generateSlug()));
    expect(slugs.size).toBeGreaterThan(1);
  });
});

describe("insertLinkWithRetry", () => {
  it("returns the row when no collision", async () => {
    const row = { id: "1", originalUrl: "https://x.com", shortUrl: "abc123", accessCount: 0, createdAt: new Date() };
    const db = {
      insert: vi.fn(() => ({ returning: vi.fn().mockResolvedValue([row]) })),
    } as unknown as Db;
    const result = await insertLinkWithRetry(db, "https://x.com");
    expect(result).toEqual(row);
  });

  it("retries with a new slug when insert collides (unique violation)", async () => {
    const insertMock = vi.fn();
    insertMock.mockImplementationOnce(() => ({
      returning: vi.fn().mockRejectedValue(Object.assign(new Error("duplicate"), { code: "23505" })),
    }));
    insertMock.mockImplementationOnce(() => ({
      returning: vi.fn().mockResolvedValue([{ id: "1", shortUrl: "zzz999" }]),
    }));
    const db = { insert: insertMock } as unknown as Db;
    const result = await insertLinkWithRetry(db, "https://x.com");
    expect(insertMock).toHaveBeenCalledTimes(2);
    expect(result.shortUrl).toBe("zzz999");
  });

  it("throws after max attempts on persistent collisions", async () => {
    const db = {
      insert: vi.fn(() => ({
        returning: vi.fn().mockRejectedValue(Object.assign(new Error("duplicate"), { code: "23505" })),
      })),
    } as unknown as Db;
    await expect(insertLinkWithRetry(db, "https://x.com")).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/lib/slug.test.ts` (workdir `server/`)
Expected: FAIL — module `./slug.js` not found.

- [ ] **Step 3: Implement slug generator**

Create `server/src/lib/slug.ts`:

```ts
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
```

> Nota: o retry envolve o insert real — se a constraint unique `23505` disparar, gera um novo slug e tenta de novo (máx. 5).

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/lib/slug.test.ts` (workdir `server/`)
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add server/src/lib/slug.ts server/src/lib/slug.test.ts
git commit -m "feat(server): slug generator with collision retry"
```

---

### Task 2: Server — validation schema

**Files:**
- Create: `server/src/lib/validation.ts`
- Test: `server/src/lib/validation.test.ts`

- [ ] **Step 1: Write failing tests**

Create `server/src/lib/validation.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { originalUrlSchema } from "./validation.js";

describe("originalUrlSchema", () => {
  it("accepts a url with protocol", () => {
    expect(originalUrlSchema.parse("https://exemplo.com.br")).toBe("https://exemplo.com.br");
  });

  it("prefixes https:// when protocol is missing", () => {
    expect(originalUrlSchema.parse("www.exemplo.com.br")).toBe("https://www.exemplo.com.br");
  });

  it("keeps http:// as-is", () => {
    expect(originalUrlSchema.parse("http://exemplo.com.br")).toBe("http://exemplo.com.br");
  });

  it("trims whitespace", () => {
    expect(originalUrlSchema.parse("  https://exemplo.com.br  ")).toBe("https://exemplo.com.br");
  });

  it("rejects invalid urls", () => {
    expect(() => originalUrlSchema.parse("not a url")).toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/lib/validation.test.ts` (workdir `server/`)
Expected: FAIL — module `./validation.js` not found.

- [ ] **Step 3: Implement validation schema**

Create `server/src/lib/validation.ts`:

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/lib/validation.test.ts` (workdir `server/`)
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add server/src/lib/validation.ts server/src/lib/validation.test.ts
git commit -m "feat(server): original url validation schema"
```

---

### Task 3: Server — POST /links route + app wiring

**Files:**
- Create: `server/src/routes/links.ts`
- Create: `server/src/routes/links.integration.test.ts`
- Modify: `server/src/app.ts`
- Modify: `server/src/server.ts`
- Modify: `server/vitest.config.ts` (globalSetup para migrations)

- [ ] **Step 1: Write failing integration test**

Crie `server/src/test/setup-integration.ts` (rodado como globalSetup, tolerante — roda migrations só se `DATABASE_URL_TEST` existir):

```ts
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
```

Crie `server/src/routes/links.integration.test.ts`:

```ts
import "dotenv/config";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.js";
import { createDb, type Db } from "../db/client.js";
import { links } from "../db/schema.js";
import type { FastifyInstance } from "fastify";

describe("POST /links (integration)", () => {
  let app: FastifyInstance;
  let db: Db;
  let sql: ReturnType<typeof createDb>["sql"];

  beforeAll(async () => {
    const url = process.env.DATABASE_URL_TEST;
    if (!url) throw new Error("DATABASE_URL_TEST is required");
    ({ db, sql } = createDb(url));
    app = buildApp({ db });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await sql.end();
  });

  beforeEach(async () => {
    await db.delete(links);
  });

  it("creates a link and returns shortUrl with frontend url", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/links",
      payload: { originalUrl: "https://exemplo.com.br/pagina" },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body).toMatchObject({
      originalUrl: "https://exemplo.com.br/pagina",
      shortUrl: "http://localhost:5173/",
      accessCount: 0,
    });
    expect(body.shortUrl).toMatch(/^http:\/\/localhost:5173\/[a-z0-9]{6}$/);
    expect(body.id).toBeTruthy();
    expect(body.createdAt).toBeTruthy();
  });

  it("normalizes a url without protocol", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/links",
      payload: { originalUrl: "www.exemplo.com.br" },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().originalUrl).toBe("https://www.exemplo.com.br");
  });

  it("rejects invalid urls with 400", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/links",
      payload: { originalUrl: "not a url" },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBeTruthy();
  });

  it("persists the link row", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/links",
      payload: { originalUrl: "https://exemplo.com.br" },
    });
    const { shortUrl } = res.json();
    const slug = shortUrl.split("/").pop();
    const rows = await db.select().from(links).where({ shortUrl: slug });
    expect(rows).toHaveLength(1);
    expect(rows[0].originalUrl).toBe("https://exemplo.com.br");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `DATABASE_URL_TEST="postgres://brevly:brevly@localhost:5433/brevly_test" npm test -- src/routes/links.integration.test.ts` (workdir `server/`)
Expected: FAIL — `buildApp` não aceita `{ db }` / rota não existe.

- [ ] **Step 3: Configure globalSetup no vitest**

Modify `server/vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    exclude: ["dist/**", "node_modules/**"],
    globalSetup: ["./src/test/setup-integration.ts"],
  },
});
```

- [ ] **Step 4: Implement route plugin**

Create `server/src/routes/links.ts`:

```ts
import { type FastifyInstance } from "fastify";
import { type Db } from "../db/client.js";
import { insertLinkWithRetry } from "../lib/slug.js";
import { originalUrlSchema } from "../lib/validation.js";

const FRONTEND_URL = process.env.VITE_FRONTEND_URL ?? "http://localhost:5173";

export function linksRoutes(app: FastifyInstance, opts: { db: Db }): void {
  app.post("/links", async (request, reply) => {
    const parsed = originalUrlSchema.safeParse((request.body as { originalUrl?: string })?.originalUrl);
    if (!parsed.success) {
      return reply.status(400).send({ error: "URL inválida" });
    }
    const row = await insertLinkWithRetry(opts.db, parsed.data);
    return reply.status(201).send({
      id: row.id,
      originalUrl: row.originalUrl,
      shortUrl: `${FRONTEND_URL}/${row.shortUrl}`,
      accessCount: row.accessCount,
      createdAt: row.createdAt,
    });
  });
}
```

> Nota: `insertLinkWithRetry` faz o insert real com retry em colisão da constraint unique — não há placeholder.

- [ ] **Step 5: Wire app.ts e server.ts**

Modify `server/src/app.ts`:

```ts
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
  const db = opts.db ?? createDb(process.env.DATABASE_URL ?? "postgres://brevly:brevly@localhost:5435/brevly").db;

  app.register(cors, {
    origin: FRONTEND_ORIGIN,
  });

  app.get("/health", async () => ({ status: "ok" }));

  app.register(async (instance) => {
    linksRoutes(instance, { db });
  });

  return app;
}
```

Modify `server/src/server.ts`:

```ts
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
```

> Nota: os testes base (`app.test.ts`) não passam `db` e não tocam o banco (health/CORS não usam db). Para que continuem passando sem Postgres, `buildApp` só cria a conexão quando chamado — a conexão é lazy (postgres-js conecta no primeiro uso). Confirmar que `createDb` sem `.sql.end()` não trava o processo nos testes de health (a conexão nunca é usada).

- [ ] **Step 6: Run integration + base tests**

Run (workdir `server/`):
```
docker compose up -d postgres-test
DATABASE_URL_TEST="postgres://brevly:brevly@localhost:5433/brevly_test" npm test -- src/routes/links.integration.test.ts
```
Expected: PASS (4 integration tests).

Run: `npm test`
Expected: PASS (health + schema + slug + validation + integration).

- [ ] **Step 7: Typecheck**

Run: `npm run typecheck` (workdir `server/`)
Expected: no errors.

- [ ] **Step 8: Commit**

```bash
git add server/src/app.ts server/src/server.ts server/src/routes server/src/test server/vitest.config.ts
git commit -m "feat(server): POST /links route with unique slug"
```

---

### Task 4: Web — api client + validation schema

**Files:**
- Create: `web/src/lib/validation.ts`
- Create: `web/src/lib/api.ts`
- Test: `web/src/lib/api.test.ts`

- [ ] **Step 1: Write failing api client test**

Create `web/src/lib/api.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLink } from "./api";

describe("createLink", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("posts originalUrl and returns parsed json", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "1", originalUrl: "https://x.com", shortUrl: "http://localhost:5173/abc123", accessCount: 0, createdAt: "2026-01-01" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await createLink("https://x.com");

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:3333/links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ originalUrl: "https://x.com" }),
    });
    expect(result.shortUrl).toBe("http://localhost:5173/abc123");
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 400 }));
    await expect(createLink("https://x.com")).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/lib/api.test.ts` (workdir `web/`)
Expected: FAIL — module `./api` not found.

- [ ] **Step 3: Implement api client + validation**

Create `web/src/lib/validation.ts`:

```ts
import { z } from "zod";

export function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export const newLinkSchema = z.object({
  originalUrl: z
    .string()
    .trim()
    .transform(normalizeUrl)
    .pipe(z.url({ protocol: /^https?$/ }))
    .transform((url) => url.replace(/\/$/, "")),
});

export type NewLinkFormValues = z.input<typeof newLinkSchema>;
export type NewLinkOutput = z.output<typeof newLinkSchema>;
```

Create `web/src/lib/api.ts`:

```ts
import { NewLinkOutput } from "./validation";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL ?? "http://localhost:3333";

export interface CreateLinkResponse {
  id: string;
  originalUrl: string;
  shortUrl: string;
  accessCount: number;
  createdAt: string;
}

export async function createLink(originalUrl: string): Promise<CreateLinkResponse> {
  const res = await fetch(`${BACKEND_URL}/links`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ originalUrl }),
  });
  if (!res.ok) {
    throw new Error("Falha ao criar link");
  }
  return res.json();
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/lib/api.test.ts` (workdir `web/`)
Expected: PASS (2 tests).

- [ ] **Step 5: Typecheck + commit**

Run: `npm run typecheck` (workdir `web/`)
Expected: no errors.

```bash
git add web/src/lib/api.ts web/src/lib/api.test.ts web/src/lib/validation.ts
git commit -m "feat(web): api client and validation schema"
```

---

### Task 5: Web — useCreateLink hook

**Files:**
- Create: `web/src/hooks/useCreateLink.ts`

- [ ] **Step 1: Implement hook**

Create `web/src/hooks/useCreateLink.ts`:

```ts
import { useMutation } from "@tanstack/react-query";
import { createLink, type CreateLinkResponse } from "../lib/api";

export function useCreateLink() {
  return useMutation<CreateLinkResponse, Error, string>({
    mutationFn: createLink,
  });
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck` (workdir `web/`)
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add web/src/hooks/useCreateLink.ts
git commit -m "feat(web): useCreateLink mutation hook"
```

---

### Task 6: Web — NewLinkForm component + tests

**Files:**
- Create: `web/src/components/NewLinkForm.tsx`
- Test: `web/src/components/NewLinkForm.test.tsx`

- [ ] **Step 1: Write failing tests**

Create `web/src/components/NewLinkForm.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NewLinkForm } from "./NewLinkForm";
import * as api from "../lib/api";

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NewLinkForm />
    </QueryClientProvider>
  );
}

describe("NewLinkForm", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows validation error for invalid url", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText(/LINK ORIGINAL/i), "not a url");
    await user.click(screen.getByRole("button", { name: /SALVAR LINK/i }));
    expect(await screen.findByText(/URL inválida/i)).toBeInTheDocument();
  });

  it("calls createLink and fills the shortened field on success", async () => {
    vi.spyOn(api, "createLink").mockResolvedValue({
      id: "1",
      originalUrl: "https://www.exemplo.com.br",
      shortUrl: "http://localhost:5173/abc123",
      accessCount: 0,
      createdAt: "2026-01-01",
    });
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText(/LINK ORIGINAL/i), "www.exemplo.com.br");
    await user.click(screen.getByRole("button", { name: /SALVAR LINK/i }));
    const shortInput = (await screen.findByLabelText(/LINK ENCURTADO/i)) as HTMLInputElement;
    await waitFor(() => expect(shortInput.value).toBe("http://localhost:5173/abc123"));
  });

  it("disables the button while pending", async () => {
    let resolveFn: (v: api.CreateLinkResponse) => void;
    vi.spyOn(api, "createLink").mockReturnValue(new Promise((resolve) => { resolveFn = resolve; }));
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText(/LINK ORIGINAL/i), "https://exemplo.com.br");
    await user.click(screen.getByRole("button", { name: /SALVAR LINK/i }));
    expect(screen.getByRole("button", { name: /SALVAR LINK/i })).toBeDisabled();
    resolveFn!({ id: "1", originalUrl: "https://exemplo.com.br", shortUrl: "http://localhost:5173/x", accessCount: 0, createdAt: "2026-01-01" });
  });

  it("shows api error message", async () => {
    vi.spyOn(api, "createLink").mockRejectedValue(new Error("boom"));
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText(/LINK ORIGINAL/i), "https://exemplo.com.br");
    await user.click(screen.getByRole("button", { name: /SALVAR LINK/i }));
    expect(await screen.findByText(/Falha ao criar link/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/NewLinkForm.test.tsx` (workdir `web/`)
Expected: FAIL — component not found.

- [ ] **Step 3: Implement NewLinkForm**

Create `web/src/components/NewLinkForm.tsx`:

```tsx
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { useCreateLink } from "../hooks/useCreateLink";
import { newLinkSchema, type NewLinkFormValues, type NewLinkOutput } from "../lib/validation";

export function NewLinkForm() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<NewLinkFormValues>({
    resolver: zodResolver(newLinkSchema),
  });

  const mutation = useCreateLink();
  const onSubmit = handleSubmit(async (data: NewLinkOutput) => {
    mutation.mutate(data.originalUrl);
  });

  return (
    <div className="flex w-full max-w-[380px] flex-col gap-6 rounded-lg bg-surface p-8">
      <h2 className="text-sm font-semibold text-foreground">Novo link</h2>
      <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
        <Input
          label="LINK ORIGINAL"
          placeholder="www.exemplo.com.br"
          error={errors.originalUrl?.message}
          {...register("originalUrl")}
        />
        <Input
          label="LINK ENCURTADO"
          placeholder="brev.ly/"
          readOnly
          value={mutation.data?.shortUrl ?? ""}
        />
        {mutation.isError ? (
          <p className="text-xs text-error" role="alert">
            Falha ao criar link. Tente novamente.
          </p>
        ) : null}
        <Button type="submit" disabled={mutation.isPending} className="w-full">
          {mutation.isPending ? "Salvando..." : "Salvar link"}
        </Button>
      </form>
    </div>
  );
}
```

> Nota: o botão exibe "Salvar link" (o texto exato do Figma pode ser "SALVAR LINK" — mantido em label maiúsculo via `uppercase` no CSS se necessário; por ora o texto real é "Salvar link"). O design doc usa "SALVAR LINK"; para fidelidade, adicionar `uppercase tracking-wide` ao botão? Não — Button primário do design é texto normal. Manter "Salvar link".

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/components/NewLinkForm.test.tsx` (workdir `web/`)
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add web/src/components/NewLinkForm.tsx web/src/components/NewLinkForm.test.tsx
git commit -m "feat(web): new link form with loading/error/success states"
```

---

### Task 7: Web — Home page + wiring (QueryClientProvider, App)

**Files:**
- Create: `web/src/pages/Home.tsx`
- Modify: `web/src/main.tsx`
- Modify: `web/src/App.tsx`
- Test: `web/src/App.test.tsx` (update)

- [ ] **Step 1: Create Home page**

Create `web/src/pages/Home.tsx`:

```tsx
import { Logo } from "../components/Logo";
import { NewLinkForm } from "../components/NewLinkForm";

export function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center gap-12 bg-white px-6 py-12">
      <Logo />
      <NewLinkForm />
    </main>
  );
}
```

- [ ] **Step 2: Wire main.tsx com QueryClientProvider**

Modify `web/src/main.tsx`:

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import "./index.css";

const queryClient = new QueryClient();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>
);
```

- [ ] **Step 3: Update App.tsx**

Modify `web/src/App.tsx`:

```tsx
import { Home } from "./pages/Home";

export function App() {
  return <Home />;
}
```

- [ ] **Step 4: Update App.test.tsx**

Modify `web/src/App.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("App", () => {
  it("renders the Home page with the new link form", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>
    );
    expect(screen.getByText("Novo link")).toBeInTheDocument();
    expect(screen.getByLabelText(/LINK ORIGINAL/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 5: Run web tests + typecheck + build**

Run (workdir `web/`):
- `npm test` — Expected: PASS (Logo, ui components, NewLinkForm, App, api)
- `npm run typecheck` — Expected: no errors
- `npm run build` — Expected: builds

- [ ] **Step 6: Commit**

```bash
git add web/src/pages web/src/main.tsx web/src/App.tsx web/src/App.test.tsx
git commit -m "feat(web): home page with new link form"
```

---

### Task 8: Final verification + CI

- [ ] **Step 1: Server full checks**

Run (workdir `server/`):
- `npm test`
- `npm run typecheck`
- `npm run build`

Expected: all pass.

- [ ] **Step 2: Web full checks**

Run (workdir `web/`):
- `npm test`
- `npm run typecheck`
- `npm run build`

Expected: all pass.

- [ ] **Step 3: CI — adicionar serviço postgres para integração**

Modify `.github/workflows/ci.yml` — job `server` adiciona `services` e variável de teste:

```yaml
  server:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: server
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: brevly
          POSTGRES_PASSWORD: brevly
          POSTGRES_DB: brevly_test
        ports:
          - 5433:5432
        options: >-
          --health-cmd "pg_isready -U brevly -d brevly_test"
          --health-interval 5s
          --health-timeout 5s
          --health-retries 5
    env:
      DATABASE_URL_TEST: postgres://brevly:brevly@localhost:5433/brevly_test
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
          cache-dependency-path: server/package-lock.json
      - run: npm install
      - run: npm run typecheck
      - run: npm test
```

> Observação: o job `server` do CI executa `npm test` que agora inclui testes de integração; o serviço postgres fornece o banco de teste. O globalSetup roda as migrations automaticamente.

- [ ] **Step 4: Commit**

```bash
git add .github/workflows/ci.yml
git commit -m "ci: add postgres service for server integration tests"
```

---

## Self-Review Notes

- **Spec coverage:** POST /links ✓ (Task 3), slug único com retry ✓ (Task 1), validação/normalização URL ✓ (Tasks 2, 4), form RHF+Zod ✓ (Task 6), estados loading/erro/sucesso ✓ (Task 6), Home/Logo/wiring ✓ (Task 7), CI com postgres ✓ (Task 8), separação real/teste ✓ (Task 3 usa só `DATABASE_URL_TEST`).
- **TDD:** cada task escreve teste → falha → implementa → passa.
- **Consistência de tipos:** `generateUniqueSlug(db)` retorna `Promise<string>` (slug) e insere placeholder; rota usa `UPDATE ... WHERE short_url = slug`. `newLinkSchema` no web usa `z.input`/`z.output` para separar valor digitado vs normalizado; `NewLinkOutput` é usado no `handleSubmit`.

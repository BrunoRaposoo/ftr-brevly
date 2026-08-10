# T4 — Redirect + Not Found Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer o link encurtado funcionar ponta a ponta: `GET /links/:slug` resolve + `POST /links/:id/access` incrementa acessos no server; no web, `/:slug` (RedirectPage) redireciona para a URL original e `*` (NotFoundPage) cobre rotas inválidas, mobile-first e fiel ao Figma.

**Architecture:** Server Fastify adiciona `GET /links/:slug` (valida slug `^[a-z0-9]{6}$` → 400; 404 se não existir; 200 com shape `toLinkResponse`) e `POST /links/:id/access` (id UUID → 400; 404 se não existir; incremento atômico `UPDATE ... accessCount + 1`, retorna `{ id, accessCount }`). Web usa `react-router-dom` v7 (BrowserRouter) com rotas `/`, `/:slug` e `*`. `RedirectPage` usa `useResolveLink` + `useIncrementAccess`; no sucesso dispara incremento (erro ignorado) e `window.location.assign(originalUrl)`, com guard de ref para evitar duplo disparo em StrictMode; erro/404 renderiza `NotFoundPage`. `NotFoundPage` = Logo + ilustração 404 + botão "Voltar ao início" (`navigate("/")`).

**Tech Stack:** Fastify 5, Drizzle ORM, postgres-js, Vitest, React 19, React Query 5 (`useQuery`/`useMutation`), react-router-dom 7, Tailwind 4, `@phosphor-icons/react`, `web/src/assets/not-found.svg` (exportado pelo usuário).

---

## File Structure

**Server:**
- Modify: `server/src/lib/validation.ts` + `validation.test.ts` — `slugSchema` e `idSchema`
- Modify: `server/src/routes/links.ts` + `links.integration.test.ts` — `GET /links/:slug`, `POST /links/:id/access`

**Web (novos):**
- `web/src/lib/api.ts` (+ `api.test.ts`) — `resolveLink(slug)`, `incrementAccess(id)`
- `web/src/hooks/useResolveLink.ts` + `.test.tsx`
- `web/src/hooks/useIncrementAccess.ts` + `.test.tsx`
- `web/src/pages/NotFoundPage.tsx` + `.test.tsx`
- `web/src/pages/RedirectPage.tsx` + `.test.tsx`

**Web (modificar):**
- `web/src/App.tsx` + `App.test.tsx` — router com rotas

**Asset:** `web/src/assets/not-found.svg` (já exportado pelo usuário).

**Branch:** `feat/t4-redirect-not-found` (já criada). TDD em cada task: teste → falha → implementa → passa. Verificar `npm test` + `npm run typecheck` (server e web). PR na `dev`.

---

### Task 1: Server — schemas de validação `slug` e `id`

**Files:** Modify `server/src/lib/validation.ts`, `server/src/lib/validation.test.ts`

- [x] **Step 1: Escrever testes (falham)**

Adicione ao final de `server/src/lib/validation.test.ts`:

```ts
describe("slugSchema", () => {
  it("accepts 6 lowercase alphanumeric chars", () => {
    expect(slugSchema.parse("abc123")).toBe("abc123");
  });

  it("rejects invalid slugs", () => {
    expect(() => slugSchema.parse("ABC123")).toThrow();
    expect(() => slugSchema.parse("abc12")).toThrow();
  });
});

describe("idSchema", () => {
  it("accepts a uuid", () => {
    expect(idSchema.parse("11111111-1111-4111-8111-111111111111")).toBeTruthy();
  });

  it("rejects non-uuid ids", () => {
    expect(() => idSchema.parse("abc")).toThrow();
  });
});
```

Atualize o import: `import { idSchema, originalUrlSchema, slugSchema } from "./validation.js";`

- [x] **Step 2: Rodar e ver falhar**

Run: `npm test -- src/lib/validation.test.ts` (workdir `server/`)
Expected: FAIL — `slugSchema`/`idSchema` não exportados.

- [x] **Step 3: Implementar**

Modify `server/src/lib/validation.ts` (adicione ao final):

```ts
export const slugSchema = z.string().regex(/^[a-z0-9]{6}$/);
export const idSchema = z.string().uuid();
```

- [x] **Step 4: Rodar e ver passar**

Run: `npm test -- src/lib/validation.test.ts` (workdir `server/`)
Expected: PASS (10 tests — 5 existentes + 5 novos).

- [x] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add server/src/lib/validation.ts server/src/lib/validation.test.ts
git commit -m "feat(server): slug and id validation schemas"
```

---

### Task 2: Server — `GET /links/:slug`

**Files:** Modify `server/src/routes/links.ts`, `server/src/routes/links.integration.test.ts`

- [x] **Step 1: Escrever testes de integração (falham)**

Adicione ao final de `server/src/routes/links.integration.test.ts`:

```ts
describe("GET /links/:slug (integration)", () => {
  it("returns the link for an existing slug", async () => {
    await db.insert(links).values({ originalUrl: "https://exemplo.com.br", shortUrl: "abc123", accessCount: 2 });
    const res = await app.inject({ method: "GET", url: "/links/abc123" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      originalUrl: "https://exemplo.com.br",
      shortUrl: "http://localhost:5173/abc123",
      accessCount: 2,
    });
  });

  it("returns 404 for an unknown slug", async () => {
    const res = await app.inject({ method: "GET", url: "/links/zzzzzz" });
    expect(res.statusCode).toBe(404);
    expect(res.json().error).toBeTruthy();
  });

  it("returns 400 for an invalid slug format", async () => {
    const res = await app.inject({ method: "GET", url: "/links/ABC123" });
    expect(res.statusCode).toBe(400);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

```bash
docker compose up -d postgres-test
DATABASE_URL_TEST="postgres://brevly:brevly@localhost:5433/brevly_test" npm test -- src/routes/links.integration.test.ts
```
Expected: FAIL — `GET /links/abc123` devolve 404.

- [x] **Step 3: Implementar rota**

Modify `server/src/routes/links.ts`:

1. Atualize os imports:

```ts
import { count, desc, eq } from "drizzle-orm";
import { originalUrlSchema, slugSchema } from "../lib/validation.js";
```

2. Adicione a rota `GET /links/:slug` dentro de `linksRoutes`, antes do fechamento:

```ts
  app.get("/links/:slug", async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const parsed = slugSchema.safeParse(slug);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Slug inválido" });
    }
    const [row] = await opts.db.select().from(links).where(eq(links.shortUrl, parsed.data));
    if (!row) {
      return reply.status(404).send({ error: "Link não encontrado" });
    }
    return toLinkResponse(row);
  });
```

- [x] **Step 4: Rodar e ver passar**

Run: `DATABASE_URL_TEST="postgres://brevly:brevly@localhost:5433/brevly_test" npm test -- src/routes/links.integration.test.ts` (workdir `server/`)
Expected: PASS (todos os testes existentes + 3 novos).

- [x] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add server/src/routes/links.ts server/src/routes/links.integration.test.ts
git commit -m "feat(server): resolve link by slug"
```

---

### Task 3: Server — `POST /links/:id/access`

**Files:** Modify `server/src/routes/links.ts`, `server/src/routes/links.integration.test.ts`

- [x] **Step 1: Escrever testes de integração (falham)**

Adicione ao final de `server/src/routes/links.integration.test.ts`:

```ts
describe("POST /links/:id/access (integration)", () => {
  it("increments access count atomically and persists", async () => {
    const [row] = await db.insert(links).values({ originalUrl: "https://exemplo.com.br", shortUrl: "abc123" }).returning();
    const res = await app.inject({ method: "POST", url: `/links/${row.id}/access` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ id: row.id, accessCount: 1 });

    const [updated] = await db.select().from(links).where(eq(links.id, row.id));
    expect(updated.accessCount).toBe(1);
  });

  it("returns 404 for an unknown id", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/links/00000000-0000-0000-0000-000000000000/access",
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 400 for a non-uuid id", async () => {
    const res = await app.inject({ method: "POST", url: "/links/not-a-uuid/access" });
    expect(res.statusCode).toBe(400);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `DATABASE_URL_TEST="postgres://brevly:brevly@localhost:5433/brevly_test" npm test -- src/routes/links.integration.test.ts` (workdir `server/`)
Expected: FAIL — `POST /links/:id/access` devolve 404.

- [x] **Step 3: Implementar rota**

Modify `server/src/routes/links.ts`:

1. Atualize os imports (adiciona `sql`):

```ts
import { count, desc, eq, sql } from "drizzle-orm";
import { idSchema, originalUrlSchema, slugSchema } from "../lib/validation.js";
```

2. Adicione a rota `POST /links/:id/access` dentro de `linksRoutes`, antes do fechamento:

```ts
  app.post("/links/:id/access", async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = idSchema.safeParse(id);
    if (!parsed.success) {
      return reply.status(400).send({ error: "ID inválido" });
    }
    const [row] = await opts.db
      .update(links)
      .set({ accessCount: sql`${links.accessCount} + 1` })
      .where(eq(links.id, parsed.data))
      .returning({ id: links.id, accessCount: links.accessCount });
    if (!row) {
      return reply.status(404).send({ error: "Link não encontrado" });
    }
    return row;
  });
```

- [x] **Step 4: Rodar e ver passar**

Run: `DATABASE_URL_TEST="postgres://brevly:brevly@localhost:5433/brevly_test" npm test -- src/routes/links.integration.test.ts` (workdir `server/`)
Expected: PASS (todos + 3 novos).

- [x] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add server/src/routes/links.ts server/src/routes/links.integration.test.ts
git commit -m "feat(server): increment link access count"
```

---

### Task 4: Web — api client `resolveLink` + `incrementAccess`

**Files:** Modify `web/src/lib/api.ts`, `web/src/lib/api.test.ts`

- [x] **Step 1: Escrever testes (falham)**

Adicione ao final de `web/src/lib/api.test.ts`:

```ts
describe("resolveLink", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches /links/:slug and returns the link", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "1", originalUrl: "https://x.com", shortUrl: "http://localhost:5173/abc123", accessCount: 0, createdAt: "2026-01-01" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await resolveLink("abc123");

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:3333/links/abc123");
    expect(result.originalUrl).toBe("https://x.com");
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    await expect(resolveLink("zzzzzz")).rejects.toThrow();
  });
});

describe("incrementAccess", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts /links/:id/access and returns the new count", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "1", accessCount: 4 }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await incrementAccess("1");

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:3333/links/1/access", { method: "POST" });
    expect(result.accessCount).toBe(4);
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(incrementAccess("1")).rejects.toThrow();
  });
});
```

Atualize o import: `import { createLink, incrementAccess, listLinks, resolveLink } from "./api";`

- [x] **Step 2: Rodar e ver falhar**

Run: `npm test -- src/lib/api.test.ts` (workdir `web/`)
Expected: FAIL — `resolveLink`/`incrementAccess` não exportados.

- [x] **Step 3: Implementar**

Modify `web/src/lib/api.ts` (adicione ao final):

```ts
export interface IncrementAccessResponse {
  id: string;
  accessCount: number;
}

export async function resolveLink(slug: string): Promise<LinkItem> {
  const res = await fetch(`${BACKEND_URL}/links/${slug}`);
  if (!res.ok) {
    throw new Error("Link não encontrado");
  }
  return res.json();
}

export async function incrementAccess(id: string): Promise<IncrementAccessResponse> {
  const res = await fetch(`${BACKEND_URL}/links/${id}/access`, { method: "POST" });
  if (!res.ok) {
    throw new Error("Falha ao incrementar acessos");
  }
  return res.json();
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `npm test -- src/lib/api.test.ts` (workdir `web/`)
Expected: PASS (8 tests).

- [x] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add web/src/lib/api.ts web/src/lib/api.test.ts
git commit -m "feat(web): resolve and increment api clients"
```

---

### Task 5: Web — hooks `useResolveLink` + `useIncrementAccess`

**Files:** Create `web/src/hooks/useResolveLink.ts` + `.test.tsx`, `web/src/hooks/useIncrementAccess.ts` + `.test.tsx`

- [x] **Step 1: Escrever testes (falham)**

Create `web/src/hooks/useResolveLink.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useResolveLink } from "./useResolveLink";
import * as api from "../lib/api";

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe("useResolveLink", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("resolves the link for a slug", async () => {
    const resolveSpy = vi.spyOn(api, "resolveLink").mockResolvedValue({
      id: "1",
      originalUrl: "https://exemplo.com.br",
      shortUrl: "http://localhost:5173/abc123",
      accessCount: 0,
      createdAt: "2026-01-01",
    });

    const { result } = renderHook(() => useResolveLink("abc123"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(resolveSpy).toHaveBeenCalledWith("abc123");
    expect(result.current.data?.originalUrl).toBe("https://exemplo.com.br");
  });

  it("reports an error when the slug does not exist", async () => {
    vi.spyOn(api, "resolveLink").mockRejectedValue(new Error("not found"));

    const { result } = renderHook(() => useResolveLink("zzzzzz"), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
```

Create `web/src/hooks/useIncrementAccess.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { act, afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useIncrementAccess } from "./useIncrementAccess";
import * as api from "../lib/api";

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe("useIncrementAccess", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("increments access for the given id", async () => {
    const incrementSpy = vi.spyOn(api, "incrementAccess").mockResolvedValue({ id: "1", accessCount: 4 });

    const { result } = renderHook(() => useIncrementAccess(), { wrapper: createWrapper() });

    act(() => {
      result.current.mutate("1");
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(incrementSpy).toHaveBeenCalledWith("1");
    expect(result.current.data?.accessCount).toBe(4);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm test -- src/hooks/useResolveLink.test.tsx src/hooks/useIncrementAccess.test.tsx` (workdir `web/`)
Expected: FAIL — módulos `./useResolveLink`/`./useIncrementAccess` não encontrados.

- [x] **Step 3: Implementar**

Create `web/src/hooks/useResolveLink.ts`:

```ts
import { useQuery } from "@tanstack/react-query";
import { resolveLink } from "../lib/api";

export function useResolveLink(slug: string) {
  return useQuery({
    queryKey: ["link", slug],
    queryFn: () => resolveLink(slug),
    retry: false,
  });
}
```

Create `web/src/hooks/useIncrementAccess.ts`:

```ts
import { useMutation } from "@tanstack/react-query";
import { incrementAccess, type IncrementAccessResponse } from "../lib/api";

export function useIncrementAccess() {
  return useMutation<IncrementAccessResponse, Error, string>({
    mutationFn: incrementAccess,
  });
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `npm test -- src/hooks/useResolveLink.test.tsx src/hooks/useIncrementAccess.test.tsx` (workdir `web/`)
Expected: PASS (3 tests).

- [x] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add web/src/hooks/useResolveLink.ts web/src/hooks/useResolveLink.test.tsx web/src/hooks/useIncrementAccess.ts web/src/hooks/useIncrementAccess.test.tsx
git commit -m "feat(web): resolve link and increment access hooks"
```

---

### Task 6: Web — `NotFoundPage`

**Files:** Create `web/src/pages/NotFoundPage.tsx` + `.test.tsx`

- [x] **Step 1: Escrever teste (falha)**

Create `web/src/pages/NotFoundPage.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { NotFoundPage } from "./NotFoundPage";

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/abc"]}>
      <Routes>
        <Route path="/" element={<div>HOME_MARKER</div>} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("NotFoundPage", () => {
  it("renders the heading and the back home button", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: /página não encontrada/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /voltar ao início/i })).toBeInTheDocument();
  });

  it("renders the 404 illustration image", () => {
    renderPage();
    expect(screen.getByRole("img", { name: /ilustração 404/i })).toBeInTheDocument();
  });

  it("navigates to the home page when clicking the button", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: /voltar ao início/i }));
    expect(await screen.findByText("HOME_MARKER")).toBeInTheDocument();
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm test -- src/pages/NotFoundPage.test.tsx` (workdir `web/`)
Expected: FAIL — página não encontrada.

- [x] **Step 3: Implementar**

Create `web/src/pages/NotFoundPage.tsx`:

```tsx
import { useNavigate } from "react-router-dom";
import notFoundSvg from "../assets/not-found.svg";
import { Logo } from "../components/Logo";
import { Button } from "../components/ui/Button";

export function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <main className="flex min-h-screen flex-col items-center bg-border-soft px-3 pt-8 pb-12 lg:px-6 lg:pt-[88px]">
      <Logo />
      <div className="flex w-full max-w-[380px] flex-col items-center gap-6 pt-8 text-center">
        <img src={notFoundSvg} alt="Ilustração 404" className="w-full" />
        <h1 className="text-lg font-bold text-foreground">Página não encontrada</h1>
        <Button onClick={() => navigate("/")}>Voltar ao início</Button>
      </div>
    </main>
  );
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `npm test -- src/pages/NotFoundPage.test.tsx` (workdir `web/`)
Expected: PASS (3 tests).

- [x] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add web/src/pages/NotFoundPage.tsx web/src/pages/NotFoundPage.test.tsx
git commit -m "feat(web): not found page with back home action"
```

---

### Task 7: Web — `RedirectPage`

**Files:** Create `web/src/pages/RedirectPage.tsx` + `.test.tsx`

- [x] **Step 1: Escrever testes (falham)**

Create `web/src/pages/RedirectPage.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RedirectPage } from "./RedirectPage";
import * as api from "../lib/api";

const link = {
  id: "11111111-1111-4111-8111-111111111111",
  originalUrl: "https://exemplo.com.br/pagina",
  shortUrl: "http://localhost:5173/abc123",
  accessCount: 0,
  createdAt: "2026-01-01",
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/abc123"]}>
        <Routes>
          <Route path="/:slug" element={<RedirectPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("RedirectPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the spinner while resolving", () => {
    vi.spyOn(api, "resolveLink").mockImplementation(() => new Promise(() => {}));
    renderPage();
    expect(screen.getByRole("status", { name: /carregando/i })).toBeInTheDocument();
  });

  it("resolves the slug, increments access and redirects", async () => {
    const assignSpy = vi.spyOn(window.location, "assign").mockImplementation(() => {});
    const resolveSpy = vi.spyOn(api, "resolveLink").mockResolvedValue(link);
    const incrementSpy = vi.spyOn(api, "incrementAccess").mockResolvedValue({ id: link.id, accessCount: 1 });

    renderPage();

    expect(resolveSpy).toHaveBeenCalledWith("abc123");
    expect(incrementSpy).toHaveBeenCalledWith(link.id);
    await waitFor(() => expect(assignSpy).toHaveBeenCalledWith("https://exemplo.com.br/pagina"));
  });

  it("redirects even when the increment fails", async () => {
    const assignSpy = vi.spyOn(window.location, "assign").mockImplementation(() => {});
    vi.spyOn(api, "resolveLink").mockResolvedValue(link);
    vi.spyOn(api, "incrementAccess").mockRejectedValue(new Error("boom"));

    renderPage();

    await waitFor(() => expect(assignSpy).toHaveBeenCalledWith("https://exemplo.com.br/pagina"));
  });

  it("renders the not found page when the slug does not exist", async () => {
    vi.spyOn(api, "resolveLink").mockRejectedValue(new Error("not found"));
    renderPage();
    expect(await screen.findByRole("heading", { name: /página não encontrada/i })).toBeInTheDocument();
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm test -- src/pages/RedirectPage.test.tsx` (workdir `web/`)
Expected: FAIL — página não encontrada.

- [x] **Step 3: Implementar**

Create `web/src/pages/RedirectPage.tsx`:

```tsx
import { useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { Logo } from "../components/Logo";
import { Spinner } from "../components/ui/Spinner";
import { NotFoundPage } from "./NotFoundPage";
import { useResolveLink } from "../hooks/useResolveLink";
import { useIncrementAccess } from "../hooks/useIncrementAccess";

export function RedirectPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const { data, isError } = useResolveLink(slug);
  const increment = useIncrementAccess();
  const redirectedRef = useRef(false);

  useEffect(() => {
    if (!data || redirectedRef.current) return;
    redirectedRef.current = true;
    const originalUrl = data.originalUrl;
    increment.mutateAsync(data.id).finally(() => {
      window.location.assign(originalUrl);
    });
  }, [data, increment]);

  if (isError || !data) {
    return <NotFoundPage />;
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-border-soft px-3">
      <Logo />
      <Spinner />
    </main>
  );
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `npm test -- src/pages/RedirectPage.test.tsx` (workdir `web/`)
Expected: PASS (4 tests).

- [x] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add web/src/pages/RedirectPage.tsx web/src/pages/RedirectPage.test.tsx
git commit -m "feat(web): redirect page with access increment"
```

---

### Task 8: Web — router (`App.tsx`)

**Files:** Modify `web/src/App.tsx`, `web/src/App.test.tsx`

- [x] **Step 1: Escrever testes (falham)**

Modify `web/src/App.test.tsx` (arquivo completo):

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import * as api from "./lib/api";

const link = {
  id: "11111111-1111-4111-8111-111111111111",
  originalUrl: "https://exemplo.com.br/pagina",
  shortUrl: "http://localhost:5173/abc123",
  accessCount: 0,
  createdAt: "2026-01-01",
};

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  );
}

describe("App", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.pushState({}, "", "/");
  });

  it("renders the Home page with form and empty list at /", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 4, totalPages: 1 });
    renderApp();
    expect(screen.getByText("Novo link")).toBeInTheDocument();
    expect(screen.getByLabelText(/LINK ORIGINAL/i)).toBeInTheDocument();
    expect(await screen.findByText(/ainda não existem links cadastrados/i)).toBeInTheDocument();
  });

  it("renders the not found page for unknown routes", () => {
    window.history.pushState({}, "", "/foo/bar");
    renderApp();
    expect(screen.getByRole("heading", { name: /página não encontrada/i })).toBeInTheDocument();
  });

  it("renders the redirect page for a short link path", async () => {
    window.history.pushState({}, "", "/abc123");
    vi.spyOn(api, "resolveLink").mockResolvedValue(link);
    vi.spyOn(api, "incrementAccess").mockResolvedValue({ id: link.id, accessCount: 1 });
    const assignSpy = vi.spyOn(window.location, "assign").mockImplementation(() => {});

    renderApp();

    await waitFor(() => expect(assignSpy).toHaveBeenCalledWith("https://exemplo.com.br/pagina"));
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm test -- src/App.test.tsx` (workdir `web/`)
Expected: FAIL — rotas `/:slug`/`*` não renderizam (App sem router).

- [x] **Step 3: Implementar**

Modify `web/src/App.tsx` (arquivo completo):

```tsx
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Home } from "./pages/Home";
import { RedirectPage } from "./pages/RedirectPage";
import { NotFoundPage } from "./pages/NotFoundPage";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/:slug" element={<RedirectPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
```

> Vite dev já faz fallback de SPA para `/:slug` e `*`. Produção (servir SPA) é escopo T6.

- [x] **Step 4: Rodar e ver passar**

Run: `npm test -- src/App.test.tsx` (workdir `web/`)
Expected: PASS (3 tests).

- [x] **Step 5: Typecheck + build + commit**

```bash
npm run typecheck
npm run build
git add web/src/App.tsx web/src/App.test.tsx
git commit -m "feat(web): router with home, redirect and not found routes"
```

---

### Task 9: Verificação final

- [x] **Step 1: Server**

```bash
npm test
npm run typecheck
npm run build
```
Expected: todos passam.

- [x] **Step 2: Web**

```bash
npm test
npm run typecheck
npm run build
```
Expected: todos passam.

- [x] **Step 3: Teste manual**

```bash
docker compose up -d
npm run dev        # server/ (3333)
npm run dev        # web/ (5173)
```

Criar um link na Home → abrir `http://localhost:5173/<slug>` em nova aba → deve redirecionar para a URL original. Voltar à Home e conferir que o contador de acessos aumentou. Abrir `http://localhost:5173/naoexiste` (slug inexistente) e `http://localhost:5173/rota/invalida` → página 404 com ilustração + "Voltar ao início". Testar mobile (viewport estreito) e desktop.

---

## Self-Review

- **Spec coverage:** `GET /links/:slug` (Task 2) + `POST /links/:id/access` (Task 3) ✓; páginas `/:slug`/`*` (Tasks 6-8) ✓; incremento com erro ignorado + redirect nunca bloqueado (Task 7) ✓; guard de ref anti-StrictMode (Task 7) ✓; asset 404 `web/src/assets/not-found.svg` (Task 6) ✓; validações slug/UUID (Task 1) ✓; mobile-first + botão "Voltar ao início" (Task 6) ✓.
- **Placeholder scan:** nenhum passo com "TBD"; todo código é completo.
- **Consistência de tipos:** `resolveLink(slug): Promise<LinkItem>` (Task 4) usado por `useResolveLink` (Task 5) e `RedirectPage` (Task 7); `incrementAccess(id): Promise<IncrementAccessResponse>` (Task 4) usado por `useIncrementAccess` (Task 5); server `GET /links/:slug` retorna `toLinkResponse` (mesma shape do POST/GET listagem); `slugSchema`/`idSchema` (Task 1) usados nas rotas (Tasks 2-3). `toLinkResponse` no server continua compartilhado.
- **Fora de escopo (próximas tasks):** delete ativo (T5), CSV/R2/Docker produção (T6).

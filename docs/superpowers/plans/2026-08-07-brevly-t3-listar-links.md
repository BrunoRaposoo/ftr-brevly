# T3 — Listar Links Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement `GET /links` paginado no server e a listagem web "Meus links" com React Query (empty state, "carregar mais", copiar), mobile-first e fiel ao Figma.

**Architecture:** Server Fastify adiciona `GET /links` com `page`/`pageSize` (offset), ordenado por `createdAt` desc, retornando `{ data, total, page, pageSize, totalPages }` e `shortUrl` com prefixo do frontend. Web usa `useInfiniteQuery` (páginas acumuladas + botão "Carregar mais"), componentes `LinksList`, `LinkCard`, `EmptyState`, `Spinner`; `useCreateLink` passa a invalidar a query `["links"]`. Cada row mostra short URL, original, "N acessos", botão copiar (funcional) e delete (desabilitado, T5).

**Tech Stack:** Fastify 5, Drizzle ORM, postgres-js, Vitest, React 19, React Query 5 (`useInfiniteQuery`), Tailwind 4, `@phosphor-icons/react`.

---

## File Structure

**Server:**
- Modify: `server/src/routes/links.ts` — adiciona `GET /links` (refatora POST para usar `toLinkResponse`)
- Modify: `server/src/routes/links.integration.test.ts` — describe novo `GET /links`

**Web (novos):**
- `web/src/hooks/useLinks.ts` + `useLinks.test.tsx`
- `web/src/hooks/useCreateLink.test.tsx`
- `web/src/components/LinkCard.tsx` + `.test.tsx`
- `web/src/components/EmptyState.tsx` + `.test.tsx`
- `web/src/components/LinksList.tsx` + `.test.tsx`
- `web/src/components/ui/Spinner.tsx` + `.test.tsx`

**Web (modificar):**
- `web/src/lib/api.ts` + `api.test.ts` — `LinkItem`, `ListLinksResponse`, `listLinks()`
- `web/src/hooks/useCreateLink.ts` — invalida `["links"]`
- `web/src/components/ui/IconButton.tsx` + `.test.tsx` — estilos `disabled`
- `web/src/pages/Home.tsx` — layout lado a lado (desktop) / empilhado (mobile)
- `web/src/App.test.tsx` — cobre listagem

**Branch:** `feat/t3-listar-links` criada de `dev`. TDD em cada task.

---

### Task 0: Preparar branch

```bash
git checkout dev && git pull
git checkout -b feat/t3-listar-links
```

---

### Task 1: Server — `GET /links` paginado

**Files:** Modify `server/src/routes/links.ts`, `server/src/routes/links.integration.test.ts`

- [x] **Step 1: Escrever testes de integração (falham)**

Adicione este describe ao final de `server/src/routes/links.integration.test.ts`:

```ts
describe("GET /links (integration)", () => {
  it("returns an empty page shape when there are no links", async () => {
    const res = await app.inject({ method: "GET", url: "/links" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ data: [], total: 0, page: 1, pageSize: 10, totalPages: 1 });
  });

  it("returns shortUrl prefixed with the frontend url", async () => {
    await db.insert(links).values({ originalUrl: "https://exemplo.com.br", shortUrl: "abc123", accessCount: 3 });
    const res = await app.inject({ method: "GET", url: "/links" });
    const body = res.json();
    expect(body.data).toHaveLength(1);
    expect(body.data[0].shortUrl).toBe("http://localhost:5173/abc123");
    expect(body.data[0].accessCount).toBe(3);
  });

  it("paginates with page and pageSize", async () => {
    for (let i = 0; i < 5; i += 1) {
      await db.insert(links).values({
        originalUrl: `https://exemplo.com.br/${i}`,
        shortUrl: `abc${String(i).padStart(3, "0")}`,
        accessCount: i,
        createdAt: new Date(2026, 0, 1, 0, 0, i),
      });
    }
    const page1 = await app.inject({ method: "GET", url: "/links?page=1&pageSize=2" });
    expect(page1.json()).toMatchObject({ total: 5, page: 1, pageSize: 2, totalPages: 3 });
    expect(page1.json().data).toHaveLength(2);

    const page3 = await app.inject({ method: "GET", url: "/links?page=3&pageSize=2" });
    expect(page3.json().data).toHaveLength(1);
  });

  it("orders links by most recent first", async () => {
    await db.insert(links).values([
      { originalUrl: "https://a.com", shortUrl: "aaaaaa", createdAt: new Date(2026, 0, 1, 10, 0, 0) },
      { originalUrl: "https://c.com", shortUrl: "cccccc", createdAt: new Date(2026, 0, 1, 12, 0, 0) },
      { originalUrl: "https://b.com", shortUrl: "bbbbbb", createdAt: new Date(2026, 0, 1, 11, 0, 0) },
    ]);
    const res = await app.inject({ method: "GET", url: "/links" });
    const slugs = res.json().data.map((d: { shortUrl: string }) => d.shortUrl.split("/").pop());
    expect(slugs).toEqual(["cccccc", "bbbbbb", "aaaaaa"]);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

```bash
docker compose up -d postgres-test
DATABASE_URL_TEST="postgres://brevly:brevly@localhost:5433/brevly_test" npm test -- src/routes/links.integration.test.ts
```
Expected: FAIL — `GET /links` devolve 404.

- [x] **Step 3: Implementar rota**

Modify `server/src/routes/links.ts` (arquivo completo):

```ts
import { type FastifyInstance } from "fastify";
import { count, desc } from "drizzle-orm";
import { type Db } from "../db/client.js";
import { links } from "../db/schema.js";
import { insertLinkWithRetry } from "../lib/slug.js";
import { originalUrlSchema } from "../lib/validation.js";

const FRONTEND_URL = process.env.VITE_FRONTEND_URL ?? "http://localhost:5173";

function toLinkResponse(row: typeof links.$inferSelect) {
  return {
    id: row.id,
    originalUrl: row.originalUrl,
    shortUrl: `${FRONTEND_URL}/${row.shortUrl}`,
    accessCount: row.accessCount,
    createdAt: row.createdAt,
  };
}

export function linksRoutes(app: FastifyInstance, opts: { db: Db }): void {
  app.post("/links", async (request, reply) => {
    const parsed = originalUrlSchema.safeParse((request.body as { originalUrl?: string })?.originalUrl);
    if (!parsed.success) {
      return reply.status(400).send({ error: "URL inválida" });
    }
    const row = await insertLinkWithRetry(opts.db, parsed.data);
    return reply.status(201).send(toLinkResponse(row));
  });

  app.get("/links", async (request) => {
    const query = request.query as { page?: string; pageSize?: string };
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));

    const [row] = await opts.db.select({ value: count() }).from(links);
    const total = Number(row.value);
    const rows = await opts.db
      .select()
      .from(links)
      .orderBy(desc(links.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return {
      data: rows.map(toLinkResponse),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  });
}
```

> Nota: `count()` no postgres-js retorna bigint como string; `Number()` garante `total` numérico.

- [x] **Step 4: Rodar e ver passar**

Run: `npm test -- src/routes/links.integration.test.ts` (workdir `server/`)
Expected: PASS (8 tests — 4 POST + 4 GET).

- [x] **Step 5: Typecheck**

Run: `npm run typecheck` (workdir `server/`)
Expected: no errors.

- [x] **Step 6: Commit**

```bash
git add server/src/routes/links.ts server/src/routes/links.integration.test.ts
git commit -m "feat(server): paginated GET /links"
```

---

### Task 2: Web — `listLinks` no api client

**Files:** Modify `web/src/lib/api.ts`, `web/src/lib/api.test.ts`

- [x] **Step 1: Escrever testes (falham)**

Adicione ao final de `web/src/lib/api.test.ts`:

```ts
describe("listLinks", () => {
  it("fetches /links with page params and returns parsed json", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [],
        total: 0,
        page: 1,
        pageSize: 4,
        totalPages: 1,
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await listLinks(2, 4);

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:3333/links?page=2&pageSize=4");
    expect(result.totalPages).toBe(1);
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(listLinks(1, 4)).rejects.toThrow();
  });
});
```

Atualize o import: `import { createLink, listLinks } from "./api";`

- [x] **Step 2: Rodar e ver falhar**

Run: `npm test -- src/lib/api.test.ts` (workdir `web/`)
Expected: FAIL — `listLinks` não exportado.

- [x] **Step 3: Implementar**

Modify `web/src/lib/api.ts`:

```ts
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL ?? "http://localhost:3333";

export interface CreateLinkResponse {
  id: string;
  originalUrl: string;
  shortUrl: string;
  accessCount: number;
  createdAt: string;
}

export interface LinkItem {
  id: string;
  originalUrl: string;
  shortUrl: string;
  accessCount: number;
  createdAt: string;
}

export interface ListLinksResponse {
  data: LinkItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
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

export async function listLinks(page = 1, pageSize = 10): Promise<ListLinksResponse> {
  const res = await fetch(`${BACKEND_URL}/links?page=${page}&pageSize=${pageSize}`);
  if (!res.ok) {
    throw new Error("Falha ao carregar links");
  }
  return res.json();
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `npm test -- src/lib/api.test.ts` (workdir `web/`)
Expected: PASS (4 tests).

- [x] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add web/src/lib/api.ts web/src/lib/api.test.ts
git commit -m "feat(web): listLinks api client"
```

---

### Task 3: Web — hook `useLinks`

**Files:** Create `web/src/hooks/useLinks.ts`, `web/src/hooks/useLinks.test.tsx`

- [x] **Step 1: Escrever teste (falha)**

Create `web/src/hooks/useLinks.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useLinks } from "./useLinks";
import * as api from "../lib/api";

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe("useLinks", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads the first page and appends the next on fetchNextPage", async () => {
    vi.spyOn(api, "listLinks").mockImplementation(async (page) => ({
      data: page === 1
        ? [{ id: "1", originalUrl: "https://a.com", shortUrl: "http://localhost:5173/aaaaaa", accessCount: 0, createdAt: "2026-01-01" }]
        : [{ id: "2", originalUrl: "https://b.com", shortUrl: "http://localhost:5173/bbbbbb", accessCount: 0, createdAt: "2026-01-02" }],
      total: 2,
      page,
      pageSize: 4,
      totalPages: 2,
    }));

    const { result } = renderHook(() => useLinks(4), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.data?.pages).toHaveLength(1));
    expect(result.current.hasNextPage).toBe(true);

    result.current.fetchNextPage();
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
    expect(result.current.data?.pages.flatMap((p) => p.data)).toHaveLength(2);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm test -- src/hooks/useLinks.test.tsx` (workdir `web/`)
Expected: FAIL — module `./useLinks` not found.

- [x] **Step 3: Implementar**

Create `web/src/hooks/useLinks.ts`:

```ts
import { useInfiniteQuery } from "@tanstack/react-query";
import { listLinks } from "../lib/api";

export function useLinks(pageSize = 4) {
  return useInfiniteQuery({
    queryKey: ["links"],
    queryFn: ({ pageParam }) => listLinks(pageParam, pageSize),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined,
  });
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `npm test -- src/hooks/useLinks.test.tsx` (workdir `web/`)
Expected: PASS.

- [x] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add web/src/hooks/useLinks.ts web/src/hooks/useLinks.test.tsx
git commit -m "feat(web): useLinks infinite query hook"
```

---

### Task 4: Web — `useCreateLink` invalida a lista

**Files:** Modify `web/src/hooks/useCreateLink.ts`; Create `web/src/hooks/useCreateLink.test.tsx`

- [x] **Step 1: Escrever teste (falha)**

Create `web/src/hooks/useCreateLink.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { act, afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useCreateLink } from "./useCreateLink";
import * as api from "../lib/api";

describe("useCreateLink", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("invalidates the links query after success", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    vi.spyOn(api, "createLink").mockResolvedValue({
      id: "1",
      originalUrl: "https://a.com",
      shortUrl: "http://localhost:5173/abc123",
      accessCount: 0,
      createdAt: "2026-01-01",
    });

    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useCreateLink(), { wrapper });

    act(() => {
      result.current.mutate("https://a.com");
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["links"] });
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm test -- src/hooks/useCreateLink.test.tsx` (workdir `web/`)
Expected: FAIL — `invalidateQueries` não chamado.

- [x] **Step 3: Implementar**

Modify `web/src/hooks/useCreateLink.ts`:

```ts
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createLink, type CreateLinkResponse } from "../lib/api";

export function useCreateLink() {
  const queryClient = useQueryClient();
  return useMutation<CreateLinkResponse, Error, string>({
    mutationFn: createLink,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["links"] });
    },
  });
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `npm test -- src/hooks/useCreateLink.test.tsx` (workdir `web/`) + `npm test -- src/components/NewLinkForm.test.tsx` (regressão)
Expected: PASS em ambos.

- [x] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add web/src/hooks/useCreateLink.ts web/src/hooks/useCreateLink.test.tsx
git commit -m "feat(web): invalidate links query after create"
```

---

### Task 5: Web — `Spinner` + `EmptyState`

**Files:** Create `web/src/components/ui/Spinner.tsx` + `.test.tsx`; Create `web/src/components/EmptyState.tsx` + `.test.tsx`

- [x] **Step 1: Escrever testes (falham)**

Create `web/src/components/ui/Spinner.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Spinner } from "./Spinner";

describe("Spinner", () => {
  it("renders a loading status element", () => {
    render(<Spinner />);
    expect(screen.getByRole("status", { name: /carregando/i })).toBeInTheDocument();
  });
});
```

Create `web/src/components/EmptyState.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmptyState } from "./EmptyState";

describe("EmptyState", () => {
  it("renders the empty message", () => {
    render(<EmptyState />);
    expect(screen.getByText(/ainda não existem links cadastrados/i)).toBeInTheDocument();
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm test -- src/components/ui/Spinner.test.tsx src/components/EmptyState.test.tsx` (workdir `web/`)
Expected: FAIL — módulos não encontrados.

- [x] **Step 3: Implementar**

Create `web/src/components/ui/Spinner.tsx`:

```tsx
import { cn } from "../../lib/cn";

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Carregando"
      className={cn(
        "inline-block h-6 w-6 animate-spin rounded-full border-2 border-border-soft border-t-primary",
        className
      )}
    />
  );
}
```

Create `web/src/components/EmptyState.tsx`:

```tsx
import { Link } from "@phosphor-icons/react";

export function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <Link size={40} className="text-border" aria-hidden="true" />
      <p className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">
        Ainda não existem links cadastrados
      </p>
    </div>
  );
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `npm test -- src/components/ui/Spinner.test.tsx src/components/EmptyState.test.tsx` (workdir `web/`)
Expected: PASS.

- [x] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add web/src/components/ui/Spinner.tsx web/src/components/ui/Spinner.test.tsx web/src/components/EmptyState.tsx web/src/components/EmptyState.test.tsx
git commit -m "feat(web): spinner and empty state components"
```

---

### Task 6: Web — `LinkCard` + `IconButton` disabled

**Files:** Create `web/src/components/LinkCard.tsx` + `.test.tsx`; Modify `web/src/components/ui/IconButton.tsx` + `.test.tsx`

- [x] **Step 1: Escrever testes (falham)**

Create `web/src/components/LinkCard.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LinkCard } from "./LinkCard";

const link = {
  id: "1",
  originalUrl: "https://exemplo.com.br/pagina",
  shortUrl: "http://localhost:5173/abc123",
  accessCount: 30,
};

describe("LinkCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders short url, original url and access count", () => {
    render(<LinkCard link={link} />);
    expect(screen.getByText("http://localhost:5173/abc123")).toBeInTheDocument();
    expect(screen.getByText("https://exemplo.com.br/pagina")).toBeInTheDocument();
    expect(screen.getByText("30 acessos")).toBeInTheDocument();
  });

  it("copies the short url to clipboard and shows feedback", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const user = userEvent.setup();

    render(<LinkCard link={link} />);
    await user.click(screen.getByRole("button", { name: /copiar link/i }));

    expect(writeText).toHaveBeenCalledWith("http://localhost:5173/abc123");
    expect(screen.getByRole("button", { name: /copiado/i })).toBeInTheDocument();
  });

  it("keeps the delete button disabled (T5)", () => {
    render(<LinkCard link={link} />);
    expect(screen.getByRole("button", { name: /excluir link/i })).toBeDisabled();
  });
});
```

Adicione ao final de `web/src/components/ui/IconButton.test.tsx`:

```tsx
it("renders disabled state", () => {
  render(
    <IconButton aria-label="Excluir link" disabled>
      <span />
    </IconButton>
  );
  expect(screen.getByRole("button", { name: /excluir link/i })).toBeDisabled();
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm test -- src/components/LinkCard.test.tsx src/components/ui/IconButton.test.tsx` (workdir `web/`)
Expected: FAIL — `LinkCard` não encontrado / delete não desabilitado.

- [x] **Step 3: Implementar**

Modify `web/src/components/ui/IconButton.tsx` (adiciona estilos disabled):

```tsx
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
}

export function IconButton({ className, children, ...props }: IconButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex h-8 w-8 items-center justify-center rounded-md bg-border-soft text-foreground-muted transition-colors duration-200 hover:border hover:border-primary disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
```

Create `web/src/components/LinkCard.tsx`:

```tsx
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Trash } from "@phosphor-icons/react";
import { IconButton } from "./ui/IconButton";

export interface LinkCardProps {
  link: {
    id: string;
    originalUrl: string;
    shortUrl: string;
    accessCount: number;
  };
}

export function LinkCard({ link }: LinkCardProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    await navigator.clipboard.writeText(link.shortUrl);
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="truncate text-sm font-semibold text-foreground">{link.shortUrl}</p>
        <p className="truncate text-xs text-foreground-muted">{link.originalUrl}</p>
        <p className="text-xs text-muted">
          {link.accessCount} {link.accessCount === 1 ? "acesso" : "acessos"}
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <IconButton
          aria-label={copied ? "Copiado!" : "Copiar link"}
          onClick={handleCopy}
          className={copied ? "text-primary" : undefined}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </IconButton>
        <IconButton aria-label="Excluir link" disabled>
          <Trash size={16} />
        </IconButton>
      </div>
    </div>
  );
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `npm test -- src/components/LinkCard.test.tsx src/components/ui/IconButton.test.tsx` (workdir `web/`)
Expected: PASS.

- [x] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add web/src/components/LinkCard.tsx web/src/components/LinkCard.test.tsx web/src/components/ui/IconButton.tsx web/src/components/ui/IconButton.test.tsx
git commit -m "feat(web): link card with copy action and disabled delete"
```

---

### Task 7: Web — `LinksList`

**Files:** Create `web/src/components/LinksList.tsx` + `.test.tsx`

- [x] **Step 1: Escrever testes (falham)**

Create `web/src/components/LinksList.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LinksList } from "./LinksList";
import * as api from "../lib/api";

function renderList() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LinksList />
    </QueryClientProvider>
  );
}

function link(id: string, slug: string) {
  return {
    id,
    originalUrl: `https://exemplo.com.br/${id}`,
    shortUrl: `http://localhost:5173/${slug}`,
    accessCount: 3,
    createdAt: "2026-01-01",
  };
}

describe("LinksList", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the empty state when there are no links", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 4, totalPages: 1 });
    renderList();
    expect(await screen.findByText(/ainda não existem links cadastrados/i)).toBeInTheDocument();
  });

  it("renders the link rows", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({
      data: [link("1", "abc123"), link("2", "def456")],
      total: 2,
      page: 1,
      pageSize: 4,
      totalPages: 1,
    });
    renderList();
    expect(await screen.findByText("http://localhost:5173/abc123")).toBeInTheDocument();
    expect(await screen.findByText("http://localhost:5173/def456")).toBeInTheDocument();
  });

  it("loads more pages when clicking the button", async () => {
    vi.spyOn(api, "listLinks").mockImplementation(async (page) => ({
      data: page === 1 ? [link("1", "abc123")] : [link("2", "def456")],
      total: 2,
      page,
      pageSize: 4,
      totalPages: 2,
    }));
    const user = userEvent.setup();

    renderList();
    const loadMore = await screen.findByRole("button", { name: /carregar mais/i });
    await user.click(loadMore);

    expect(await screen.findByText("http://localhost:5173/def456")).toBeInTheDocument();
  });

  it("shows an error message on failure", async () => {
    vi.spyOn(api, "listLinks").mockRejectedValue(new Error("boom"));
    renderList();
    expect(await screen.findByRole("alert")).toHaveTextContent(/falha ao carregar links/i);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm test -- src/components/LinksList.test.tsx` (workdir `web/`)
Expected: FAIL — componente não encontrado.

- [x] **Step 3: Implementar**

Create `web/src/components/LinksList.tsx`:

```tsx
import { Button } from "./ui/Button";
import { Spinner } from "./ui/Spinner";
import { EmptyState } from "./EmptyState";
import { LinkCard } from "./LinkCard";
import { useLinks } from "../hooks/useLinks";
import { cn } from "../lib/cn";

interface LinksListProps {
  className?: string;
}

export function LinksList({ className }: LinksListProps) {
  const { data, isPending, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useLinks();

  const items = data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <section className={cn("flex w-full max-w-[640px] flex-col gap-6", className)}>
      <h2 className="text-sm font-semibold text-foreground">Meus links</h2>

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
        <ul className="flex flex-col divide-y divide-border-soft">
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

- [x] **Step 4: Rodar e ver passar**

Run: `npm test -- src/components/LinksList.test.tsx` (workdir `web/`)
Expected: PASS (4 tests).

- [x] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add web/src/components/LinksList.tsx web/src/components/LinksList.test.tsx
git commit -m "feat(web): links list with load more and empty state"
```

---

### Task 8: Web — layout Home (desktop lado a lado / mobile empilhado)

**Files:** Modify `web/src/pages/Home.tsx`, `web/src/App.test.tsx`

- [x] **Step 1: Escrever teste (falha)**

Modify `web/src/App.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import * as api from "./lib/api";

describe("App", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the Home page with form and empty list", async () => {
    vi.spyOn(api, "listLinks").mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 4, totalPages: 1 });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>
    );
    expect(screen.getByText("Novo link")).toBeInTheDocument();
    expect(screen.getByLabelText(/LINK ORIGINAL/i)).toBeInTheDocument();
    expect(await screen.findByText(/ainda não existem links cadastrados/i)).toBeInTheDocument();
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm test -- src/App.test.tsx` (workdir `web/`)
Expected: FAIL — "ainda não existem" ausente (Home sem lista).

- [x] **Step 3: Implementar**

Modify `web/src/pages/Home.tsx`:

```tsx
import { Logo } from "../components/Logo";
import { NewLinkForm } from "../components/NewLinkForm";
import { LinksList } from "../components/LinksList";

export function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center gap-12 bg-white px-6 py-12">
      <Logo />
      <div className="flex w-full max-w-5xl flex-col items-center gap-12 lg:flex-row lg:items-start lg:justify-center">
        <NewLinkForm />
        <LinksList />
      </div>
    </main>
  );
}
```

> Desktop: Novo link à esquerda, Meus links à direita, logo no topo. Mobile: coluna empilhada (lista abaixo do form), conforme o Figma.

- [x] **Step 4: Rodar e ver passar**

Run: `npm test -- src/App.test.tsx src/components/LinksList.test.tsx src/components/NewLinkForm.test.tsx` (workdir `web/`)
Expected: PASS.

- [x] **Step 5: Typecheck + build + commit**

```bash
npm run typecheck
npm run build
git add web/src/pages/Home.tsx web/src/App.test.tsx
git commit -m "feat(web): home layout with links list"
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
Criar 2+ links → conferir: "Meus links" renderiza rows (short/original/acessos), botão copiar copia o short URL, delete desabilitado, e com poucos links o empty state aparece. Testar desktop (lado a lado) e mobile (coluna).

---

## Self-Review

- **Spec coverage:** `GET /links` paginado `{ data, total, page, pageSize, totalPages }` ✓ (Task 1); listagem web React Query ✓ (Tasks 3, 7); empty state ✓ (Tasks 5, 7); "carregar mais" ✓ (Tasks 3, 7); copiar ✓ (Task 6); mobile-first/desktop lado a lado ✓ (Task 8); delete renderizado desabilitado (T5) ✓ (Task 6); invalidação da lista ao criar ✓ (Task 4).
- **Placeholder scan:** nenhum passo com "TBD"; todo código é completo.
- **Consistência de tipos:** `ListLinksResponse`/`LinkItem` (Task 2) usados em `useLinks` (Task 3) e `LinksList` (Task 7); `toLinkResponse` no server reutilizado por POST e GET; `useInfiniteQuery` retorna `{ pages, ... }` achatado como `pages.flatMap(p => p.data)` de forma consistente.
- **Fora de escopo (próximas tasks):** `GET /links/:slug` + incremento (T4), delete ativo (T5), botão "Exportar CSV" do header (T6).

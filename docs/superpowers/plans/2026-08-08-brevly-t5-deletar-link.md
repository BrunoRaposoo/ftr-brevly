# T5 — Deletar Link Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir excluir um link encurtado: `DELETE /links/:id` no server e, no web, o botão Trash do `LinkCard` abre um modal de confirmação que remove o link do banco e da listagem.

**Architecture:** Server Fastify adiciona `DELETE /links/:id` (id UUID → 400; 404 se não existir; 204 sem corpo via `db.delete().returning()`). Web adiciona `deleteLink(id)` no api client, hook `useDeleteLink` (mutation + invalida `["links"]`), variant `danger` no `Button` (com token novo `--color-error-hover`), primitivo `Modal` reutilizável (backdrop, ESC, foco) e `ConfirmDialog` (ícone Warning, título, mensagem, erro dentro do modal, loading no botão de confirmar). `LinkCard` deixa o Trash habilitado e abre o `ConfirmDialog`; sucesso fecha o modal e invalida a lista.

**Tech Stack:** Fastify 5, Drizzle ORM, postgres-js, Vitest, React 19, React Query 5 (`useMutation`), Tailwind 4 (tokens em `@theme`), `@phosphor-icons/react` (Trash, Warning), `@testing-library/react` + `user-event`.

**Branch:** `feat/t5-deletar-link` (criada de `dev`). TDD em cada task: teste → falha → implementa → passa → commit.

---

## File Structure

**Server:**
- Modify: `server/src/routes/links.ts` — `DELETE /links/:id`
- Modify: `server/src/routes/links.integration.test.ts` — describe block do DELETE

**Web (novos):**
- `web/src/hooks/useDeleteLink.ts` + `useDeleteLink.test.tsx`
- `web/src/components/ui/Modal.tsx` + `Modal.test.tsx`
- `web/src/components/ui/ConfirmDialog.tsx` + `ConfirmDialog.test.tsx`

**Web (modificar):**
- `web/src/lib/api.ts` + `api.test.ts` — `deleteLink(id)`
- `web/src/components/ui/Button.tsx` + `Button.test.tsx` — variant `danger`
- `web/src/components/ui/index.ts` — exportar `Modal` e `ConfirmDialog`
- `web/src/index.css` — token `--color-error-hover`
- `web/src/styles/theme.test.ts` — asserção do token novo
- `web/src/components/LinkCard.tsx` + `LinkCard.test.tsx` — habilitar Trash + `ConfirmDialog`

**Docs:**
- Modify: `docs/superpowers/specs/2026-08-08-brevly-t5-deletar-link-design.md` — alinhar props do `Modal` (children sem `title`)

> **Pré-requisito para testes de integração do server:** Postgres de teste rodando — `docker compose up -d` (postgres-test na porta 5433, `DATABASE_URL_TEST` em `server/.env`). Migrations rodam no `globalSetup` automaticamente.

---

### Task 1: Server — `DELETE /links/:id` (TDD)

**Files:**
- Modify: `server/src/routes/links.integration.test.ts` (append describe block)
- Modify: `server/src/routes/links.ts`

- [ ] **Step 1: Write the failing integration tests**

Append this `describe` block to the end of `server/src/routes/links.integration.test.ts`:

```ts
describe("DELETE /links/:id (integration)", () => {
  it("deletes an existing link and removes the row", async () => {
    const [row] = await db
      .insert(links)
      .values({ originalUrl: "https://exemplo.com.br", shortUrl: "abc123" })
      .returning();
    const res = await app.inject({ method: "DELETE", url: `/links/${row.id}` });
    expect(res.statusCode).toBe(204);

    const rows = await db.select().from(links).where(eq(links.id, row.id));
    expect(rows).toHaveLength(0);
  });

  it("returns 404 for an unknown id", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: "/links/00000000-0000-0000-0000-000000000000",
    });
    expect(res.statusCode).toBe(404);
    expect(res.json().error).toBeTruthy();
  });

  it("returns 400 for a non-uuid id", async () => {
    const res = await app.inject({ method: "DELETE", url: "/links/not-a-uuid" });
    expect(res.statusCode).toBe(400);
  });
});
```

`eq` e `links` já estão importados no arquivo (linhas 3 e 6). Nada a mudar nos imports.

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run src/routes/links.integration.test.ts
```

Expected: FAIL — a rota `DELETE /links/:id` ainda não existe, então `app.inject` retorna `404` para todos os três testes (o primeiro espera `204`).

- [ ] **Step 3: Implement the route**

In `server/src/routes/links.ts`, add this handler right after the `POST /links/:id/access` handler (antes da chave final da função `linksRoutes`):

```ts
  app.delete("/links/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = idSchema.safeParse(id);
    if (!parsed.success) {
      return reply.status(400).send({ error: "ID inválido" });
    }
    const [row] = await opts.db.delete(links).where(eq(links.id, parsed.data)).returning({ id: links.id });
    if (!row) {
      return reply.status(404).send({ error: "Link não encontrado" });
    }
    return reply.status(204).send();
  });
```

`idSchema` e `eq` já estão importados (linhas 2 e 6). Nada a mudar nos imports.

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx vitest run src/routes/links.integration.test.ts
```

Expected: PASS (todos os `describe` do arquivo).

- [ ] **Step 5: Typecheck + commit**

```bash
npm run typecheck
```

Expected: no errors. Then:

```bash
git add server/src/routes/links.ts server/src/routes/links.integration.test.ts
git commit -m "feat(server): delete link by id"
```

---

### Task 2: Web — `deleteLink` api client (TDD)

**Files:**
- Modify: `web/src/lib/api.test.ts`
- Modify: `web/src/lib/api.ts`

- [ ] **Step 1: Write the failing tests**

In `web/src/lib/api.test.ts`, update the import line (linha 2):

```ts
import { createLink, deleteLink, incrementAccess, listLinks, resolveLink } from "./api";
```

Append this `describe` block to the end of the file:

```ts
describe("deleteLink", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("deletes /links/:id with the DELETE method", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 });
    vi.stubGlobal("fetch", fetchMock);

    await deleteLink("1");

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:3333/links/1", { method: "DELETE" });
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(deleteLink("1")).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run src/lib/api.test.ts
```

Expected: FAIL — `deleteLink` não é exportado de `web/src/lib/api.ts`.

- [ ] **Step 3: Implement the function**

Append to `web/src/lib/api.ts`:

```ts
export async function deleteLink(id: string): Promise<void> {
  const res = await fetch(`${BACKEND_URL}/links/${id}`, { method: "DELETE" });
  if (!res.ok) {
    throw new Error("Falha ao excluir link");
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx vitest run src/lib/api.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/api.ts web/src/lib/api.test.ts
git commit -m "feat(web): delete link api client"
```

---

### Task 3: Web — `useDeleteLink` hook (TDD)

**Files:**
- Create: `web/src/hooks/useDeleteLink.test.tsx`
- Create: `web/src/hooks/useDeleteLink.ts`

- [ ] **Step 1: Write the failing test**

Create `web/src/hooks/useDeleteLink.test.tsx`:

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useDeleteLink } from "./useDeleteLink";
import * as api from "../lib/api";

describe("useDeleteLink", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("invalidates the links query after success", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    vi.spyOn(api, "deleteLink").mockResolvedValue(undefined);

    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useDeleteLink(), { wrapper });

    act(() => {
      result.current.mutate("1");
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["links"] });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run src/hooks/useDeleteLink.test.tsx
```

Expected: FAIL — `web/src/hooks/useDeleteLink.ts` não existe (módulo não encontrado).

- [ ] **Step 3: Implement the hook**

Create `web/src/hooks/useDeleteLink.ts`:

```ts
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteLink } from "../lib/api";

export function useDeleteLink() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: deleteLink,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["links"] });
    },
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run src/hooks/useDeleteLink.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/hooks/useDeleteLink.ts web/src/hooks/useDeleteLink.test.tsx
git commit -m "feat(web): delete link mutation hook"
```

---

### Task 4: Web — `Button` variant `danger` + token (TDD)

**Files:**
- Modify: `web/src/styles/theme.test.ts`
- Modify: `web/src/components/ui/Button.test.tsx`
- Modify: `web/src/index.css`
- Modify: `web/src/components/ui/Button.tsx`

- [ ] **Step 1: Write the failing tests**

In `web/src/styles/theme.test.ts`, add this test inside the existing `describe("design tokens", ...)` block:

```ts
  it("defines the error hover color for destructive buttons", () => {
    expect(css).toContain("--color-error-hover: #8f2343");
  });
```

In `web/src/components/ui/Button.test.tsx`, add this test inside the existing `describe("Button", ...)` block:

```tsx
  it("renders danger variant", () => {
    render(<Button variant="danger">Excluir</Button>);
    const btn = screen.getByRole("button", { name: /excluir/i });
    expect(btn.className).toContain("bg-error");
    expect(btn.className).toContain("text-white");
  });
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run src/styles/theme.test.ts src/components/ui/Button.test.tsx
```

Expected: FAIL — `--color-error-hover` não existe no CSS e `variants["danger"]` é `undefined` (sem classes `bg-error`/`text-white`).

- [ ] **Step 3: Implement the token and the variant**

In `web/src/index.css`, inside the `/* Feedback */` group of the `@theme` block (after line 22):

```css
  --color-error: #b12c4d;
  --color-error-hover: #8f2343;
```

In `web/src/components/ui/Button.tsx`, change line 4:

```ts
type Variant = "primary" | "secondary" | "danger";
```

And add the danger entry to the `variants` record (mesmo footprint do primary, cor de erro):

```ts
const variants: Record<Variant, string> = {
  primary: "rounded-lg bg-primary text-white hover:bg-primary-hover h-12 px-5 text-sm",
  secondary: "rounded bg-border-soft text-foreground-muted hover:bg-border h-8 px-2 text-xs",
  danger: "rounded-lg bg-error text-white hover:bg-error-hover h-12 px-5 text-sm",
};
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx vitest run src/styles/theme.test.ts src/components/ui/Button.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/index.css web/src/styles/theme.test.ts web/src/components/ui/Button.tsx web/src/components/ui/Button.test.tsx
git commit -m "feat(web): add danger button variant"
```

---

### Task 5: Web — `Modal` primitive (TDD)

**Files:**
- Create: `web/src/components/ui/Modal.test.tsx`
- Create: `web/src/components/ui/Modal.tsx`
- Modify: `web/src/components/ui/index.ts`

- [ ] **Step 1: Write the failing tests**

Create `web/src/components/ui/Modal.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal";

describe("Modal", () => {
  it("renders children when open", () => {
    render(
      <Modal open onClose={vi.fn()}>
        <p>Conteúdo</p>
      </Modal>
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Conteúdo")).toBeInTheDocument();
  });

  it("renders nothing when closed", () => {
    render(
      <Modal open={false} onClose={vi.fn()}>
        <p>Conteúdo</p>
      </Modal>
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("calls onClose on Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose}>
        <p>Conteúdo</p>
      </Modal>
    );
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when clicking the backdrop", () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose}>
        <p>Conteúdo</p>
      </Modal>
    );
    fireEvent.click(screen.getByTestId("modal-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not call onClose when clicking inside the dialog", () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose}>
        <p>Conteúdo</p>
      </Modal>
    );
    fireEvent.click(screen.getByRole("dialog"));
    expect(onClose).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run src/components/ui/Modal.test.tsx
```

Expected: FAIL — `web/src/components/ui/Modal.tsx` não existe (módulo não encontrado).

- [ ] **Step 3: Implement the component**

Create `web/src/components/ui/Modal.tsx`:

```tsx
import { useEffect, useRef, type ReactNode } from "react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function Modal({ open, onClose, children }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const focusable = dialog?.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    (focusable ?? dialog)?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      data-testid="modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/60 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className="w-full max-w-[400px] rounded-lg bg-surface p-8 outline-none"
      >
        {children}
      </div>
    </div>
  );
}
```

Update `web/src/components/ui/index.ts`:

```ts
export { Button } from "./Button";
export { IconButton } from "./IconButton";
export { Input } from "./Input";
export { Modal } from "./Modal";
```

> **Nota:** o export de `ConfirmDialog` será adicionado na Task 6 (ele ainda não existe).

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx vitest run src/components/ui/Modal.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/components/ui/Modal.tsx web/src/components/ui/Modal.test.tsx web/src/components/ui/index.ts
git commit -m "feat(web): reusable modal primitive"
```

---

### Task 6: Web — `ConfirmDialog` component (TDD)

**Files:**
- Create: `web/src/components/ui/ConfirmDialog.test.tsx`
- Create: `web/src/components/ui/ConfirmDialog.tsx`

- [ ] **Step 1: Write the failing tests**

Create `web/src/components/ui/ConfirmDialog.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

const baseProps = {
  open: true,
  title: "Excluir link",
  message: "Deseja excluir http://localhost:5173/abc123?",
  confirmLabel: "Excluir",
  cancelLabel: "Cancelar",
  onConfirm: vi.fn(),
  onCancel: vi.fn(),
};

describe("ConfirmDialog", () => {
  it("renders title, message and action buttons", () => {
    render(<ConfirmDialog {...baseProps} />);
    expect(screen.getByRole("heading", { name: /excluir link/i })).toBeInTheDocument();
    expect(screen.getByText("Deseja excluir http://localhost:5173/abc123?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /cancelar/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^excluir$/ })).toBeInTheDocument();
  });

  it("calls onCancel and not onConfirm when cancelling", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog {...baseProps} onConfirm={onConfirm} onCancel={onCancel} />);
    await user.click(screen.getByRole("button", { name: /cancelar/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("calls onConfirm when confirming", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<ConfirmDialog {...baseProps} onConfirm={onConfirm} />);
    await user.click(screen.getByRole("button", { name: /^excluir$/ }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("disables the confirm button and shows a spinner while loading", () => {
    render(<ConfirmDialog {...baseProps} isLoading />);
    const btn = screen.getByRole("button", { name: /^excluir$/ });
    expect(btn).toBeDisabled();
    expect(btn.querySelector(".animate-spin")).not.toBeNull();
  });

  it("shows the error message", () => {
    render(<ConfirmDialog {...baseProps} error="Falha ao excluir link" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Falha ao excluir link");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run src/components/ui/ConfirmDialog.test.tsx
```

Expected: FAIL — `web/src/components/ui/ConfirmDialog.tsx` não existe (módulo não encontrado).

- [ ] **Step 3: Implement the component**

Create `web/src/components/ui/ConfirmDialog.tsx`:

```tsx
import { Warning } from "@phosphor-icons/react";
import { Button } from "./Button";
import { Modal } from "./Modal";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  isLoading?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  isLoading = false,
  error,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onCancel}>
      <div className="flex flex-col items-center gap-4 text-center">
        <Warning size={32} className="text-error" aria-hidden="true" />
        <h2 className="text-lg font-bold text-foreground">{title}</h2>
        <p className="text-sm text-foreground-muted">{message}</p>
        {error ? (
          <p role="alert" className="text-xs font-semibold text-error">
            {error}
          </p>
        ) : null}
        <div className="mt-2 flex w-full items-center gap-3">
          <Button variant="secondary" className="flex-1" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant="danger" className="flex-1" onClick={onConfirm} disabled={isLoading}>
            {isLoading ? (
              <span
                aria-hidden="true"
                className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
              />
            ) : null}
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
```

> **Nota:** o label `confirmLabel` permanece sempre renderizado (o spinner é `aria-hidden`), preservando o accessible name "Excluir" do botão no estado de loading.

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx vitest run src/components/ui/ConfirmDialog.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Export `ConfirmDialog`**

Update `web/src/components/ui/index.ts`:

```ts
export { Button } from "./Button";
export { ConfirmDialog } from "./ConfirmDialog";
export { IconButton } from "./IconButton";
export { Input } from "./Input";
export { Modal } from "./Modal";
```

- [ ] **Step 6: Commit**

```bash
git add web/src/components/ui/ConfirmDialog.tsx web/src/components/ui/ConfirmDialog.test.tsx web/src/components/ui/index.ts
git commit -m "feat(web): confirm delete dialog"
```

---

### Task 7: Web — wire delete into `LinkCard` (TDD)

**Files:**
- Modify: `web/src/components/LinkCard.test.tsx`
- Modify: `web/src/components/LinkCard.tsx`

- [ ] **Step 1: Rewrite the tests**

Replace the full contents of `web/src/components/LinkCard.test.tsx` with:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LinkCard } from "./LinkCard";
import { useDeleteLink } from "../hooks/useDeleteLink";

vi.mock("../hooks/useDeleteLink", () => ({
  useDeleteLink: vi.fn(),
}));

const link = {
  id: "1",
  originalUrl: "https://exemplo.com.br/pagina",
  shortUrl: "http://localhost:5173/abc123",
  accessCount: 30,
};

function mockUseDeleteLink(overrides: Record<string, unknown> = {}) {
  const mocks = {
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: null,
    reset: vi.fn(),
    ...overrides,
  };
  vi.mocked(useDeleteLink).mockReturnValue(mocks as ReturnType<typeof useDeleteLink>);
  return mocks;
}

describe("LinkCard", () => {
  beforeEach(() => {
    mockUseDeleteLink();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("renders short url, original url and access count", () => {
    render(<LinkCard link={link} />);
    expect(screen.getByText("http://localhost:5173/abc123")).toBeInTheDocument();
    expect(screen.getByText("https://exemplo.com.br/pagina")).toBeInTheDocument();
    expect(screen.getByText("30 acessos")).toBeInTheDocument();
  });

  it("renders the short url in primary color (blue-base)", () => {
    render(<LinkCard link={link} />);
    expect(screen.getByText("http://localhost:5173/abc123")).toHaveClass("text-primary");
  });

  it("places the access count aligned with the action buttons", () => {
    const { container } = render(<LinkCard link={link} />);
    const accessCount = screen.getByText("30 acessos");
    const copyButton = screen.getByRole("button", { name: /copiar link/i });
    const rowActions = accessCount.closest("div");
    expect(rowActions).not.toBeNull();
    expect(rowActions).toContainElement(copyButton);
    expect(rowActions).toContainElement(screen.getByRole("button", { name: /excluir link/i }));
    expect(container.firstElementChild).not.toBeNull();
  });

  it("copies the short url to clipboard and shows feedback", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

    render(<LinkCard link={link} />);
    await user.click(screen.getByRole("button", { name: /copiar link/i }));

    expect(writeText).toHaveBeenCalledWith("http://localhost:5173/abc123");
    expect(screen.getByRole("button", { name: /copiado/i })).toBeInTheDocument();
  });

  it("opens the confirmation dialog when the delete button is clicked", async () => {
    const user = userEvent.setup();
    render(<LinkCard link={link} />);
    await user.click(screen.getByRole("button", { name: /excluir link/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/deseja excluir/i)).toBeInTheDocument();
  });

  it("deletes the link when confirming the dialog", async () => {
    const user = userEvent.setup();
    const { mutate } = mockUseDeleteLink();
    render(<LinkCard link={link} />);
    await user.click(screen.getByRole("button", { name: /excluir link/i }));
    await user.click(screen.getByRole("button", { name: /^excluir$/ }));
    expect(mutate).toHaveBeenCalledWith("1", expect.anything());
  });

  it("closes the dialog without deleting when cancelling", async () => {
    const user = userEvent.setup();
    const { mutate } = mockUseDeleteLink();
    render(<LinkCard link={link} />);
    await user.click(screen.getByRole("button", { name: /excluir link/i }));
    await user.click(screen.getByRole("button", { name: /cancelar/i }));
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes the dialog after a successful delete", async () => {
    const user = userEvent.setup();
    const { mutate } = mockUseDeleteLink();
    mutate.mockImplementation((_id: string, options?: { onSuccess?: () => void }) => options?.onSuccess?.());
    render(<LinkCard link={link} />);
    await user.click(screen.getByRole("button", { name: /excluir link/i }));
    await user.click(screen.getByRole("button", { name: /^excluir$/ }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
```

> O teste antigo `"keeps the delete button disabled (T5)"` foi removido (linhas 53–56 do arquivo atual).

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run src/components/LinkCard.test.tsx
```

Expected: FAIL — `LinkCard.tsx` ainda não abre dialog nem chama `useDeleteLink` (não importa o hook).

- [ ] **Step 3: Implement the wiring**

Replace the full contents of `web/src/components/LinkCard.tsx` with:

```tsx
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Trash } from "@phosphor-icons/react";
import { IconButton } from "./ui/IconButton";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { useDeleteLink } from "../hooks/useDeleteLink";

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
  const [confirmOpen, setConfirmOpen] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { mutate, isPending, isError, error, reset } = useDeleteLink();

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

  function handleOpenConfirm() {
    reset();
    setConfirmOpen(true);
  }

  function handleDelete() {
    mutate(link.id, {
      onSuccess: () => setConfirmOpen(false),
    });
  }

  return (
    <div className="flex items-center justify-between gap-4 py-0.5 lg:gap-5">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="truncate text-sm font-semibold text-primary">{link.shortUrl}</p>
        <p className="truncate text-xs text-foreground-muted">{link.originalUrl}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="text-xs text-muted">
          {link.accessCount} {link.accessCount === 1 ? "acesso" : "acessos"}
        </span>
        <IconButton
          aria-label={copied ? "Copiado!" : "Copiar link"}
          onClick={handleCopy}
          className={copied ? "text-primary" : undefined}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </IconButton>
        <IconButton aria-label="Excluir link" onClick={handleOpenConfirm}>
          <Trash size={16} />
        </IconButton>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        title="Excluir link"
        message={`Deseja excluir ${link.shortUrl}?`}
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        isLoading={isPending}
        error={isError ? (error?.message ?? null) : null}
        onConfirm={handleDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx vitest run src/components/LinkCard.test.tsx src/components/LinksList.test.tsx src/App.test.tsx
```

Expected: PASS — `LinksList.test` e `App.test` renderizam `LinkCard` com `QueryClientProvider`, então `useDeleteLink` funciona (a mutation nunca é disparada nesses testes).

- [ ] **Step 5: Commit**

```bash
git add web/src/components/LinkCard.tsx web/src/components/LinkCard.test.tsx
git commit -m "feat(web): enable delete with confirmation dialog on link card"
```

---

### Task 8: Align spec doc + full verification

**Files:**
- Modify: `docs/superpowers/specs/2026-08-08-brevly-t5-deletar-link-design.md`

- [ ] **Step 1: Update the spec to match the final Modal API**

In `docs/superpowers/specs/2026-08-08-brevly-t5-deletar-link-design.md`, replace this line:

```md
- Props: `open: boolean`, `onClose: () => void`, `title: string`, `children`.
```

with:

```md
- Props: `open: boolean`, `onClose: () => void`, `children` — o conteúdo (título, ícone e ações) é renderizado pelo consumidor; `ConfirmDialog` monta o próprio header com o ícone `Warning` acima do título.
```

- [ ] **Step 2: Run the full test suites**

Server:

```bash
npm test
npm run typecheck
```

Web:

```bash
npm test
npm run typecheck
```

Expected: PASS em ambos (sem erros TS).

> **Nota:** o teste de integração do server requer o postgres de teste (`docker compose up -d`). Se o teste de integração não rodar, verifique o container `postgres-test` na porta 5433.

- [ ] **Step 3: Commit**

```bash
git add docs/superpowers/specs/2026-08-08-brevly-t5-deletar-link-design.md
git commit -m "docs: align T5 spec with modal implementation"
```

---

## Final steps (força-tarefa do executor)

- [ ] Push da branch: `git push -u origin feat/t5-deletar-link`
- [ ] Abrir PR da branch na `dev` e aguardar aprovação do usuário antes de mergear.

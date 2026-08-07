# T1 — Fundação Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scaffold the Brev.ly monorepo (server + web) with working builds, base design-system components from the Figma Style Guide, Postgres via Docker Compose, Drizzle migrations, and a test pipeline.

**Architecture:** Two independent folders (`web/` Vite+React+Tailwind, `server/` Fastify+Drizzle). Docker Compose provides Postgres for dev and test. A GitHub Actions CI runs tests + typecheck + build for both. Design tokens and base components (Button, Input, IconButton, Logo) are extracted from the Figma Style Guide.

**Tech Stack:** Node 24, TypeScript 5.9, Fastify 5, Drizzle ORM 0.45 + drizzle-kit, postgres-js, Vitest 4, Vite 8, React 19, Tailwind CSS 4, React Testing Library, @phosphor-icons/react.

---

### Task 1: Root scaffold (AGENTS.md, .gitignore, docker-compose.yml, .env.example root)

**Files:**
- Create: `AGENTS.md`
- Create: `.gitignore`
- Create: `docker-compose.yml`
- Create: `server/.env.example`
- Create: `web/.env.example`

- [ ] **Step 1: Create `.gitignore`**

```bash
mkdir -p web server
```

Write `.gitignore`:

```gitignore
# Dependencies
node_modules/

# Builds
dist/
build/
coverage/

# Env
.env
.env.local
.env.*.local

# Logs
*.log
npm-debug.log*

# Editor/OS
.DS_Store
.vscode/
.idea/

# Vite
web/.vite/
```

- [ ] **Step 2: Create `docker-compose.yml`**

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: brevly-postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: brevly
      POSTGRES_PASSWORD: brevly
      POSTGRES_DB: brevly
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U brevly -d brevly"]
      interval: 5s
      timeout: 5s
      retries: 5

  postgres-test:
    image: postgres:16-alpine
    container_name: brevly-postgres-test
    restart: unless-stopped
    environment:
      POSTGRES_USER: brevly
      POSTGRES_PASSWORD: brevly
      POSTGRES_DB: brevly_test
    ports:
      - "5433:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U brevly -d brevly_test"]
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  postgres_data:
```

- [ ] **Step 3: Create `server/.env.example`**

```env
PORT=3333
DATABASE_URL="postgres://brevly:brevly@localhost:5432/brevly"
DATABASE_URL_TEST="postgres://brevly:brevly@localhost:5433/brevly_test"

CLOUDFLARE_ACCOUNT_ID=""
CLOUDFLARE_ACCESS_KEY_ID=""
CLOUDFLARE_SECRET_ACCESS_KEY=""
CLOUDFLARE_BUCKET=""
CLOUDFLARE_PUBLIC_URL=""
```

- [ ] **Step 5: Start Postgres and verify**

Run: `docker compose up -d postgres postgres-test`
Run: `docker compose ps`
Expected: both containers `healthy`.

> `web/.env.example` is created in Task 5 after scaffolding (so the `web/` dir is empty for `npm create vite`).

- [ ] **Step 6: Create `AGENTS.md`**

Write `AGENTS.md`:

```markdown
# Brev.ly — Guia de Desenvolvimento

Encurtador de URL FullStack (web + server). Figma: `2Pg7oeBsn17iz0Q1aK0E4q`.

## Estrutura
- `web/` — React 19 + Vite 8 + TS + Tailwind 4 + Vitest
- `server/` — Fastify 5 + TS + Drizzle + Postgres + Vitest

## Stack obrigatória
- Server: TypeScript, Fastify, Drizzle, Postgres, CORS habilitado, `.env.example`, script `db:migrate`, Dockerfile
- Web: TypeScript, React, Vite (sem framework), Tailwind, React Query, React Hook Form, Zod, mobile-first

## Comandos
### Server (workdir: server/)
- `npm run dev` — servidor com watch
- `npm test` — testes (Vitest)
- `npm run typecheck` — checagem TS
- `npm run db:migrate` — executa migrations Drizzle (chave exata obrigatória)
- `npm run db:generate` — gera migrations a partir do schema

### Web (workdir: web/)
- `npm run dev` — Vite dev server
- `npm test` — testes (Vitest + RTL)
- `npm run typecheck` — checagem TS
- `npm run build` — build de produção

### Postgres
- `docker compose up -d` — sobe postgres (dev 5432, teste 5433)
- `docker compose down` — derruba

## Workflow por task
1. Crie a branch `feat/tN-<nome>` a partir da `main`
2. TDD: escreva o teste, veja falhar, implemente, veja passar
3. Rode `npm test` + `npm run typecheck` (server e web)
4. Apresente o resultado ao usuário para teste manual
5. Após aprovação, merge na `main`

## Design System
- Tokens de cor, tipografia e componentes: `docs/design-system.md`
- Fontes: Open Sans (corpo) + Quicksand (logo) via Google Fonts
- Ícones: `@phosphor-icons/react`
- Assets SVG: `docs/assets.md` (caminho exato de cada arquivo)
```

- [ ] **Step 6b: Commit**

```bash
git add AGENTS.md .gitignore docker-compose.yml server/.env.example
git commit -m "chore: root scaffold (gitignore, compose, env example, AGENTS.md)"
```

---

### Task 2: Server scaffold (Fastify + TS + health check, TDD)

**Files:**
- Create: `server/package.json`
- Create: `server/tsconfig.json`
- Create: `server/vitest.config.ts`
- Create: `server/src/server.ts`
- Create: `server/src/app.ts`
- Test: `server/src/app.test.ts`

- [ ] **Step 1: Write failing test for GET /health**

Create `server/src/app.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "./app.js";

describe("GET /health", () => {
  afterEach(() => {
    vi.resetModules();
  });

  it("returns 200 with status ok", async () => {
    const app = buildApp();
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
    await app.close();
  });

  it("enables CORS for the frontend origin", async () => {
    const app = buildApp();
    const res = await app.inject({
      method: "OPTIONS",
      url: "/health",
      headers: { origin: "http://localhost:5173", "access-control-request-method": "GET" },
    });
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    await app.close();
  });
});
```

- [ ] **Step 2: Create package.json and configs**

Create `server/package.json`:

```json
{
  "name": "brevly-server",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "build": "tsc -p tsconfig.json",
    "start": "node dist/server.js",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "tsx src/db/migrate.ts"
  },
  "dependencies": {
    "@fastify/cors": "^11.3.0",
    "dotenv": "^17.4.2",
    "drizzle-orm": "^0.45.2",
    "fastify": "^5.11.2",
    "postgres": "^3.4.9",
    "zod": "^4.4.3"
  },
  "devDependencies": {
    "@types/node": "^26.1.2",
    "drizzle-kit": "^0.31.10",
    "tsx": "^4.23.11",
    "typescript": "^5.9.3",
    "vitest": "^4.1.10"
  }
}
```

Create `server/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "types": ["node"]
  },
  "include": ["src"]
}
```

Create `server/vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
  },
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npm install && npm test`
Expected: FAIL — `buildApp` is not exported from `./app.js`.

- [ ] **Step 4: Write minimal implementation**

Create `server/src/app.ts`:

```ts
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
```

Create `server/src/server.ts`:

```ts
import { buildApp } from "./app.js";

const PORT = Number(process.env.PORT ?? 3333);

const app = buildApp();

app.listen({ port: PORT, host: "0.0.0.0" }, (err) => {
  if (err) {
    app.log.error(err);
    process.exit(1);
  }
});
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm test`
Expected: PASS (2 tests).

Run: `npm run typecheck`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add server
git commit -m "feat(server): fastify scaffold with /health and CORS"
```

---

### Task 3: Drizzle schema, config and db:migrate

**Files:**
- Create: `server/drizzle.config.ts`
- Create: `server/src/db/schema.ts`
- Create: `server/src/db/client.ts`
- Create: `server/src/db/migrate.ts`
- Test: `server/src/db/schema.test.ts`

- [ ] **Step 1: Write the schema and config**

Create `server/src/db/schema.ts`:

```ts
import { integer, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

export const links = pgTable("links", {
  id: uuid("id").defaultRandom().primaryKey(),
  originalUrl: text("original_url").notNull(),
  shortUrl: varchar("short_url", { length: 6 }).notNull().unique(),
  accessCount: integer("access_count").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Link = typeof links.$inferSelect;
export type NewLink = typeof links.$inferInsert;
```

Create `server/src/db/client.ts`:

```ts
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

export type Db = PostgresJsDatabase<typeof schema>;

export function createDb(connectionString: string): { db: Db; sql: postgres.Sql } {
  const sql = postgres(connectionString);
  return { db: drizzle(sql, { schema }), sql };
}

export const schema_ = schema;
```

> Note: `schema_` is exported for tests to reference the table definitions without hitting the DB. The `client.ts` module does **not** auto-connect; connection happens only when `createDb` is called (e.g. in migrate, dev server, or integration tests). This keeps the base tests DB-free.

Create `server/drizzle.config.ts`:

```ts
import { defineConfig } from "drizzle-kit";
import "dotenv/config";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://brevly:brevly@localhost:5432/brevly",
  },
});
```

Create `server/src/db/migrate.ts`:

```ts
import "dotenv/config";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDb } from "./client.js";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error("DATABASE_URL is required to run migrations");
  process.exit(1);
}

const { db, sql } = createDb(connectionString);

try {
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("Migrations applied");
} catch (err) {
  console.error("Migration failed", err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
```

- [ ] **Step 2: Write test asserting schema shape**

Create `server/src/db/schema.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { links } from "./schema.js";

describe("links schema", () => {
  it("defines the expected columns in order", () => {
    expect(Object.keys(links)).toEqual([
      "id",
      "originalUrl",
      "shortUrl",
      "accessCount",
      "createdAt",
    ]);
  });

  it("defines shortUrl with max length 6", () => {
    expect(links.shortUrl.getSQLType()).toBe("varchar(6)");
  });

  it("defines the correct SQL types", () => {
    expect(links.id.getSQLType()).toContain("uuid");
    expect(links.originalUrl.getSQLType()).toContain("text");
    expect(links.shortUrl.getSQLType()).toContain("varchar");
    expect(links.accessCount.getSQLType()).toContain("integer");
    expect(links.createdAt.getSQLType()).toContain("timestamp");
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npm test -- src/db/schema.test.ts`
Expected: FAIL — `./schema.js` not found (no .js mapping).

> Note: With `moduleResolution: NodeNext`, TS requires explicit `.js` extensions in relative imports (as written above). Vitest resolves them. If the runner complains about extension, confirm imports use `.js` suffix exactly as written.

- [ ] **Step 4: Verify test passes**

Run: `npm test -- src/db/schema.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Generate and apply migrations**

Ensure Postgres is up, then:

Run: `npm run db:generate`
Expected: creates `server/drizzle/0000_*.sql` and `meta/` folder.

Run: `DATABASE_URL="postgres://brevly:brevly@localhost:5432/brevly" npm run db:migrate`
Expected: `Migrations applied`.

- [ ] **Step 6: Verify table in Postgres**

Run:
```bash
docker compose exec postgres psql -U brevly -d brevly -c "\d links"
```
Expected: table `links` with columns id, original_url, short_url, access_count, created_at; unique constraint on short_url.

- [ ] **Step 7: Commit**

```bash
git add server/drizzle server/src/db server/drizzle.config.ts
git commit -m "feat(server): drizzle schema, client, config and db:migrate"
```

---

### Task 4: Server Dockerfile

**Files:**
- Create: `server/Dockerfile`
- Create: `server/.dockerignore`

- [ ] **Step 1: Create Dockerfile (multi-stage)**

Create `server/Dockerfile`:

```dockerfile
FROM node:24-alpine AS base
WORKDIR /app
ENV NODE_ENV=production

FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm install

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build
RUN npm prune --omit=dev

FROM base AS release
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./package.json
EXPOSE 3333
CMD ["node", "dist/server.js"]
```

Create `server/.dockerignore`:

```dockerignore
node_modules
dist
coverage
.env
*.log
```

- [ ] **Step 2: Validate build**

Run: `npm run build`
Expected: `dist/` generated without errors.

- [ ] **Step 3: Commit**

```bash
git add server/Dockerfile server/.dockerignore
git commit -m "chore(server): add production Dockerfile"
```

---

### Task 5: Web scaffold (Vite + React + TS + Tailwind 4)

**Files:**
- Create: `web/` via `npm create vite`
- Modify: `web/vite.config.ts`
- Modify: `web/src/index.css` (full tokens applied in Task 6)
- Modify: `web/src/App.tsx` and `web/src/main.tsx`
- Create: `web/src/test/setup.ts`

- [ ] **Step 1: Scaffold Vite app**

Run (in repo root):
```bash
npm create vite@latest web -- --template react-ts
```

> The `web/` directory must be empty for `npm create vite`. If `.env.example` exists there from an earlier run, remove it temporarily: `rm -f web/.env.example` (it is recreated in Step 6 below).

Run:
```bash
npm install --prefix web
```

Run:
```bash
npm install --prefix web @phosphor-icons/react react-router-dom @tanstack/react-query react-hook-form zod @hookform/resolvers
```

Run:
```bash
npm install --prefix web -D tailwindcss @tailwindcss/vite vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event
```

- [ ] **Step 1b: Remove template boilerplate that conflicts with the design system**

Delete the Vite template demo files (replaced by our own components/pages in later tasks):

```bash
rm -f web/src/App.css web/src/assets/react.svg
```

Rewrite `web/src/App.tsx` to a minimal placeholder using only default Tailwind utilities (the branded version using design tokens is applied in Task 6, once the theme exists):

```tsx
export function App() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-100">
      <h1 className="text-4xl font-bold text-blue-600">brev.ly</h1>
    </main>
  );
}
```

Rewrite `web/src/main.tsx` to remove CSS/asset imports that no longer exist:

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

> `App.tsx`/`main.tsx` render-check is covered by the final build in Task 10.

- [ ] **Step 2: Configure Vite with Tailwind plugin**

Rewrite `web/vite.config.ts`:

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
});
```

- [ ] **Step 3: Configure Vitest in Vite config**

Rewrite `web/vite.config.ts` to include test config:

```ts
/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/test/setup.ts",
    css: true,
  },
});
```

- [ ] **Step 4: Create test setup**

Create `web/src/test/setup.ts`:

```ts
import "@testing-library/jest-dom/vitest";
```

- [ ] **Step 5: Add scripts to web/package.json**

Edit `web/package.json` scripts:

```json
"scripts": {
  "dev": "vite",
  "build": "tsc -b && vite build",
  "preview": "vite preview",
  "test": "vitest run",
  "test:watch": "vitest",
  "typecheck": "tsc -b --noEmit"
}
```

- [ ] **Step 6: Create `web/.env.example`**

Create `web/.env.example`:

```env
VITE_FRONTEND_URL="http://localhost:5173"
VITE_BACKEND_URL="http://localhost:3333"
```

- [ ] **Step 6b: Verify scaffold works**

Run: `npm run build`
Expected: build succeeds.

Run: `npm test`
Expected: Vitest runs with 0 test files (passes with "no test files found" or existing template test). Remove any template test files that fail (e.g. `src/App.test.tsx` from template) or update them.

Run: `npm run typecheck`
Expected: no type errors.

- [ ] **Step 7: Commit**

```bash
git add web
git commit -m "feat(web): vite + react + ts + tailwind scaffold with vitest"
```

---

### Task 6: Design tokens (Tailwind theme from Figma Style Guide)

**Files:**
- Modify: `web/src/index.css`
- Create: `web/src/styles/fonts.css`

- [ ] **Step 1: Create fonts import**

Create `web/src/styles/fonts.css`:

```css
@import url("https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700&family=Quicksand:wght@700&display=swap");
```

- [ ] **Step 2: Rewrite index.css with Tailwind v4 @theme tokens**

Rewrite `web/src/index.css`:

```css
@import "./styles/fonts.css";
@import "tailwindcss";

@theme {
  --font-sans: "Open Sans", ui-sans-serif, system-ui, sans-serif;
  --font-logo: "Quicksand", ui-sans-serif, system-ui, sans-serif;

  /* Produto */
  --color-primary: #2c46b1;
  --color-primary-hover: #2c4091;

  /* Base (grayscale) */
  --color-white: #ffffff;
  --color-surface: #f9f9fb;
  --color-border-soft: #e4e6ec;
  --color-border: #cdcfd5;
  --color-muted: #74798b;
  --color-foreground-muted: #4d505c;
  --color-foreground: #1f2025;

  /* Feedback */
  --color-error: #b12c4d;
}
```

> Colors extracted directly from Figma nodes `1085:714` (Produto), `1085:720` (Base), `1085:728` (Feedback).

- [ ] **Step 3: Create a tokens unit test**

Create `web/src/styles/theme.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

describe("design tokens", () => {
  const css = fs.readFileSync(
    fileURLToPath(new URL("./index.css", import.meta.url)),
    "utf-8"
  );

  it("defines the primary palette from Figma", () => {
    expect(css).toContain("--color-primary: #2c46b1");
    expect(css).toContain("--color-primary-hover: #2c4091");
  });

  it("defines the grayscale base", () => {
    expect(css).toContain("--color-foreground: #1f2025");
    expect(css).toContain("--color-surface: #f9f9fb");
  });

  it("defines the error color", () => {
    expect(css).toContain("--color-error: #b12c4d");
  });

  it("loads Open Sans and Quicksand", () => {
    expect(css).toContain("Open+Sans");
    expect(css).toContain("Quicksand");
  });
});
```

- [ ] **Step 4: Run test**

Run: `npm test -- src/styles/theme.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/index.css web/src/styles
git commit -m "feat(web): tailwind theme tokens from figma style guide"
```

---

### Task 7: Base components (Button, Input, IconButton) + tests

**Files:**
- Create: `web/src/components/ui/Button.tsx`
- Test: `web/src/components/ui/Button.test.tsx`
- Create: `web/src/components/ui/Input.tsx`
- Test: `web/src/components/ui/Input.test.tsx`
- Create: `web/src/components/ui/IconButton.tsx`
- Test: `web/src/components/ui/IconButton.test.tsx`
- Create: `web/src/components/ui/index.ts`

- [ ] **Step 1: Write failing tests**

Create `web/src/components/ui/Button.test.tsx`:

```tsx
```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";

describe("Button", () => {
  it("renders primary variant with label", () => {
    render(<Button variant="primary">Encurtar link</Button>);
    const btn = screen.getByRole("button", { name: /encurtar link/i });
    expect(btn).toBeInTheDocument();
    expect(btn.className).toContain("bg-primary");
    expect(btn.className).toContain("text-white");
  });

  it("renders secondary variant", () => {
    render(<Button variant="secondary">Copiar</Button>);
    const btn = screen.getByRole("button", { name: /copiar/i });
    expect(btn.className).toContain("bg-border-soft");
  });

  it("is disabled when disabled", () => {
    render(<Button disabled>Salvar</Button>);
    expect(screen.getByRole("button")).toBeDisabled();
  });

  it("fires onClick", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Clicar</Button>);
    await userEvent.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
```

Create `web/src/components/ui/Input.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input } from "./Input";

describe("Input", () => {
  it("renders label and input", () => {
    render(<Input label="URL original" />);
    expect(screen.getByLabelText(/URL original/i)).toBeInTheDocument();
  });

  it("shows error message and error styling", () => {
    render(<Input label="URL original" error="URL inválida" />);
    expect(screen.getByText(/URL inválida/i)).toBeInTheDocument();
    expect(screen.getByRole("textbox").className).toContain("border-error");
  });

  it("passes placeholder", () => {
    render(<Input label="URL" placeholder="Cole sua URL aqui" />);
    expect(screen.getByPlaceholderText(/cole sua url aqui/i)).toBeInTheDocument();
  });
});
```

Create `web/src/components/ui/IconButton.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { IconButton } from "./IconButton";

describe("IconButton", () => {
  it("renders an accessible button with the icon", () => {
    render(
      <IconButton aria-label="Copiar link">
        <span data-testid="icon" />
      </IconButton>
    );
    expect(screen.getByRole("button", { name: /copiar link/i })).toBeInTheDocument();
    expect(screen.getByTestId("icon")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/components/ui`
Expected: FAIL — components not found.

- [ ] **Step 3: Implement components**

Create `web/src/components/ui/Button.tsx`:

```tsx
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

type Variant = "primary" | "secondary";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  children: ReactNode;
}

const baseStyles =
  "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-white hover:bg-primary-hover h-12 px-5 text-sm",
  secondary: "bg-border-soft text-foreground-muted hover:bg-border h-8 px-2 text-xs",
};

export function Button({ variant = "primary", className, children, ...props }: ButtonProps) {
  return (
    <button className={cn(baseStyles, variants[variant], className)} {...props}>
      {children}
    </button>
  );
}
```

Create `web/src/lib/cn.ts`:

```ts
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
```

Create `web/src/components/ui/Input.tsx`:

```tsx
import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, className, ...props },
  ref
) {
  return (
    <div className="flex flex-col gap-2">
      <label className={cn("text-[10px] text-foreground-muted", error && "text-error")}>
        {label}
      </label>
      <input
        ref={ref}
        className={cn(
          "h-12 rounded-lg border px-4 text-sm outline-none transition-colors",
          "border-border focus:border-primary",
          error && "border-error",
          className
        )}
        {...props}
      />
      {error ? <p className="text-xs text-error">{error}</p> : null}
    </div>
  );
});
```

Create `web/src/components/ui/IconButton.tsx`:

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
        "inline-flex h-8 w-8 items-center justify-center rounded-md bg-border-soft text-foreground-muted transition-colors duration-200 hover:border hover:border-primary",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
```

Create `web/src/components/ui/index.ts`:

```ts
export { Button } from "./Button";
export { Input } from "./Input";
export { IconButton } from "./IconButton";
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- src/components/ui`
Expected: PASS.

Run: `npm run typecheck`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add web/src/components web/src/lib/cn.ts
git commit -m "feat(web): base ui components from figma style guide"
```

---

### Task 8: Logo component + SVG asset from Figma

**Files:**
- Create: `web/src/assets/logo.svg`
- Create: `web/src/components/Logo.tsx`
- Test: `web/src/components/Logo.test.tsx`

- [ ] **Step 1: Generate logo.svg from Figma**

Use the Figma MCP tool `figma_get_image` with:
- `fileKey`: `2Pg7oeBsn17iz0Q1aK0E4q`
- `ids`: `["3132:454"]`
- `format`: `svg`

The tool returns JSON like `{ "images": { "3132:454": "https://figma-alpha-api.s3.us-west-2.amazonaws.com/images/..." } }`. Take the URL from the response and download it to `web/src/assets/logo.svg`:

```bash
curl -sL "<URL from images.3132:454>" -o web/src/assets/logo.svg
```

Verify:
```bash
file web/src/assets/logo.svg
```
Expected: `SVG Scalable Vector Graphics image`.

- [ ] **Step 2: Write failing test for Logo**

Create `web/src/components/Logo.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Logo } from "./Logo";

describe("Logo", () => {
  it("renders the brev.ly wordmark", () => {
    render(<Logo />);
    expect(screen.getByText("brev.ly")).toBeInTheDocument();
  });

  it("renders the logo icon with an accessible name", () => {
    render(<Logo />);
    expect(screen.getByRole("img", { name: /brev\.ly/i })).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npm test -- src/components/Logo.test.tsx`
Expected: FAIL — Logo not found.

- [ ] **Step 4: Implement Logo**

Create `web/src/components/Logo.tsx`:

```tsx
import logoIcon from "../assets/logo.svg";

export function Logo() {
  return (
    <div className="flex items-center gap-2">
      <img src={logoIcon} alt="Brev.ly" className="h-8 w-8" />
      <span className="font-logo text-2xl font-bold text-primary">brev.ly</span>
    </div>
  );
}
```

- [ ] **Step 5: Verify tests pass**

Run: `npm test -- src/components/Logo.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add web/src/assets/logo.svg web/src/components/Logo.tsx web/src/components/Logo.test.tsx
git commit -m "feat(web): logo component with figma svg asset"
```

---

### Task 9: CI pipeline (GitHub Actions)

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1: Create CI workflow**

Create `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  server:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: server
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

  web:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: web
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
          cache-dependency-path: web/package-lock.json
      - run: npm install
      - run: npm run typecheck
      - run: npm test
      - run: npm run build
```

- [ ] **Step 2: Commit**

```bash
git add .github/workflows/ci.yml
git commit -m "ci: add test pipeline for server and web"
```

---

### Task 10: Docs (design-system.md, assets.md) and final verification

**Files:**
- Create: `docs/design-system.md`
- Create: `docs/assets.md`

- [ ] **Step 1: Write design-system.md**

Write `docs/design-system.md` with the full Style Guide extracted from Figma:

```markdown
# Design System — Brev.ly (extraído do Figma `3:377`)

## Cores
- **Produto:** `#2C46B1` (primary), `#2C4091` (primary-hover)
- **Base:** `#FFFFFF`, `#F9F9FB` (surface), `#E4E6EC` (border-soft), `#CDCFD5` (border), `#74798B` (muted), `#4D505C` (foreground-muted), `#1F2025` (foreground)
- **Feedback:** `#B12C4D` (error)

## Tipografia
- `Open Sans` (400/600/700) — corpo e botões
- `Quicksand` (700) — logo "brev.ly"
- `Plus Jakarta Sans` — usada nos labels do próprio Style Guide (não obrigatória no app)

## Componentes
| Componente | Estados | Spec |
|---|---|---|
| Button primary | default/hover/disabled | bg #2C46B1 → #2C4091, h48, radius 8, Open Sans 600/14 white |
| Button secondary | default/hover/disabled | bg #E4E6EC, h32, radius 4, ícone + Open Sans 600/12 #4D505C |
| IconButton | default/hover | 32×32, radius 4, bg #E4E6EC, hover borda #2C46B1, 300ms ease-out |
| Input | empty/filled + default/active/error | label 400/10, campo h48 radius 8, borda 1px #CDCFD5, active/error 1.5px #2C46B1/#B12C4D, placeholder 400/14, erro 400/12 #B12C4D |

## Ícones
Phosphor Icons: Copy, Trash, Warning, DownloadSimple, Link (16×16).

## Vetores
- Logo = Subtract (#2C46B1) + texto "brev.ly" (Quicksand 700/31)
- Logo_Icon = 48×48
- 404 illustration = vetor complexo (página Not Found)
```

- [ ] **Step 2: Write assets.md**

Write `docs/assets.md`:

```markdown
# Assets — onde cada arquivo entra

| Asset | Origem | Caminho exato | Etapa |
|---|---|---|---|
| Logo ícone (`Subtract` 48×48) | Figma node `3132:454` (SVG) | `web/src/assets/logo.svg` | T1 |
| 404 illustration | Figma node `3132:458` (SVG) | `web/src/assets/not-found.svg` | T4 |
| Ícones Copy/Trash/Warning/DownloadSimple/Link | npm `@phosphor-icons/react` | — | T1+ |
| Fontes Open Sans + Quicksand | Google Fonts | `web/src/styles/fonts.css` | T1 |

Regra: sempre que um asset precisar ser gerado/baixado do Figma, o usuário é avisado no chat com o local e nome exatos de destino.
```

- [ ] **Step 3: Final verification (server + web)**

Run: `npm test` (in `server/`) — Expected: PASS.
Run: `npm run typecheck` (in `server/`) — Expected: no errors.
Run: `npm run build` (in `server/`) — Expected: builds.
Run: `npm test` (in `web/`) — Expected: PASS.
Run: `npm run typecheck` (in `web/`) — Expected: no errors.
Run: `npm run build` (in `web/`) — Expected: builds.

- [ ] **Step 4: Manual smoke test**

Run: `docker compose up -d`
Run: `cd server && npm run dev` → curl `http://localhost:3333/health` → `{"status":"ok"}`
Run: `cd web && npm run dev` → open `http://localhost:5173` → template page renders.

- [ ] **Step 5: Commit**

```bash
git add docs
git commit -m "docs: design-system and assets guides"
```

---

## Self-Review Notes

- **Spec coverage:** T1 covers every T1 deliverable from the design doc: monorepo scaffold, server Fastify+Drizzle+Dockerfile+`.env.example`+`db:migrate`, web Vite+React+Tailwind+`.env.example`, docker-compose Postgres (dev+test), AGENTS.md, Tailwind theme + base components (Button/Input/IconButton/Logo) from Style Guide, CI of tests.
- **Future tasks deferred:** routes (POST/GET/DELETE/access/csv), React Query/RHF/Zod wiring, pages, Redirect/NotFound, R2 storage. These are T2+.
- **Design-token fidelity:** hex values and component specs match Figma nodes documented in `docs/design-system.md`; verify visually against Figma during manual test.
- **Type consistency:** all imports use explicit `.js` extensions (NodeNext); component API uses `variant`, `label`, `error`, `aria-label` consistently.

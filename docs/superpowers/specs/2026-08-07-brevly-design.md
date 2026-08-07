# Brev.ly — Design Document

> **Data:** 2026-08-07
> **Status:** Aprovado para implementação
> **Figma:** [Encurtador de Links (Community)](https://www.figma.com/design/2Pg7oeBsn17iz0Q1aK0E4q/Encurtador-de-Links--Community-?node-id=3-376&p=f&t=qjU7PpY9pKqczriR-0)
> **FileKey:** `2Pg7oeBsn17iz0Q1aK0E4q`

## 1. Objetivo

Aplicação FullStack de encurtador de URL — **Brev.ly** — que permite:
- Cadastro, listagem e remoção de links encurtados
- Geração de relatório (CSV) dos acessos de cada link
- Redirecionamento correto do link encurtado para o link original
- CSV acessível via CDN (Cloudflare R2)

## 2. Decisões de Arquitetura (consolidadas com o usuário)

| Decisão | Escolha |
|---|---|
| Identificador de delete/incremento | `id` (UUID) em ambas |
| Storage do CSV | Cloudflare R2 real (credenciais disponíveis) |
| Formato do slug | Automático, 6 chars `[a-z0-9]`, retry em colisão |
| Listagem | `page` + `pageSize` (offset) |
| Stack frontend | Tailwind + React Query + RHF + Zod |
| Monorepo | 2 pastas independentes (`web/`, `server/`), sem workspaces |
| Testes | Vitest (server) + Vitest/RTL (web) |
| Postgres local | Docker Compose |
| Deploy | Dockerfile + GitHub (sem Railway) |

## 3. Estrutura do Repositório

```
ftr-brevly/
├── web/                        # Vite + React + TS + Tailwind
│   ├── src/
│   │   ├── pages/              # Home, Redirect, NotFound
│   │   ├── components/         # Button, Input, IconButton, Logo, Spinner, EmptyState, LinkCard
│   │   ├── hooks/              # useLinks, useCreateLink, useDeleteLink, useResolveLink
│   │   ├── lib/                # api client, validation schemas
│   │   ├── styles/             # Tailwind theme (tokens)
│   │   └── assets/             # logo.svg, not-found.svg
│   ├── .env.example
│   └── package.json
├── server/                     # Fastify + TS + Drizzle + Postgres
│   ├── src/
│   │   ├── routes/             # links.ts, csv.ts
│   │   ├── db/                 # schema.ts, migrate.ts, client.ts
│   │   ├── storage/            # r2.ts (Cloudflare R2 client)
│   │   ├── lib/                # slug.ts, csv.ts
│   │   └── app.ts
│   ├── Dockerfile
│   ├── .env.example
│   └── package.json
├── docs/
│   ├── superpowers/specs/      # specs de design
│   ├── design-system.md        # tokens do Style Guide
│   └── assets.md               # guia de assets (SVG/PNG)
├── AGENTS.md                   # padrões de desenvolvimento
└── docker-compose.yml          # postgres (dev + teste)
```

## 4. Modelo de Dados (Drizzle schema)

```ts
links {
  id: uuid        PK, gen_random_uuid()
  originalUrl: text         notNull
  shortUrl: varchar(6)      unique notNull   // slug
  accessCount: integer      default 0
  createdAt: timestamp      default now()
}
```

Regras:
- Slug gerado no backend com retry em colisão de constraint `unique` (máx. ~5 tentativas)
- `shortUrl` validado com regex `^[a-z0-9]{6}$`
- `originalUrl` validada como URL válida (zod)

## 5. API (Backend — Fastify + TS + Drizzle)

| Método | Rota | Descrição | Validação |
|---|---|---|---|
| POST | `/links` | Cria link `{ originalUrl }` → gera slug único | zod: URL válida |
| GET | `/links` | Lista paginada `?page&pageSize` | resposta `{ data, total, page, pageSize, totalPages }` |
| GET | `/links/:slug` | Resolve original por slug (para redirect) | slug regex `^[a-z0-9]{6}$` |
| POST | `/links/:id/access` | Incrementa acessos (por `id` UUID) | id UUID |
| DELETE | `/links/:id` | Deleta (por `id` UUID) | id UUID |
| GET | `/links/export/csv` | Gera CSV, envia ao R2, retorna URL pública | — |

### Fluxo de negócio

- **Criar:** valida URL → gera slug (retry em colisão) → insere → retorna link com `shortUrl = <FRONTEND_URL>/<slug>`
- **Incrementar:** `UPDATE ... SET accessCount = accessCount + 1 WHERE id = $1` (atômico)
- **Resolver:** `SELECT ... WHERE shortUrl = $1` → 404 se não existir
- **CSV:** consulta todos os links → gera CSV (`originalUrl, shortUrl, accessCount, createdAt`) → envia ao R2 com **nome aleatório único** (`<uuid>.csv`) → retorna URL pública via `CLOUDFLARE_PUBLIC_URL`
- **CORS:** `@fastify/cors` liberando `VITE_FRONTEND_URL`

### Variáveis de ambiente (server/.env.example)

```
PORT=
DATABASE_URL=
CLOUDFLARE_ACCOUNT_ID=""
CLOUDFLARE_ACCESS_KEY_ID=""
CLOUDFLARE_SECRET_ACCESS_KEY=""
CLOUDFLARE_BUCKET=""
CLOUDFLARE_PUBLIC_URL=""
```

### Scripts

- `npm run db:migrate` — executa migrations do Drizzle (chave exata obrigatória)

### Docker

- `server/Dockerfile` seguindo boas práticas (multi-stage, imagem leve)

## 6. Frontend (Web — Vite + React + TS + Tailwind)

### Páginas

| Rota | Página | Comportamento |
|---|---|---|
| `/` | Home | Formulário de cadastro + listagem paginada dos links |
| `/:slug` | Redirect | Busca `GET /links/:slug` → incrementa `POST /links/:id/access` → redireciona via `window.location.href` |
| `*` | NotFound | Fallback p/ rotas inválidas ou slug inexistente |

### Componentes (mapeados ao Style Guide)

- `Button` (primary/secondary; default/hover/disabled)
- `IconButton` (32×32; copiar/deletar)
- `Input` (label, placeholder; active/filled/error)
- `Spinner` (loading)
- `EmptyState` (Figma "Empty")
- `LinkCard`/lista de links

### Integração de dados (React Query)

- `useLinks` — lista paginada (`keepPreviousData` / "carregar mais")
- `useCreateLink` — mutação; invalida lista
- `useDeleteLink` — mutação; invalida lista
- `useResolveLink` + `useIncrementAccess` — página redirect
- Download CSV via `GET /links/export/csv`

### UX/DX

- Empty state quando lista vazia
- Bloqueio de botões durante loading/mutação
- Feedback de erro (validação e API)
- Mobile-first com Tailwind (breakpoints conforme Figma)
- Fallback de SPA (`*` → `index.html`) para `/:slug`

### Variáveis de ambiente (web/.env.example)

```
VITE_FRONTEND_URL=
VITE_BACKEND_URL=
```

## 7. Design System (Style Guide `3:377`)

Detalhes completos em `docs/design-system.md`. Resumo:

### Cores

- **Produto:** `#2C46B1` (primária), `#2C4091` (hover)
- **Base (grayscale):** `#FFFFFF`, `#F9F9FB`, `#E4E6EC`, `#CDCFD5`, `#74798B`, `#4D505C`, `#1F2025`
- **Feedback:** `#B12C4D` (erro)

### Tipografia

- `Open Sans` (Google Fonts) — Bold 600/700, SemiBold, Regular
- `Quicksand` 700 (logo "brev.ly")
- `Plus Jakarta Sans` — usada nos labels do próprio Style Guide (não obrigatória no app)

### Componentes

| Componente | Estados | Especificação |
|---|---|---|
| Button primary | default / hover / disabled | bg `#2C46B1` → `#2C4091`; h48, radius 8; texto Open Sans 600/14px branco, centro |
| Button secondary | default / hover / disabled | bg `#E4E6EC`; h32, radius 4; ícone + texto Open Sans 600/12px `#4D505C` |
| Icon Button | default / hover | 32×32, radius 4, bg `#E4E6EC`; hover borda `#2C46B1`; transição 300ms ease-out |
| Input | 6 estados | label 400/10px; campo h48 radius 8; borda 1px `#CDCFD5` → active/error 1.5px `#2C46B1`/`#B12C4D`; placeholder 400/14px; erro 400/12px `#B12C4D` |

### Ícones (Phosphor Icons)

Copy, Trash, Warning, DownloadSimple, Link — via pacote npm `@phosphor-icons/react`.

### Vetores / Logo

- `Logo` = ícone `Subtract` (`#2C46B1`) + texto "brev.ly" (Quicksand 700)
- `Logo_Icon` = ícone apenas (48×48)
- `404` = vetor complexo (página Not Found)

## 8. Assets (SVG/PNG) — o que gerar do Figma vs. instalar

Documentação completa em `docs/assets.md`. Resumo:

| Asset | Origem | Local (nome exato) | Quando |
|---|---|---|---|
| Logo (ícone `Subtract`) | Gerar SVG via Figma | `web/src/assets/logo.svg` | Etapa T1 |
| 404 illustration | Gerar SVG via Figma | `web/src/assets/not-found.svg` | Etapa T4 |
| Ícones (Copy, Trash, DownloadSimple, Link, Warning) | npm `@phosphor-icons/react` | — | T1 |
| Fontes (Open Sans, Quicksand) | Google Fonts | import em `web/src/styles` | T1 |

> Aviso ao usuário: sempre que um asset precisar ser baixado/gerado, o local e nome exatos serão informados no chat.

## 9. Etapas de Desenvolvimento (por feature vertical)

| Etapa | Escopo | Entregável/testável |
|---|---|---|
| T1 — Fundação | Monorepo, scaffolds, docker-compose Postgres, `db:migrate`, `AGENTS.md`, theme Tailwind + componentes base (Button, Input, IconButton, Logo), CI de testes | Builds ok; testes base; tema renderiza |
| T2 — Criar link | `POST /links` (slug único + validação) + form web (RHF+Zod), estados de loading/erro/sucesso | Testes de integração + componente; teste manual |
| T3 — Listar links | `GET /links` paginado + listagem web (React Query, empty state, "carregar mais") + copiar | Testes paginação; UI Desktop/Mobile fiel ao Figma |
| T4 — Redirect + Not Found | `GET /links/:slug` + `POST /links/:id/access` + páginas `/:slug` e `*` | Testes incremento + redirect; teste manual |
| T5 — Deletar link | `DELETE /links/:id` + ação na UI | Testes delete + UI |
| T6 — CSV + R2 + Docker final | Export CSV → R2 (nome único) + botão download + Dockerfile final + docs DevOps | Testes CSV (mock R2); verificação real no R2 |

## 10. Git Workflow (por task)

1. A cada etapa: branch `feat/t1-fundacao`, `feat/t2-criar-link`, etc.
2. TDD: escrever testes → implementar → rodar `npm test` (server + web)
3. Apresentar resultado → usuário testa manualmente
4. Usuário aprova → merge na branch principal
5. Nenhum merge sem aprovação do usuário

## 11. Requisitos Não Funcionais (obrigatórios)

- **Backend:** TypeScript, Fastify, Drizzle, Postgres, CORS habilitado, `.env.example`, script `db:migrate`, Dockerfile
- **Frontend:** TypeScript, React, Vite (sem framework), Tailwind (flexível), React Query/RHF/Zod (flexíveis), mobile-first, 3 páginas

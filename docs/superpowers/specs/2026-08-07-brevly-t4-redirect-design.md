# T4 — Redirect + Not Found Design

> **Data:** 2026-08-07
> **Status:** Aprovado para implementação
> **Figma:** `2Pg7oeBsn17iz0Q1aK0E4q` — ilustração 404 node `3132:458` (SVG → `web/src/assets/not-found.svg`)
> **Base:** `docs/superpowers/specs/2026-08-07-brevly-design.md` (Seção 6, 8, 9)

## 1. Objetivo

Fazer o link encurtado funcionar de ponta a ponta: ao abrir `/:slug`, o web resolve o link no server, incrementa o contador de acessos e redireciona para a URL original. Rotas inválidas ou slug inexistente exibem a página Not Found com ilustração 404 e ação "Voltar ao início".

## 2. API — Server (TDD)

### `GET /links/:slug` — Resolve original por slug

| Regra | Detalhe |
|---|---|
| Validação | slug regex `^[a-z0-9]{6}$`; inválido → `400 { error }` |
| Não encontrado | `404 { error: "Link não encontrado" }` |
| Sucesso | `200` — shape `toLinkResponse` (mesma do POST/GET listagem: `id, originalUrl, shortUrl, accessCount, createdAt`) |

### `POST /links/:id/access` — Incrementa acessos

| Regra | Detalhe |
|---|---|
| Validação | `id` UUID via zod; inválido → `400 { error }` |
| Não encontrado | `404 { error: "Link não encontrado" }` |
| Sucesso | `200 { id, accessCount }` |

- Incremento atômico: `UPDATE links SET accessCount = accessCount + 1 WHERE id = $1` (retorna 404 se nenhum row afetado).

### Testes (server `links.integration.test.ts`, banco `DATABASE_URL_TEST`)

- `GET /links/:slug`: resolve existente → 200 com `originalUrl`/`id`; slug inexistente → 404; slug formato inválido → 400.
- `POST /links/:id/access`: incrementa accessCount em 1 (persistido); id inexistente → 404; id não-UUID → 400.

## 3. Web (TDD)

### Routing

`react-router-dom` v7 já instalado (até então sem uso). `App.tsx` passa a usar `BrowserRouter` + `Routes`:

| Rota | Página |
|---|---|
| `/` | `Home` |
| `/:slug` | `RedirectPage` |
| `*` | `NotFoundPage` |

> Fallback de SPA no dev é do Vite. Produção (servir SPA) é escopo T6.

### `RedirectPage` (`/:slug`)

- Hooks: `useResolveLink(slug)` (query) + `useIncrementAccess()` (mutation).
- Estados:
  - **loading** → Logo + `Spinner` centralizados (tema do app).
  - **sucesso** → effect dispara incremento **com await** (erro ignorado, redirect nunca bloqueado) e então `window.location.assign(originalUrl)`. Guard com ref para evitar duplo disparo no React StrictMode.
  - **erro/404** → renderiza `NotFoundPage`.
- Slug extraído de `useParams`.

### `NotFoundPage` (`*`)

- Logo + ilustração 404 (`web/src/assets/not-found.svg`) + botão primary **"Voltar ao início"** → `navigate("/")`.
- Mobile-first: layout centralizado, fundo `border-soft`, espaçamentos do design system (pt-8 mobile / lg:pt-[88px] desktop).

### Arquivos web

**Novos:**
- `web/src/pages/RedirectPage.tsx` + `RedirectPage.test.tsx`
- `web/src/pages/NotFoundPage.tsx` + `NotFoundPage.test.tsx`
- `web/src/hooks/useResolveLink.ts` + `useResolveLink.test.tsx`
- `web/src/hooks/useIncrementAccess.ts` + `useIncrementAccess.test.tsx`

**Modificados:**
- `web/src/lib/api.ts` + `api.test.ts` — `resolveLink(slug)` e `incrementAccess(id)`
- `web/src/App.tsx` + `App.test.tsx` — router com rotas

### Testes web

- `api.test.ts`: `resolveLink` faz `GET /links/:slug`; `incrementAccess` faz `POST /links/:id/access`; ambos com fetch mock e erro em non-ok.
- `RedirectPage.test.tsx`: loading mostra spinner; sucesso chama `incrementAccess` e redireciona (`window.location.assign` mockado via `vi.stubGlobal`); 404 renderiza página Not Found; erros de incremento não bloqueiam redirect.
- `NotFoundPage.test.tsx`: renderiza ilustração + botão; clique navega para `/`.
- `App.test.tsx`: rotas `/`, `/:slug`, `*` montam as páginas corretas (mocks dos hooks de dados).

## 4. Asset

- Ilustração 404: usuário exporta o SVG do Figma node `3132:458` e salva em `web/src/assets/not-found.svg` (nome exato). Será avisado no início do desenvolvimento.

## 5. Fora de escopo

Deletar (T5), CSV/R2/Docker produção (T6), tornar `LinkCard` clicável (não requerido).

## 6. Branch

`feat/t4-redirect-not-found` criada de `dev`. TDD em cada task: teste → falha → implementa → passa. Verificar `npm test` + `npm run typecheck` (server e web). PR na `dev`.

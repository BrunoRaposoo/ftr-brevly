# T2 — Criar Link Design

> **Data:** 2026-08-07
> **Status:** Aprovado para implementação
> **Figma:** `2Pg7oeBsn17iz0Q1aK0E4q` — frames `3118:697` (Links / Desktop), `3118:698` (New link)

## 1. Objetivo

Permitir criar um link encurtado: usuário informa a URL original no form "Novo link" (web), o backend gera um slug único de 6 caracteres, persiste no Postgres e retorna o link com a URL encurtada. O campo "LINK ENCURTADO" exibe o resultado no próprio form.

## 2. API — `POST /links`

| Método | Rota | Body | Resposta |
|---|---|---|---|
| POST | `/links` | `{ originalUrl: string }` | `201 { id, originalUrl, shortUrl, accessCount, createdAt }` |

- `shortUrl` = `${FRONTEND_URL}/${slug}` onde `FRONTEND_URL` = `VITE_FRONTEND_URL` (default `http://localhost:5173`).
- Erro de validação: `400 { error: string }`.
- Slug: 6 chars `[a-z0-9]`, retry em colisão (máx. 5 tentativas).

### Normalização de URL

Placeholder do Figma é `www.exemplo.com.br` (sem protocolo). Regra aplicada no server e no web:

1. `trim()`
2. Se não começar com `http://` ou `https://`, prefixa `https://`
3. Valida com `z.url({ protocol: /^https?$/ })`

## 3. Server (TDD)

### Arquivos novos
- `server/src/lib/slug.ts` — `generateSlug()` (6 chars `[a-z0-9]`) + `insertLinkWithRetry(db, originalUrl)` (insert real com retry em colisão `23505`).
- `server/src/lib/validation.ts` — `originalUrlSchema` (normalização + zod).
- `server/src/routes/links.ts` — plugin Fastify com `POST /links`.

### Alterações
- `server/src/app.ts` — `buildApp({ db })` injeta db (produção usa `DATABASE_URL`, teste usa `DATABASE_URL_TEST`); registra o plugin de rotas.
- `server/src/server.ts` — cria `db` de `DATABASE_URL` e passa ao `buildApp`.

### Testes
- `server/src/lib/slug.test.ts` — formato, charset, retry em colisão.
- `server/src/lib/validation.test.ts` — aceita com/sem protocolo, normaliza, rejeita inválida.
- `server/src/routes/links.integration.test.ts` — **postgres-test (5433 / brevly_test)**, migrations no setup, truncate entre testes; valida 201, slug 6 chars, normalização, 400 URL inválida, retry de colisão.

> **Separação de bancos:** testes usam exclusivamente `DATABASE_URL_TEST` (5433). O banco real (5435) nunca é tocado por testes.

## 4. Web (TDD)

### Arquivos novos
- `web/src/lib/validation.ts` — schema zod do form.
- `web/src/lib/api.ts` — `createLink(originalUrl)` via fetch para `${VITE_BACKEND_URL}/links`.
- `web/src/hooks/useCreateLink.ts` — `useMutation`.
- `web/src/components/NewLinkForm.tsx` — form RHF + zodResolver.
- `web/src/pages/Home.tsx` — Logo + card "Novo link".

### Alterações
- `web/src/main.tsx` — `<QueryClientProvider>`.
- `web/src/App.tsx` — renderizar `Home`.

### Form (fiel ao Figma)
- Card: `bg-surface`, radius 8, padding 32, max-w ~380 (mobile-first full-width).
- Título **"Novo link"**.
- Campo 1: label **"LINK ORIGINAL"**, placeholder `www.exemplo.com.br`, RHF register.
- Campo 2: label **"LINK ENCURTADO"**, placeholder `brev.ly/`, readonly — preenchido no sucesso.
- Botão **"SALVAR LINK"** (primary, `disabled` durante loading).
- Estados: loading → botão bloqueado; erro de validação → mensagem no campo 1; erro de API → mensagem no form; sucesso → campo 2 com `shortUrl`.

### Testes
- `web/src/components/NewLinkForm.test.tsx` — validação, envio chama `createLink`, sucesso preenche campo 2, loading desabilita botão, erro exibe mensagem.

## 5. Fora de escopo

Listagem (T3), redirect (T4), delete (T5), CSV/R2 (T6).

## 6. Branch

`feat/t2-criar-link` criada de `dev`. TDD: teste → falha → implementa → passa. Verificar `npm test` + `npm run typecheck` em server e web.

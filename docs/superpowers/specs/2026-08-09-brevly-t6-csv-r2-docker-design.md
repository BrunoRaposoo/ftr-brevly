# T6 — CSV + R2 + Docker Design

> **Data:** 2026-08-09
> **Status:** Aprovado para implementação
> **Base:** `docs/superpowers/specs/2026-08-07-brevly-design.md` (Seções 5, 6, 7, 9)

## 1. Objetivo

Exportar os links encurtados em CSV, enviar o arquivo ao Cloudflare R2 (bucket público) e habilitar o download pela UI ("Exportar CSV", hoje desabilitado). Finalizar o pipeline de deploy: Dockerfiles (server + web), `docker-compose.prod.yml` e documentação DevOps.

### Decisões confirmadas com o usuário

- **Bucket R2 público** — URL pública direta (`CLOUDFLARE_PUBLIC_URL/<key>`), sem presigned URL.
- **Download** — web obtém `{ url }` do endpoint e abre em nova aba (`window.open`); objeto R2 com `Content-Disposition: attachment`.
- **Export vazio** — CSV apenas com header (sempre 200).
- **Deploy alvo** — VPS com `docker compose` (web + server + postgres).
- **Credenciais R2** — placeholders em `server/.env`; usuário preenche após o desenvolvimento.

## 2. Server (TDD)

### Dependência nova

`@aws-sdk/client-s3` (R2 é compatível com S3).

### `server/src/lib/csv.ts` — builder puro

- `buildCsv(rows: CsvRow[]): string`, onde `CsvRow = { originalUrl: string; shortUrl: string; accessCount: number; createdAt: Date }`.
- Header fixo: `originalUrl,shortUrl,accessCount,createdAt`.
- Escaping RFC 4180: campo contendo `,`, `"` ou quebra de linha é envolvido em aspas e `"` interno é duplicado.
- `shortUrl` = URL curta completa (mesmo valor de `toLinkResponse`, `FRONTEND_URL/<slug>`).
- `createdAt` em ISO 8601.
- Lista vazia → somente o header.

Testes (`csv.test.ts`): header sempre presente; campo com vírgula/aspas/quebra de linha escapado; lista vazia → header only.

### `server/src/storage/r2.ts` — cliente

- `interface R2 { upload(key: string, body: string): Promise<void> }`.
- `createR2(env): R2 | null` — `S3Client` com:
  - `region: "auto"`
  - `endpoint: https://${ACCOUNT_ID}.r2.cloudflarestorage.com`
  - `credentials: { accessKeyId, secretAccessKey }`
  - `requestChecksumCalculation: "WHEN_REQUIRED"`
  - retorna `null` se faltar qualquer variável (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_ACCESS_KEY_ID`, `CLOUDFLARE_SECRET_ACCESS_KEY`, `CLOUDFLARE_BUCKET`).
- `upload` → `PutObjectCommand` com `{ Bucket, Key, Body: body, ContentType: "text/csv", ContentDisposition: 'attachment; filename="links.csv"' }`.

### `server/src/routes/csv.ts` — rota

- `csvRoutes(app, { db, r2, publicUrl })`.
- `GET /links/export/csv`:
  1. `select().from(links)` (todos os links).
  2. `const csv = buildCsv(rows)`.
  3. `const key = crypto.randomUUID() + ".csv"`.
  4. `await r2.upload(key, csv)`.
  5. Retorna `{ url: \`${publicUrl}/${key}\` }`.
- Erros: `!r2` → `500 { error: "Armazenamento não configurado" }`; upload rejeitado → `500 { error: "Falha ao gerar CSV" }`.
- Sem colisão de rota com `GET /links/:slug` (segmentos diferentes: `/links/export/csv` × `/links/:slug`).

### `server/src/app.ts`

- `buildApp({ db, r2 })`; default `r2 = createR2(process.env)`.
- Registrar `csvRoutes` no mesmo escopo das demais rotas.

### Testes de integração (`csv.integration.test.ts`, `DATABASE_URL_TEST`, R2 mock)

- Sem links → 200, `url` termina com `.csv`, `upload` recebe CSV header-only.
- Com links → `upload` recebe CSV contendo as linhas.
- `upload` rejeita → 500.
- `r2` `null` → 500.

### Verificação real (manual)

Após a implementação, com credenciais preenchidas em `server/.env`: exportar gera o arquivo no bucket e a URL pública baixa o CSV (Content-Disposition attachment).

## 3. Web (TDD)

### `web/src/lib/api.ts`

- `exportCsv(): Promise<string>` → `GET /links/export/csv` → retorna `(await res.json()).url`; `!res.ok` → `throw new Error("Falha ao exportar CSV")`.
- Teste no padrão existente (fetch mock): GET na URL correta, retorna `url`; lança em non-ok.

### `web/src/hooks/useExportCsv.ts`

- `useMutation<string, Error, void>`; `mutationFn: () => exportCsv()`; `onSuccess: (url) => window.open(url, "_blank", "noopener")`.
- Teste: mutação chama `exportCsv`; `onSuccess` abre a URL (mock `window.open`).

### `web/src/components/LinksList.tsx`

- Remover `disabled` do botão "Exportar CSV"; `onClick={() => mutate()}`.
- `isPending` → botão desabilitado; `Spinner` substitui o ícone `DownloadSimple` e o texto permanece "Exportar CSV".
- `isError` → mensagem inline `role="alert"` (`text-error`, `text-xs`) no header; botão permanece habilitado para nova tentativa.
- Testes atualizados: clique chama `mutate`; desabilita durante export; erro renderizado.

## 4. Docker + DevOps

### `server/Dockerfile` — correção

- Copiar `drizzle/` para a imagem release (`dist/db/migrate.js` usa `./drizzle`; hoje não é copiado).
- Migração em produção: `node dist/db/migrate.js && node dist/server.js` (o `tsx` é dev-dependency e é removido no `npm prune --omit=dev`).

### `web/Dockerfile` — novo

- Multi-stage: node build (`npm run build`) → `nginx:alpine` servindo `dist/`.
- `nginx.conf` com `try_files $uri /index.html;` (fallback SPA para `/:slug`).
- `EXPOSE 80`.

### `docker-compose.prod.yml` — novo

- `web`: build `web/`, porta 80.
- `server`: build `server/`, porta 3333, `env_file: .env`, command `sh -c "node dist/db/migrate.js && node dist/server.js"`, `depends_on` postgres (healthy).
- `postgres`: imagem `postgres:16-alpine`, volume persistente.

### `docs/devops.md` — novo

- Build/run das imagens, tabela de variáveis de ambiente (incluindo R2), setup de bucket público R2, passo de migração, walkthrough de deploy em VPS com compose.

### CI

- Adicionar `npm run build` ao job server (valida o caminho de build do Dockerfile).

## 5. Assets

Nenhum novo — ícone `DownloadSimple` já está em uso no botão.

## 6. Fora de escopo

- Autenticação/autorização.
- Cleanup de CSVs antigos no R2 (sugerir lifecycle rule manual no dashboard Cloudflare).
- Streaming/limite para exportações muito grandes.
- Deploy automatizado via CI (apenas documentação).

## 7. Branch e validação

Branch `feat/t6-csv-r2-docker` criada de `dev`. TDD: teste → falha → implementa → passa. Verificar `npm test` + `npm run typecheck` (server e web). PR na `dev`.

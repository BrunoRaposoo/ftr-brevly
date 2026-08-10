# Brev.ly

**Encurtador de URL FullStack** — crie, gerencie e acompanhe links curtos com exportação de relatório em CSV.

O Brev.ly é uma aplicação FullStack que permite cadastrar URLs longas, gerar slugs curtos únicos, listar, redirecionar e remover links, além de exportar um relatório (CSV) com os acessos de cada link. O arquivo CSV é gerado e publicado em um bucket público do **Cloudflare R2**, retornando uma URL de download.

---

## Funcionalidades

- **Criar link** — gera um slug único de 6 caracteres (`[a-z0-9]`) com retry em colisão.
- **Listar links** — listagem paginada (`page` + `pageSize`), com acessos e data de criação.
- **Redirecionar** — resolve o link original pelo slug e incrementa o contador de acessos.
- **Deletar link** — remoção com diálogo de confirmação.
- **Exportar CSV** — gera o relatório de acessos, envia ao Cloudflare R2 e disponibiliza uma URL pública de download.
- **Mobile-first** — interface responsiva construída a partir do Figma.

---

## Stack tecnológica

| Camada | Tecnologias |
|---|---|
| **Frontend** (`web/`) | React 19, Vite, TypeScript, Tailwind CSS 4, React Query, React Hook Form, Zod, React Router, Phosphor Icons |
| **Backend** (`server/`) | Fastify 5, TypeScript, Drizzle ORM, PostgreSQL (postgres-js), Zod, AWS SDK (S3/R2) |
| **Infra / DevOps** | Docker, Docker Compose, nginx, Cloudflare R2, GitHub Actions (CI) |
| **Testes** | Vitest (unit + integração), React Testing Library |

---

## Estrutura do repositório

```
ftr-brevly/
├── web/                        # Frontend — Vite + React + TS + Tailwind
│   ├── src/
│   │   ├── pages/              # Home, Redirect, NotFound
│   │   ├── components/         # LinkCard, NewLinkForm, LinksList, UI kit
│   │   ├── hooks/              # useLinks, useCreateLink, useDeleteLink, useExportCsv...
│   │   ├── lib/                # api client, validação, utils
│   │   ├── styles/             # Tailwind theme (tokens, fontes)
│   │   └── assets/             # logo.svg, not-found.svg
│   ├── Dockerfile              # build node → nginx (fallback SPA)
│   └── .env.example
├── server/                     # Backend — Fastify + TS + Drizzle + Postgres
│   ├── src/
│   │   ├── routes/             # links.ts, csv.ts
│   │   ├── db/                 # schema, client, migrations
│   │   ├── storage/            # r2.ts (adapter S3/R2)
│   │   ├── lib/                # slug, csv, validação
│   │   └── app.ts              # buildApp (injeção de dependências)
│   ├── drizzle/                # migrations SQL geradas
│   ├── Dockerfile
│   └── .env.example
├── docs/                       # design-system, devops, specs e planos
├── .github/workflows/ci.yml    # pipeline de testes (server + web)
├── docker-compose.yml          # Postgres local (dev 5435 / teste 5433)
├── docker-compose.prod.yml     # stack de produção (web + server + postgres)
└── AGENTS.md                   # padrões de desenvolvimento do projeto
```

---

## Começando

### Pré-requisitos

- [Node.js](https://nodejs.org/) 24+
- [Docker](https://www.docker.com/) + Docker Compose v2
- (Opcional) Conta no [Cloudflare R2](https://developers.cloudflare.com/r2/) para o export CSV

### 1. Clone e instale as dependências

```bash
git clone https://github.com/BrunoRaposoo/ftr-brevly.git
cd ftr-brevly
```

```bash
cd web && npm install
cd ../server && npm install
```

### 2. Configure as variáveis de ambiente

```bash
cp web/.env.example web/.env
cp server/.env.example server/.env
```

**`web/.env`**

| Variável | Descrição |
|---|---|
| `VITE_FRONTEND_URL` | URL pública do frontend (prefixo das short URLs) |
| `VITE_BACKEND_URL` | URL base da API |

**`server/.env`**

| Variável | Descrição | Obrigatória |
|---|---|---|
| `PORT` | Porta da API | sim |
| `DATABASE_URL` | Connection string do Postgres | sim |
| `DATABASE_URL_TEST` | Postgres de teste (dev/CI) | não |
| `VITE_FRONTEND_URL` | Origem CORS + base das short URLs | sim |
| `CLOUDFLARE_ACCOUNT_ID` | ID da conta Cloudflare | CSV |
| `CLOUDFLARE_ACCESS_KEY_ID` | Access Key do token R2 | CSV |
| `CLOUDFLARE_SECRET_ACCESS_KEY` | Secret do token R2 | CSV |
| `CLOUDFLARE_BUCKET` | Nome do bucket R2 | CSV |
| `CLOUDFLARE_PUBLIC_URL` | URL pública do bucket | CSV |

### 3. Suba o Postgres e rode as migrations

```bash
docker compose up -d          # sobe postgres (dev 5435, teste 5433)
```

```bash
cd server && npm run db:migrate
```

### 4. Rode em desenvolvimento

```bash
cd server && npm run dev      # API em http://localhost:3333
```

```bash
cd web && npm run dev         # Frontend em http://localhost:5173
```

Acesse `http://localhost:5173`.

> **Nota:** o export CSV depende das credenciais R2. Sem elas, o botão retorna erro `500 { "error": "Armazenamento não configurado" }`. Veja o guia de configuração em [docs/devops.md](docs/devops.md).

---

## Testes

```bash
cd server && npm test         # testes unitários + integração
cd web && npm test            # testes unitários + RTL
```

Typecheck:

```bash
cd server && npm run typecheck
cd web && npm run typecheck
```

> Os testes de integração do `server` precisam do Postgres de teste rodando (`docker compose up -d`).

---

## API

Base URL (dev): `http://localhost:3333`

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/links` | Cria um link a partir de `{ "originalUrl" }` e retorna o slug |
| `GET` | `/links` | Lista paginada — `?page=1&pageSize=10` |
| `GET` | `/links/:slug` | Resolve o link original pelo slug |
| `POST` | `/links/:id/access` | Incrementa o contador de acessos do link |
| `DELETE` | `/links/:id` | Deleta o link pelo `id` (UUID) |
| `GET` | `/links/export/csv` | Gera o CSV, envia ao R2 e retorna a URL pública |
| `GET` | `/health` | Healthcheck |

### Exemplos

**Criar link**

```bash
curl -X POST http://localhost:3333/links \
  -H "Content-Type: application/json" \
  -d '{ "originalUrl": "https://exemplo.com.br/artigo" }'
```

Resposta (`201 Created`):

```json
{
  "id": "9f1c2b1a-...",
  "originalUrl": "https://exemplo.com.br/artigo",
  "shortUrl": "http://localhost:5173/abc123",
  "accessCount": 0,
  "createdAt": "2026-08-10T00:00:00.000Z"
}
```

**Listar links**

```bash
curl "http://localhost:3333/links?page=1&pageSize=10"
```

Resposta (`200 OK`):

```json
{
  "data": [/* links */],
  "total": 25,
  "page": 1,
  "pageSize": 10,
  "totalPages": 3
}
```

**Exportar CSV**

```bash
curl http://localhost:3333/links/export/csv
```

Resposta (`200 OK`):

```json
{
  "url": "https://pub-<hash>.r2.dev/<uuid>.csv"
}
```

---

## Deploy / Docker

O deploy alvo é um **VPS único** com Docker Compose (`docker-compose.prod.yml`), subindo três serviços: `postgres`, `server` (porta 3333) e `web` (nginx, porta 80).

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

As migrations rodam automaticamente no start do `server`. Guia completo de build, variáveis de ambiente e deploy: **[docs/devops.md](docs/devops.md)**.

### Boas práticas de imagem (Docker)

As imagens (`web/Dockerfile` e `server/Dockerfile`) seguem as boas práticas de mercado:

| Prática | Aplicação |
|---|---|
| **Multi-stage build** | `build` (instala deps + compila) → `release` (só o necessário) |
| **Imagem base pinada** | `node:24.14.1-alpine`, `nginx:1.27.4-alpine`, `postgres:16.9-alpine` |
| **`npm ci` reprodutível** | instalação determinística a partir do `package-lock.json` |
| **`--ignore-scripts`** | nenhum script de dependência roda durante o build |
| **Non-root** | `USER node` (server) e `USER nginx` (web) |
| **`HEALTHCHECK`** | `GET /health` (server) e `GET /` (web) |
| **Deps de produção enxutas** | `npm ci --omit=dev` no stage de release |
| **Camadas em cache** | `package.json`/lock copiados antes do código-fonte |
| **`.dockerignore`** | contexto de build reduzido (testes, docs, git) |
| **Sem segredos** | `.env` excluído; variáveis via `env_file`/`environment` |
| **OCI `LABEL`** | metadados da imagem (`source`, `description`, `title`) |
| **`STOPSIGNAL SIGQUIT`** | encerramento gracioso do nginx |

Para buildar e testar as imagens localmente:

```bash
docker build -t brevly-server ./server
docker build -t brevly-web ./web
```

---

## CI/CD

O pipeline de [GitHub Actions](.github/workflows/ci.yml) roda em `push` para `main` e em `pull_request`, executando para `web` e `server`: typecheck, testes e build de produção.

---

## Documentação complementar

| Documento | Descrição |
|---|---|
| [docs/design-system.md](docs/design-system.md) | Tokens de cor, tipografia e componentes |
| [docs/devops.md](docs/devops.md) | Guia de build, env vars, R2 e deploy em VPS |
| [docs/assets.md](docs/assets.md) | Guia de assets (SVG/PNG) |
| [AGENTS.md](AGENTS.md) | Padrões de desenvolvimento e workflow do projeto |

---

## Roadmap (fora do escopo atual)

- Reverse proxy (Caddy/nginx) com TLS para `web` e `server`.
- Deploy contínuo via CI após merge na `main`.
- Regra de ciclo de vida no bucket R2 para expirar CSVs antigos.

---

## Licença

Projeto privado — todos os direitos reservados.

# DevOps — Brev.ly

## Visão geral

O Brev.ly é um monorepo com dois pacotes:

- `web/` — frontend React + Vite + TypeScript + Tailwind, servido por nginx em imagem Docker.
- `server/` — API Fastify + Drizzle + Postgres + TypeScript, servida por Node em imagem Docker.

O deploy alvo é um **VPS único** com Docker Compose subindo três serviços definidos em `docker-compose.prod.yml`:

| Serviço | Função |
|---|---|
| `postgres` | banco de dados (imagem `postgres:16-alpine`) |
| `server` | API Fastify na porta 3333 |
| `web` | frontend estático na porta 80 (nginx) |

## Pré-requisitos

- Docker e Docker Compose v2 instalados no host (VPS ou máquina local).
- Portas **80** (web) e **3333** (server) liberadas no firewall da VPS se for usar o `docker-compose.prod.yml`.
- Node 24 (opcional) — recomendado apenas para build local das imagens; os Dockerfiles já usam `node:24-alpine`.

## Build das imagens (local, opcional)

Para validar cada imagem antes do deploy, rode a partir da raiz do repositório:

```bash
cd server && docker build -t brevly-server .
cd web && docker build -t brevly-web .
```

O build do web aceita o build arg `VITE_BACKEND_URL` (default `http://localhost:3333`), que define a base da API embutida no bundle:

```bash
cd web && docker build --build-arg VITE_BACKEND_URL=http://<IP-DO-VPS>:3333 -t brevly-web .
```

Como o Vite injeta `VITE_BACKEND_URL` no bundle durante o build, o valor fica fixo na imagem: para alterar a base da API é preciso mudar o build arg e **rebuildar** a imagem.

## Variáveis de ambiente

O serviço `server` lê as variáveis de `server/.env` via `env_file: ./server/.env` no compose. Esse arquivo **é obrigatório**: o compose falha no parse se ele não existir (`env file ./server/.env not found`). Copie de `server/.env.example` e preencha. A maioria das variáveis também possui valores default no código (`server/src/app.ts`, `server/src/storage/r2.ts`), mas a funcionalidade de exportar CSV fica indisponível sem as credenciais R2.

| Variável | Onde | Descrição | Default / exigência |
|---|---|---|---|
| `PORT` | `server/.env` | Porta da API. | `3333` |
| `DATABASE_URL` | `server/.env` | Conexão com o Postgres. **No compose é sobrescrita** pelo `environment` para apontar ao serviço interno `postgres` (não editar em `server/.env`). | exigida pelo `server/src/db/migrate.ts` |
| `DATABASE_URL_TEST` | `server/.env` | Conexão com o banco de teste (local/CI, fora do compose). | usada apenas nos testes |
| `VITE_FRONTEND_URL` | `server/.env` | Base da URL curta retornada pela API e origem CORS permitida. **Em produção deve ser a URL pública do web** (`http://<IP-DO-VPS>`), senão as short URLs ficam `http://localhost:5173/<slug>`. | `http://localhost:5173` |
| `CLOUDFLARE_ACCOUNT_ID` | `server/.env` | ID da conta Cloudflare (parte do endpoint R2). | exigida para o R2 |
| `CLOUDFLARE_ACCESS_KEY_ID` | `server/.env` | Access Key do token da API R2. | exigida para o R2 |
| `CLOUDFLARE_SECRET_ACCESS_KEY` | `server/.env` | Secret do token da API R2. | exigida para o R2 |
| `CLOUDFLARE_BUCKET` | `server/.env` | Nome do bucket R2 usado no upload. | exigida para o R2 |
| `CLOUDFLARE_PUBLIC_URL` | `server/.env` | Domínio público do bucket (URL base do download). | exigida para o R2 |
| `POSTGRES_PASSWORD` | raiz do repo (`.env`) ou shell | Senha do `postgres` no compose. | default `brevly` — recomenda-se trocar em produção |
| `VITE_BACKEND_URL` | raiz do repo (`.env`) ou shell | Build arg do `web` no compose; base da API embutida no bundle. | default `http://localhost:3333` — em produção deve ser `http://<IP-DO-VPS>:3333` |
| `VITE_FRONTEND_URL` | raiz do repo (`.env`) ou shell | Origem CORS permitida pela API e base das short URLs no compose. Sobrescreve o valor de `server/.env` quando definido. | default `http://localhost` — em produção deve ser `http://<IP-DO-VPS>` |

Atenção ao comportamento do compose: o bloco `environment` do serviço **tem precedência sobre o `env_file`**. No `docker-compose.prod.yml`, o `server` define `DATABASE_URL` como `postgres://brevly:${POSTGRES_PASSWORD:-brevly}@postgres:5432/brevly`, sobrescrevendo qualquer valor vindo de `server/.env` — por isso o arquivo não deve ser editado nesse campo. O mesmo vale para `VITE_FRONTEND_URL`, agora definido no `environment` do `server` (default `http://localhost`) — o CORS da API usa esse valor.

## Ambiente R2 (Cloudflare)

O upload dos CSVs de exportação usa o Cloudflare R2 (compatível com S3) através das variáveis `CLOUDFLARE_*`:

- `CLOUDFLARE_ACCOUNT_ID` — ID da conta Cloudflare; o endpoint interno é `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`.
- `CLOUDFLARE_ACCESS_KEY_ID` / `CLOUDFLARE_SECRET_ACCESS_KEY` — credenciais do token de API com permissão de escrita no bucket.
- `CLOUDFLARE_BUCKET` — nome do bucket.
- `CLOUDFLARE_PUBLIC_URL` — URL pública base do bucket, usada para montar a URL de download retornada pela API.

### Configuração passo a passo

1. Criar um bucket R2 e marcá-lo como **público**. O `CLOUDFLARE_PUBLIC_URL` deve ser o domínio público customizado do bucket (ex. `https://csv.seudominio.com`) ou o subdomínio `r2.dev` gerado pelo Cloudflare.
2. Criar um token de API com permissão **Object Read & Write** no bucket e preencher `CLOUDFLARE_ACCESS_KEY_ID` e `CLOUDFLARE_SECRET_ACCESS_KEY` com as credenciais geradas.
3. Recomendação: configurar uma regra de ciclo de vida (lifecycle rule) no dashboard para apagar CSVs antigos (ex. 30 dias) e evitar acúmulo no bucket.
4. Teste manual: após subir o stack (`docker compose -f docker-compose.prod.yml up -d`), chamar `GET http://<IP-DO-VPS>:3333/links/export/csv` e abrir a URL retornada no navegador.

Comportamento de erro: se faltar qualquer uma das variáveis obrigatórias (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_ACCESS_KEY_ID`, `CLOUDFLARE_SECRET_ACCESS_KEY`, `CLOUDFLARE_BUCKET`), a API responde `500 { "error": "Armazenamento não configurado" }`. Se o upload falhar, `500 { "error": "Falha ao gerar CSV" }`.

## Subir em produção (VPS)

```bash
# 1. clonar o repo e entrar na branch de release (main)
git clone <url-do-repo> brevly && cd brevly && git checkout main

# 2. copiar o .env do server e preencher
cp server/.env.example server/.env
#    (também atualize VITE_FRONTEND_URL para http://<IP-DO-VPS> — base das short URLs e CORS)

# 3. criar um .env na raiz com a senha do postgres (forte) e a URL pública da API
#    (o compose lê o .env da raiz para as variáveis interpoladas; é gitignored)
cat > .env <<'EOF'
POSTGRES_PASSWORD=SUA_SENHA_FORTE
VITE_BACKEND_URL=http://IP-DO-VPS:3333
VITE_FRONTEND_URL=http://IP-DO-VPS
EOF

# 4. subir os serviços (build + start)
docker compose -f docker-compose.prod.yml up -d --build

# 5. verificar o estado dos serviços (healthchecks: postgres, server e web)
docker compose -f docker-compose.prod.yml ps

# 6. acompanhar os logs do server
docker compose -f docker-compose.prod.yml logs -f server
```

As migrations rodam automaticamente no start do `server`: o comando do serviço executa `node dist/db/migrate.js` antes de `node dist/server.js`, então o `up` já cria as tabelas no Postgres sem passo manual.

O Postgres usa o volume nomeado `postgres_data` (`volumes: postgres_data` no compose), então os dados persistem entre `docker compose down` e `up`. Para atualizar a aplicação depois de um `git pull` (e rebuild das imagens), repita o passo 4 com `docker compose -f docker-compose.prod.yml up -d --build`.

## Fora de escopo (próximos passos sugeridos)

- Reverse proxy (Caddy/nginx) com TLS: hoje o `web` serve HTTP na porta 80 e a API fica exposta em `http://<IP-DO-VPS>:3333`; um proxy com TLS cobriria o frontend (porta 80) e a API (porta 3333).
- Deploy contínuo via CI: o processo atual é manual (clone, `.env`, `up -d --build`); um pipeline poderia automatizar build, teste e deploy após merge na `main`.

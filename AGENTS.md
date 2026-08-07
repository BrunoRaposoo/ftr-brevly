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
- `docker compose up -d` — sobe postgres (dev 5435, teste 5433)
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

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

## Branches
- `main` — produção (merge final, só após validação)
- `dev` — branch base de integração de todas as tasks
- `feat/tN-<nome>` — branch efêmera de uma task (criada da `dev`)

## Workflow por task
1. Garanta que a branch `dev` está atualizada: `git checkout dev && git pull`
2. Crie a branch da task a partir da `dev`: `git checkout -b feat/tN-<nome>`
3. TDD: escreva o teste, veja falhar, implemente, veja passar
4. Rode `npm test` + `npm run typecheck` (server e web)
5. Push da branch: `git push -u origin feat/tN-<nome>`
6. Abra um Pull Request da branch na `dev`
7. Após aprovação do PR, faça o merge na `dev`
8. Somente depois de testado e aprovado, inicie a próxima task

> Regra: uma nova task só começa após a anterior ter sido mergeada e validada na `dev`.

## Design System
- Tokens de cor, tipografia e componentes: `docs/design-system.md`
- Fontes: Open Sans (corpo) + Quicksand (logo) via Google Fonts
- Ícones: `@phosphor-icons/react`
- Assets SVG: `docs/assets.md` (caminho exato de cada arquivo)

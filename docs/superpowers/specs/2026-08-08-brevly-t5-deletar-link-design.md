# T5 — Deletar Link Design

> **Data:** 2026-08-08
> **Status:** Aprovado para implementação
> **Base:** `docs/superpowers/specs/2026-08-07-brevly-design.md` (Seções 5, 6, 7)

## 1. Objetivo

Permitir excluir um link encurtado: o usuário clica no botão de excluir (Trash) em um `LinkCard`, confirma a ação em um modal e o link é removido do banco e da listagem. Sem alteração de schema nem de design system além de uma variant nova no `Button`.

## 2. API — `DELETE /links/:id` (Server, TDD)

| Regra | Detalhe |
|---|---|
| Validação | `idSchema` (uuid, já existente em `server/src/lib/validation.ts`) → inválido `400 { error: "ID inválido" }` |
| Não encontrado | `404 { error: "Link não encontrado" }` |
| Sucesso | `204` (sem corpo) |

- Query: `db.delete(links).where(eq(links.id, parsed.data)).returning({ id })` — array vazio ⇒ 404.
- Rota adicionada em `server/src/routes/links.ts` (mesmo padrão das demais).

### Testes (`links.integration.test.ts`, banco `DATABASE_URL_TEST`)

- Deleta existente → `204` e row removida (verificar com `SELECT`).
- Id inexistente → `404`.
- Id não-UUID → `400`.

## 3. Web (TDD)

### `web/src/lib/api.ts` + `api.test.ts`

- `deleteLink(id: string): Promise<void>` — `DELETE /links/:id` sem body; `throw new Error("Falha ao excluir link")` em `!res.ok`.
- Teste no padrão existente (fetch mock): faz DELETE na URL correta; lança em non-ok.

### `web/src/hooks/useDeleteLink.ts` + `useDeleteLink.test.tsx`

- `useMutation<void, Error, string>`; `mutationFn: deleteLink`; `onSuccess` → `invalidateQueries({ queryKey: ["links"] })` (espelha `useCreateLink`).
- Teste: mutação chama `deleteLink(id)` e invalida a query `["links"]`.

### `web/src/components/ui/Button.tsx` — variant `danger`

- Nova variant `danger`: `bg #B12C4D`, texto branco, `hover` mais escuro (`#8F2343`), mesmo `h-12`/radius do primary.
- Exigência: as variants existentes (primary/secondary) permanecem intactas.

### `web/src/components/ui/Modal.tsx` + `Modal.test.tsx` (primitivo reutilizável)

- Props: `open: boolean`, `onClose: () => void`, `ariaLabel: string`, `children` — o conteúdo (título, ícone e ações) é renderizado pelo consumidor; `ConfirmDialog` monta o próprio header com o ícone `Warning` acima do título.
- Backdrop fixo escurecido + painel `bg-surface`, radius 8, padding 24–32, `max-w` ~400, centralizado.
- `role="dialog"` + `aria-modal`.
- **ESC** fecha; **clique no backdrop** fecha; foco inicial no primeiro elemento interativo.
- Renderiza apenas quando `open` (não montado quando fechado).
- Teste: abre quando `open`; fecha no ESC; fecha no clique do backdrop; `onClose` disparado.

### `web/src/components/ui/ConfirmDialog.tsx` + `ConfirmDialog.test.tsx`

- Constrói sobre `Modal`.
- Props: `open`, `title`, `message`, `confirmLabel`, `cancelLabel`, `isLoading`, `error`, `onConfirm`, `onCancel`.
- Layout: ícone `Warning` (Phosphor, ~32px, cor de erro `#B12C4D`) acima do título; `message` com o `shortUrl` do link a excluir.
- Botões: **Cancelar** (secondary) + **Excluir** (danger).
- `isLoading` → botão confirmar desabilitado com `Spinner`.
- `error` → mensagem de erro exibida acima dos botões (com `Warning`), modal permanece aberto.
- Teste: cancelar chama `onCancel` sem `onConfirm`; confirmar chama `onConfirm`; `isLoading` desabilita botão; `error` renderizado.

### `web/src/components/LinkCard.tsx` + `LinkCard.test.tsx`

- Trash `IconButton`: remover `disabled`; `onClick` → abre o `ConfirmDialog` com o `link` (título "Excluir link", mensagem com `shortUrl`).
- Estados no card: trash abre modal; confirmar chama `useDeleteLink().mutate(id)`; sucesso fecha modal (lista é invalidada); cancelar fecha sem excluir.
- Testes atualizados: trash habilitado e abre modal; confirmar exclui (mock de `useDeleteLink`); cancelar não exclui; loading desabilita o botão do modal.

> O teste atual `"keeps the delete button disabled (T5)"` (linha ~53) deve ser substituído.

## 4. Assets

Nenhum novo — ícone `Trash` e `Warning` vêm de `@phosphor-icons/react`.

## 5. Fora de escopo

`GET /links/export/csv` + R2 + Dockerfile produção (T6). `LinkCard` clicável (não requerido).

## 6. Branch

`feat/t5-deletar-link` criada de `dev`. TDD: teste → falha → implementa → passa. Verificar `npm test` + `npm run typecheck` em server e web. PR na `dev`.

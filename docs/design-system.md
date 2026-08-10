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

## Página Home / Links (frames `Links / Desktop` e `Links / Mobile`)
- **Fundo da página:** `#E4E6EC` (border-soft), não branco.
- **Logo:** alinhado à esquerda (desktop, `lg:pt-[88px]`, alinhado ao card esquerdo) / centrado (mobile, `pt-8`). Ícone 24px + Quicksand 700/19px.
- **Container:** max-w `980px` centrado. Cards lado a lado no desktop (gap 20px) / empilhados no mobile (gap 12px, paddings 12px).
- **Cards:** bg `#F9F9FB` (surface), radius 8, padding 32px desktop / 24px mobile.
  - "Novo link": 380px de largura.
  - "Meus links": 580px de largura. Header = título "Meus links" (Open Sans 700/18 #1F2025) + botão secundário "Exportar CSV" (ícone DownloadSimple, **desabilitado** — funcionalidade é escopo T6).
- **Títulos de seção:** Open Sans 700/18 `#1F2025` (`text-lg font-bold`).

## Linha de link (Row em "Meus links")
- Altura total **42px**, dividida por `divide-y` + gap 16px.
- Coluna esquerda (2 linhas):
  - Linha 1 — **short URL**: Open Sans 600, cor **primary `#2C46B1`** (blue-base), truncate.
  - Linha 2 — original URL: Open Sans 400/12 `#4D505C` (foreground-muted), truncate.
- Coluna direita (alinhada verticalmente, `items-center`): contador de acessos (Open Sans 400/12 `#74798B`, à esquerda dos botões) + IconButton copiar + IconButton excluir (desabilitado até T5). O contador e os botões compartilham o mesmo centro vertical da linha.
- Empty state: ícone Phosphor `Link` 40px `#CDCFD5` + texto uppercase 12px `#4D505C` centralizados no card.

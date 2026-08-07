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

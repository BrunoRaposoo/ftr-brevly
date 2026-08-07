# Assets — onde cada arquivo entra

| Asset | Origem | Caminho exato | Etapa |
|---|---|---|---|
| Logo ícone (`Subtract` 48×48) | Figma node `3132:454` (SVG) | `web/src/assets/logo.svg` | T1 |
| 404 illustration | Figma node `3132:458` (SVG) | `web/src/assets/not-found.svg` | T4 |
| Ícones Copy/Trash/Warning/DownloadSimple/Link | npm `@phosphor-icons/react` | — | T1+ |
| Fontes Open Sans + Quicksand | Google Fonts | `web/src/styles/fonts.css` | T1 |

Regra: sempre que um asset precisar ser gerado/baixado do Figma, o usuário é avisado no chat com o local e nome exatos de destino.

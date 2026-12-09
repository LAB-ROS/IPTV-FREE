# IPTV FREE — Player IPTV para Smart TV

Player IPTV em HTML5 puro, sem framework e sem build, feito para rodar em navegadores
antigos embutidos em Smart TVs (Samsung, LG, Multilaser etc.).

## Arquivos
- `index.html` — estrutura (tela `#setup` com lista de canais e tela `#playerScreen`)
- `style.css` — estilos
- `script.js` — toda a lógica, dentro de uma única IIFE com `"use strict"`
- `README.md` — documentação em português

## Regras do projeto (valem para todo agente)
1. **JavaScript ES5 apenas**: `var`, `function`, concatenação de strings, `XMLHttpRequest`.
   Proibido: `let`, `const`, arrow functions, template literals, `fetch`, `Promise`,
   `async/await`, classes, `Array.from`, `includes`, optional chaining, módulos ES.
2. **CSS simples**: evitar grid e recursos modernos; testar mentalmente em navegador antigo.
3. **Sem dependências e sem build**: abrir o `index.html` deve funcionar. A única lib
   externa é o `hls.js`, carregado sob demanda via CDN (`HLS_CDN_URLS`).
4. **Navegação por controle remoto**: setas, OK/Enter e Voltar (`KEY_BACK`) precisam
   continuar funcionando em qualquer tela. Todo elemento novo interativo deve entrar em
   `rebuildFocusables()`.
5. **Conteúdo**: o player só reproduz o que o usuário carrega. Manter a lista
   `BLOCKED_HOST_PATTERNS` (serviços com DRM/licenciamento) e não adicionar código para
   contornar DRM, paywall ou restrições de licença.
6. Textos da interface e comentários em português; manter o estilo atual.
7. Antes de dar uma tarefa por concluída: `node --check script.js` e revisão de
   compatibilidade (agente `@tv-compat`).

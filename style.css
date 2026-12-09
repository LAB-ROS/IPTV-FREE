  /* CSS bem simples, sem flexbox avancado nem grid, para maxima compatibilidade */
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%;
    height: 100%;
    background: #0a0a0a;
    color: #f2f2f2;
    font-family: Arial, Helvetica, sans-serif;
    overflow: hidden;
  }
  #app {
    width: 100%;
    height: 100%;
    position: relative;
  }

  /* Tela de configuracao (lista de canais + carregar playlist) */
  #setup {
    width: 100%;
    height: 100%;
    padding: 8px 12px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  #setup h1 {
    font-size: 20px;
    margin-bottom: 4px;
    color: #ffffff;
    flex-shrink: 0;
  }
  #setup .hint {
    font-size: 11px;
    color: #b3b3b3;
    margin-bottom: 4px;
    line-height: 1.2;
    display: none;
  }
  
  /* Área de controles compacta */
  #setup > .row:nth-of-type(1),
  #setup > .row:nth-of-type(2) {
    flex-shrink: 0;
  }
  
  #setup > .row:nth-of-type(2) {
    margin-bottom: 6px;
  }
  .row {
    margin-bottom: 4px;
    font-size: 12px;
  }
  .row label {
    display: block;
    font-size: 12px;
    margin-bottom: 2px;
    color: #dddddd;
  }
  .row input[type="text"], .row textarea {
    width: 100%;
    font-size: 12px;
    padding: 6px;
    border: 1px solid #444;
    border-radius: 3px;
    background: #1a1a1a;
    color: #fff;
  }
  .row textarea {
    height: 60px;
    resize: none;
    font-family: monospace;
  }
  .btn {
    display: inline-block;
    font-size: 12px;
    padding: 6px 12px;
    background: #2b6cb0;
    color: #fff;
    border: 1px solid transparent;
    border-radius: 3px;
    cursor: pointer;
    margin-right: 6px;
    margin-bottom: 4px;
  }
  .btn:focus, .btn.focused {
    border-color: #ffd166;
    outline: none;
    background: #3182ce;
  }

  #letterBar, .letter-filter {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 4px;
    margin-bottom: 8px;
  }
  .letter-btn {
    min-width: 36px;
    padding: 4px 8px;
    margin: 0;
    font-size: 12px;
    background: #2b6cb0;
    border: 1px solid transparent;
    border-radius: 3px;
  }
  /* Linha de pesquisa de canais (toggle pelo botao Pesquisar da barra) */
  #searchRow {
    margin-bottom: 8px;
    font-size: 12px;
  }
  #searchRow label {
    display: block;
    font-size: 12px;
    margin-bottom: 2px;
    color: #dddddd;
  }
  #channelSearch {
    width: 55%;
    font-size: 12px;
    padding: 6px;
    border: 1px solid #444;
    border-radius: 3px;
    background: #1a1a1a;
    color: #fff;
  }
  #channelSearch:focus {
    border-color: #ffd166;
    outline: none;
  }
  #searchInfo {
    color: #b3b3b3;
    font-size: 12px;
    margin-left: 6px;
  }
  .letter-btn.letter-active,
  .letter-btn.active {
    background: #f59e0b;
    border-color: #ffd166;
    color: #111;
  }
  .empty-state {
    padding: 16px;
    color: #b3b3b3;
    font-size: 20px;
  }
  /* Aviso de lista vazia nao e card: desfaz o float/tamanho de #channelList li */
  #channelList li.empty-state {
    float: none;
    width: auto;
    height: auto;
    margin: 0;
    padding: 16px;
    background: none;
    border: none;
    text-align: left;
  }

  #channelListWrap {
    margin-bottom: 0;
    background: rgba(15, 23, 42, 0.95);
    padding: 10px;
    border: 1px solid #1f2937;
    border-radius: 6px;
    flex: 1;
    min-height: 0; /* sem isto, itens flex nao encolhem abaixo do conteudo */
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  #channelListWrap h2 {
    font-size: 16px;
    margin-bottom: 6px;
    color: #ffffff;
  }
  #channelList {
    list-style: none;
    flex: 1;
    min-height: 0; /* rola por dentro em vez de crescer com todos os cards */
    overflow-y: auto;
    overflow-x: hidden;
    border: 1px solid #333;
    border-radius: 4px;
    padding: 6px;
  }
  /* Grade/catálogo: 5 cards por linha com float (sem CSS grid, p/ TVs antigas).
     Largura 17.8% + margens de 1% de cada lado = 5 colunas. A navegação por setas
     calcula as colunas na tela em script.js (getGridColumns), então se mudar
     esta largura, confira o comportamento do controle. */
  #channelList li {
    float: left;
    /* 17.8% + 2x1% de margem = 19.8% por card (99% na linha): evita que o
       arredondamento de subpixel empurre o 5o card para a linha de baixo */
    width: 17.8%;
    height: 158px;
    margin: 1%;
    padding: 8px 6px;
    background: #111827;
    border: 1px solid #262626;
    border-radius: 6px;
    color: #e6e6e6;
    cursor: pointer;
    text-align: center;
    overflow: hidden;
  }
  #channelList li.focused {
    background: #2b6cb0;
    color: #ffffff;
    border-color: #ffd166;
    outline: 3px solid #ffd166;
  }
  .channel-card-logo {
    height: 84px;
    line-height: 84px;
    margin-bottom: 6px;
    overflow: hidden;
  }
  .channel-card-img {
    max-width: 90%;
    max-height: 84px;
    width: auto;
    height: auto;
    vertical-align: middle;
    border-radius: 4px;
  }
  /* Sem logo (ou logo que falhou ao carregar): inicial do canal em destaque */
  .channel-card-placeholder {
    font-size: 36px;
    font-weight: bold;
    color: #ffd166;
  }
  .channel-card-name {
    font-size: 13px;
    line-height: 1.25;
    height: 34px;
    overflow: hidden;
    color: #e6e6e6;
  }
  #channelList li.focused .channel-card-name { color: #ffffff; }
  #status {
    display: none;
  }

  /* Tela do player */
  #playerScreen {
    width: 100%;
    height: 100%;
    display: none;
    background: #000;
    position: relative;
  }
  #video {
    width: 100%;
    height: 100%;
    background: #000;
  }
  #osd {
    position: absolute;
    left: 0;
    bottom: 0;
    width: 100%;
    padding: 18px 30px;
    background: rgba(0,0,0,0.65);
    font-size: 22px;
    color: #fff;
    display: none;
  }
  #helpBar {
    display: none;
  }
  /* Botoes de voltar/favorito (mouse): invisiveis e sem bloquear cliques no
     video ate o mouse chegar perto do canto superior esquerdo do player
     (classe .visible colocada pelo mousemove em script.js). */
  #btnBack, #btnFav {
    position: absolute;
    top: 14px;
    width: 56px;
    height: 48px;
    font-size: 28px;
    line-height: 1;
    color: #ffffff;
    background: rgba(0, 0, 0, 0.45);
    border: 1px solid rgba(255, 255, 255, 0.35);
    border-radius: 6px;
    cursor: pointer;
    opacity: 0;
    pointer-events: none; /* escondido: clique atravessa para o video */
    z-index: 5;
  }
  #btnBack { left: 14px; }
  #btnFav { left: 78px; } /* ao lado do voltar: 14 + 56 + 8 de folga */
  #btnBack.visible, #btnFav.visible {
    opacity: 0.9;
    pointer-events: auto;
  }
  #btnBack:hover, #btnBack:focus,
  #btnFav:hover, #btnFav:focus {
    opacity: 1;
    background: rgba(43, 108, 176, 0.9);
  }
  /* Canal atual esta nos favoritos: estrela dourada */
  #btnFav.fav-active {
    color: #ffd166;
    background: rgba(245, 158, 11, 0.85);
    border-color: #ffd166;
  }

  .channels-container {
    width: 100%;
    overflow: hidden; /* Clearfix para floats */
    margin-bottom: 0;
    flex: 1;
    min-height: 0;
    display: flex;
    gap: 10px;
  }

  /* A grade ocupa a largura toda (não há mais coluna de preview da logo,
     que agora aparece dentro de cada card). */
  .channels-column-full {
    float: none;
    width: 100%;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    /* contem o #channelListWrap (flex:1 dele so funciona se o pai for flex) */
    display: flex;
    flex-direction: column;
  }

  /* Fallback para navegadores sem suporte a flexbox */
  .channels-container::after {
    content: "";
    display: table;
    clear: both;
  }

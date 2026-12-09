(function () {
  "use strict";

  var STORAGE_KEY = "iptv_player_playlist_url";
  var channels = [];
  var focusIndex = -1;
  var focusables = []; // elementos focaveis na tela atual (setup)
  var video = document.getElementById("video");
  var setupScreen = document.getElementById("setup");
  var playerScreen = document.getElementById("playerScreen");
  var statusEl = document.getElementById("status");
  var channelListEl = document.getElementById("channelList");
  var letterBarEl = document.getElementById("letterBar");
  var loadedLogoCards = []; // cards com logo carregada no momento (memoria da TV)
  var osd = document.getElementById("osd");
  var helpBar = document.getElementById("helpBar");
  var btnBack = document.getElementById("btnBack"); // voltar do mouse, no player
  var btnFav = document.getElementById("btnFav"); // favorito do mouse, no player
  var hlsInstance = null;
  var currentFilterLetter = null; // null = "Todos"; senao "A".."Z", "0-9", "#", FAV_FILTER ou SEARCH_FILTER
  var FAV_FILTER = "FAV"; // filtro especial da barra de letras (nao colide com A-Z/0-9/#)
  var SEARCH_FILTER = "SEARCH"; // filtro de pesquisa por nome (botao apos Favoritos)
  var FOLD_MAP = { // acentos -> letra sem acento (usado por foldSearchText)
    "à": "a", "á": "a", "â": "a", "ã": "a", "ä": "a",
    "è": "e", "é": "e", "ê": "e", "ë": "e",
    "ì": "i", "í": "i", "î": "i", "ï": "i",
    "ò": "o", "ó": "o", "ô": "o", "õ": "o", "ö": "o",
    "ù": "u", "ú": "u", "û": "u", "ü": "u",
    "ç": "c", "ñ": "n"
  };
  var currentSearchQuery = ""; // texto atual da pesquisa (ja sem espacos nas pontas)
  var searchRowEl = document.getElementById("searchRow");
  var searchInputEl = document.getElementById("channelSearch");
  var searchInfoEl = document.getElementById("searchInfo");

  // ---------- Favoritos (persistidos por URL em localStorage) ----------
  var FAVORITES_KEY = "iptv_player_favorites";
  var favorites = []; // URLs dos canais favoritos
  try {
    var savedFavs = localStorage.getItem(FAVORITES_KEY);
    if (savedFavs) {
      var parsedFavs = JSON.parse(savedFavs);
      if (parsedFavs && typeof parsedFavs.push === "function") { favorites = parsedFavs; }
    }
  } catch (e) { favorites = []; }

  function isFavorite(url) {
    for (var i = 0; i < favorites.length; i++) {
      if (favorites[i] === url) { return true; }
    }
    return false;
  }

  function saveFavorites() {
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites)); } catch (e) {}
  }

  /**
   * Adiciona/remove o canal dos favoritos e atualiza o botao estrela do player.
   * @param {number} index Indice do canal na lista `channels`.
   */
  function toggleFavorite(index) {
    var ch = channels[index];
    if (!ch) { return; }
    var found = -1;
    for (var i = 0; i < favorites.length; i++) {
      if (favorites[i] === ch.url) { found = i; break; }
    }
    if (found >= 0) { favorites.splice(found, 1); }
    else { favorites.push(ch.url); }
    saveFavorites();
    updateFavButton();
    // A grade so e re-renderizada no filtro de favoritos ao voltar a lista
    // (backToList): renderizar com a tela oculta zeraria o focusIndex.
  }

  /**
   * Reflete no botao estrela se o canal atual (player) e favorito ou nao.
   */
  function updateFavButton() {
    if (!btnFav) { return; }
    var fav = currentChannelIndex >= 0 && channels[currentChannelIndex] &&
              isFavorite(channels[currentChannelIndex].url);
    btnFav.textContent = fav ? "\u2605" : "\u2606"; // estrela cheia / vazia
    btnFav.setAttribute("title", fav ? "Remover dos favoritos" : "Adicionar aos favoritos");
    btnFav.setAttribute("aria-label", fav ? "Remover dos favoritos" : "Adicionar aos favoritos");
    btnFav.className = btnFav.className.replace(/\s*fav-active/g, "") + (fav ? " fav-active" : "");
  }

  // ---------- Pesquisa de canais por nome ----------
  /**
   * Normaliza texto para comparar na pesquisa: minusculas e sem acentos
   * (mapa manual, sem String.normalize, para funcionar em TVs antigas).
   * @param {string} text Texto a normalizar.
   * @returns {string} Texto normalizado.
   */
  function foldSearchText(text) {
    return String(text || "").toLowerCase().replace(/[àáâãäèéêëìíîïòóôõöùúûüçñ]/g, function (ch) {
      return FOLD_MAP[ch] || ch;
    });
  }

  /**
   * Le o campo de pesquisa, ativa o filtro de pesquisa e re-renderiza a grade.
   * O elemento do campo nao e destruido na renderizacao, entao o foco de quem
   * esta digitando e preservado (rebuildFocusables reconhece o mesmo elemento).
   */
  function applySearch() {
    // com o player aberto, nao renderiza a grade oculta (zeraria o foco);
    // a busca pendente e re-aplicada ao voltar (backToList)
    if (playerScreen.style.display === "block") { return; }
    currentSearchQuery = searchInputEl ? searchInputEl.value.replace(/^\s+|\s+$/g, "") : "";
    currentFilterLetter = SEARCH_FILTER;
    renderChannelList();
  }

  /**
   * Abre a linha de pesquisa, ativa o filtro e joga o foco para o campo.
   */
  function openSearch() {
    if (searchRowEl) { searchRowEl.style.display = "block"; }
    currentFilterLetter = SEARCH_FILTER;
    currentSearchQuery = searchInputEl ? searchInputEl.value.replace(/^\s+|\s+$/g, "") : "";
    renderChannelList();
    focusSearchInput();
  }

  /**
   * Esconde a linha de pesquisa e limpa o texto (usado ao sair do modo busca).
   */
  function closeSearch() {
    if (searchTimer) { clearTimeout(searchTimer); searchTimer = null; } // debounce pendente nao reativa a busca
    currentSearchQuery = "";
    if (searchInputEl) { searchInputEl.value = ""; }
    if (searchRowEl) { searchRowEl.style.display = "none"; }
    if (searchInfoEl) { searchInfoEl.textContent = ""; }
  }

  function focusSearchInput() {
    if (!searchInputEl) { return; }
    try { searchInputEl.focus(); } catch (e) {}
    syncFocusIndexFromActive();
    applyFocusClass();
  }

  /**
   * Atualiza a mensagem de status exibida na interface.
   * @param {string} msg Texto a ser exibido; limpa a mensagem quando vazio.
   */
  function setStatus(msg) {
    statusEl.textContent = msg || "";
  }

  // ---------- Parser de M3U simples (sem dependencias) ----------
  /**
   * Converte o texto de uma playlist M3U em um array de canais.
   * Extrai nome, URL e logo (tvg-logo) de cada canal.
   * @param {string} text Conteudo M3U completo.
   * @returns {Array<{name:string,url:string,logo:string}>} Lista de canais com logo.
   */
  function parseM3U(text) {
    var lines = text.split(/\r?\n/);
    var list = [];
    var currentName = null;
    var currentLogo = null;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line) { continue; }
      line = line.replace(/^\s+|\s+$/g, "");
      if (line.indexOf("#EXTINF") === 0) {
        // Extrai o nome (após a última vírgula)
        var commaIdx = line.lastIndexOf(",");
        currentName = commaIdx >= 0 ? line.substring(commaIdx + 1) : "Canal";
        
        // Extrai a logo (tvg-logo="URL")
        var logoMatch = line.match(/tvg-logo="([^"]+)"/);
        currentLogo = logoMatch ? logoMatch[1] : null;
      } else if (line.indexOf("#") === 0) {
        // outras tags M3U (ignoradas)
        continue;
      } else {
        // linha de URL
        list.push({
          name: currentName || line,
          url: line,
          logo: currentLogo
        });
        currentName = null;
        currentLogo = null;
      }
    }
    return list;
  }

  // ---------- Navegacao por letra ----------
  /**
   * Retorna o grupo de filtro correspondente ao primeiro caracter do nome.
   * Letras A-Z retornam a mesma letra, digitos retornam "0-9" e outros caracteres retornam "#".
   * @param {string} name Nome do canal.
   * @returns {string} Grupo de letra para filtragem.
   */
  function getLetterGroup(name) {
    if (!name) { return "#"; }
    var trimmed = name.replace(/^\s+/, "");
    var ch = trimmed.charAt(0).toUpperCase();
    if (ch >= "A" && ch <= "Z") { return ch; }
    if (ch >= "0" && ch <= "9") { return "0-9"; }
    return "#";
  }

  /**
   * Calcula os grupos de letra presentes na lista de canais.
   * Garante ordem alfabética e coloca "0-9" antes de "#".
   * @param {Array<{name:string}>} list Lista de canais.
   * @returns {string[]} Letras/agrupamentos disponíveis.
   */
  function computeLetterGroups(list) {
    var seen = {};
    var letters = [];
    for (var i = 0; i < list.length; i++) {
      var g = getLetterGroup(list[i].name);
      if (!seen[g]) { seen[g] = true; letters.push(g); }
    }
    letters.sort(function (a, b) {
      if (a === b) { return 0; }
      if (a === "#") { return 1; }
      if (b === "#") { return -1; }
      if (a === "0-9") { return 1; }
      if (b === "0-9") { return -1; }
      return a < b ? -1 : 1;
    });
    return letters;
  }

  /**
   * Define a letra de filtro ativa e atualiza a lista de canais exibida.
   * @param {string|null} letter Letra selecionada, ou null para mostrar todos.
   */
  function selectLetter(letter) {
    currentFilterLetter = letter;
    if (letter !== SEARCH_FILTER) { closeSearch(); }
    renderChannelList();
  }

  /**
   * Cria dinamicamente os botões de filtragem por letra na barra de letras.
   * Inclui o botão "Todos" e os botões para as letras presentes na playlist.
   */
  function renderLetterBar() {
    var letters = computeLetterGroups(channels);
    letterBarEl.innerHTML = "";

    var allBtn = document.createElement("button");
    allBtn.className = "btn letter-btn" + (currentFilterLetter === null ? " letter-active" : "");
    allBtn.textContent = "Todos";
    allBtn.setAttribute("tabindex", "0");
    allBtn.addEventListener("click", function () { selectLetter(null); });
    letterBarEl.appendChild(allBtn);

    // Favoritos logo apos "Todos" (e antes da letra "A")
    var favBtn = document.createElement("button");
    favBtn.className = "btn letter-btn" + (currentFilterLetter === FAV_FILTER ? " letter-active" : "");
    favBtn.textContent = "\u2605 Favoritos";
    favBtn.setAttribute("tabindex", "0");
    favBtn.addEventListener("click", function () { selectLetter(FAV_FILTER); });
    letterBarEl.appendChild(favBtn);

    // Pesquisar logo apos "Favoritos" (e antes da letra "A")
    var searchBtn = document.createElement("button");
    searchBtn.className = "btn letter-btn" + (currentFilterLetter === SEARCH_FILTER ? " letter-active" : "");
    searchBtn.textContent = "Pesquisar";
    searchBtn.setAttribute("tabindex", "0");
    searchBtn.addEventListener("click", function () { openSearch(); });
    letterBarEl.appendChild(searchBtn);

    for (var i = 0; i < letters.length; i++) {
      (function (letter) {
        var btn = document.createElement("button");
        btn.className = "btn letter-btn" + (currentFilterLetter === letter ? " letter-active" : "");
        btn.textContent = letter;
        btn.setAttribute("tabindex", "0");
        btn.addEventListener("click", function () { selectLetter(letter); });
        letterBarEl.appendChild(btn);
      })(letters[i]);
    }
  }

  /**
   * Atualiza a exibição da logo do canal na coluna ao lado.
   * @param {number} index Índice do canal na lista `channels`.
   */
  function updateChannelLogo(index) {
    var ch = channels[index];
    if (!ch) { return; }
    var logoImg = document.getElementById("logoImage");
    var logoPlaceholder = document.getElementById("logoPlaceholder");
    // Sem o painel lateral de preview (a logo agora fica no card da grade),
    // esta função só serve para quem ainda tiver esse painel no HTML.
    if (!logoImg || !logoPlaceholder) { return; }
    if (ch.logo) {
      logoImg.src = ch.logo;
      logoImg.style.display = "block";
      logoPlaceholder.style.display = "none";
    } else {
      logoImg.style.display = "none";
      logoPlaceholder.textContent = ch.name + " (sem logo)";
      logoPlaceholder.style.display = "block";
    }
  }

  /**
   * Renderiza a lista de canais filtrada de acordo com a letra selecionada.
   * Também atualiza a barra de letras antes de mostrar os canais.
   */
  function renderChannelList() {
    renderLetterBar();
    channelListEl.innerHTML = "";
    loadedLogoCards = []; // cards antigos foram destruidos junto com o innerHTML
    var firstFilteredIndex = -1;
    var filteredCount = 0;
    var renderedCount = 0;
    var SEARCH_MAX_CARDS = 300; // teto de cards da pesquisa (termo amplo casa milhares)
    var foldedQuery = (currentFilterLetter === SEARCH_FILTER) ? foldSearchText(currentSearchQuery) : "";
    for (var i = 0; i < channels.length; i++) {
      if (currentFilterLetter === FAV_FILTER) {
        if (!isFavorite(channels[i].url)) { continue; }
      } else if (currentFilterLetter === SEARCH_FILTER) {
        if (!foldedQuery) { continue; }
        // nome dobrado cacheado no objeto do canal (nova playlist = objetos novos)
        var foldedName = channels[i]._foldedName;
        if (!foldedName) {
          foldedName = foldSearchText(channels[i].name);
          channels[i]._foldedName = foldedName;
        }
        if (foldedName.indexOf(foldedQuery) === -1) { continue; }
      } else if (currentFilterLetter !== null && getLetterGroup(channels[i].name) !== currentFilterLetter) {
        continue;
      }
      filteredCount++;
      if (firstFilteredIndex === -1) { firstFilteredIndex = i; }
      if (currentFilterLetter === SEARCH_FILTER && renderedCount >= SEARCH_MAX_CARDS) {
        // passou do teto: nao cria mais cards nem varre o resto da lista
        // (a contagem exibida e apenas "mais de 300")
        if (filteredCount > SEARCH_MAX_CARDS) { break; }
        continue;
      }
      renderedCount++;
      var li = document.createElement("li");
      li.setAttribute("data-index", i);
      li.setAttribute("tabindex", "0");
      li.setAttribute("title", channels[i].name);

      // Card do catálogo: logo (ou inicial, se não houver/falhar) + nome abaixo.
      // Montado com createElement/textContent (sem innerHTML com dados da playlist).
      var logoBox = document.createElement("div");
      logoBox.className = "channel-card-logo";
      var trimmedName = channels[i].name.replace(/^\s+/, "");
      var placeholder = document.createElement("span");
      placeholder.className = "channel-card-placeholder";
      placeholder.textContent = trimmedName ? trimmedName.charAt(0).toUpperCase() : "?";
      logoBox.appendChild(placeholder);
      if (channels[i].logo) {
        var img = document.createElement("img");
        img.className = "channel-card-img";
        img.setAttribute("alt", "");
        // NAO atribui o src aqui: TVs antigas ignoram loading=lazy e
        // baixariam centenas de logos de uma vez (memoria/rede). O src so
        // e colocado em loadCardLogo(), para cards visiveis ou focados;
        // ate la o card mostra a inicial. onerror/onload antes do src.
        // Nada de atributo loading=lazy aqui: com a img em display:none ate
        // carregar, o navegador adia imagens lazy para sempre (deadlock).
        img.style.display = "none";
        img.setAttribute("data-logo-src", channels[i].logo);
        // onload/onerror ficam em loadCardLogo(): la a img e local do elemento.
        // Se fossem definidos aqui, o var do loop faria o onload de todos os
        // cards valer so para a ultima img criada (as outras nunca apareciam).
        logoBox.appendChild(img);
        li.setAttribute("data-has-logo", "1");
      }
      li.appendChild(logoBox);

      var nameEl = document.createElement("div");
      nameEl.className = "channel-card-name";
      nameEl.textContent = channels[i].name;
      li.appendChild(nameEl);

      (function (idx, el) {
        el.addEventListener("click", function () { playChannel(idx); });
        el.addEventListener("focus", function () { syncFocusIndexFromActive(); loadCardLogo(el); updateChannelLogo(idx); });
        el.addEventListener("mouseover", function () { loadCardLogo(el); updateChannelLogo(idx); });
      })(i, li);
      channelListEl.appendChild(li);
    }
    if (searchInfoEl) {
      if (currentFilterLetter === SEARCH_FILTER && foldedQuery) {
        searchInfoEl.textContent = (filteredCount > SEARCH_MAX_CARDS)
          ? "Mais de " + SEARCH_MAX_CARDS + " canais encontrados -- refine a pesquisa"
          : filteredCount + " canal(is) encontrado(s)";
      } else {
        searchInfoEl.textContent = "";
      }
    }
    if (firstFilteredIndex === -1) {
      // lista vazia (ex.: favoritos ainda sem nenhum canal): aviso sem foco.
      // Sem data-index/tabindex: rebuildFocusables so coleta li[data-index].
      var emptyLi = document.createElement("li");
      emptyLi.className = "empty-state";
      if (currentFilterLetter === FAV_FILTER) {
        emptyLi.textContent = "Nenhum favorito ainda. Abra um canal e clique na estrela ao lado do botao de voltar para adiciona-lo aqui.";
      } else if (currentFilterLetter === SEARCH_FILTER && !foldedQuery) {
        emptyLi.textContent = "Digite o nome do canal no campo de pesquisa acima.";
      } else if (currentFilterLetter === SEARCH_FILTER) {
        emptyLi.textContent = "Nenhum canal encontrado para \"" + currentSearchQuery + "\".";
      } else {
        emptyLi.textContent = "Nenhum canal nesta lista.";
      }
      channelListEl.appendChild(emptyLi);
    }
    rebuildFocusables();
    syncVisibleCardLogos();
    if (firstFilteredIndex !== -1) {
      updateChannelLogo(firstFilteredIndex);
    }
  }

  /**
   * Coloca o src da logo de um card, se ela ainda nao foi carregada.
   * Marca data-logo-loaded e registra em loadedLogoCards; o data-logo-src fica
   * guardado para recarregar depois que unloadCardLogo liberar a memoria.
   * @param {HTMLElement} li Card do canal (li com data-has-logo).
   */
  function loadCardLogo(li) {
    if (!li || !li.getAttribute || li.getAttribute("data-has-logo") !== "1") { return; }
    if (li.getAttribute("data-logo-loaded") === "1") { return; } // ja esta na memoria
    var imgs = li.getElementsByTagName("img");
    if (imgs.length === 0) { return; }
    var img = imgs[0];
    var src = img.getAttribute("data-logo-src");
    if (!src) { return; }
    // handlers locais DESTE elemento (sem closure sobre var de loop):
    // carregou -> mostra a img e esconde a inicial; falhou -> mantem a inicial
    var spans = li.getElementsByTagName("span");
    var placeholder = spans.length > 0 ? spans[0] : null;
    img.onerror = function () {
      img.style.display = "none";
      if (placeholder) { placeholder.style.display = "block"; }
    };
    img.onload = function () {
      img.style.display = "";
      if (placeholder) { placeholder.style.display = "none"; }
    };
    // Mantem data-logo-src (unloadCardLogo precisa dele para recarregar) e
    // marca o card como carregado; syncVisibleCardLogos descarrega fora da tela.
    li.setAttribute("data-logo-loaded", "1");
    loadedLogoCards.push(li);
    img.src = src;
  }

  /**
   * Libera a memoria da logo de um card que saiu da area visivel: tira o src
   * (o navegador descarta o bitmap decodificado) e volta a mostrar a inicial.
   * O data-logo-src continua no elemento para recarregar ao voltar a tela.
   * @param {HTMLElement} li Card do canal.
   */
  function unloadCardLogo(li) {
    if (!li || !li.getAttribute || li.getAttribute("data-logo-loaded") !== "1") { return; }
    li.removeAttribute("data-logo-loaded");
    var imgs = li.getElementsByTagName("img");
    if (imgs.length === 0) { return; }
    var img = imgs[0];
    img.onload = null; // antes de tirar o src, para nao disparar handlers
    img.onerror = null;
    img.removeAttribute("src");
    img.style.display = "none";
    var spans = li.getElementsByTagName("span");
    if (spans.length > 0) { spans[0].style.display = ""; }
  }

  /**
   * Mantem carregadas SOMENTE as logos dos cards atualmente visiveis.
   * TVs antigas tem memoria limitada: card que sai da tela tem o src removido
   * (unloadCardLogo libera o bitmap) e os que entraram sao carregados.
   * Chamada apos renderizar e a cada scroll/resize da grade.
   */
  function syncVisibleCardLogos() {
    if (!channelListEl.getBoundingClientRect) { return; }
    var listRect = channelListEl.getBoundingClientRect();
    // grade oculta (player aberto): rect zerado, nada a sincronizar agora
    if (listRect.bottom === listRect.top) { return; }

    // 1) descarrega as logos ja carregadas que nao estao mais visiveis
    for (var j = loadedLogoCards.length - 1; j >= 0; j--) {
      var loadedLi = loadedLogoCards[j];
      var loadedRect = loadedLi.getBoundingClientRect ? loadedLi.getBoundingClientRect() : null;
      var stillVisible = loadedRect && loadedRect.bottom > listRect.top && loadedRect.top < listRect.bottom;
      if (!stillVisible) {
        unloadCardLogo(loadedLi);
        loadedLogoCards.splice(j, 1);
      }
    }

    // 2) carrega as pendentes que estao visiveis agora (cards em ordem na grade)
    var items = channelListEl.children;
    for (var i = 0; i < items.length; i++) {
      if (items[i].getAttribute("data-has-logo") !== "1") { continue; }
      if (items[i].getAttribute("data-logo-loaded") === "1") { continue; }
      var rect = items[i].getBoundingClientRect();
      if (rect.top >= listRect.bottom) { break; } // em ordem: o resto esta abaixo
      if (rect.bottom > listRect.top) {
        loadCardLogo(items[i]);
      }
    }
  }

  // Ao rolar a grade, sincroniza quais logos ficam carregadas.
  channelListEl.addEventListener("scroll", function () { syncVisibleCardLogos(); });
  // Mudanca de resolucao/orientacao expoe/esconde cards sem scroll nem foco.
  window.addEventListener("resize", function () { syncVisibleCardLogos(); });

  // Dominios de servicos de streaming licenciados/comerciais que bloqueiam explicitamente
  // reproducao fora dos apps oficiais (via CORS restrito e/ou DRM). Nao adicionamos esses
  // links a lista de canais -- nao e um problema tecnico a "contornar", e uma restricao
  // proposital de licenciamento de conteudo.
  var BLOCKED_HOST_PATTERNS = [
    /(^|\.)pluto\.tv$/i,
    /(^|\.)tubitv\.com$/i,
    /(^|\.)plex\.tv$/i,
    /(^|\.)xumo\.com$/i,
    /(^|\.)therokuchannel\.roku\.com$/i,
    /(^|\.)sling\.com$/i,
    /(^|\.)fubo\.tv$/i,
    /(^|\.)philo\.com$/i,
    /(^|\.)hulu\.com$/i,
    /(^|\.)netflix\.com$/i,
    /(^|\.)disneyplus\.com$/i,
    /(^|\.)max\.com$/i,
    /(^|\.)peacocktv\.com$/i,
    /(^|\.)paramountplus\.com$/i,
    /(^|\.)primevideo\.com$/i,
    /(^|\.)crunchyroll\.com$/i,
    /(^|\.)globoplay\.globo\.com$/i
  ];

  function getHostname(url) {
    try {
      // new URL() e suficiente aqui: se a TV nao suportar, o catch abaixo lida com isso
      return new URL(url).hostname;
    } catch (e) {
      var m = url.match(/^https?:\/\/([^\/:]+)/i);
      return m ? m[1] : "";
    }
  }

  function isBlockedStreamingService(url) {
    var host = getHostname(url);
    if (!host) { return false; }
    for (var i = 0; i < BLOCKED_HOST_PATTERNS.length; i++) {
      if (BLOCKED_HOST_PATTERNS[i].test(host)) { return true; }
    }
    return false;
  }

  // Converte links do formato github.com/OWNER/REPO/raw|blob/BRANCH/PATH
  // (que nao enviam cabecalho CORS) para raw.githubusercontent.com (que envia).
  /**
   * Converte URLs de playlist do GitHub para raw.githubusercontent.com.
   * Isso aumenta a chance de funcionar com CORS em navegadores que exigem cabeçalhos permissivos.
   * @param {string} url URL da playlist no formato github.com.
   * @returns {string} URL convertida ou original se não for um repositório GitHub.
   */
  function normalizePlaylistUrl(url) {
    var re = /^https?:\/\/github\.com\/([^\/]+)\/([^\/]+)\/(?:raw|blob)\/(?:refs\/heads\/)?([^\/]+)\/(.+)$/i;
    var m = url.match(re);
    if (m) {
      return "https://raw.githubusercontent.com/" + m[1] + "/" + m[2] + "/" + m[3] + "/" + m[4];
    }
    return url;
  }

  /**
   * Filtra canais cuja URL pertence a serviços licenciados/comerciais bloqueados.
   * Retorna uma lista de canais permitidos e a contagem dos canais ignorados.
   * @param {Array<{name:string,url:string}>} list Lista de canais parseados.
   * @returns {{kept:Array, skipped:number}} Resultado com canais mantidos e ignorados.
   */
  function filterBlockedChannels(list) {
    var kept = [];
    var skipped = 0;
    for (var i = 0; i < list.length; i++) {
      if (isBlockedStreamingService(list[i].url)) {
        skipped++;
      } else {
        kept.push(list[i]);
      }
    }
    return { kept: kept, skipped: skipped };
  }

  // Ao trocar toda a lista de canais (playlist nova), comeca o filtro ja na primeira
  // letra disponivel em vez de "Todos" -- evita renderizar milhares de itens de uma
  // vez soh em listas grandes (como a padrao do iptv-org), o que travaria TVs antigas.
  /**
   * Seleciona automaticamente a primeira letra disponível ao carregar uma nova playlist.
   * Isso evita renderizar todos os canais de uma lista muito grande imediatamente.
   */
  function resetFilterForNewList() {
    var letters = computeLetterGroups(channels);
    currentFilterLetter = letters.length > 0 ? letters[0] : null;
    selectLetter(currentFilterLetter);
  }

  /**
   * Tenta carregar a playlist M3U a partir de uma URL.
   * Se a leitura falhar por CORS ou erro de rede, faz fallback para adicionar a URL como canal único.
   * @param {string} rawUrl URL informada pelo usuário.
   */
  function loadFromUrl(rawUrl) {
    if (!rawUrl) { setStatus("Informe uma URL valida."); return; }
    var url = normalizePlaylistUrl(rawUrl);
    if (url !== rawUrl) {
      setStatus("Link do GitHub convertido automaticamente para um formato compativel com CORS...");
    } else {
      setStatus("Carregando playlist...");
    }
    var fallbackDone = false;
    function fallbackToSingleChannel(msg) {
      if (fallbackDone) { return; } // evita duplicar o canal se onerror e onreadystatechange dispararem juntos
      fallbackDone = true;
      setStatus(msg);
      addSingleChannel(rawUrl);
    }
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState === 4) {
        if (xhr.status === 200 && xhr.responseText) {
          var parsed = parseM3U(xhr.responseText);
          var filtered = filterBlockedChannels(parsed);
          channels = filtered.kept;
          resetFilterForNewList();
          if (channels.length === 0 && filtered.skipped === 0) {
            setStatus("Nenhum canal encontrado nessa playlist.");
          } else {
            var msg = channels.length + " canal(is) carregado(s).";
            if (filtered.skipped > 0) {
              msg += " " + filtered.skipped + " canal(is) de servicos de streaming licenciado foram ignorados automaticamente (ex.: Pluto TV, Tubi).";
            }
            setStatus(msg);
            try { localStorage.setItem(STORAGE_KEY, rawUrl); } catch (e) {}
          }
          renderChannelList();
        } else {
          fallbackToSingleChannel("Nao foi possivel ler o conteudo dessa URL (status " + xhr.status + ", provavel bloqueio de CORS individual desse servidor). Adicionando automaticamente como canal unico, sem leitura do conteudo...");
        }
      }
    };
    xhr.onerror = function () {
      fallbackToSingleChannel("Erro de rede ao buscar a playlist (bloqueio de CORS/redirecionamento desse servidor especifico). Adicionando automaticamente como canal unico, sem leitura do conteudo...");
    };
    xhr.send();
  }

  // Adiciona a URL diretamente como um canal, SEM tentar ler/parsear o conteudo remoto.
  // Util quando a URL e o proprio stream (ou um encurtador que redireciona para ele),
  // e o servidor nao libera CORS para leitura via JavaScript -- mas a reproducao nativa
  // via <video> nao depende de CORS, entao isso continua funcionando.
  /**
   * Adiciona uma URL direta como canal na lista, sem tentar carregar ou parsear a playlist.
   * @param {string} rawUrl URL do stream ou playlist que sera tratada como canal unico.
   */
  function addSingleChannel(rawUrl) {
    if (!rawUrl) { setStatus("Informe uma URL valida."); return; }
    if (isBlockedStreamingService(rawUrl)) {
      setStatus("Este link pertence a um servico de streaming licenciado (ex.: Pluto TV, Tubi, etc.) que bloqueia intencionalmente reproducao fora do app oficial. Nao foi adicionado a lista.");
      return;
    }
    var url = normalizePlaylistUrl(rawUrl);
    channels.push({ name: "Canal " + (channels.length + 1) + " (URL direta)", url: url });
    renderChannelList();
    setStatus("Canal adicionado sem leitura do conteudo remoto. Selecione-o na lista abaixo para reproduzir. " +
      "Obs.: se o navegador precisar cair para o hls.js (sem HLS nativo), o servidor do stream ainda " +
      "precisara liberar CORS para os segmentos de video -- isso depende do provedor, nao do player.");
    try { localStorage.setItem(STORAGE_KEY, rawUrl); } catch (e) {}
  }

  /**
   * Carrega uma playlist M3U a partir do texto colado pelo usuario.
   * Parseia o conteudo, filtra canais bloqueados e exibe a lista de canais.
   * @param {string} text Conteudo bruto da playlist M3U.
   */
  function loadFromText(text) {
    if (!text || text.replace(/\s/g, "") === "") {
      setStatus("Cole o conteudo da playlist antes de carregar.");
      return;
    }
    var parsed = parseM3U(text);
    var filtered = filterBlockedChannels(parsed);
    channels = filtered.kept;
    resetFilterForNewList();
    if (channels.length === 0 && filtered.skipped === 0) {
      setStatus("Nenhum canal reconhecido no texto colado.");
    } else {
      var msg = channels.length + " canal(is) carregado(s).";
      if (filtered.skipped > 0) {
        msg += " " + filtered.skipped + " canal(is) de servicos de streaming licenciado foram ignorados automaticamente (ex.: Pluto TV, Tubi).";
      }
      setStatus(msg);
    }
    renderChannelList();
  }

  // Lista de exemplo com streams de teste publicos (uso livre para testes)
  /**
   * Carrega uma playlist de exemplo com streams públicos de teste.
   * Usa duas URLs conhecidas para demonstrar o funcionamento do player.
   */
  function loadDemo() {
    var demo = "#EXTM3U\n" +
      "#EXTINF:-1,Demo - Big Buck Bunny (HLS)\n" +
      "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8\n" +
      "#EXTINF:-1,Demo - Apple Basic Stream\n" +
      "https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8\n";
    loadFromText(demo);
    setStatus("Lista de exemplo carregada (streams publicos de teste).");
  }

  // ---------- Reproducao ----------
  var currentChannelIndex = -1;

  /**
   * Alterna da tela de lista para a tela de player e inicia reproducao do canal selecionado.
   * @param {number} index Indice do canal na lista `channels`.
   */
  function playChannel(index) {
    var ch = channels[index];
    if (!ch) { return; }
    currentChannelIndex = index;
    setupScreen.style.display = "none";
    playerScreen.style.display = "block";
    helpBar.style.display = "block";
    hideBackButton();
    updateFavButton();
    showOsd(ch.name);
    startPlayback(ch.url);
  }

  /**
   * Troca para o proximo/anterior canal da lista completa, sem sair da tela de player.
   * @param {number} delta +1 para o proximo canal, -1 para o anterior.
   */
  function changeChannel(delta) {
    if (channels.length === 0 || currentChannelIndex === -1) { return; }
    var newIndex = currentChannelIndex + delta;
    if (newIndex < 0) { newIndex = 0; }
    if (newIndex > channels.length - 1) { newIndex = channels.length - 1; }
    if (newIndex === currentChannelIndex) { return; }
    playChannel(newIndex);
  }

  var VOLUME_STEP = 0.1;

  /**
   * Ajusta o volume do video em incrementos, exibindo o novo nivel no OSD.
   * @param {number} delta Variacao do volume, de -1 a 1 (ex.: +-0.1).
   */
  function changeVolume(delta) {
    var vol = video.volume;
    if (video.muted) { video.muted = false; vol = 0; }
    vol = vol + delta;
    if (vol < 0) { vol = 0; }
    if (vol > 1) { vol = 1; }
    video.volume = vol;
    showOsd("Volume: " + Math.round(vol * 100) + "%");
  }

  /**
   * Limpa e destroi a instancia atual do hls.js, se existir.
   */
  function destroyHls() {
    if (hlsInstance) {
      try { hlsInstance.destroy(); } catch (e) {}
      hlsInstance = null;
    }
  }

  // Toca o video tratando o bloqueio de autoplay dos navegadores:
  // tenta com som; se for rejeitado, tenta mudo e avisa o usuario.
  /**
   * Tenta iniciar a reproducao do video e trata bloqueios de autoplay.
   * Em caso de bloqueio, silencia o video e tenta novamente, avisando o usuario.
   */
  function safePlay() {
    var p;
    try { p = video.play(); } catch (e) { p = null; }
    if (p && typeof p.then === "function") {
      p.catch(function () {
        if (!video.muted) {
          video.muted = true;
          showOsd("Som desativado pelo navegador. Pressione OK ou toque na tela para reativar o som.");
          var retry = video.play();
          if (retry && retry.catch) {
            retry.catch(function () {
              setStatus("O navegador bloqueou a reproducao automatica. Use o botao de play do proprio video.");
            });
          }
          armUnmuteOnInteraction();
        }
      });
    }
  }

  var unmuteArmed = false;
  /**
   * Arma um evento para remover o mute quando o usuario interagir novamente.
   * Isso melhora a experiencia depois que o autoplay for bloqueado e o video for silenciado.
   */
  function armUnmuteOnInteraction() {
    if (unmuteArmed) { return; }
    unmuteArmed = true;
    var unmute = function () {
      video.muted = false;
      unmuteArmed = false;
      document.removeEventListener("keydown", unmute);
      document.removeEventListener("click", unmute);
    };
    document.addEventListener("keydown", unmute);
    document.addEventListener("click", unmute);
  }

  // Carregamento do hls.js com fila de espera (evita tentar usar Hls antes do script terminar de carregar)
  var hlsLibStatus = "idle"; // idle | loading | ready | failed
  var hlsReadyQueue = [];

  // Alguns navegadores de Smart TV / apps hibridos ja trazem uma versao do hls.js
  // pre-carregada globalmente (window.Hls). Checamos isso primeiro, antes de tentar
  // baixar qualquer coisa da internet -- importante para TVs com acesso limitado a CDNs externos.
  /**
   * Verifica se o navegador/jogador ja possui hls.js embutido.
   * @returns {boolean} true se window.Hls estiver disponivel e suportado.
   */
  function hasBuiltInHls() {
    return !!(window.Hls && window.Hls.isSupported);
  }

  // Varios CDNs de fallback: uma TV antiga pode ter DNS/certificado que falha
  // com um CDN especifico mas funciona com outro.
  var HLS_CDN_URLS = [
    "https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.13/hls.min.js",
    "https://cdn.jsdelivr.net/npm/hls.js@1.5.13/dist/hls.min.js",
    "https://unpkg.com/hls.js@1.5.13/dist/hls.min.js"
  ];

  /**
   * Carrega um script externo de forma assíncrona e notifica quando termina.
   * Usa timeout para tratar falhas de rede ou CDN indisponível.
   * @param {string} src URL do script a ser carregado.
   * @param {function(boolean)} onDone Callback chamado com true em caso de sucesso.
   */
  function tryLoadScript(src, onDone) {
    var settled = false;
    var script = document.createElement("script");
    script.src = src;
    script.async = true;
    var timer = setTimeout(function () {
      if (!settled) { settled = true; onDone(false); }
    }, 8000);
    script.onload = function () {
      if (settled) { return; }
      settled = true;
      clearTimeout(timer);
      onDone(true);
    };
    script.onerror = function () {
      if (settled) { return; }
      settled = true;
      clearTimeout(timer);
      onDone(false);
    };
    document.head.appendChild(script);
  }

  /**
   * Resolve a fila de callbacks esperando o carregamento do hls.js.
   * @param {boolean} ok Indica se o hls.js foi carregado com sucesso.
   */
  function resolveHlsQueue(ok) {
    hlsLibStatus = ok ? "ready" : "failed";
    var q = hlsReadyQueue;
    hlsReadyQueue = [];
    for (var i = 0; i < q.length; i++) { q[i](ok); }
  }

  /**
   * Garante que hls.js esteja carregado antes de tentar usar o fallback HLS.
   * Se ja estiver disponível localmente, chama o callback imediatamente.
   * @param {function(boolean)} callback Recebe true se hls.js estiver pronto.
   */
  function ensureHlsJsLoaded(callback) {
    // 1) A TV ja tem hls.js embutido? Usa direto, sem baixar nada.
    if (hasBuiltInHls()) { hlsLibStatus = "ready"; callback(true); return; }
    if (hlsLibStatus === "failed") { callback(false); return; }
    hlsReadyQueue.push(callback);
    if (hlsLibStatus === "loading") { return; }
    hlsLibStatus = "loading";

    // 2) Nao tem embutido: tenta os CDNs em sequencia ate um funcionar.
    var idx = 0;
    function tryNextCdn() {
      if (hasBuiltInHls()) { resolveHlsQueue(true); return; }
      if (idx >= HLS_CDN_URLS.length) { resolveHlsQueue(false); return; }
      var url = HLS_CDN_URLS[idx];
      idx++;
      tryLoadScript(url, function (ok) {
        if (ok && hasBuiltInHls()) {
          resolveHlsQueue(true);
        } else {
          tryNextCdn();
        }
      });
    }
    tryNextCdn();
  }

  /**
   * Inicia a reprodução HLS usando hls.js após garantir que a biblioteca esteja carregada.
   * Exibe mensagens de status e trata erros fatais do player HLS.
   * @param {string} url URL do stream HLS.
   */
  function tryHlsJs(url) {
    setStatus("Carregando reprodutor HLS (hls.js)...");
    ensureHlsJsLoaded(function (ok) {
      if (ok && window.Hls && window.Hls.isSupported && window.Hls.isSupported()) {
        setStatus("");
        var hls = new window.Hls();
        hlsInstance = hls;
        hls.loadSource(url);
        hls.attachMedia(video);
        hls.on(window.Hls.Events.MANIFEST_PARSED, function () {
          safePlay();
        });
        var fatalHandled = false; // so o 1o erro fatal agenda o retorno a lista
        hls.on(window.Hls.Events.ERROR, function (event, data) {
          if (!data || !data.fatal || fatalHandled) { return; }
          fatalHandled = true;
          // Erro fatal (rede/CORS, midia ou outro): avisa NA TELA do player
          // (o status fica na tela de lista, escondida agora) e volta a lista.
          // CORS quem decide e o servidor do canal: sem o cabecalho
          // Access-Control-Allow-Origin nenhum navegador contorna isso via
          // hls.js -- so nao acontece no HLS nativo de algumas TVs/Safari.
          var msg;
          var networkErrorType = (window.Hls.ErrorTypes && window.Hls.ErrorTypes.NETWORK_ERROR) || "networkError";
          if (data.type === networkErrorType) {
            msg = "O servidor deste canal bloqueou a reproducao (CORS) ou esta fora do ar. " +
                  "Nao ha como o navegador contornar -- tente outro canal. Voltando a lista...";
          } else {
            msg = "Erro ao reproduzir este canal (" + (data.type || "erro desconhecido") + "). " +
                  "O canal pode estar fora do ar ou bloqueado. Voltando a lista...";
          }
          setStatus(msg);
          showOsd(msg);
          // volta junto com o fim do OSD (4s), sem deixar tela preta vazia
          setTimeout(function () {
            // so volta se ainda estiver neste canal/player (nao trocou de canal)
            if (hlsInstance === hls && playerScreen.style.display === "block") {
              backToList();
            }
          }, 4500);
        });
      } else {
        setStatus("Este navegador nao suporta HLS nativo nem MediaSource Extensions (hls.js). Nao e possivel reproduzir este canal aqui.");
        backToList();
      }
    });
  }

  /**
   * Tenta reproduzir o stream com suporte nativo a HLS e, se falhar, cai para hls.js.
   * @param {string} url URL do stream HLS.
   */
  function tryNativeThenFallback(url) {
    var canNative = video.canPlayType("application/vnd.apple.mpegurl") ||
                     video.canPlayType("application/x-mpegURL");
    if (!canNative) {
      tryHlsJs(url);
      return;
    }
    var fellBack = false;
    var onErr = function () {
      video.removeEventListener("error", onErr);
      if (!fellBack) {
        fellBack = true;
        tryHlsJs(url);
      }
    };
    video.addEventListener("error", onErr);
    video.src = url;
    safePlay();
  }

  /**
   * Prepara o elemento <video> para reproduzir uma URL e escolhe o modo correto.
   * Usa HTML5 para arquivos directos e HLS/nativo/hls.js para playlists/streams.
   * @param {string} url URL do canal a ser reproduzido.
   */
  function startPlayback(url) {
    destroyHls();
    video.muted = false;
    video.pause();
    video.removeAttribute("src");
    video.load();

    var cleanUrl = url.split("?")[0];
    var ext = cleanUrl.substring(cleanUrl.lastIndexOf(".") + 1).toLowerCase();
    var directExts = ["mp4", "webm", "ogg", "ogv", "mov", "mkv"];

    if (directExts.indexOf(ext) !== -1) {
      // arquivo de video direto -- HTML5 nativo
      video.src = url;
      safePlay();
      return;
    }

    // trata como HLS (extensao .m3u8 ou desconhecida): tenta nativo, cai para hls.js se falhar
    tryNativeThenFallback(url);
  }

  /**
   * Volta da tela de player para a tela de configuração/lista de canais.
   * Para e limpa o video, oculta o player e exibe a interface de listas.
   */
  function backToList() {
    destroyHls();
    video.pause();
    video.removeAttribute("src");
    video.load();
    playerScreen.style.display = "none";
    helpBar.style.display = "none";
    hideBackButton();
    osd.style.display = "none";
    // "" (e nao "block"): restaura o display:flex do CSS. Com "block" a cadeia
    // flex quebrava, a grade crescia sem rolar e a barra de rolagem sumia.
    setupScreen.style.display = "";
    if (currentFilterLetter === FAV_FILTER || currentFilterLetter === SEARCH_FILTER) {
      // favoritos/pesquisa mudou no player: re-renderiza ja com a tela visivel
      // (renderChannelList tambem reconstrói focos e recarrega logos visiveis)
      if (currentFilterLetter === SEARCH_FILTER && searchInputEl) {
        currentSearchQuery = searchInputEl.value.replace(/^\s+|\s+$/g, "");
      }
      renderChannelList();
    } else {
      // reaplica o foco real no elemento da grade (activeElement volta p/ body
      // ao esconder a tela), senao a 1a seta nao reconheceria o card focado
      rebuildFocusables();
      // e recarrega as logos dos cards visiveis (podem ter sido descarregadas)
      syncVisibleCardLogos();
    }
  }

  // ---------- Botao de voltar para o mouse (canto superior esquerdo) ----------
  // So aparece com o mouse perto do canto; fora disso fica invisivel e nao
  // recebe cliques (o clique continua indo para o video). Nao entra na
  // navegacao por controle remoto (tabindex=-1 e fora de #setup).
  var BACK_BTN_ZONE_X = 150; // distancia do canto esquerdo (px) que revela o botao
  var BACK_BTN_ZONE_Y = 120; // distancia do topo (px) que revela o botao
  var backBtnHideTimer = null;

  // voltar e favorito aparecem/somem juntos, na mesma zona do canto
  function setPlayerMouseButtonsVisible(visible) {
    var btns = [btnBack, btnFav];
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (!b) { continue; }
      if (visible) {
        if (b.className.indexOf("visible") === -1) {
          b.className = b.className.replace(/\s*$/, "") + " visible";
        }
      } else {
        b.className = b.className.replace(/\s*visible/, "");
      }
    }
  }

  function hideBackButton() {
    if (backBtnHideTimer) { clearTimeout(backBtnHideTimer); backBtnHideTimer = null; }
    setPlayerMouseButtonsVisible(false);
  }

  function showBackButton() {
    if (backBtnHideTimer) { clearTimeout(backBtnHideTimer); backBtnHideTimer = null; }
    setPlayerMouseButtonsVisible(true);
  }

  function scheduleHideBackButton() {
    if (backBtnHideTimer) { clearTimeout(backBtnHideTimer); }
    // pequena folga para o mouse sair da zona sem o botao piscar na tela
    backBtnHideTimer = setTimeout(hideBackButton, 1200);
  }

  if (btnBack) {
    playerScreen.addEventListener("mousemove", function (e) {
      var rect = playerScreen.getBoundingClientRect();
      var x = e.clientX - rect.left;
      var y = e.clientY - rect.top;
      if (x < BACK_BTN_ZONE_X && y < BACK_BTN_ZONE_Y) {
        showBackButton();
      } else {
        scheduleHideBackButton();
      }
    });
    playerScreen.addEventListener("mouseleave", hideBackButton);
    btnBack.addEventListener("click", function () {
      backToList();
    });
  }

  if (btnFav) {
    btnFav.addEventListener("click", function () {
      toggleFavorite(currentChannelIndex);
    });
  }

  var osdTimer = null;
  /**
   * Exibe uma mensagem OSD (on-screen display) temporária sobre o video.
   * @param {string} text Texto a ser exibido na sobreposição.
   */
  function showOsd(text) {
    osd.textContent = text;
    osd.style.display = "block";
    if (osdTimer) { clearTimeout(osdTimer); }
    osdTimer = setTimeout(function () { osd.style.display = "none"; }, 4000);
  }

  // ---------- Navegacao por controle remoto / teclado ----------
  /**
   * Reconstrói a lista de elementos focáveis na tela atual.
   * Considera apenas elementos visíveis, para navegação com setas.
   */
  function rebuildFocusables() {
    var previousActive = document.activeElement;
    focusables = [];
    var btns = setupScreen.querySelectorAll(".btn, #playlistUrl, #playlistText, #channelSearch, #channelList li[data-index]");
    for (var i = 0; i < btns.length; i++) {
      // ignora elementos ocultos (ex.: dentro de #pasteRow quando display:none)
      if (btns[i].offsetParent !== null) {
        focusables.push(btns[i]);
      }
    }
    // Se o elemento focado continua na lista (ex.: campo de pesquisa, que nao
    // e recriado na renderizacao), mantem o foco nele em vez de numero antigo.
    var foundPrevious = -1;
    for (var j = 0; j < focusables.length; j++) {
      if (focusables[j] === previousActive) { foundPrevious = j; break; }
    }
    if (foundPrevious >= 0) { focusIndex = foundPrevious; }
    if (focusIndex >= focusables.length) { focusIndex = focusables.length - 1; }
    if (focusIndex < 0 && focusables.length > 0) { focusIndex = 0; }
    applyFocusClass();
  }

  /**
   * Ressincroniza focusIndex com o elemento realmente focado, caso o foco
   * tenha mudado fora do nosso controle (clique do mouse, Tab, retorno do
   * player). Sem isso a matematica da grade usaria uma posicao errada.
   */
  function syncFocusIndexFromActive() {
    var active = document.activeElement;
    if (!active) { return; }
    for (var i = 0; i < focusables.length; i++) {
      if (focusables[i] === active) { focusIndex = i; return; }
    }
  }

  /**
   * Atualiza a classe CSS do elemento atualmente focado.
   * Também move o foco real do navegador para o elemento ativo.
   */
  function applyFocusClass() {
    for (var i = 0; i < focusables.length; i++) {
      if (i === focusIndex) {
        focusables[i].className = focusables[i].className.replace(/\s*focused/, "") + " focused";
        try { focusables[i].focus(); } catch (e) {}
      } else {
        focusables[i].className = focusables[i].className.replace(/\s*focused/, "");
      }
    }
  }

  /**
   * Move o foco entre os elementos navegaveis usando as setas.</n   * @param {number} delta Incremento de posicao (+1 ou -1).
   */
  function moveFocus(delta, minIndex, maxIndex) {
    if (focusables.length === 0) { return; }
    var lo = (typeof minIndex === "number") ? minIndex : 0;
    var hi = (typeof maxIndex === "number") ? maxIndex : (focusables.length - 1);
    focusIndex = focusIndex + delta;
    if (focusIndex < lo) { focusIndex = lo; }
    if (focusIndex > hi) { focusIndex = hi; }
    applyFocusClass();
    var el = focusables[focusIndex];
    if (el && el.scrollIntoView) { el.scrollIntoView({ block: "nearest" }); }
  }

  /**
   * Retorna [primeiroIndice, ultimoIndice] dos itens de canal dentro de
   * `focusables`, para limitar os saltos de pagina (setas esquerda/direita)
   * a essa faixa e nao invadir os botoes do topo.
   */
  function getChannelFocusRange() {
    var first = -1, last = -1;
    for (var i = 0; i < focusables.length; i++) {
      if (focusables[i].hasAttribute && focusables[i].hasAttribute("data-index")) {
        if (first === -1) { first = i; }
        last = i;
      }
    }
    return [first, last];
  }

  /**
   * Conta quantos cards de canal cabem na primeira linha da grade,
   * comparando o offsetTop dos itens com o do primeiro card.
   * @returns {number} Colunas da grade (padrao 1 se nao der para medir).
   */
  function getGridColumns() {
    var firstTop = null;
    var cols = 0;
    var items = channelListEl.children;
    for (var i = 0; i < items.length; i++) {
      if (firstTop === null) { firstTop = items[i].offsetTop; }
      if (items[i].offsetTop !== firstTop) { break; }
      cols++;
    }
    return cols > 0 ? cols : 1;
  }

  /**
   * Ativa o elemento atualmente focado, simulando o botao OK/Enter.
   * Se for um canal, inicia a reproducao; caso contrario, dispara o clique.
   */
  function activateFocused() {
    var el = focusables[focusIndex];
    if (!el) { return; }
    var tag = el.tagName.toLowerCase();
    if (tag === "input" || tag === "textarea") {
      // em campos de texto, Enter nao ativa; usuario digita normalmente
      return;
    }
    if (el.hasAttribute("data-index")) {
      playChannel(parseInt(el.getAttribute("data-index"), 10));
    } else {
      el.click();
    }
  }

  // Codigos de tecla comuns: setas, Enter/OK, Voltar (varia por fabricante de TV)
  var KEY_UP = [38];
  var KEY_DOWN = [40];
  var KEY_LEFT = [37];
  var KEY_RIGHT = [39];
  var KEY_OK = [13];
  // backspace, esc, samsung back, lg back, 4 (comum em back de Android TV -- mantido
  // como fallback inofensivo, mas TVs Multilaser com SO Linux proprio (nao Android TV)
  // costumam usar codigos diferentes; use o modo ?debug=1 abaixo para descobrir o real)
  var KEY_BACK = [8, 27, 10009, 461, 4];

  // Na grade de canais, esquerda/direita andam 1 card e cima/baixo andam
  // uma linha inteira. O numero de colunas vem do layout (getGridColumns),
  // para nao precisar acertar esse valor na mao se o CSS mudar.

  // ---------- Modo de depuracao de teclas (?debug=1 na URL) ----------
  // Os keyCodes reais do controle variam por modelo de Smart TV. Se algum botao
  // nao estiver respondendo como esperado (ex.: Voltar na TV Multilaser), abra
  // o player com "?debug=1" no final da URL, aperte o botao na TV e o codigo
  // aparecera na tela de status -- ai e so adicionar esse numero no array
  // correspondente (KEY_BACK, KEY_LEFT, etc.) acima.
  var DEBUG_KEYS = /[?&]debug=1/.test(window.location.search);
  if (DEBUG_KEYS) {
    document.addEventListener("keydown", function (e) {
      var code = e.keyCode || e.which;
      setStatus("[debug] Tecla pressionada -- keyCode: " + code + " (key: " + (e.key || "?") + ")");
    });
  }

  document.addEventListener("keydown", function (e) {
    var code = e.keyCode || e.which;

    if (playerScreen.style.display === "block") {
      if (KEY_BACK.indexOf(code) !== -1) {
        e.preventDefault();
        backToList();
      } else if (KEY_UP.indexOf(code) !== -1) {
        e.preventDefault();
        changeChannel(-1);
      } else if (KEY_DOWN.indexOf(code) !== -1) {
        e.preventDefault();
        changeChannel(1);
      } else if (KEY_RIGHT.indexOf(code) !== -1) {
        e.preventDefault();
        changeVolume(VOLUME_STEP);
      } else if (KEY_LEFT.indexOf(code) !== -1) {
        e.preventDefault();
        changeVolume(-VOLUME_STEP);
      }
      return; // demais teclas (ex.: OK p/ play/pause) ficam a cargo dos controles nativos do <video controls>
    }

    // Se o foco atual for um campo de texto, nao interceptamos setas/Enter (para permitir digitacao)
    var active = document.activeElement;
    var isTyping = active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA");

    syncFocusIndexFromActive();

    // O foco esta sobre um card de canal (tem data-index)? Nesse caso as setas
    // navegam na grade: esquerda/direita = 1 card, cima/baixo = uma linha.
    // Fora da grade (botoes/campos), as setas seguem a ordem linear de foco.
    var focusedIsChannel = !isTyping && active && active.hasAttribute && active.hasAttribute("data-index");
    var channelRange = focusedIsChannel ? getChannelFocusRange() : null;
    var gridCols = focusedIsChannel ? getGridColumns() : 1;

    if (KEY_DOWN.indexOf(code) !== -1 && !isTyping) {
      e.preventDefault();
      if (focusedIsChannel && focusIndex + gridCols > channelRange[1]) {
        // sem card abaixo nesta coluna: sai da grade para o proximo foco abaixo
        moveFocus(channelRange[1] - focusIndex + 1);
      } else if (focusedIsChannel) {
        moveFocus(gridCols, channelRange[0], channelRange[1]);
      } else { moveFocus(1); }
    } else if (KEY_UP.indexOf(code) !== -1 && !isTyping) {
      e.preventDefault();
      if (focusedIsChannel && focusIndex - gridCols < channelRange[0]) {
        // primeira linha: sobe para o ultimo botao antes dos cards (barra de letras)
        moveFocus(-(focusIndex - channelRange[0] + 1));
      } else if (focusedIsChannel) {
        moveFocus(-gridCols, channelRange[0], channelRange[1]);
      } else { moveFocus(-1); }
    } else if (KEY_RIGHT.indexOf(code) !== -1 && focusedIsChannel) {
      e.preventDefault();
      moveFocus(1, channelRange[0], channelRange[1]);
    } else if (KEY_LEFT.indexOf(code) !== -1 && focusedIsChannel) {
      e.preventDefault();
      moveFocus(-1, channelRange[0], channelRange[1]);
    } else if (KEY_OK.indexOf(code) !== -1 && !isTyping) {
      e.preventDefault(); activateFocused();
    } else if (KEY_DOWN.indexOf(code) !== -1 && isTyping && active.tagName === "INPUT") {
      moveFocus(1);
    } else if (KEY_UP.indexOf(code) !== -1 && isTyping && active.tagName === "INPUT") {
      // volta da saida da grade (que cai neste campo) para o ultimo card
      moveFocus(-1);
    }
  });

  // ---------- Ligacoes de botoes ----------
  // Pesquisa de canais: filtra a grade a cada tecla (input; keyup cobre TVs
  // antigas sem evento input confiavel). Limpar volta ao aviso de "digite".
  var searchTimer = null;
  function scheduleSearch() {
    // debounce: em TV lenta, re-renderizar a cada tecla travaria a digitação
    if (searchTimer) { clearTimeout(searchTimer); }
    searchTimer = setTimeout(function () { searchTimer = null; applySearch(); }, 250);
  }
  if (searchInputEl) {
    searchInputEl.addEventListener("input", scheduleSearch);
    searchInputEl.addEventListener("keyup", function (e) {
      // setas/OK/Voltar nao mudam o texto: nao armar o debounce neles
      var code = e.keyCode || e.which;
      if (KEY_UP.indexOf(code) !== -1 || KEY_DOWN.indexOf(code) !== -1 ||
          KEY_LEFT.indexOf(code) !== -1 || KEY_RIGHT.indexOf(code) !== -1 ||
          KEY_OK.indexOf(code) !== -1 || KEY_BACK.indexOf(code) !== -1) { return; }
      scheduleSearch();
    });
  }
  var btnClearSearchEl = document.getElementById("btnClearSearch");
  if (btnClearSearchEl) {
    btnClearSearchEl.addEventListener("click", function () {
      if (searchInputEl) { searchInputEl.value = ""; }
      applySearch();
      focusSearchInput();
    });
  }

  document.getElementById("btnLoadUrl").addEventListener("click", function () {
    loadFromUrl(document.getElementById("playlistUrl").value.replace(/^\s+|\s+$/g, ""));
  });

  document.getElementById("btnAddSingle").addEventListener("click", function () {
    addSingleChannel(document.getElementById("playlistUrl").value.replace(/^\s+|\s+$/g, ""));
  });

  document.getElementById("btnPasteToggle").addEventListener("click", function () {
    var row = document.getElementById("pasteRow");
    row.style.display = (row.style.display === "none") ? "block" : "none";
    rebuildFocusables();
  });

  document.getElementById("btnLoadText").addEventListener("click", function () {
    loadFromText(document.getElementById("playlistText").value);
  });

  document.getElementById("btnDemo").addEventListener("click", loadDemo);

  // Pre-carrega hls.js em segundo plano (nao bloqueia a pagina); quando o usuario
  // selecionar um canal, tryNativeThenFallback/tryHlsJs vao reaproveitar esse carregamento.
  if (window.MediaSource) {
    ensureHlsJsLoaded(function () {});
  }

  // Playlist padrao: catalogo publico do projeto iptv-org (milhares de canais,
  // hospedado no GitHub Pages, que libera CORS por padrao).
  var DEFAULT_PLAYLIST_URL = "https://iptv-org.github.io/iptv/index.m3u";

  // Restaura ultima URL usada (se o usuario ja carregou algo antes, respeita a escolha dele)
  var savedUrl = null;
  try { savedUrl = localStorage.getItem(STORAGE_KEY); } catch (e) {}

  var initialUrl = savedUrl || DEFAULT_PLAYLIST_URL;
  document.getElementById("playlistUrl").value = initialUrl;

  // Carrega automaticamente ao abrir a pagina
  loadFromUrl(initialUrl);

  rebuildFocusables();
})();

//exibe Informaçãoes do navegador.
function showFullDebugInfo() {
    var urlParams = new URLSearchParams(window.location.search);
    if (!urlParams.has('debug')) return;

    // 1. Coleta de dados profundos
    var gl = document.createElement('canvas').getContext('webgl');
    var dbgRender = gl ? gl.getExtension('WEBGL_debug_renderer_info') : null;
    
    var info = {
        "--- HARDWARE ---": "",
        "Plataforma": navigator.platform,
        "CPU (Nucleos)": navigator.hardwareConcurrency || "N/A",
        "Memoria RAM": navigator.deviceMemory ? "~" + navigator.deviceMemory + "GB" : "N/A",

        "--- TELA E VIDEO ---": "",
        "Resolucao Real": window.screen.width + "x" + window.screen.height,
        "Janela Atual": window.innerWidth + "x" + window.innerHeight,
        "Densidade Pixel": window.devicePixelRatio,
        "Profundidade Cor": window.screen.colorDepth + " bits",
        "Suporte HLS.js": (typeof Hls !== 'undefined' && Hls.isSupported()) ? "Sim" : "Nao",
        "HLS Nativo": document.createElement('video').canPlayType('application/vnd.apple.mpegurl') ? "Sim" : "Nao",
        "Suporte MSE": !!window.MediaSource ? "Sim" : "Nao",

        "--- REDE E NAVEGADOR ---": "",
        "Tipo Conexao": navigator.connection ? navigator.connection.effectiveType : "N/A",
        "Velocidade Est.": navigator.connection ? navigator.connection.downlink + " Mbps" : "N/A",
        "Latencia (RTT)": navigator.connection ? navigator.connection.rtt + " ms" : "N/A",
        "Online": navigator.onLine ? "Sim" : "Nao",
        "User Agent": navigator.userAgent
    };

    // 2. Estilizacao do Painel
    var debugDiv = document.createElement('div');
    debugDiv.id = 'full-debug-panel';
    debugDiv.style.cssText = 'position: fixed; top: 0; right: 0; width: 350px; height: 100vh; ' +
        'background: rgba(0, 0, 0, 0.92); color: #00ff00; ' +
        'font-family: "Consolas", monospace; font-size: 10px; ' +
        'padding: 15px; z-index: 100000; border-left: 2px solid #00ff00; ' +
        'overflow-y: auto; box-shadow: -5px 0 15px rgba(0,0,0,0.5);';

    // 3. Montagem do HTML
    var html = '<h3 style="color:#fff; border-bottom:1px solid #333; padding-bottom:5px;">DEBUG MASTER</h3>';
    for (var key in info) {
        if (key.indexOf("---") === 0) {
            html += '<div style="color:#ffcc00; margin-top:10px; font-weight:bold;">' + key + '</div>';
        } else {
            html += '<div style="display:flex; justify-content:space-between; margin-bottom:3px; border-bottom:1px solid #111;">' +
                        '<span style="color:#aaa;">' + key + ':</span>' +
                        '<span style="text-align:right; word-break:break-all; margin-left:10px;">' + info[key] + '</span>' +
                     '</div>';
        }
    }
    
    // 4. Botao de fechar
    html += '<button id="close-debug-btn" style="margin-top:20px; background:#f00; color:#fff; border:none; padding:5px; cursor:pointer; width:100%;">FECHAR DEBUG</button>';

    debugDiv.innerHTML = html;
    document.body.appendChild(debugDiv);

    // Listener para o botao de fechar (substituindo o onclick inline para maior seguranca)
    document.getElementById('close-debug-btn').addEventListener('click', function() {
        var el = document.getElementById('full-debug-panel');
        if (el) el.parentElement.removeChild(el);
    });
}

window.addEventListener('load', showFullDebugInfo);

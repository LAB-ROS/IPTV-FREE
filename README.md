# IPTV FREE — Player IPTV para Smart TV (HTML5)

Player de IPTV simples, sem frameworks e sem etapa de build — pensado para rodar em navegadores antigos embutidos em Smart TVs que ainda suportam HTML5.

## Arquivos

- `index.html` — estrutura da página
- `style.css` — estilos (cores, tamanhos, layout)
- `script.js` — toda a lógica do player

## Como funciona

- Ao abrir, o player já carrega automaticamente a playlist pública do projeto [iptv-org](https://github.com/iptv-org/iptv) (milhares de canais). Se você já tiver carregado outra playlist antes, a última URL usada é lembrada (via `localStorage`) e recarregada automaticamente.
- Você também pode:
  - Informar a URL de outra playlist M3U/M3U8 e clicar em **"Carregar por URL"**;
  - Clicar em **"Adicionar como canal único"** quando o link já é o próprio stream de vídeo (ex.: um encurtador ou uma URL `.m3u8`/`.mp4` direta) — nesse caso o navegador não precisa ler o conteúdo do link, só reproduzir;
  - Clicar em **"Colar lista manualmente"** e colar o conteúdo M3U diretamente na página;
  - Clicar em **"Carregar lista de exemplo"** para testar rapidamente com uma lista de demonstração.
- A seleção de canais é uma **grade (catálogo) de cards — 5 por linha**: cada card mostra a logo do canal e o nome logo abaixo. Quando o canal não tem logo, ou a logo falha ao carregar, o card mostra a inicial do nome no lugar. As logos só são baixadas quando o card fica visível (ou focado) — e são **descarregadas ao sair da tela** (`syncVisibleCardLogos()`), pois TVs antigas têm memória limitada: só as logos dos cards atualmente visíveis ficam carregadas.
- A grade pode ser filtrada por uma **barra de letras** (A–Z / "Todos") acima dela, para navegar rapidamente em listas grandes. Logo após **"Todos"** e antes da letra **"A"**, há o botão **"★ Favoritos"**, que filtra a grade mostrando só os canais marcados como favoritos. Logo após **"★ Favoritos"** e antes da letra **"A"**, há o botão **"Pesquisar"** (ver **Pesquisa de canais** logo abaixo).
- **Pesquisa de canais:** clicar em **"Pesquisar"** na barra de letras abre um campo **"Pesquisar canal"** logo abaixo da barra, já com o foco nele. Ao digitar, a grade é filtrada ao vivo pelo nome do canal, sem distinguir maiúsculas nem acentos (ex.: `noticias` encontra `Notícias`). Ao lado do campo, um contador mostra quantos canais foram encontrados (ex.: `5 canal(is) encontrado(s)`). O botão **"Limpar"** apaga o texto e a grade volta a mostrar o aviso **"Digite o nome do canal no campo de pesquisa acima."**. Se a busca não encontrar nada, a grade mostra **"Nenhum canal encontrado para ..."** (com o texto digitado). Por memória das TVs antigas, no máximo **300 cards** são desenhados de uma vez: se o resultado passar disso, o contador avisa para refinar a pesquisa (ex.: digitar mais letras do nome) e só os primeiros 300 cards aparecem. Clicar em **"Todos"**, em **"★ Favoritos"** ou numa letra fecha a pesquisa (o campo some e o texto é apagado).
- **Favoritos:** no player, ao passar o mouse perto do canto superior esquerdo aparecem dois botões translúcidos: **←** (voltar à grade) e a estrela **☆/★** ao lado dele. Clicar na estrela adiciona ou remove o canal atual dos favoritos; a estrela cheia dourada (**★**) significa que o canal já é favorito. Sem mouse, esse botão estrela não é acessível pelo controle remoto — só pelo mouse, como o botão voltar. Os favoritos são identificados pela URL do canal e ficam salvos no navegador (`localStorage`): sobrevivem a fechar/recarregar a página e à troca de playlist — um canal favorito que não estiver na lista atual simplesmente não aparece no filtro. Se o filtro de favoritos estiver vazio, a grade mostra o aviso **"Nenhum favorito ainda..."** (com a dica de abrir um canal e clicar na estrela ao lado do botão de voltar).
- Navegação por controle remoto, teclado e mouse:
  - **Mouse:** clique num card para reproduzir; clique numa letra para filtrar a grade; clique em **"Pesquisar"** para abrir o campo de pesquisa de canais logo abaixo da barra de letras. A grade rola dentro da própria caixa (a rodinha do mouse funciona nela). No player, os botões **←** (voltar) e **☆/★** (favoritar o canal atual) aparecem ao passar o mouse perto do canto superior esquerdo — sem mouse, nenhum dos dois é acessível pelo controle remoto.
  - **Controle remoto/teclado:** **setas** movem o foco, **OK/Enter** seleciona, e **Voltar/Back/Esc** sai do player e volta à grade. Os códigos de tecla cobrem controles genéricos e de fabricantes como Samsung e LG. Com o foco num card da grade, **Esquerda/Direita** andam 1 card na linha e **Cima/Baixo** andam uma linha inteira; **Cima** na primeira linha volta à barra de letras, e **Baixo** na última linha segue para os campos/botões abaixo da grade. Fora dos cards (barra de letras, campos de texto e botões), **Cima/Baixo** movem o foco um elemento por vez. **Tab/Shift+Tab** também movem o foco (é o comportamento nativo do navegador, e a próxima seta continua dali). **OK/Enter** no botão **"Pesquisar"** abre o campo de pesquisa e joga o foco nele, para digitar direto.
  - **Campos de texto:** **Cima/Baixo** no campo de URL saem do campo para o elemento anterior/seguinte do foco (para carregar a playlist, use o botão **"Carregar por URL"**; para o texto colado, o botão **"Carregar texto colado"**). O mesmo vale para o campo **"Pesquisar canal"**: com ele focado, **Cima** vai ao elemento focável anterior e **Baixo** ao seguinte — não vai direto para um card da grade.
- Ao voltar do player, o foco retorna ao card que estava tocando.
- No player, **Cima/Baixo** trocam de canal, **Esquerda/Direita** ajustam o volume e **Voltar/Back/Esc** volta à grade; o play/pause (OK/Espaço) fica a cargo dos controles nativos do vídeo.
- Para reprodução de cada canal:
  1. Primeiro tenta o suporte **nativo** a HLS do navegador (muitas TVs mais antigas já suportam isso via `<video>`).
  2. Se não houver suporte nativo mas o navegador tiver **MediaSource Extensions**, carrega a biblioteca `hls.js` (pré-carregada em segundo plano assim que a página abre) como alternativa.
  3. Se nada disso estiver disponível, mostra uma mensagem avisando que aquele canal não pode ser reproduzido naquele navegador.

## Limitação importante: CORS

Se a playlist estiver hospedada num servidor que não libera CORS para leitura via JavaScript, o carregamento por URL pode falhar. Nesses casos o player tenta ajudar automaticamente:

- Links de listas hospedadas no GitHub são convertidos automaticamente para um formato compatível com CORS (de `github.com` para `raw.githubusercontent.com`);
- Se mesmo assim a leitura falhar (erro de rede ou status de bloqueio), o player cai automaticamente para o modo **canal único**, adicionando o link direto sem tentar ler seu conteúdo — a reprodução via `<video>` não depende de CORS, só a leitura da lista.
- Mesmo em modo canal único, se o navegador precisar usar o `hls.js` (por falta de suporte nativo a HLS), o **servidor do stream de vídeo** também precisará liberar CORS para os segmentos — isso depende do provedor da lista/stream, não do player.

O player também filtra automaticamente da lista alguns serviços de streaming conhecidos por bloquear reprodução fora de seus apps oficiais (por CORS restrito e/ou DRM).

## Testando localmente

Basta abrir o arquivo `index.html` em qualquer navegador. Não precisa de servidor, build, Node, nada — só tenha certeza de manter `style.css` e `script.js` na mesma pasta, já que `index.html` os referencia.

## Publicando no GitHub Pages

1. Crie uma conta no GitHub, se ainda não tiver: <https://github.com>
2. Crie um novo repositório (pode ser público), por exemplo `iptv-player`.
3. Envie estes três arquivos (`index.html`, `style.css`, `script.js`) e o `README.md` para o repositório. Duas formas:

   **Pelo site do GitHub (mais simples, sem usar terminal):**
   - Abra o repositório recém-criado.
   - Clique em "Add file" → "Upload files".
   - Arraste os arquivos (`index.html`, `style.css`, `script.js`, e o README, se quiser) e clique em "Commit changes".

   **Pelo terminal (se preferir git):**
   ```bash
   git init
   git add index.html style.css script.js README.md
   git commit -m "Player IPTV inicial"
   git branch -M main
   git remote add origin https://github.com/SEU_USUARIO/iptv-player.git
   git push -u origin main
   ```

4. No repositório, vá em **Settings → Pages**.
5. Em "Build and deployment", selecione **Deploy from a branch**, escolha a branch `main` e a pasta `/ (root)`, depois clique em **Save**.
6. Aguarde 1–2 minutos. O GitHub vai te mostrar o link, algo como:
   ```
   https://SEU_USUARIO.github.io/iptv-player/
   ```
7. Abra esse link na Smart TV (pelo navegador dela) e pronto — o player estará no ar.

Se quiser que o site fique na raiz do seu domínio `SEU_USUARIO.github.io` (sem o `/iptv-player/` no final), crie o repositório com o nome exato `SEU_USUARIO.github.io`.

## Personalizando

- Para trocar a playlist padrão carregada automaticamente ao abrir, edite a constante `DEFAULT_PLAYLIST_URL` em `script.js`.
- Para editar a lista de demonstração usada pelo botão "Carregar lista de exemplo", ajuste a função `loadDemo()` em `script.js`.
- As cores, tamanhos de fonte e espaçamentos ficam todos em `style.css`.

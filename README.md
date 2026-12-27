Versão 0.2.2

# Easy Join

Botões grandes para entrar em reunião do Zoom com um toque.

O Easy Join é um PWA simples, feito para pessoas idosas que têm dificuldade com links, senhas e menus. Quem ajuda cadastra cada reunião uma única vez. Depois, a pessoa abre o app, vê só os botões das reuniões e toca em um deles para entrar direto.

**App:** https://gustavo-praxedes.github.io/easy-join/app/
**Página de apresentação:** https://gustavo-praxedes.github.io/easy-join/

## Como funciona

1. Abra o app. Na primeira vez, ele abre direto na tela de cadastro.
2. Cadastre cada reunião colando o link completo do Zoom, com a senha embutida, ou lendo o QR code da reunião com a câmera.
3. Nome e imagem do botão são opcionais. Com imagem, o botão mostra a imagem grande; com nome, mostra o nome; com os dois, mostra os dois; sem nenhum, o botão se chama “Reunião”.
4. Salve. O botão aparece na tela principal, grande e fácil de tocar.
5. Para entrar na reunião, toque no botão. O app mostra “Abrindo a reunião...”, vibra curto e abre o link.

Para facilitar ainda mais, na tela de cadastro há **Gerar QR e link pronto**: o QR e o link carregam as reuniões cadastradas. Quem apontar a câmera ou abrir o link já encontra os botões salvos no aparelho, sem cadastrar nada, com a sugestão de instalar na tela inicial. Envie só para quem deve entrar nas reuniões.

O cadastro fica fora da tela principal: para abrir, toque no ícone discreto no canto superior direito da tela principal. Lá dá para editar, apagar e mudar a ordem dos botões.

## Privacidade

- Nenhum link de reunião fica dentro do app nem neste repositório.
- O cadastro fica salvo só no celular de quem usa, no armazenamento local do navegador.
- Sem login, sem conta, sem rastreamento e sem analytics.
- A câmera só é usada na tela de cadastro, para ler o QR code, com permissão pedida na hora.

## Instalar no celular

O Easy Join é um PWA instalável. Depois de instalado, ele abre em tela cheia a partir de um ícone na tela inicial, como um aplicativo comum.

- **Android (Chrome):** abra o app, toque no menu de três pontos e em “Adicionar à tela inicial” ou “Instalar app”.
- **iPhone (Safari):** abra o app, toque em Compartilhar e depois em “Adicionar à Tela de Início”.

A tela dos botões funciona mesmo sem internet. A reunião em si precisa de internet, como qualquer reunião do Zoom.

## Acessibilidade

- Botões grandes, com letra grande e contraste alto.
- Resposta visual e tátil ao tocar: o botão afunda, escurece e o celular vibra curto.
- Animações simples e curtas, desligadas quando o aparelho pede menos movimento.
- Fonte Atkinson Hyperlegible, feita para leitura fácil, com fonte do sistema como reserva.
- Tela principal só com os botões, sem título, sem menu e sem texto pequeno.

## Estrutura do projeto

```
.
├── index.html                  Página de apresentação
├── app/
│   ├── index.html              Tela principal e tela de cadastro
│   ├── style.css               Visual minimalista
│   ├── app.js                  Cadastro, QR code e abertura das reuniões
│   ├── manifest.json           Manifesto do PWA
│   ├── sw.js                   Service worker, cache só da casca do app
│   └── icons/                  Ícones em SVG
├── .github/workflows/pages.yml Publicação no GitHub Pages
├── LICENSE                     Licença MIT
└── README.md                   Este arquivo
```

HTML, CSS e JavaScript puros, sem framework e sem etapa de build. A leitura de QR code usa o `BarcodeDetector` nativo quando o navegador oferece e a biblioteca jsQR via CDN como reserva. Se a câmera ou a leitura falharem, o app pede para colar o link, com mensagem simples.

## Rodar localmente

```bash
python3 -m http.server 8000
```

Depois abra http://localhost:8000 para a página de apresentação e http://localhost:8000/app/ para o app. Leitura de QR code e instalação do PWA exigem HTTPS ou `localhost`.

## Publicação

Cada push na branch `main` publica o site no GitHub Pages pelo GitHub Actions, conforme `.github/workflows/pages.yml`. Para ativar na primeira vez: no repositório, em **Settings → Pages**, escolha **GitHub Actions** como fonte.

## Licença

MIT. Veja o arquivo [LICENSE](LICENSE).

## Versionamento

A partir da 0.1.0, cada alteração sobe a versão: correção sobe o último número (0.2.2), novidade sobe o do meio (0.3.0). A versão mora em um lugar só por arquivo, sempre igual em todos: arquivo `VERSION`, `VERSAO_APP` no `app/app.js`, `VERSAO` no `app/sw.js`, meta `app-version` e os `?v=` no `app/index.html` e no `app/manifest.json`, e `--versao-app` no `app/style.css`. A versão aparece no topo da tela de configuração. HTML, CSS e JS são servidos como pacote atômico da mesma versão pelo service worker, para nunca misturar arquivo novo com velho em cache ou reinstalação.

Tag de cada versão: o workflow `.github/workflows/tag-versao.yml` usa a `mathieudutour/github-tag-action` (v7), com versão inicial 0.1.0 e patch como padrão: a cada push na `main` ela calcula a próxima versão pelos commits (`#minor` ou `#major` na mensagem sobem mais), cria e envia a tag e a release. Ele precisa ser enviado uma única vez pelo GitHub (a integração atual não tem permissão para arquivos de workflow). Enquanto isso, o passo manual de uma linha, na pasta do repositório:

```bash
git tag v$(cat VERSION) && git push origin v$(cat VERSION)
```

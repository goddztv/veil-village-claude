# Vila do Véu (veil-village)

**Seus agentes de IA como um esquadrão de shinobi do véu.** · [English](README.md)

Digite `/veu` no Claude Code e veja os agentes do seu computador trabalhando numa vila escondida: quem está pensando, quem está usando uma ferramenta, quem espera você, quem terminou e foi tomar chá. Quando um deles dá erro, a vila é invadida.

![A vila em modo demo: agentes nas estações, depois uma fenda se abre e a invasão começa](docs/images/demo.gif)

*Modo demo, com um esquadrão fictício.*

## Privacidade em primeiro lugar

- **Somente leitura.** Os logs dos agentes são abertos para leitura, nunca escritos, movidos ou apagados.
- **Só no seu computador.** O servidor escuta apenas em `127.0.0.1`. Sem telemetria, sem envio de dados, sem chave de API.
- **Seus prompts e respostas nunca chegam à página.** Chegam só status, nome da ferramenta, modelo, projeto, pasta, título e horários.
- **`--private` esconde mais:** título, projeto, pasta e id da sessão. Os agentes viram "Agente 1", "Agente 2"… Continuam visíveis: tipo de agente, modelo, status, ferramentas conhecidas e horários. Um [teste automatizado](tests/privado.test.js) planta segredos em logs falsos e procura cada um em tudo que o servidor entrega.

**A única exceção é o `--chat`, desligado por padrão.** Com ele, as mensagens que você digita vão para o Claude pelo seu próprio Claude Code, gastam o seu plano, e o Claude Code grava essa conversa nos logs dele. Não funciona junto com `--private`.

## Instalação

Precisa de [Node.js](https://nodejs.org) 18 ou mais novo e do Git. Não há nada para compilar.

Peça ao seu agente:

> Instale a skill Vila do Véu de https://github.com/goddztv/veil-village-claude: clone com `git clone --depth 1` em `~/.claude/skills/veu`, confira se `node --version` é 18 ou mais novo e depois me diga para abrir uma sessão nova e digitar /veu.

Ou faça você mesmo (funciona no bash e no PowerShell):

```bash
git clone --depth 1 https://github.com/goddztv/veil-village-claude "$HOME/.claude/skills/veu"
```

Abra uma sessão nova do Claude Code, digite **`/veu`** e abra o endereço que ele informar.

## Comandos

Peça qualquer um depois do `/veu`, ou rode você mesmo:

```bash
node "$HOME/.claude/skills/veu/bin/cli.js" --demo
```

| Opção | O que faz |
|---|---|
| *(nenhuma)* | Abre a vila com as sessões deste computador nas últimas 24 horas |
| `--demo` | Esquadrão fictício. Não lê sessão real nem precisa de agente instalado |
| `--private` | Seguro para live e print |
| `--chat` | Permite conversar com sessões do Claude Code |
| `--port <n>` | Outra porta (padrão 4817) |
| `--stop` | Fecha a vila |
| `--json` | Mostra as sessões no terminal, sem conteúdo de conversa |

## Agentes suportados

| Agente | Status | Conversa | Lido de |
|---|---|---|---|
| Claude Code | Sim | Com `--chat` | `~/.claude/projects/` |
| Antigravity (aplicativo) | Sim | Não | `~/.gemini/antigravity/` |
| Antigravity CLI | Não testado | Não | `~/.gemini/antigravity-cli/` |

## O que você vê

| Status | Na vila |
|---|---|
| Pensando | Medita com energia azul |
| Executando | Selos de mão e chama vermelha, numa estação de trabalho |
| Escrevendo resposta | Um pergaminho se desenrola |
| Esperando você | Pergaminho vermelho e "!" dourado no quadro de missões |
| Terminou | Descansa na casa de chá |
| Erro | Fumaça roxa, e a invasão |
| Ocioso | Passeia em volta da árvore do pátio |

A estação de trabalho segue a ferramenta em uso: **sala de missões** (ler, escrever, buscar), **oficina de selos** (imagem e vídeo), **arena de treino** (terminal) e **santuário da barreira** (navegador).

**A invasão.** Um erro rasga o Véu e o clã Rasga-Véu entra na vila. Os agentes livres e três guardas lutam até o erro passar. Clique num invasor para golpeá-lo, ou peça trégua.

**O rádio.** Os agentes comentam o trabalho em balões. As falas são prontas e usam só nome e status.

**O painel.** Precisa de você, trabalhando, terminou. Clique num agente para ver modelo, pasta, última atividade e o comando de retomada.

**A conversa.** O `--chat` fala com uma *cópia* da conversa, que só pode ler arquivos do projeto. A sessão original não muda. O Claude Code precisa ter login próprio: o do aplicativo não é compartilhado com ele.

![Invasão à noite com a conversa aberta, em modo demo](docs/images/invasao-noite.png)

## Limites conhecidos

- A interface está só em português do Brasil.
- "Escrevendo resposta" é raro: o Claude Code só grava a mensagem quando ela termina.
- Um pedido comum de permissão aparece como "Executando". Só perguntas com opções aparecem como "Esperando você", porque o log não registra o resto.
- O log do Antigravity não tem "escrevendo" nem "esperando você": esses status nunca aparecem para ele.
- O Antigravity mudando de status ao vivo ainda não foi observado, só os logs gravados. O Antigravity CLI não foi testado.
- Título e pasta do Antigravity exigem Node 22.5 ou mais novo. Em versões anteriores ficam vazios.
- A estação é uma aproximação pelo nome da ferramenta. Um teste rodado no terminal aparece na arena.
- A cena mostra até 12 agentes. O painel mostra todos.
- O alvo é Node 18, mas ele ainda não foi testado numa instalação real.
- A conversa foi testada com um Claude Code simulado, ainda não com uma conversa real.

## Contribuir

Relatos de erro, novos agentes e novas cenas são bem-vindos: veja [CONTRIBUTING.md](CONTRIBUTING.md), [scene packs](docs/SCENE-PACKS.md) e [como funciona](docs/ARCHITECTURE.md).

## Licença e créditos

[MIT](LICENSE). A vila, os personagens, os invasores e o símbolo são modelos próprios, gerados por [`scripts/build-scene.mjs`](scripts/build-scene.mjs).

Código de terceiros, sem alteração, em `public/vendor/three/`: [three.js](https://threejs.org) r172 (`three.core.min.js`, `three.module.min.js`, `GLTFLoader.js`, `BufferGeometryUtils.js`), Copyright © 2010-2024 three.js authors, [licença MIT](public/vendor/three/LICENSE).

Projeto independente, sem vínculo com a Anthropic ou o Google.

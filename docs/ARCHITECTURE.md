# Arquitetura

```
logs dos agentes (somente leitura)
  ~/.claude/projects/            Claude Code
  ~/.gemini/antigravity/         Antigravity (aplicativo)
  ~/.gemini/antigravity-cli/     Antigravity CLI, se existir
        |
        v
src/watchers/     descobre sessões recentes e observa mudanças
src/parsers/      traduz cada formato de log para o modelo comum
src/status.js     modelo comum: thinking | tool | typing | waiting | done | error | idle
src/server.js     HTTP local 127.0.0.1 + SSE empurrando atualizações
        |
        v
public/           página: cena 3D (Three.js) + painel lateral
scenes/           scene packs: manifest.json + models/*.glb (só dados)
scripts/          gera os modelos próprios: node scripts/build-scene.mjs
src/demo.js       esquadrão fictício do --demo; não lê nenhum log
SKILL.md          comando /veu no Claude Code
src/public-view.js  última parada antes da página: o que cada modo pode mostrar
src/chat.js       conversa com o Claude Code, só com --chat
bin/cli.js        entrada: --chat, --demo, --private, --port, --stop, --json
```

## Modelo comum de sessão

```json
{
  "id": "claude-code:abc123",
  "agent": "claude-code",
  "title": "render episodio 1",
  "project": "meu-projeto",
  "model": "claude-...",
  "status": "tool",
  "folder": "~/projetos/meu-projeto",
  "activity": "Bash",
  "startedAt": "2026-12-24T10:00:00-03:00",
  "lastEventAt": "2026-12-24T10:31:00-03:00",
  "resumeCommand": "claude --resume abc123"
}
```

## De onde vem cada status

| Status | Claude Code | Antigravity |
|---|---|---|
| thinking | pedido ou resultado de ferramenta recebido, sem resposta ainda | igual |
| tool | `tool_use` sem o `tool_result` correspondente | `tool_calls` com menos passos `GENERIC` do que chamadas |
| typing | parte da mensagem gravada e o texto final ainda não | não existe no log |
| waiting | pergunta feita ao usuário e ainda sem resposta | não existe no log |
| done | mensagem com `end_turn` | resposta sem `tool_calls` |
| error | erro de API (`isApiErrorMessage`) | último passo com `ERROR` e nada depois por 1 min |
| idle | interrompida, 30 min parada, ou processo fechado no meio | cancelada ou 30 min parada |

Limites conhecidos, conferidos em log real:

- O Claude Code só grava a mensagem quando ela termina. Enquanto escreve, aparece como `thinking`; `typing` dura um instante.
- Um pedido comum de permissão não deixa marca no log e aparece como `tool`. Só perguntas (`AskUserQuestion`) viram `waiting`.
- No Claude Code, `sessions/<pid>.json` confirma se a sessão está aberta e se está `busy` ou `idle`. Os arquivos `.key` ao lado nunca são lidos.

O caminho usado em cada computador aparece em `sources` na saída de `node bin/cli.js --json`.

**Node 18+.** Tudo usa APIs do Node 18, com uma exceção opcional: `node:sqlite` (Node 22.5+) lê título e pasta do projeto no índice do Antigravity, porque esses dados não existem no `transcript.jsonl`. Sem ele, só esses dois campos ficam vazios.

## Mapa status -> cena

| Status | Na vila |
|---|---|
| thinking | Meditando, energia azul em espiral |
| tool | Trabalhando na estação, selos de mão e chama vermelha |
| typing | Pergaminho desenrolando na frente |
| waiting | No quadro de missões, pergaminho vermelho e "!" sobre a cabeça |
| done | Descansando na casa de chá |
| error | Selo rachado, fumaça roxa e invasão dos Rasga-Véu até o erro passar |
| idle | Passeando perto da árvore do pátio |

## Mapa ferramenta -> estação (diferencial criador)

A estação sai só do nome da ferramenta (`workFor` em `src/public-view.js`); o comando nunca é lido. Por isso é uma aproximação: um teste rodado pelo terminal aparece na arena, não no santuário. Enquanto pensa, o agente fica na estação da última ferramenta, e troca de estação no máximo a cada 5 segundos.

| Atividade detectada | Estação |
|---|---|
| Leitura, escrita, busca e o que não se encaixa abaixo | Sala de missões |
| Ferramenta de imagem ou vídeo | Oficina de selos |
| Terminal (render, build, qualquer comando) | Arena de treino |
| Navegador e captura de tela (conferência) | Santuário da barreira |
| Pergunta/aprovação | Quadro de missões |
| Terminou | Casa de chá |
| Ocioso | Árvore do pátio |

## Invasão

Começa quando há pelo menos um agente em `error` e termina quando não há mais nenhum (o erro foi superado, a sessão saiu ou virou `idle` após 30 min). Só agentes livres (`error`, `done`, `idle`) vão lutar; quem trabalha ou espera você fica no posto, para a cena não mentir sobre o status. Três guardas, que não são agentes, garantem a defesa. A posição da fenda e da batalha vem de `battle` no manifesto; sem esse campo, a cena não tem invasão.

## Som e idioma

`public/gossip.js` monta a conversa do esquadrão com falas prontas, sem tocar na página, e por isso é testável. Só recebe nome, status e estação. `public/squad.js` desenha a conversa e a atividade, e `public/portrait.js` fotografa cada personagem uma vez para os cards. Tudo vive só na página aberta: recarregar limpa a conversa, a atividade e as missões contadas.

`public/sound.js` sintetiza cada som na hora, sem arquivo de áudio. Fica desligado até a pessoa ligar, e a escolha é lembrada só neste navegador (`localStorage`).

`public/i18n.js` usa o texto em português como chave. A ordem de escolha é `?lang=pt|en`, preferência salva, idioma do navegador e, por fim, inglês. Os avisos do servidor também são traduzidos na página. Título, projeto e respostas reais nunca passam por tradução. No terminal vale o idioma do sistema, ou `VEU_LANG=pt|en`.

## Personagens

O modelo `shinobi` traz todas as cabeças e acessórios; `public/actor.js` deixa só um conjunto por pessoa, escolhido pela ordem de chegada. A aparência não indica nada sobre o agente. Chapéu de palha é exclusivo dos guardas da vila.

## Conversa (`--chat`)

Desligada por padrão e impossível junto com `--private`. Cada mensagem roda `claude -p` na pasta do projeto:

- `--resume <id> --fork-session` cria uma cópia da conversa; a original não muda. As mensagens seguintes continuam a cópia.
- `--restricted --strict-mcp-config --tools Read,Glob,Grep`: o agente só lê arquivos do projeto, sem comandos, edição ou MCP.
- O texto vai pela entrada padrão, nunca na linha de comando. O id é validado antes de virar argumento.
- A rota exige cabeçalho próprio e origem local. No máximo duas respostas ao mesmo tempo, com limite de 5 minutos.
- O programa é procurado em `VEU_CLAUDE`, no PATH, em `~/.local/bin` e, no Windows, dentro do aplicativo. Ele precisa ter login próprio: o login do aplicativo não é compartilhado.
- As conversas ficam só na memória da vila. O Claude Code grava a cópia nos logs dele, como em qualquer uso.

## Segurança e privacidade

- Servidor escuta só em 127.0.0.1 e rejeita Host diferente de localhost.
- Logs são lidos, nunca escritos. Nenhum dado sai da máquina.
- Prompt e resposta lidos dos logs nunca chegam à página, em modo nenhum. Com `--chat`, a página mostra só as mensagens trocadas ali.
- `--private` monta cada sessão campo a campo: saem título, projeto, pasta, id e comando de retomada; o nome vira "Agente N"; ferramenta e modelo só passam se forem de uma lista conhecida. Continuam visíveis: tipo de agente, modelo, status, ferramenta e horários. A prova está em `tests/privado.test.js`.
- Subagente parado não aparece. A cena mostra até 12 agentes; o painel mostra todos.
- Scene pack é só dado (json/glb/png), com checksum quando baixável; instalar cena nunca executa código.

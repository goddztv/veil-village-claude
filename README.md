# Vila do Véu (veil-village)

**Your coding agents as a squad of veil shinobi.** · [Português](README.pt-BR.md)

Type `/veu` in Claude Code and watch the agents on your machine at work in a hidden village: who is thinking, who is running a tool, who is waiting for you, who finished and went for tea. When one hits an error, the village is invaded.

![The village in demo mode: agents at their stations, then a rift opens and the invasion starts](docs/images/demo.gif)

*Demo mode, with a made-up squad.*

## Privacy first

- **Read-only.** Agent logs are opened for reading, never written, moved or deleted.
- **Local only.** The server binds to `127.0.0.1`. No telemetry, no uploads, no API keys.
- **Your prompts and replies never reach the page.** Only status, tool name, model, project, folder, title and times do.
- **`--private` hides more:** title, project, folder and session id. Agents become "Agente 1", "Agente 2"… Still visible: agent type, model, status, known tool names and times. An [automated test](tests/privado.test.js) plants secrets in fake logs and searches everything the server sends.

**The one exception is `--chat`, off by default.** With it, messages you type go to Claude through your own Claude Code, use your plan, and Claude Code saves that conversation in its own logs. It cannot be combined with `--private`.

## Install

Needs [Node.js](https://nodejs.org) 18 or newer and Git. There is nothing to build.

Ask your agent:

> Install the Vila do Véu skill from https://github.com/goddztv/veil-village-claude: clone it with `git clone --depth 1` into `~/.claude/skills/veu`, check that `node --version` is 18 or newer, then tell me to start a new session and type /veu.

Or do it yourself (works in bash and PowerShell):

```bash
git clone --depth 1 https://github.com/goddztv/veil-village-claude "$HOME/.claude/skills/veu"
```

Start a new Claude Code session, type **`/veu`** and open the address it gives you.

## Commands

Ask for any of these after `/veu`, or run them yourself:

```bash
node "$HOME/.claude/skills/veu/bin/cli.js" --demo
```

| Option | What it does |
|---|---|
| *(none)* | Opens the village with this machine's sessions from the last 24 hours |
| `--demo` | Made-up squad. Reads no real session and needs no agent installed |
| `--private` | Safe for streams and screenshots |
| `--chat` | Lets you talk to Claude Code sessions |
| `--port <n>` | Another port (default 4817) |
| `--stop` | Closes the village |
| `--json` | Prints the sessions in the terminal, without conversation content |

## Supported agents

| Agent | Status | Chat | Read from |
|---|---|---|---|
| Claude Code | Yes | With `--chat` | `~/.claude/projects/` |
| Antigravity app | Yes | No | `~/.gemini/antigravity/` |
| Antigravity CLI | Untested | No | `~/.gemini/antigravity-cli/` |

## What you see

| Status | In the village |
|---|---|
| Thinking | Meditating in blue energy |
| Running a tool | Fast hand seals and a red flame, at a work station |
| Writing the reply | A scroll unrolling |
| Waiting for you | Red scroll and a golden "!" at the quest board |
| Finished | Resting at the tea house |
| Error | Purple smoke, and the invasion |
| Idle | Strolling around the courtyard tree |

Work stations follow the tool in use: **mission room** (reading, writing, searching), **seal workshop** (images and video), **training arena** (terminal) and **barrier shrine** (browser).

**The invasion.** An error tears the Veil and the Rasga-Véu clan pours in. Free agents and three village guards fight until the error is gone. Click an invader to strike it, or call a truce.

**The radio.** Agents comment on their work in bubbles. The lines are pre-written and use only the name and status.

**The panel.** Needs you, working, finished. Click an agent for model, folder, last activity and the resume command.

**The chat.** `--chat` talks to a *copy* of the conversation, which can only read files in the project. Your original session is not changed. Claude Code must be logged in on its own: the desktop app's login is not shared with it.

![Night invasion with the chat open, in demo mode](docs/images/invasao-noite.png)

## Known limits

- The interface is in Brazilian Portuguese only.
- "Writing the reply" is rare: Claude Code logs a message only when it is complete.
- A regular permission request shows as "running a tool". Only questions with options show as "waiting for you", because nothing else is in the log.
- Antigravity's log has no "writing" or "waiting for you", so those never show for it.
- Antigravity changing status live has not been observed yet, only its recorded logs. The Antigravity CLI has not been tested at all.
- Antigravity titles and folders need Node 22.5 or newer. On older versions they stay empty.
- The station is a guess from the tool's name. Tests run in a terminal show up in the arena.
- The scene shows up to 12 agents. The panel shows them all.
- Node 18 is the target, but it has not been tested on a real install yet.
- Chat has been tested with a simulated Claude Code, not yet with a real conversation.

## Contributing

Bug reports, new agents and new scenes are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md), [scene packs](docs/SCENE-PACKS.md) and [how it works](docs/ARCHITECTURE.md) (the last one in Portuguese).

## License and credits

[MIT](LICENSE). The village, characters, invaders and symbol are original models generated by [`scripts/build-scene.mjs`](scripts/build-scene.mjs).

Third-party code, unmodified, in `public/vendor/three/`: [three.js](https://threejs.org) r172 (`three.core.min.js`, `three.module.min.js`, `GLTFLoader.js`, `BufferGeometryUtils.js`), Copyright © 2010-2024 three.js authors, [MIT license](public/vendor/three/LICENSE).

An independent project, not affiliated with Anthropic or Google.

#!/usr/bin/env node
import { homedir } from 'node:os';
import { runClaude } from '../src/chat.js';
import { DemoSquad, runDemoChat } from '../src/demo.js';
import { createView, withoutConversation } from '../src/public-view.js';
import { HOST, startServer } from '../src/server.js';
import { Watcher } from '../src/watchers/index.js';

const DEFAULT_PORT = 4817;
// Português se o sistema estiver em português; senão, inglês. VEU_LANG=pt ou en força um deles.
const portuguese = /^pt/i.test(process.env.VEU_LANG ?? Intl.DateTimeFormat().resolvedOptions().locale);
const say = (pt, en) => (portuguese ? pt : en);
const HELP = say(
  `Vila do Véu (veil-village)

Uso: node bin/cli.js [opções]

  (sem opção)    abre a vila com as sessões deste computador, somente leitura
  --chat         permite conversar com o Claude Code pela vila (envia mensagens e gasta o seu plano)
  --private      esconde título, projeto, pasta e id de sessão; use em live e screenshot
  --demo         abre a vila com um esquadrão fictício, sem ler sessões reais
  --port <n>     porta do servidor local (padrão ${DEFAULT_PORT})
  --stop         encerra o servidor dessa porta
  --json         mostra as sessões das últimas 24 h no terminal, sem conteúdo de conversa
  --help         mostra esta ajuda`,
  `Vila do Véu (veil-village)

Usage: node bin/cli.js [options]

  (no option)    opens the village with this computer's sessions, read-only
  --chat         lets you talk to Claude Code from the village (sends messages and uses your plan)
  --private      hides title, project, folder and session id; use it on streams and screenshots
  --demo         opens the village with a made-up squad, without reading real sessions
  --port <n>     local server port (default ${DEFAULT_PORT})
  --stop         closes the server on that port
  --json         prints the sessions of the last 24 h, without conversation content
  --help         shows this help`,
);

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const port = has('--port') ? Number(args[args.indexOf('--port') + 1]) : DEFAULT_PORT;

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

const OPTIONS = ['--demo', '--chat', '--private', '--port', '--stop', '--json', '--help'];
const unknown = args.find((arg, i) => !OPTIONS.includes(arg) && args[i - 1] !== '--port');

if (unknown) {
  // um erro de digitação em --private não pode abrir a vila sem proteção
  fail(say(`Opção desconhecida: ${unknown}. Veja --help.`, `Unknown option: ${unknown}. See --help.`));
} else if (has('--help')) {
  console.log(HELP);
} else if (has('--chat') && has('--private')) {
  fail(say('--chat e --private não funcionam juntos: a conversa mostra texto, e o modo privado promete não mostrar.', '--chat and --private do not work together: chat shows text, and private mode promises not to.'));
} else if (!Number.isInteger(port) || port < 1 || port > 65535) {
  fail(say('Porta inválida: use um número de 1 a 65535.', 'Invalid port: use a number from 1 to 65535.'));
} else if (has('--json')) {
  const watcher = new Watcher();
  const sessions = has('--private') ? createView({ hidden: true })(await watcher.scan()) : (await watcher.scan()).map(withoutConversation);
  const sources = watcher.sources.map(({ agent, root }) => ({ agent, root: has('--private') ? undefined : root.replace(homedir(), '~') }));
  console.log(JSON.stringify({ sources, sessions }, null, 2));
} else if (has('--stop')) {
  try {
    const response = await fetch(`http://${HOST}:${port}/stop`, { method: 'POST', headers: { 'X-Veu': 'stop' } });
    if (!response.ok) throw new Error();
    console.log(say('Vila encerrada.', 'Village closed.'));
  } catch {
    fail(say(`Nenhuma vila respondeu na porta ${port}.`, `No village answered on port ${port}.`));
  }
} else {
  try {
    const demo = has('--demo');
    const hidden = has('--private');
    const { url } = await startServer({ source: demo ? new DemoSquad() : new Watcher(), port, demo, hidden, chatRunner: demo ? runDemoChat : has('--chat') ? runClaude : null });
    console.log(`Vila do Véu${demo ? ' (demo)' : ''}${hidden ? say(' (privado)', ' (private)') : ''}${has('--chat') && !demo ? say(' (com conversa)', ' (with chat)') : ''}: ${url}\n${say('Para encerrar: Ctrl+C ou --stop', 'To close it: Ctrl+C or --stop')}`);
  } catch (error) {
    fail(error.code === 'EADDRINUSE' ? say(`A porta ${port} já está em uso. Tente --port ${port + 1} ou --stop.`, `Port ${port} is already in use. Try --port ${port + 1} or --stop.`) : error.message);
  }
}

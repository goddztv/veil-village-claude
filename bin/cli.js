#!/usr/bin/env node
import { homedir } from 'node:os';
import { runClaude } from '../src/chat.js';
import { DemoSquad, runDemoChat } from '../src/demo.js';
import { createView, withoutConversation } from '../src/public-view.js';
import { HOST, startServer } from '../src/server.js';
import { Watcher } from '../src/watchers/index.js';

const DEFAULT_PORT = 4817;
const HELP = `Vila do Véu (veil-village)

Uso: node bin/cli.js [opções]

  (sem opção)    abre a vila com as sessões deste computador, somente leitura
  --chat         permite conversar com o Claude Code pela vila (envia mensagens e gasta o seu plano)
  --private      esconde título, projeto, pasta e id de sessão; use em live e screenshot
  --demo         abre a vila com um esquadrão fictício, sem ler sessões reais
  --port <n>     porta do servidor local (padrão ${DEFAULT_PORT})
  --stop         encerra o servidor dessa porta
  --json         mostra as sessões das últimas 24 h no terminal, sem conteúdo de conversa
  --help         mostra esta ajuda`;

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
  fail(`Opção desconhecida: ${unknown}. Veja --help.`);
} else if (has('--help')) {
  console.log(HELP);
} else if (has('--chat') && has('--private')) {
  fail('--chat e --private não funcionam juntos: a conversa mostra texto, e o modo privado promete não mostrar.');
} else if (!Number.isInteger(port) || port < 1 || port > 65535) {
  fail('Porta inválida: use um número de 1 a 65535.');
} else if (has('--json')) {
  const watcher = new Watcher();
  const sessions = has('--private') ? createView({ hidden: true })(await watcher.scan()) : (await watcher.scan()).map(withoutConversation);
  const sources = watcher.sources.map(({ agent, root }) => ({ agent, root: has('--private') ? undefined : root.replace(homedir(), '~') }));
  console.log(JSON.stringify({ sources, sessions }, null, 2));
} else if (has('--stop')) {
  try {
    const response = await fetch(`http://${HOST}:${port}/stop`, { method: 'POST', headers: { 'X-Veu': 'stop' } });
    if (!response.ok) throw new Error();
    console.log('Vila encerrada.');
  } catch {
    fail(`Nenhuma vila respondeu na porta ${port}.`);
  }
} else {
  try {
    const demo = has('--demo');
    const hidden = has('--private');
    const { url } = await startServer({ source: demo ? new DemoSquad() : new Watcher(), port, demo, hidden, chatRunner: demo ? runDemoChat : has('--chat') ? runClaude : null });
    console.log(`Vila do Véu${demo ? ' (demo)' : ''}${hidden ? ' (privado)' : ''}${has('--chat') && !demo ? ' (com conversa)' : ''} em ${url}\nPara encerrar: Ctrl+C ou --stop`);
  } catch (error) {
    fail(error.code === 'EADDRINUSE' ? `A porta ${port} já está em uso. Tente --port ${port + 1} ou --stop.` : error.message);
  }
}

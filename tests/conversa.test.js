import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chat, runClaude } from '../src/chat.js';
import { DemoSquad, runDemoChat } from '../src/demo.js';
import { startServer } from '../src/server.js';
import { apagar } from './apagar.js';

const ID = '00000000-0000-4000-8000-0000000000aa';
const COPY = '00000000-0000-4000-8000-00000000c0b1';
const cli = fileURLToPath(new URL('../bin/cli.js', import.meta.url));

function setup(t) {
  const folder = mkdtempSync(join(tmpdir(), 'veu-conversa-'));
  t.after(() => apagar(folder));
  const log = join(folder, 'registro.jsonl');
  Object.assign(process.env, { VEU_CLAUDE: fileURLToPath(new URL('./fixtures/claude-simulado/cli.js', import.meta.url)), VEU_REGISTRO: log, CLAUDECODE: '1' });
  t.after(() => ['VEU_CLAUDE', 'VEU_REGISTRO', 'CLAUDECODE'].forEach((name) => delete process.env[name]));
  const session = { id: `claude-code:${ID}`, agent: 'claude-code', parentId: null, folder, status: 'done' };
  return { folder, session, calls: () => readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) };
}
/** Envia e espera a resposta terminar. */
function talk(chat, ...message) {
  return new Promise((done, fail) => {
    chat.onChange = (thread) => !thread.busy && done(structuredClone(thread));
    const problem = chat.send(...message);
    if (problem) fail(new Error(problem));
  });
}

test('conversa: fala com uma cópia, só com leitura, e o texto não vai na linha de comando', { timeout: 15_000 }, async (t) => {
  const { folder, session, calls } = setup(t);
  const chat = new Chat({ onChange() {} });
  const words = 'oi "; rm -rf / $(x) --tools Bash';
  const first = await talk(chat, session, words);
  assert.deepEqual(first.messages, [{ who: 'you', text: words }, { who: 'agent', text: 'Resposta simulada' }]);
  assert.equal(first.copy, `claude-code:${COPY}`);
  const [call] = calls();
  const after = (flag) => call.args[call.args.indexOf(flag) + 1];
  assert.equal(after('--resume'), ID);
  assert.ok(call.args.includes('--fork-session'), 'a sessão original não pode ser alterada');
  assert.equal(after('--tools'), 'Read,Glob,Grep');
  assert.ok(call.args.includes('--restricted') && call.args.includes('--strict-mcp-config'));
  assert.equal(call.text, words);
  assert.ok(!call.args.some((arg) => arg.includes('rm -rf')));
  assert.equal(realpathSync.native(call.cwd), realpathSync.native(folder));
  assert.equal(call.nested, null);

  await talk(chat, session, 'de novo');
  const second = calls()[1].args;
  assert.equal(second[second.indexOf('--resume') + 1], COPY);
  assert.ok(!second.includes('--fork-session'), 'a segunda mensagem continua a mesma cópia');
});

test('conversa: nova no projeto, sem login, interromper e recusas', { timeout: 15_000 }, async (t) => {
  const { session, calls } = setup(t);
  const chat = new Chat({ onChange() {} });
  await talk(chat, session, 'oi', true);
  assert.ok(!calls()[0].args.includes('--resume'));
  chat.clear(session.id);

  const refused = await talk(chat, session, 'sem login');
  assert.match(refused.messages.at(-1).text, /\/login/);
  assert.equal(refused.messages.at(-1).who, 'notice');

  const waiting = talk(chat, session, 'demora');
  assert.match(chat.send(session, 'outra'), /anterior/);
  chat.stop(session.id);
  assert.match((await waiting).messages.at(-1).text, /Interrompido/);

  assert.ok(chat.send(session, '   '));
  assert.ok(chat.send(session, 'x'.repeat(4001)));
  assert.ok(chat.send(undefined, 'oi'));
  assert.ok(chat.send({ ...session, agent: 'antigravity-app' }, 'oi'));
  assert.ok(chat.send({ ...session, parentId: 'x' }, 'oi'));
  assert.ok(chat.send({ ...session, id: 'claude-code:--dangerously' }, 'oi'));
  assert.ok(chat.send({ ...session, id: `claude-code:${COPY}`, folder: '/pasta/que/nao/existe' }, 'oi'));
});

test('rota da conversa: fechada sem --chat e no privado, e recusa outro site', async (t) => {
  const open = async (options) => {
    const server = await startServer({ source: new DemoSquad(), port: 0, demo: true, ...options });
    t.after(server.close);
    return (headers, body = { id: 'demo:1', text: 'oi' }) => fetch(`${server.url}/chat`, { method: 'POST', headers, body: JSON.stringify(body) }).then((r) => r.status);
  };
  const mine = { 'X-Veu': 'chat' };
  assert.equal(await (await open({}))(mine), 405);
  assert.equal(await (await open({ chatRunner: runClaude, hidden: true }))(mine), 405);
  const post = await open({ chatRunner: runDemoChat });
  assert.equal(await post({}), 405, 'sem o cabeçalho próprio');
  assert.equal(await post({ ...mine, Origin: 'https://site-de-fora.example' }), 403);
  assert.equal(await post(mine, { id: 'demo:1', text: 'x'.repeat(30_000) }), 400);
  assert.equal(await post(mine), 200);
});

test('--chat e --private juntos são recusados', () => {
  const { status, stderr } = spawnSync(process.execPath, [cli, '--chat', '--private'], { encoding: 'utf8', env: { ...process.env, VEU_LANG: 'pt' } });
  assert.equal(status, 1);
  assert.match(stderr, /não funcionam juntos/);
});

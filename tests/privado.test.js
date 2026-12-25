// Prova do --private: planta um segredo em cada campo dos logs e procura todos eles em tudo que o
// servidor entrega. Tudo aqui é inventado. O modo normal serve de controle: se o teste não achasse
// título, pasta e id nele, a busca não estaria provando nada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createView, workFor } from '../src/public-view.js';
import { apagar } from './apagar.js';

const cli = fileURLToPath(new URL('../bin/cli.js', import.meta.url));
const pages = fileURLToPath(new URL('../public', import.meta.url));
const ID = '5ec4e700-0000-4000-8000-000000000001';
const SUB = 'agent-5ec4e7sub';
const CONVERSATION = '5ec4e700-0000-4000-8000-000000000002';
const SECRETS = {
  titulo: 'TITULO-SECRETO',
  prompt: 'PROMPT-SECRETO',
  resposta: 'RESPOSTA-SECRETA',
  raciocinio: 'RACIOCINIO-SECRETO',
  argumento: 'ARGUMENTO-SECRETO',
  resultado: 'RESULTADO-SECRETO',
  pasta: 'pasta-secreta',
  usuario: 'usuario-secreto',
  ferramenta: 'servidor_secreto',
  sessao: ID,
  subagente: '5ec4e7sub',
  conversa: CONVERSATION,
  tituloAntigravity: 'TITULO-ANTIGRAVITY-SECRETO',
};
const NEVER = ['prompt', 'resposta', 'raciocinio', 'argumento', 'resultado']; // nem no modo normal

async function home(t) {
  const root = mkdtempSync(join(tmpdir(), 'veu-privado-'));
  t.after(() => apagar(root));
  const cwd = `C:\\Users\\${SECRETS.usuario}\\${SECRETS.pasta}`;
  const at = () => new Date().toISOString();
  const user = (content) => ({ type: 'user', timestamp: at(), cwd, sessionId: ID, message: { role: 'user', content } });
  const agent = (stop, ...content) => ({ type: 'assistant', timestamp: at(), cwd, sessionId: ID, message: { model: 'claude-ficticio-1', stop_reason: stop, content } });
  const lines = (...rows) => rows.map((r) => `${JSON.stringify(r)}\n`).join('');

  const folder = join(root, '.claude', 'projects', `C--Users-${SECRETS.usuario}-${SECRETS.pasta}`);
  mkdirSync(join(folder, ID, 'subagents'), { recursive: true });
  const log = join(folder, `${ID}.jsonl`);
  writeFileSync(log, lines(
    { type: 'custom-title', customTitle: SECRETS.titulo, sessionId: ID },
    user(SECRETS.prompt),
    agent('tool_use', { type: 'thinking', thinking: SECRETS.raciocinio }, { type: 'text', text: SECRETS.resposta }, { type: 'tool_use', id: 't1', name: `mcp__${SECRETS.ferramenta}__${SECRETS.ferramenta}`, input: { command: SECRETS.argumento } }),
  ));
  writeFileSync(join(folder, ID, 'subagents', `${SUB}.jsonl`), lines(user(SECRETS.prompt), agent('tool_use', { type: 'tool_use', id: 't2', name: 'Bash', input: { command: SECRETS.argumento } })));

  const gemini = join(root, '.gemini', 'antigravity');
  const brain = join(gemini, 'brain', CONVERSATION, '.system_generated', 'logs');
  mkdirSync(brain, { recursive: true });
  writeFileSync(join(brain, 'transcript.jsonl'), lines(
    { type: 'USER_INPUT', status: 'DONE', created_at: at(), content: SECRETS.prompt },
    { type: 'PLANNER_RESPONSE', status: 'DONE', created_at: at(), model: SECRETS.usuario, content: SECRETS.resposta, tool_calls: [{ name: 'run_command', args: { CommandLine: SECRETS.argumento } }] },
  ));
  let sqlite = true;
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(gemini, 'conversation_summaries.db'));
    db.exec('CREATE TABLE conversation_summaries (conversation_id TEXT, title TEXT, workspace_uris TEXT, parent_conversation_id TEXT)');
    db.prepare('INSERT INTO conversation_summaries VALUES (?, ?, ?, NULL)').run(CONVERSATION, SECRETS.tituloAntigravity, JSON.stringify([`file:///C:/Users/${SECRETS.usuario}/${SECRETS.pasta}`]));
    db.close();
  } catch {
    sqlite = false; // Node anterior ao 22.5: o motor também não lê esse índice
  }
  const change = () => appendFileSync(log, lines(user([{ type: 'tool_result', tool_use_id: 't1', content: SECRETS.resultado }]), agent('end_turn', { type: 'text', text: SECRETS.resposta })));
  const env = { ...process.env, HOME: root, USERPROFILE: root, CLAUDE_CONFIG_DIR: join(root, '.claude') };
  return { env, change, sqlite };
}

/** Abre a vila pelo comando de verdade e junta tudo que ela entrega: cabeçalhos, página, scripts e SSE. */
async function capture(t, place, flags) {
  const port = 20_000 + Math.floor(Math.random() * 20_000);
  const child = spawn(process.execPath, [cli, '--port', String(port), ...flags], { env: place.env });
  t.after(() => child.kill());
  let output = '';
  child.stderr.on('data', (part) => (output += part));
  await new Promise((done, fail) => {
    child.stdout.on('data', (part) => {
      output += part;
      if (output.includes('http://')) done();
    });
    child.once('exit', () => fail(new Error(output)));
  });
  const url = `http://127.0.0.1:${port}`;
  const abort = new AbortController();
  const events = await fetch(`${url}/events`, { signal: abort.signal });
  const reader = events.body.getReader();
  const text = new TextDecoder();
  let stream = JSON.stringify([...events.headers]);
  const until = async (word) => {
    while (!stream.includes(word)) stream += text.decode((await reader.read()).value, { stream: true });
  };
  await until('"status":"tool"');
  place.change();
  await until('"status":"done"');
  abort.abort();

  let files = '';
  for (const path of ['/', ...readdirSync(pages).filter((n) => /\.(js|css|svg)$/.test(n)).map((n) => `/${n}`), '/nao-existe']) {
    const response = await fetch(url + path);
    files += JSON.stringify([...response.headers]) + (await response.text());
  }
  const closed = new Promise((done) => child.once('close', done));
  child.kill();
  await closed; // a pasta temporária só pode ser apagada depois disto
  return { stream, all: stream + files + output };
}
const found = (text) => Object.keys(SECRETS).filter((key) => text.toLowerCase().includes(SECRETS[key].toLowerCase()));

test('--private: nenhum segredo chega à página, ao SSE nem ao terminal', { timeout: 20_000 }, async (t) => {
  const { stream, all } = await capture(t, await home(t), ['--private']);
  assert.deepEqual(found(all), []);
  assert.match(stream, /"hidden":true/);
  const last = JSON.parse(stream.slice(stream.lastIndexOf('data: ') + 6));
  assert.equal(last.sessions.length, 3, 'as três sessões continuam na vila');
  const allowed = ['activity', 'agent', 'id', 'lastEventAt', 'model', 'name', 'startedAt', 'status', 'subagent', 'work'];
  for (const session of last.sessions) {
    assert.deepEqual(Object.keys(session).sort(), allowed);
    assert.match(session.id, /^agente-\d+$/);
    assert.match(session.name, /^Agente \d+$/);
  }
});

test('controle, modo normal: a mesma busca acha título, pasta e id, mas nunca a conversa', { timeout: 20_000 }, async (t) => {
  const place = await home(t);
  const seen = found((await capture(t, place, [])).all);
  for (const key of ['titulo', 'pasta', 'usuario', 'sessao', ...(place.sqlite ? ['tituloAntigravity'] : [])]) assert.ok(seen.includes(key), key);
  for (const key of NEVER) assert.ok(!seen.includes(key), key);
});

test('--json --private também não mostra nenhum segredo', async (t) => {
  const { env } = await home(t);
  const { stdout, stderr } = spawnSync(process.execPath, [cli, '--json', '--private'], { env, encoding: 'utf8' });
  assert.equal(JSON.parse(stdout).sessions.length, 3);
  assert.deepEqual(found(stdout + stderr), []);
});

test('visão: ofício pela ferramenta, nomes repetidos e subagente parado', () => {
  assert.deepEqual(['generate_image', 'webview_browser', 'Bash', 'Read'].map(workFor), ['assets', 'qa', 'render', 'roteiro']);
  const base = { agent: 'claude-code', project: 'app', status: 'thinking', parentId: null };
  const view = createView();
  const twice = () => view([{ ...base, id: 'a', status: 'tool', activity: 'Bash' }, { ...base, id: 'b' }, { ...base, id: 'c', parentId: 'a', status: 'idle' }]);
  assert.deepEqual(twice().map((s) => s.name), ['app', 'app 2']);
  assert.equal(view([{ ...base, id: 'a' }])[0].work, 'render', 'pensando, continua na estação da última ferramenta');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readEnds } from '../src/log-file.js';
import { parseAntigravity } from '../src/parsers/antigravity.js';
import { hasEnough, parseClaude } from '../src/parsers/claude-code.js';
import { withoutConversation } from '../src/public-view.js';
import { MINUTE, STATUSES, resolveStatus } from '../src/status.js';
import { antigravitySources } from '../src/watchers/antigravity.js';
import { claudeSource } from '../src/watchers/claude-code.js';
import { Watcher } from '../src/watchers/index.js';

const NOW = Date.parse('2026-01-01T10:05:00Z');
const ID = '00000000-0000-4000-8000-000000000001';
const fixture = (agent, name) => fileURLToPath(new URL(`./fixtures/${agent}/${name}.jsonl`, import.meta.url));
const rows = (agent, name) => {
  const all = readFileSync(fixture(agent, name), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  return { head: all, tail: all };
};
const claude = (name) => parseClaude(rows('claude-code', name));
const antigravity = (name) => parseAntigravity(rows('antigravity', name), NOW);

function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), 'veu-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

for (const status of STATUSES) {
  test(`Claude Code: ${status}`, () => assert.equal(claude(status).status, status));
}
for (const status of ['thinking', 'tool', 'done', 'error', 'idle']) {
  test(`Antigravity: ${status}`, () => assert.equal(antigravity(status).status, status));
}

test('ferramentas em paralelo: mostra a que ainda não respondeu', () => {
  assert.equal(claude('tool').tool, 'Bash');
  assert.equal(antigravity('tool').tool, 'run_command');
});

test('subagentes: terminam ao entregar o resultado e apontam para quem chamou', () => {
  assert.equal(claude('subagente').status, 'done');
  assert.equal(antigravity('subagente').status, 'done');
  assert.equal(antigravity('subagente').parent, '00000000-0000-4000-8000-0000000000aa');
});

test('Antigravity: comando em segundo plano não prende o status em "tool"', () => {
  assert.equal(antigravity('segundo-plano').status, 'thinking');
});

test('Antigravity: erro recente ainda é "thinking", porque o agente costuma continuar', () => {
  assert.equal(parseAntigravity(rows('antigravity', 'error'), Date.parse('2026-01-01T10:00:10Z')).status, 'thinking');
});

test('relógio e processo: render longo, processo fechado, turno encerrado e descanso', () => {
  const at = (status, minutes) => ({ status, lastEventAt: NOW - minutes * MINUTE });
  const live = (status, minutes = 0) => ({ status, updatedAt: NOW - minutes * MINUTE });
  assert.equal(resolveStatus(at('tool', 95), live('busy', 96), NOW), 'tool');
  assert.equal(resolveStatus(at('tool', 95), null, NOW), 'idle');
  assert.equal(resolveStatus(at('tool', 1), null, NOW), 'tool');
  assert.equal(resolveStatus(at('thinking', 2), live('idle'), NOW), 'done');
  assert.equal(resolveStatus(at('done', 5), live('busy'), NOW), 'thinking');
  assert.equal(resolveStatus(at('done', 5), live('idle'), NOW), 'done');
  assert.equal(resolveStatus(at('done', 31), live('idle', 31), NOW), 'idle');
  assert.equal(resolveStatus(at('waiting', 95), live('busy', 96), NOW), 'waiting');
  assert.equal(resolveStatus(at('tool', 31), undefined, NOW), 'idle');
});

test('log grande: lê só as pontas e cresce até achar o que precisa', async (t) => {
  const file = join(sandbox(t), 'grande.jsonl');
  const lines = readFileSync(fixture('claude-code', 'done'), 'utf8');
  writeFileSync(file, lines + `${JSON.stringify({ type: 'enchimento', x: 'x'.repeat(5000) })}\n`.repeat(200) + '{"type":"cortada');
  const { tail } = await readEnds(file, hasEnough, 2048);
  assert.equal(parseClaude({ head: [], tail }).status, 'done');
});

test('watcher: acha as duas ferramentas, percebe mudança e não altera os logs', async (t) => {
  const dir = sandbox(t);
  const project = join(dir, 'claude', 'projects', '-home-exemplo-projeto-ficticio');
  const logs = join(dir, 'gemini', 'antigravity-cli', 'brain', ID, '.system_generated', 'logs');
  mkdirSync(project, { recursive: true });
  mkdirSync(logs, { recursive: true });
  const log = join(project, `${ID}.jsonl`);
  copyFileSync(fixture('claude-code', 'tool'), log);
  copyFileSync(fixture('antigravity', 'done'), join(logs, 'transcript.jsonl'));

  const sources = [claudeSource({ root: join(dir, 'claude') }), ...antigravitySources({ home: join(dir, 'gemini') })];
  assert.deepEqual(sources.map((s) => s.agent), ['claude-code', 'antigravity-cli']);
  const watcher = new Watcher({ sources });
  const before = readFileSync(log);
  const find = (sessions, agent) => sessions.find((s) => s.agent === agent);

  const first = await watcher.scan(NOW);
  assert.equal(find(first, 'claude-code').status, 'tool');
  assert.equal(find(first, 'claude-code').project, 'projeto-ficticio');
  assert.equal(find(first, 'claude-code').resumeCommand, `claude --resume ${ID}`);
  assert.equal(find(first, 'antigravity-cli').status, 'done');
  assert.deepEqual(readFileSync(log), before);

  appendFileSync(log, readFileSync(fixture('claude-code', 'done')));
  appendFileSync(log, readFileSync(fixture('claude-code', 'waiting')));
  assert.equal(find(await watcher.scan(NOW), 'claude-code').status, 'waiting');
});

test('privacidade: nem a memória do watcher nem a saída guardam conteúdo de conversa', async (t) => {
  const project = join(sandbox(t), 'projects', '-home-exemplo-projeto-ficticio');
  mkdirSync(project, { recursive: true });
  const secret = 'SEGREDO-INVENTADO';
  const line = (o) => JSON.stringify({ timestamp: '2026-01-01T10:00:00Z', cwd: '/home/exemplo/projeto-ficticio', ...o });
  const texto = `${'palavras inventadas '.repeat(3)}${secret}`;
  writeFileSync(join(project, `${ID}.jsonl`), [
    line({ type: 'custom-title', customTitle: 'TITULO-INVENTADO' }),
    line({ type: 'user', message: { content: texto } }),
    line({ type: 'assistant', message: { model: 'm', stop_reason: 'tool_use', content: [{ type: 'tool_use', id: '1', name: 'Bash', input: { command: secret } }] } }),
  ].join('\n'));
  const watcher = new Watcher({ sources: [claudeSource({ root: join(project, '..', '..') })] });
  const sessions = await watcher.scan(NOW);
  assert.equal(sessions.length, 1);
  const output = JSON.stringify(sessions.map(withoutConversation));
  assert.ok(!output.includes(secret) && !output.includes('TITULO-INVENTADO'));
  assert.ok(!JSON.stringify([...watcher.cache.values()]).includes(secret));
});

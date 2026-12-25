import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { STATUSES } from '../src/status.js';

const cli = fileURLToPath(new URL('../bin/cli.js', import.meta.url));
const ler = (nome) => readFileSync(new URL(`../${nome}`, import.meta.url), 'utf8');

test('modelo comum tem os sete status combinados', () => {
  assert.deepEqual([...STATUSES].sort(), ['done', 'error', 'idle', 'thinking', 'tool', 'typing', 'waiting']);
});

test('--help funciona e opção com erro de digitação não abre a vila', () => {
  assert.match(execFileSync(process.execPath, [cli, '--help'], { encoding: 'utf8' }), /--private/);
  assert.equal(spawnSync(process.execPath, [cli, '--privado']).status, 1);
});

test('a skill responde por /veu e o projeto não tem dependências', () => {
  assert.match(ler('SKILL.md'), /^name: veu$/m);
  assert.equal(JSON.parse(ler('package.json')).dependencies, undefined);
});

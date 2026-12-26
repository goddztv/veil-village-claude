import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DemoSquad } from '../src/demo.js';
import { pickLanguage, translated } from '../public/i18n.js';
import { ALL_TALK } from '../public/gossip.js';
import { ALL_LINES } from '../public/replies.js';
import { SOUNDS } from '../public/sound.js';
import { ALL_EVENTS } from '../public/squad.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const pages = readdirSync(new URL('../public/', import.meta.url)).filter((n) => n.endsWith('.js'));

test('idioma: todo texto da página, da demo e dos avisos tem versão em inglês', () => {
  const texts = new Set([...ALL_LINES, ...ALL_TALK, ...ALL_EVENTS, ...new DemoSquad().sessions().map((s) => s.title)]);
  for (const name of pages) for (const [, text] of read(`public/${name}`).matchAll(/\bt\('([^']+)'/g)) texts.add(text);
  const html = read('public/index.html');
  for (const [, text] of html.matchAll(/data-t(?=[ >])[^>]*>([^<]+)</g)) texts.add(text);
  for (const [, text] of html.matchAll(/data-t-label aria-label="([^"]+)"/g)) texts.add(text);
  for (const [, text] of read('src/chat.js').matchAll(/'([A-ZÀ-Ú][^'\n]+ [^'\n]+\.)'/g)) texts.add(text);
  assert.ok(texts.size > 150, `só ${texts.size} textos encontrados`);
  assert.deepEqual([...texts].filter((text) => !translated(text) && !translated(text.trim())), []);
  for (const { label, label_en } of Object.values(JSON.parse(read('scenes/vila-do-veu/manifest.json')).stations)) assert.ok(label && label_en);
});

test('idioma: a escolha segue URL, preferência salva, navegador e, por fim, inglês', () => {
  assert.equal(pickLanguage('en', 'pt', 'pt-BR'), 'en');
  assert.equal(pickLanguage(null, 'pt', 'en-US'), 'pt');
  assert.equal(pickLanguage(null, null, 'pt-BR'), 'pt');
  assert.equal(pickLanguage('<x>', null, 'fr-FR'), 'en');
});

test('idioma: o comando responde nos dois', () => {
  const cli = fileURLToPath(new URL('../bin/cli.js', import.meta.url));
  const help = (VEU_LANG) => spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8', env: { ...process.env, VEU_LANG } }).stdout;
  assert.match(help('pt'), /Uso:/);
  assert.match(help('en'), /Usage:/);
});

test('som: todo som pedido pela página existe', () => {
  const asked = pages.flatMap((name) => [...read(`public/${name}`).matchAll(/\bsound\(([^;]*)\)/g)].flatMap(([, call]) => [...call.matchAll(/'([a-z]+)'/g)].map((m) => m[1])));
  const names = asked.filter((name) => !['arvore', 'quadro'].includes(name));
  assert.ok(names.length > 8);
  assert.deepEqual(names.filter((name) => !SOUNDS.includes(name)), []);
});

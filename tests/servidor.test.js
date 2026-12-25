import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { request } from 'node:http';
import { DemoSquad } from '../src/demo.js';
import { resolveFile, startServer } from '../src/server.js';
import { STATUSES } from '../src/status.js';
import { stationFor } from '../public/station.js';

const scene = new URL('../scenes/vila-do-veu/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', scene), 'utf8'));

function ask(url, { method = 'GET', headers = {}, path = '/' } = {}) {
  return new Promise((done, fail) => {
    const { hostname, port } = new URL(url);
    const call = request({ hostname, port, path, method, headers }, (response) => {
      let body = '';
      response.on('data', (part) => {
        body += part;
        if (response.headers['content-type'].startsWith('text/event-stream')) {
          call.destroy();
          done({ status: response.statusCode, headers: response.headers, body });
        }
      });
      response.on('end', () => done({ status: response.statusCode, headers: response.headers, body }));
    });
    call.on('error', (error) => error.code !== 'ECONNRESET' && fail(error));
    call.end();
  });
}

async function village(t) {
  const { url, close } = await startServer({ source: new DemoSquad(), port: 0, demo: true });
  t.after(close);
  return url;
}

test('servidor: só 127.0.0.1, recusa outro Host e outros métodos', async (t) => {
  const url = await village(t);
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal((await ask(url)).status, 200);
  assert.equal((await ask(url, { headers: { host: 'site-de-fora.example' } })).status, 403);
  assert.equal((await ask(url, { method: 'POST' })).status, 405);
  assert.equal((await ask(url, { method: 'POST', path: '/stop' })).status, 405);
  assert.match((await ask(url)).headers['content-security-policy'], /default-src 'none'/);
});

test('servidor: não entrega arquivos fora de public/ e scenes/', () => {
  assert.ok(resolveFile('/'));
  assert.ok(resolveFile('/scenes/vila-do-veu/manifest.json'));
  for (const path of ['/../package.json', '/%2e%2e/package.json', '/scenes/..%2f..%2fpackage.json', '/scenes/%2e%2e%5c%2e%2e%5cpackage.json', '/vendor/three/LICENSE', '/%']) {
    const file = resolveFile(path);
    assert.ok(file === null || /[\\/](public|scenes)[\\/]/.test(file), path);
  }
});

test('SSE entrega o esquadrão fictício, que começa em paz', async (t) => {
  const { body } = await ask(await village(t), { path: '/events' });
  const { demo, sessions } = JSON.parse(body.replace(/^data: /, ''));
  assert.equal(demo, true);
  assert.deepEqual([...new Set(sessions.map((s) => s.status))].sort(), STATUSES.filter((s) => s !== 'error').sort());
  assert.ok(sessions.every((s) => s.id.startsWith('demo:') && s.project === 'projeto-ficticio' && s.resumeCommand === null));
});

test('demo: cada rodada tem uma invasão que começa e termina, e passa pelos sete status', async () => {
  const squad = new DemoSquad({ calm: 1, war: 1, stagger: 1 });
  const errors = [];
  const seen = new Set();
  await new Promise((done) => {
    const stop = squad.watch((sessions) => {
      sessions.forEach((s) => seen.add(s.status));
      errors.push(sessions.filter((s) => s.status === 'error').length);
      if (errors.length === 20) {
        stop();
        done();
      }
    });
  });
  assert.deepEqual([...seen].sort(), [...STATUSES].sort());
  assert.equal(Math.max(...errors), 1);
  assert.ok(errors.lastIndexOf(0) > errors.indexOf(1), 'o erro passa');
});

test('cena: sete estações, modelos presentes e leves, e todo status tem lugar', () => {
  assert.deepEqual(Object.keys(manifest.stations).sort(), ['arena', 'arvore', 'cha', 'missoes', 'quadro', 'santuario', 'selos']);
  const files = readdirSync(new URL('models/', scene));
  const used = [...manifest.scenery, manifest.actor, manifest.props, manifest.sign.model, manifest.battle.model, ...Object.values(manifest.stations).map((s) => s.model)];
  assert.deepEqual(used.map((name) => `${name}.glb`).sort(), files.sort());
  const total = files.reduce((sum, name) => sum + statSync(new URL(`models/${name}`, scene)).size, 0);
  assert.ok(total < 600 * 1024, `cena com ${total} bytes`);
  for (const status of STATUSES) for (const work of ['roteiro', 'assets', 'render', 'qa', undefined]) assert.ok(manifest.stations[stationFor({ status, work })]);
});

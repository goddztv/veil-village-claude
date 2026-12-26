import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_TALK, GUARDS, Gossip } from '../public/gossip.js';

const people = [
  { id: 'a', name: 'Iara', status: 'thinking', title: 'TITULO-SECRETO', folder: 'PASTA-SECRETA', activity: 'FERRAMENTA-SECRETA' },
  { id: 'b', name: 'Lia', status: 'waiting', title: 'TITULO-SECRETO' },
  { id: 'c', name: 'my-app', status: 'done' },
];
/** Roda sem esperar: cada later entra numa fila que o teste esvazia. */
function room() {
  const said = [];
  const jobs = [];
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gossip = new Gossip({ post: (who, text) => said.push({ who: who.name, text }), react: (symbol) => said.push({ symbol }), later: (fn) => jobs.push(fn), random });
  return { gossip, said, run: (limit = 500) => { while (jobs.length && limit--) jobs.shift()(); } };
}

test('papo: um acontecimento vira fala de quem viveu, reação e resposta de outro', () => {
  const { gossip, said, run } = room();
  gossip.event('done', people[2], people);
  run();
  assert.equal(said[0].who, 'my-app');
  assert.equal(said[1].symbol, '👏');
  assert.ok(['Iara', 'Lia'].includes(said[2].who));
  assert.equal(said.length, 3);
});

test('papo: dois conversam entre si, e com pouca gente os guardas completam', () => {
  for (const crowd of [people, people.slice(0, 1), []]) {
    const { gossip, said, run } = room();
    for (let i = 0; i < 20; i++) {
      gossip.smalltalk(crowd);
      run();
    }
    const names = new Set(said.map((s) => s.who));
    assert.ok(names.size >= 2, 'ninguém fala sozinho');
    if (crowd.length < 2) assert.ok(GUARDS.some((g) => names.has(g.name)));
    assert.ok(said.every((s) => !/\{\w\}/.test(s.text)), 'nome não preenchido');
  }
});

test('papo: erro passa na frente da conversa à toa', () => {
  const { gossip, said, run } = room();
  gossip.event('done', people[2], people);
  gossip.event('thinking', people[0], people);
  gossip.event('error', people[1], people);
  run();
  assert.deepEqual(said.filter((s) => s.symbol).map((s) => s.symbol), ['👏', '⚔️']);
});

test('papo: quem é chamado pelo nome responde com o status real; nome dentro de palavra não conta', () => {
  const { gossip, said, run } = room();
  gossip.answer('LIA, cadê você?', people);
  run();
  assert.equal(said.length, 1);
  assert.equal(said[0].who, 'Lia');
  assert.match(said[0].text, /esperando você/);
  gossip.answer('e o my-app?', people);
  run();
  assert.match(said[1].text, /Terminei/);
  gossip.answer('a família vai bem', people);
  run();
  assert.doesNotMatch(said[2].text, /esperando você/);
  assert.equal(gossip.answer('chamada geral', people), 'call');
  assert.equal(gossip.answer('hora do chá', people), 'tea');
});

test('papo: as falas nunca levam título, pasta ou ferramenta', () => {
  const { gossip, said, run } = room();
  for (const kind of ['arrive', 'thinking', 'roteiro', 'assets', 'render', 'qa', 'waiting', 'done', 'error', 'recovered']) for (const who of people) {
    gossip.event(kind, who, people);
    run();
  }
  gossip.rollCall(people);
  run();
  assert.ok(said.length > 60);
  assert.ok(!JSON.stringify(said).includes('SECRET'));
  assert.ok(ALL_TALK.length > 80);
});

test('papo: com o relógio de verdade, chamado como o navegador exige', async (context) => {
  const real = globalThis.setTimeout;
  context.after(() => (globalThis.setTimeout = real));
  // no navegador, setTimeout chamado como método de outro objeto falha com "Illegal invocation"
  globalThis.setTimeout = function (fn) {
    assert.ok(this === undefined || this === globalThis);
    return real(fn, 0);
  };
  const said = [];
  new Gossip({ post: (who, text) => said.push(text) }).event('done', people[2], people);
  await new Promise((resolve) => real(resolve, 200));
  assert.equal(said.length, 2);
});

import { t } from './i18n.js';

// A conversa do esquadrão: os agentes comentam o que acontece na vila e puxam assunto entre si.
// Tudo é fala pronta, montada só com nome, status e estação. Nada vem de prompt, comando ou resposta.

/** Quem começa cada assunto é {a}; quem responde é {b}. O número diz quem fala. */
const TALKS = [
  [[0, '{b}, seu capuz está ao contrário.'], [1, 'É estilo. Você não entenderia.'], [0, 'Entendi que você se vestiu no escuro.']],
  [[0, 'Alguém mexeu no meu pergaminho?'], [1, 'Depende. Ele estava perto do chá?'], [0, '{b}…'], [1, 'Então não fui eu.']],
  [[0, 'Aposto que termino antes de você, {b}.'], [1, 'Aposta aceita. Quem perder lava as xícaras.'], [0, 'São quarenta xícaras.'], [1, 'Então corre.']],
  [[0, 'Ouvi um barulho perto da barreira.'], [1, 'Era o vento.'], [0, 'O vento não pede desculpa quando tropeça.']],
  [[0, 'Treinei um selo novo hoje.'], [1, 'E funcionou?'], [0, 'A arena ainda está de pé. Conta como sim.']],
  [[0, '{b}, qual é o segredo da concentração?'], [1, 'Silêncio.'], [0, 'E depois?'], [1, '…Silêncio, {a}.']],
  [[0, 'A árvore do pátio perdeu mais folhas.'], [1, 'Ela não perdeu. Está treinando arremesso.']],
  [[0, 'Um dia vão contar histórias sobre este esquadrão.'], [1, 'Vão contar que você dormiu na reunião.'], [0, 'Eu estava meditando com ronco.']],
  [[0, 'Os Rasga-Véu estão quietos demais.'], [1, 'Não fala isso em voz alta!'], [0, 'Só comentei…'], [1, 'Foi assim que começou da última vez.']],
  [[0, 'Quem escreveu "volto já" no quadro de missões?'], [1, 'Está lá desde o inverno.'], [0, 'De qual ano?']],
  [[0, '{b}, me ensina aquela sequência de mãos?'], [1, 'Primeiro, respira. Segundo, não derruba o tinteiro.'], [0, 'Tarde demais para o segundo.']],
  [[0, 'O chá de hoje está forte.'], [1, 'Isso é tinta de selo, {a}.'], [0, 'Explica o gosto de feitiço.']],
  [[0, 'Se eu virar lenda, quero uma estátua.'], [1, 'Posso fazer uma de palha agora mesmo.']],
  [[0, 'Hoje a vila está bonita, né?'], [1, 'Está. Dá até vontade de defender.']],
];

const EVENTS = {
  arrive: { say: ['Cheguei à vila! Onde deixo o pergaminho?', 'Presente! Qual é a missão?'], reply: ['Bem-vindo ao esquadrão, {a}!', 'Mais um! A sala de missões é logo ali.'] },
  thinking: { say: ['Silêncio, estou juntando energia para esta missão.', 'Preciso pensar nesta com calma.'], reply: ['Dá para ver a aura azul daqui, {a}.', 'Pensa alto, {a}! Mentira, pensa baixo.'] },
  roteiro: { say: ['Estou na sala de missões, no meio dos pergaminhos.', 'Lendo os mapas desta missão.'], reply: ['Se achar minha caneta aí, {a}, me avisa.', 'Boa leitura, {a}. Não dobra as páginas!'] },
  assets: { say: ['Na oficina de selos, com tinta até o cotovelo.'], reply: ['Guarda um selo bonito para mim, {a}!'] },
  render: { say: ['Indo para a arena. Hoje o treino é pesado!', 'Arena aberta, técnica em andamento.'], reply: ['Vai com tudo, {a}!', 'Poupa os bonecos de palha, {a}.'] },
  qa: { say: ['No santuário, conferindo a barreira.'], reply: ['Se tiver rachadura, grita, {a}.'] },
  waiting: { say: ['Capitão, preciso de você no quadro de missões!', 'Travei aqui: só ando com a sua resposta, capitão.'], reply: ['Capitão! {a} está acenando faz tempo.', 'Alguém chama o capitão para {a}?', 'O pergaminho vermelho de {a} está até brilhando.'] },
  done: { say: ['Missão cumprida! Pode conferir, capitão.', 'Terminei! Quem põe a água no fogo?'], reply: ['Boa, {a}! O chá é por minha conta.', 'Mandou bem, {a}!', 'Já? Eu nem amarrei a sandália ainda.'] },
  error: { say: ['O Véu rasgou no meu posto! Preciso de ajuda!', 'Deu erro aqui! Eles estão entrando!'], reply: ['Aguenta firme, {a}, estou indo!', 'Todos com {a}! Protejam a vila!', 'Rasga-Véu de novo? Hoje não!'] },
  recovered: { say: ['Fenda fechada. Obrigado, pessoal!', 'Consegui sair dessa. A vila está segura.'], reply: ['Ninguém rasga o nosso Véu, {a}!', 'Conta quantos você derrubou, {a}. Eu contei os meus.'] },
};
const BATTLE = ['Segura a linha!', 'Esse é meu!', 'Pela vila!', 'Voltem para a fenda!', 'Capitão, clica neles! Ajuda aqui!', 'Cuidado atrás de você, {b}!'];
const REACTIONS = { done: '👏', recovered: '🔥', arrive: '👋', error: '⚔️' };
const NOW = {
  thinking: 'Aqui, capitão! Estou pensando na missão.',
  tool: 'Aqui, capitão! Estou no meio de uma técnica.',
  typing: 'Aqui, capitão! Escrevendo a resposta agora.',
  waiting: 'Capitão, estou esperando você! Olha o meu pergaminho.',
  done: 'Aqui, capitão! Terminei e estou descansando.',
  error: 'Capitão, estou com um erro! Socorro!',
  idle: 'Aqui, capitão! Estou livre, só passeando.',
};
const ANSWERS = [
  { match: /\b(chamada|reuniao|status|quem esta|roll call|meeting|report)\b/, lines: [], act: 'call' },
  { match: /\b(oi|ola|opa|bom dia|boa tarde|boa noite|hi|hello|hey|good (morning|evening))\b/, lines: ['Capitão na vila! Postura, pessoal!', 'Oi, capitão! Estávamos trabalhando, juro.'], many: 2 },
  { match: /\b(cha|cafe|pausa|descans\w*|tea|coffee|break)\b/, lines: ['Alguém falou em chá?', 'Já estou com a xícara na mão.', 'Capitão, você é o melhor capitão.'], many: 3, act: 'tea' },
  { match: /\b(valeu|obrigad\w|parabens|boa|mandaram bem|thanks|thank you|great|good job|nice)\b/, lines: ['Pelo esquadrão, capitão!', 'Ouviram? O capitão elogiou. Anotem a data.'], many: 2, act: 'cheer' },
  { match: /\b(erro|invas\w*|ataque|guerra|rasga|error|invasion|attack|war)\b/, lines: ['Estou de olho na barreira, capitão.', 'Se eles vierem, a gente segura.'], many: 2 },
];
const SHRUG = ['Entendido, capitão! Acho.', 'Anotado no pergaminho.', 'O esquadrão está com você, capitão.', 'Vou fingir que entendi, capitão.'];
export const ALL_TALK = [
  ...TALKS.flat().map(([, text]) => text),
  ...Object.values(EVENTS).flatMap(({ say, reply }) => [...say, ...reply]),
  ...BATTLE,
  ...Object.values(NOW),
  ...ANSWERS.flatMap(({ lines }) => lines),
  ...SHRUG,
];

/** Guardas da vila: puxam conversa quando há menos de dois agentes, para ninguém falar sozinho. */
export const GUARDS = [
  { id: 'guarda:1', name: t('Guarda Sol'), guard: true },
  { id: 'guarda:2', name: t('Guarda Lua'), guard: true },
];

const letters = /[^\p{L}\p{N}]+/gu;
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * post(quem, texto) mostra a fala, typing(quem | null) mostra quem está digitando,
 * react(símbolo) reage à última fala. later(fn, ms) existe para os testes não esperarem.
 */
export class Gossip {
  constructor({ post, typing = () => {}, react = () => {}, later = (fn, ms) => setTimeout(fn, ms), random = Math.random }) {
    Object.assign(this, { post, typing, react, later, random });
    this.queue = []; // assuntos esperando a vez
    this.busy = false;
    this.last = null;
  }

  pick(list) {
    return list[Math.floor(this.random() * list.length)];
  }

  /** Todo mundo menos quem já está falando; faltando gente, entram os guardas. */
  partner(people, ...except) {
    const free = people.filter((p) => !except.some((e) => e.id === p.id));
    return this.pick(free.length ? free : GUARDS);
  }

  play(lines, urgent = false) {
    if (urgent) this.queue = [lines];
    else if (this.queue.length < 3) this.queue.push(lines);
    if (!this.busy) this.next();
  }

  next() {
    const lines = this.queue.shift();
    this.busy = Boolean(lines);
    if (!lines) return;
    const speak = (i) => {
      const line = lines[i];
      if (!line) return void this.later(() => this.next(), 900);
      if (line.react) {
        this.react(line.react);
        return void this.later(() => speak(i + 1), 500);
      }
      this.typing(line.who);
      this.later(() => {
        this.typing(null);
        this.post(line.who, line.text);
        this.later(() => speak(i + 1), 700);
      }, 700 + Math.min(1500, line.text.length * 22));
    };
    speak(0);
  }

  line(who, text, values) {
    return { who, text: t(text, values) };
  }

  /** Um acontecimento de verdade: quem viveu comenta, alguém responde. */
  event(kind, who, people) {
    const { say, reply } = EVENTS[kind] ?? {};
    if (!say) return;
    const other = this.partner(people, who);
    const lines = [this.line(who, this.pick(say)), this.line(other, this.pick(reply), { a: who.name })];
    if (REACTIONS[kind]) lines.splice(1, 0, { react: REACTIONS[kind] });
    this.play(lines, kind === 'error');
  }

  /** Assunto à toa entre dois do esquadrão, ou gritos se a vila estiver sob ataque. */
  smalltalk(people, battle = false) {
    if (this.busy) return;
    const a = this.partner(people);
    const b = this.partner(people, a);
    if (battle) return this.play([this.line(a, this.pick(BATTLE), { b: b.name })]);
    let talk;
    do talk = this.pick(TALKS);
    while (talk === this.last);
    this.last = talk;
    this.play(talk.map(([n, text]) => this.line([a, b][n], text, { a: a.name, b: b.name })));
  }

  /** Você falou no grupo. Devolve um efeito para a cena: 'tea', 'cheer', 'call' ou null. */
  answer(text, people) {
    const words = ` ${plain(text).replace(letters, ' ').trim()} `;
    const crowd = people.length ? people : GUARDS;
    const called = people.filter((p) => words.includes(` ${plain(p.name).replace(letters, ' ').trim()} `));
    if (called.length) {
      this.play(called.slice(0, 3).map((p) => this.line(p, NOW[p.status] ?? NOW.idle)), true);
      return null;
    }
    const found = ANSWERS.find(({ match }) => match.test(words));
    if (found?.act === 'call') return 'call';
    const speakers = [];
    for (let i = 0; i < Math.min(found?.many ?? 1, Math.max(2, crowd.length)); i++) speakers.push(this.partner(crowd, ...speakers));
    const lines = [...(found?.lines ?? [this.pick(SHRUG)])];
    this.play(speakers.map((who, i) => this.line(who, lines[i % lines.length])), true);
    return found?.act ?? null;
  }

  /** Chamada: cada um diz o que está fazendo de verdade. */
  rollCall(people) {
    const crowd = people.slice(0, 7);
    this.play(crowd.length ? crowd.map((p) => this.line(p, NOW[p.status] ?? NOW.idle)) : GUARDS.map((g) => this.line(g, NOW.idle)), true);
  }
}

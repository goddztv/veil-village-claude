import { createChat } from './chat-panel.js';
import { lang, memory, switchLanguage, t, translatePage } from './i18n.js';
import { GROUP, STATUS_LABEL, byUrgency } from './labels.js';
import { Gossip } from './gossip.js';
import { createActivity, createFace, createSquadChat } from './squad.js';
import { createSound } from './sound.js';

translatePage();
const sound = createSound(document.querySelector('#sound'));
const language = document.querySelector('#language');
language.textContent = lang === 'pt' ? 'English' : 'Português';
language.lang = lang === 'pt' ? 'en' : 'pt-BR';
language.addEventListener('click', switchLanguage);

const AGENT = { 'claude-code': 'Claude Code', 'antigravity-app': 'Antigravity', 'antigravity-cli': 'Antigravity CLI' };
const notice = document.querySelector('#notice');
const threads = new Map(); // conversas abertas nesta vila
const cards = new Map(); // id -> elementos do cartão, reaproveitados para o clique nunca se perder
let sessions = [];
let hidden = false;
let chatMode = null; // null: sem conversa; 'real' ou 'demo'
let selected = null;
let village = null;
const life = new Map(); // id -> { status, activity, since, missions }: o que a vila viu desde que abriu

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text; // sempre como texto, nunca como HTML
  return node;
}

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

/** Trabalhando, o relógio corre desde que o status começou; parado, conta minutos desde a última atividade. */
function elapsed(s) {
  const seconds = Math.max(0, Math.floor((Date.now() - (life.get(s.id)?.since ?? Date.parse(s.lastEventAt))) / 1000));
  if (GROUP[s.status] !== 'finished' && seconds < 3600) return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return t('agora');
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h`;
}

function createCard({ id, name }) {
  const item = element('li');
  const button = element('button');
  button.type = 'button';
  const card = { item, button, name: element('strong'), time: element('time'), title: element('span', 'title'), now: element('span', 'now'), missions: element('span', 'missions'), details: element('dl'), shown: '' };
  button.append(createFace({ id, name }), card.name, card.time, card.title, card.now, card.missions);
  button.addEventListener('click', () => select(selected === id ? null : id));
  card.chat = createChat(id);
  item.append(button, card.details, card.chat.box);
  return card;
}

function resume(command) {
  const box = element('dd');
  const copy = element('button', '', t('Copiar comando'));
  copy.type = 'button';
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(command);
      copy.textContent = t('Copiado');
    } catch {
      copy.textContent = t('Selecione e copie o texto acima');
    }
  });
  box.append(element('code', '', command), copy);
  return box;
}

function renderDetails(card, s) {
  const since = new Date(s.lastEventAt);
  const rows = [
    [t('Agente'), (AGENT[s.agent] ?? s.agent) + (s.subagent ? ` ${t('(subagente)')}` : '')],
    [t('Modelo'), s.model ?? t('Não informado no log')],
    [t('Pasta'), hidden ? t('Oculta no modo privado') : s.folder ?? t('Não informada no log')],
    [t('Status'), STATUS_LABEL[s.status]],
    ...(s.activity ? [[t('Ferramenta'), s.activity]] : []),
    [t('Missões cumpridas'), t('{n} desde que você abriu a vila', { n: life.get(s.id)?.missions ?? 0 })],
    [t('Última atividade'), since.toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })],
    [t('Retomar'), hidden ? t('Oculto no modo privado') : s.resumeCommand ?? t('Sem comando de retomada')],
  ];
  const key = JSON.stringify(rows);
  if (key === card.shown) return; // sem mudança: não troca o botão debaixo do mouse
  card.shown = key;
  card.details.replaceChildren(...rows.flatMap(([label, value]) => [element('dt', '', label), label === t('Retomar') && s.resumeCommand ? resume(value) : element('dd', '', value)]));
}

/** Troca a inicial pelo retrato em todo rosto que ainda não tem. */
function paintFaces() {
  if (!village) return;
  for (const face of document.querySelectorAll('canvas.face:not(.painted)')) {
    village.paintFace(face);
    face.classList.add('painted');
  }
}

const tabs = [...document.querySelectorAll('#tabs button')];
function openTab(name) {
  for (const tab of tabs) {
    const on = tab.id === `tab-${name}`;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    document.querySelector(`#${tab.getAttribute('aria-controls')}`).hidden = !on;
  }
  squadChat.setOpen(name === 'talk');
}
const squadChat = createSquadChat({ paint: paintFaces, onOpen: () => openTab('talk') });
const record = createActivity({ paint: paintFaces, onPick: (id) => select(id) });
for (const tab of tabs) tab.addEventListener('click', () => openTab(tab.id.slice(4)));
document.querySelector('#tabs').addEventListener('keydown', ({ key }) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[key];
  if (!step) return;
  const next = tabs[(tabs.indexOf(document.activeElement) + step + tabs.length) % tabs.length];
  next.focus();
  next.click();
});
for (const tile of document.querySelectorAll('#tiles button')) tile.addEventListener('click', () => {
  openTab('squad');
  document.querySelector(`[data-group="${tile.dataset.tile}"]`).scrollIntoView({ block: 'start' });
});

const VILLAGE = { id: 'vila', name: t('Vila') };
const announce = (text, kind = '') => squadChat.post(VILLAGE, text, kind);
const gossip = new Gossip({
  post(who, text) {
    squadChat.post(who, text);
    village?.say(who.id, text, 2.5 + text.length * 0.045);
  },
  typing: squadChat.typing,
  react: squadChat.react,
});

/** Compara com o que a vila já sabia: registra a atividade e dá assunto ao esquadrão. */
function followSquad() {
  const first = !life.size;
  const news = [];
  for (const s of [...sessions].sort((a, b) => Date.parse(a.lastEventAt) - Date.parse(b.lastEventAt))) {
    const known = life.get(s.id);
    if (!known) {
      life.set(s.id, { status: s.status, activity: s.activity, since: first ? Date.parse(s.lastEventAt) : Date.now(), missions: 0 });
      if (first) record(s.status, s, Date.parse(s.lastEventAt));
      else {
        record('arrive', s);
        news.push(['arrive', s]);
      }
      continue;
    }
    if (known.status === s.status) {
      if (s.status === 'tool' && s.activity !== known.activity) record('tool', s);
      known.activity = s.activity;
      continue;
    }
    const previous = known.status;
    Object.assign(known, { status: s.status, activity: s.activity, since: Date.now() });
    if (s.status === 'done') known.missions++;
    if (previous === 'error') record('recovered', s);
    record(s.status, s);
    if (s.status === 'waiting') sound('bell');
    if (s.status === 'done') sound('chime');
    // entre duas ferramentas o status pisca o tempo todo: só o começo do trabalho vira assunto
    const already = GROUP[previous] === 'working' && GROUP[s.status] === 'working';
    if (previous === 'error' && s.status !== 'idle') news.push(['recovered', s]);
    else if (!already && s.status !== 'idle') news.push([s.status === 'tool' ? s.work : s.status, s]);
  }
  for (const id of life.keys()) if (!sessions.some((s) => s.id === id)) life.delete(id);
  const weight = { error: 0, waiting: 1, recovered: 2, done: 3 };
  news.sort(([a], [b]) => (weight[a] ?? 9) - (weight[b] ?? 9));
  if (chatter) for (const [kind, s] of news.slice(0, 2)) gossip.event(kind, s, sessions);
}

// papo automático: quem quiser silêncio desliga, e a escolha fica lembrada
let chatter = memory.get('papo') !== 'nao';
const chatterButton = document.querySelector('#chatter');
chatterButton.setAttribute('aria-pressed', String(chatter));
chatterButton.addEventListener('click', () => {
  chatter = !chatter;
  memory.set('papo', chatter ? 'sim' : 'nao');
  chatterButton.setAttribute('aria-pressed', String(chatter));
});
let demo = false;
function chatLater() {
  setTimeout(() => {
    if (chatter && !document.hidden && life.size) gossip.smalltalk(sessions, !war.hidden && !truceOn);
    chatLater();
  }, (demo ? 7000 : 18_000) + Math.random() * (demo ? 4000 : 16_000));
}
chatLater();

const talkForm = document.querySelector('#talk form');
const talkField = talkForm.querySelector('input');
talkField.placeholder = t('Fale com o esquadrão');
talkField.setAttribute('aria-label', t('Fale com o esquadrão'));
function callAll() {
  if (village) village.rollCall();
  else gossip.rollCall(sessions);
}
function talk(text) {
  squadChat.post({ id: 'you', name: '' }, text, 'mine');
  const act = gossip.answer(text, sessions);
  if (act === 'call') callAll();
  else if (act) village?.cheer();
}
talkForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = talkField.value.trim();
  if (!text) return;
  talkField.value = '';
  talk(text);
});
for (const chip of document.querySelectorAll('[data-ask]')) chip.addEventListener('click', () => {
  if (chip.dataset.ask !== 'call') return talk(chip.textContent);
  callAll();
});

const war = document.querySelector('#war');
const truce = document.querySelector('#truce');
let truceOn = false;
function showWar(battle) {
  const victims = sessions.filter((s) => s.status === 'error');
  if (!victims.length) {
    if (!war.hidden) war.hidden = true;
    if (truceOn) setTruce(false); // o erro passou: a próxima invasão volta a valer
    return;
  }
  war.hidden = false;
  war.classList.toggle('calm', !battle);
  setText(war.querySelector('strong'), battle ? t('Invasão na vila!') : t('Trégua'));
  const tail = battle ? ` · ${t('{n} repelidos', { n: battle.kills })}${battle.blows ? `, ${t('{n} por você', { n: battle.blows })}` : ` · ${t('clique nos invasores')}`}` : '';
  setText(war.querySelector('span'), t('Erro em {names}', { names: victims.map((s) => s.name).join(', ') }) + tail);
}
function setTruce(value) {
  truceOn = value;
  truce.setAttribute('aria-pressed', String(value));
  setText(truce, value ? t('Voltar à luta') : t('Trégua'));
  village?.setTruce(value);
}
truce.addEventListener('click', () => setTruce(!truceOn));
document.querySelector('#culprit').addEventListener('click', () => select(sessions.find((s) => s.status === 'error')?.id ?? null));

function renderPanel() {
  const alive = new Set(sessions.map((s) => s.id));
  for (const [id, card] of cards) {
    if (alive.has(id)) continue;
    card.item.remove();
    cards.delete(id);
  }
  if (selected && !alive.has(selected)) select(null);
  for (const section of document.querySelectorAll('#squad section')) {
    const members = sessions.filter((s) => GROUP[s.status] === section.dataset.group).sort(byUrgency);
    setText(section.querySelector('h2 span'), String(members.length));
    setText(document.querySelector(`[data-tile="${section.dataset.group}"] strong`), String(members.length));
    if (section.dataset.group === 'needs') document.title = `${members.length ? `(${members.length}) ` : ''}Vila do Véu`;
    const list = section.querySelector('ul');
    members.forEach((s, i) => {
      if (!cards.has(s.id)) {
        cards.set(s.id, createCard(s));
        const known = [...threads.values()].find((t) => t.id === s.id || t.copy === s.id);
        if (known) cards.get(s.id).chat.receive(known);
      }
      const card = cards.get(s.id);
      card.item.dataset.status = s.status;
      setText(card.name, s.name);
      setText(card.time, elapsed(s));
      setText(card.title, s.title ?? '');
      card.title.hidden = !s.title;
      setText(card.now, [STATUS_LABEL[s.status], s.status === 'tool' && s.activity, AGENT[s.agent] ?? s.agent].filter(Boolean).join(' · '));
      const { missions } = life.get(s.id) ?? {};
      setText(card.missions, missions ? '◆'.repeat(Math.min(missions, 8)) : '');
      card.button.setAttribute('aria-expanded', String(s.id === selected));
      card.details.hidden = s.id !== selected;
      card.chat.show(s.id === selected, s, chatMode);
      if (s.id === selected) renderDetails(card, s);
      if (list.children[i] !== card.item) list.insertBefore(card.item, list.children[i] ?? null);
    });
  }
}

function select(id) {
  selected = id;
  if (id) openTab('squad');
  village?.select(id);
  renderPanel();
  if (id) cards.get(id)?.item.scrollIntoView({ block: 'nearest' });
}

/** Só traduz o que a própria vila escreveu; título e projeto reais ficam como estão. */
function localize(s, demo) {
  if (hidden) s.name = s.name.replace(/^Agente/, t('Agente'));
  else s.name = s.name.replace(/^Sem projeto/, t('Sem projeto'));
  if (demo && s.title) s.title = t(s.title);
  if (['Pergunta', 'Ferramenta'].includes(s.activity)) s.activity = t(s.activity);
}

const events = new EventSource('/events');
events.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  ({ sessions, hidden } = message);
  sessions.forEach((s) => localize(s, message.demo));
  const mode = [message.demo && t('Demonstração: esquadrão fictício'), hidden && t('Modo privado')].filter(Boolean);
  setText(document.querySelector('#mode'), mode.join(' · ') || t('Sessões das últimas 24 h'));
  chatMode = message.chat ? (message.demo ? 'demo' : 'real') : null;
  demo = message.demo;
  followSquad();
  renderPanel();
  paintFaces();
  village?.update(sessions);
  if (village) notice.textContent = '';
};
const answering = new Set();
events.addEventListener('chat', ({ data }) => {
  const thread = JSON.parse(data);
  for (const [id, card] of cards) if (id === thread.id || id === thread.copy) card.chat.receive(thread);
  threads.set(thread.id, thread);
  // na cena só o aviso; o texto da resposta fica na conversa aberta
  if (thread.busy && !answering.has(thread.id)) {
    answering.add(thread.id);
    village?.say(thread.id, t('Recebi sua mensagem…'), 6);
  } else if (!thread.busy && answering.delete(thread.id) && !thread.closed) {
    village?.say(thread.id, thread.messages.at(-1)?.who === 'agent' ? t('Respondi! Olha no painel.') : t('Não consegui responder.'), 5);
  }
});
events.onerror = () => {
  notice.textContent = t('A vila perdeu contato com o servidor local. Tentando de novo…');
};
setInterval(renderPanel, 1000); // o tempo de cada card corre à vista
setInterval(() => village?.update(sessions), 1000); // solta quem estava segurando a estação

const hours = [...document.querySelectorAll('#sky button')];
function setHour(value) {
  for (const button of hours) button.setAttribute('aria-pressed', String(button.dataset.hour === value));
  village?.setHour(value === 'auto' ? null : Number(value));
}
for (const button of hours) button.addEventListener('click', () => setHour(button.dataset.hour));

try {
  const query = new URLSearchParams(location.search);
  const pack = /^[a-z0-9-]+$/.test(query.get('cena') ?? '') ? query.get('cena') : 'vila-do-veu'; // ?cena=pasta-em-scenes
  const { openVillage } = await import('./scene.js');
  village = await openVillage({ canvas: document.querySelector('#scene'), tags: document.querySelector('#tags'), scene: `/scenes/${pack}/`, onSelect: select, onRadio: announce, onRollCall: () => gossip.rollCall(sessions), onWar: showWar, sound });
  village.update(sessions);
  paintFaces();
  notice.textContent = '';
  const asked = query.get('ceu'); // ?ceu=dia ou ?ceu=noite
  setHour({ dia: '14', noite: '22' }[asked] ?? 'auto');
} catch (error) {
  console.error(error);
  notice.textContent = t('Não foi possível abrir a cena 3D neste navegador. O painel ao lado continua funcionando.');
}

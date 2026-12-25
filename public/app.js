import { createChat } from './chat-panel.js';
import { lang, switchLanguage, t, translatePage } from './i18n.js';
import { GROUP, STATUS_LABEL, byUrgency } from './labels.js';
import { battleCry, speak } from './radio.js';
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
const before = new Map(); // id -> último status, para o rádio contar só o que mudou

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text; // sempre como texto, nunca como HTML
  return node;
}

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function elapsed(iso) {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60_000));
  if (minutes < 1) return t('agora');
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h`;
}

function createCard(id) {
  const item = element('li');
  const button = element('button');
  button.type = 'button';
  const card = { item, button, name: element('strong'), time: element('time'), title: element('span', 'title'), now: element('span', 'now'), details: element('dl'), shown: '' };
  button.append(element('span', 'dot'), card.name, card.time, card.title, card.now);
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
    [t('Última atividade'), since.toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })],
    [t('Retomar'), hidden ? t('Oculto no modo privado') : s.resumeCommand ?? t('Sem comando de retomada')],
  ];
  const key = JSON.stringify(rows);
  if (key === card.shown) return; // sem mudança: não troca o botão debaixo do mouse
  card.shown = key;
  card.details.replaceChildren(...rows.flatMap(([label, value]) => [element('dt', '', label), label === t('Retomar') && s.resumeCommand ? resume(value) : element('dd', '', value)]));
}

const radio = document.querySelector('#radio ol');
function announce(name, text, kind = '') {
  const line = element('li', kind);
  line.append(element('b', '', name), ` ${text}`);
  radio.append(line);
  while (radio.children.length > 30) radio.firstChild.remove();
  radio.scrollTop = radio.scrollHeight;
}

/** Quem mudou de status fala na cena e no rádio. */
function announceChanges() {
  const first = !before.size;
  let spoken = 0;
  for (const s of sessions) {
    const previous = before.get(s.id);
    before.set(s.id, s.status);
    if (first || previous === s.status) continue;
    // entre duas ferramentas o status pisca; só os dois começos de trabalho contam
    const working = (status) => status && GROUP[status] === 'working';
    if ((working(previous) && working(s.status) && Math.random() > 0.25) || spoken++ > 2) continue;
    if (s.status === 'waiting') sound('bell');
    if (s.status === 'done') sound('chime');
    const text = previous ? speak(s.status) : t('Cheguei à vila!');
    village?.say(s.id, text);
    announce(s.name, text, GROUP[s.status] === 'needs' ? 'alert' : '');
  }
}

// de vez em quando alguém puxa assunto, para a vila não ficar muda
setInterval(() => {
  const free = sessions.filter((s) => GROUP[s.status] !== 'needs');
  const s = free[Math.floor(Math.random() * free.length)];
  if (!s || document.hidden) return;
  const text = !war.hidden && !truceOn && GROUP[s.status] === 'finished' ? battleCry() : speak(s.status);
  village?.say(s.id, text);
  announce(s.name, text);
}, 14_000);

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
  for (const section of document.querySelectorAll('#panel section')) {
    const members = sessions.filter((s) => GROUP[s.status] === section.dataset.group).sort(byUrgency);
    setText(section.querySelector('h2 span'), String(members.length));
    const list = section.querySelector('ul');
    members.forEach((s, i) => {
      if (!cards.has(s.id)) {
        cards.set(s.id, createCard(s.id));
        const known = [...threads.values()].find((t) => t.id === s.id || t.copy === s.id);
        if (known) cards.get(s.id).chat.receive(known);
      }
      const card = cards.get(s.id);
      card.item.dataset.status = s.status;
      setText(card.name, s.name);
      setText(card.time, elapsed(s.lastEventAt));
      setText(card.title, s.title ?? '');
      card.title.hidden = !s.title;
      setText(card.now, [STATUS_LABEL[s.status], s.status === 'tool' && s.activity, AGENT[s.agent] ?? s.agent].filter(Boolean).join(' · '));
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
  renderPanel();
  village?.update(sessions);
  announceChanges();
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
setInterval(renderPanel, 30_000);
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
  village = await openVillage({ canvas: document.querySelector('#scene'), tags: document.querySelector('#tags'), scene: `/scenes/${pack}/`, onSelect: select, onRadio: announce, onWar: showWar, sound });
  village.update(sessions);
  notice.textContent = '';
  const asked = query.get('ceu'); // ?ceu=dia ou ?ceu=noite
  setHour({ dia: '14', noite: '22' }[asked] ?? 'auto');
} catch (error) {
  console.error(error);
  notice.textContent = t('Não foi possível abrir a cena 3D neste navegador. O painel ao lado continua funcionando.');
}

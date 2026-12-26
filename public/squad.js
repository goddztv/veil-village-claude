// Aba da conversa do esquadrão, balões sobre a cena e aba de atividade.
import { lang, t } from './i18n.js';

const MAX = 120;
const clock = (time) => new Date(time).toLocaleTimeString(lang === 'pt' ? 'pt-BR' : 'en-GB', { hour: '2-digit', minute: '2-digit' });

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text; // sempre como texto, nunca como HTML
  return node;
}

/** Rosto do personagem: desenhado pela cena quando ela abre; até lá, a inicial do nome. */
export function createFace(who, size = 44) {
  const face = make('canvas', 'face');
  face.width = face.height = size * 2;
  face.dataset.face = who.id;
  if (who.guard) face.dataset.guard = 'true';
  face.setAttribute('aria-hidden', 'true');
  const pen = face.getContext('2d');
  pen.fillStyle = '#efe0b9';
  pen.font = `700 ${size}px Georgia, serif`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText([...who.name][0] ?? '', size, size * 1.05);
  return face;
}

export function createSquadChat({ paint, onOpen }) {
  const log = document.querySelector('#talk ol');
  const peek = document.querySelector('#peek ol');
  const writing = document.querySelector('#typing');
  const badges = document.querySelectorAll('[data-unread]');
  let unread = 0;
  let lastSpeaker = null;
  let open = false;
  let latest = [];
  const showUnread = () => badges.forEach((badge) => {
    badge.textContent = unread > 9 ? '9+' : String(unread);
    badge.hidden = !unread;
  });

  const row = (who, text, kind, small) => {
    const item = make('li', kind);
    item.dataset.who = who.id;
    if (who.id === 'vila') {
      const sign = make('img', 'face');
      Object.assign(sign, { src: '/favicon.svg', alt: '' });
      item.append(sign);
    } else if (who.id !== 'you') item.append(createFace(who, small ? 26 : 36));
    const body = make('div');
    if (who.id !== 'you') body.append(make('b', '', who.name));
    body.append(make('p', '', text));
    item.append(body);
    return item;
  };

  document.querySelector('#peek button').addEventListener('click', onOpen);
  return {
    /** who: { id, name }; id 'vila' para avisos da vila e 'you' para quem está assistindo. */
    post(who, text, kind = '') {
      const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
      const item = row(who, text, kind, false);
      if (lastSpeaker === who.id) item.classList.add('again');
      else item.lastChild.append(make('time', '', clock(Date.now())));
      lastSpeaker = who.id;
      log.append(item);
      while (log.children.length > MAX) log.firstChild.remove();
      if (atEnd || who.id === 'you') log.scrollTop = log.scrollHeight;
      const small = row(who, text, kind, true);
      peek.append(small);
      while (peek.children.length > 3) peek.firstChild.remove();
      latest = [item, small];
      if (!open && who.id !== 'you') unread++;
      showUnread();
      paint();
    },
    react(symbol) {
      for (const item of latest) item.lastChild.append(make('span', 'reaction', symbol));
      if (open) log.scrollTop = log.scrollHeight;
    },
    typing(who) {
      writing.textContent = who ? t('{name} está digitando…', { name: who.name }) : '';
    },
    setOpen(value) {
      open = value;
      document.querySelector('#peek').hidden = open; // com a aba aberta, o balão só repetiria
      if (open) {
        unread = 0;
        log.scrollTop = log.scrollHeight;
      }
      showUnread();
    },
  };
}

const HAPPENED = {
  arrive: 'Entrou na vila',
  thinking: 'Começou a pensar',
  tool: 'Usando {tool}',
  typing: 'Escrevendo a resposta',
  waiting: 'Precisa de você',
  done: 'Terminou a missão',
  error: 'Deu erro',
  recovered: 'Saiu do erro',
  idle: 'Ficou ocioso',
};
export const ALL_EVENTS = Object.values(HAPPENED);
const URGENT = new Set(['waiting', 'error']);

export function createActivity({ paint, onPick }) {
  const list = document.querySelector('#activity ol');
  const empty = document.querySelector('#activity > p');
  const filters = [...document.querySelectorAll('#activity [data-only]')];
  for (const button of filters) button.addEventListener('click', () => {
    list.classList.toggle('urgent-only', button.dataset.only === 'urgent');
    for (const other of filters) other.setAttribute('aria-pressed', String(other === button));
  });
  return (kind, session, time = Date.now()) => {
    const item = make('li');
    item.dataset.status = kind === 'recovered' || kind === 'arrive' ? 'done' : kind;
    if (URGENT.has(kind)) item.classList.add('urgent');
    const button = make('button');
    button.type = 'button';
    button.addEventListener('click', () => onPick(session.id));
    button.append(createFace(session, 34), make('strong', '', session.name), make('time', '', clock(time)), make('span', 'now', t(HAPPENED[kind], { tool: session.activity ?? t('Ferramenta') })));
    item.append(button);
    list.prepend(item);
    while (list.children.length > MAX) list.lastChild.remove();
    empty.hidden = true;
    paint();
  };
}

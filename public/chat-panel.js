import { lang, t } from './i18n.js';

// Conversa dentro do cartão do agente. O texto entra sempre como texto, nunca como HTML.
const post = (path, body) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Veu': 'chat' }, body: JSON.stringify(body) });

function make(tag, props = {}) {
  return Object.assign(document.createElement(tag), props);
}

export function createChat(id) {
  const box = make('div', { className: 'chat', hidden: true });
  const about = make('p');
  const log = make('ol');
  const form = make('form');
  const field = make('textarea', { placeholder: t('Escreva para este agente'), maxLength: 4000 });
  field.setAttribute('aria-label', t('Mensagem para este agente'));
  const freshLabel = make('label');
  const fresh = make('input', { type: 'checkbox' });
  freshLabel.append(fresh, t('Conversa nova neste projeto, sem o histórico'));
  const actions = make('div', { className: 'actions' });
  const send = make('button', { type: 'submit', textContent: t('Enviar') });
  const stop = make('button', { type: 'button', className: 'quiet', textContent: t('Interromper'), hidden: true });
  const clear = make('button', { type: 'button', className: 'quiet', textContent: t('Limpar'), hidden: true });
  const problem = make('p');
  problem.setAttribute('role', 'alert');
  actions.append(send, stop, clear);
  form.append(field, freshLabel, actions, problem);
  box.append(about, log, form);

  let thread = null;
  const draw = () => {
    const busy = Boolean(thread?.busy);
    const items = (thread?.messages ?? []).map(({ who, text }, i, all) => {
      const waiting = busy && i === all.length - 1 && who === 'agent';
      return make('li', { className: `from-${who}`, textContent: waiting && !text ? (thread.tool ? t('Consultando os arquivos…') : t('Pensando…')) : who === 'notice' ? t(text) : text });
    });
    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    log.replaceChildren(...items);
    if (atEnd) log.scrollTop = log.scrollHeight;
    send.disabled = busy;
    stop.hidden = !busy;
    clear.hidden = busy || !thread;
    freshLabel.hidden = Boolean(thread) || freshLabel.dataset.off === 'true';
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (send.disabled || !field.value.trim()) return;
    send.disabled = true;
    problem.textContent = '';
    try {
      const response = await post('/chat', { id, text: field.value, fresh: fresh.checked, lang });
      if (response.ok) field.value = '';
      else problem.textContent = t(await response.text());
    } catch {
      problem.textContent = t('A vila não respondeu. Ela ainda está aberta?');
    }
    send.disabled = Boolean(thread?.busy);
  });
  field.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    form.requestSubmit();
  });
  stop.addEventListener('click', () => post('/chat/stop', { id }));
  clear.addEventListener('click', () => post('/chat/clear', { id }));

  return {
    box,
    receive(next) {
      thread = next.closed ? null : next;
      draw();
    },
    /** mode: null sem conversa, 'demo' ou 'real'. */
    show(open, session, mode) {
      box.hidden = !open;
      if (!open) return;
      const able = mode === 'demo' || (mode === 'real' && session.agent === 'claude-code' && !session.subagent);
      form.hidden = !able;
      freshLabel.dataset.off = String(mode === 'demo');
      freshLabel.hidden = Boolean(thread) || mode === 'demo';
      const text = !mode
        ? t('Para conversar com os agentes, abra a vila com --chat.')
        : mode === 'demo'
          ? t('Demonstração: as respostas são inventadas.')
          : able
            ? t('Fala com uma cópia desta conversa, que só lê arquivos. A sessão original não muda. Gasta o seu plano.')
            : t('Só as sessões principais do Claude Code aceitam conversa.');
      if (about.textContent !== text) about.textContent = text;
    },
  };
}

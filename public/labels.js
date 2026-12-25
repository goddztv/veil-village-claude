export const STATUS_LABEL = {
  thinking: 'Pensando',
  tool: 'Executando',
  typing: 'Escrevendo resposta',
  waiting: 'Esperando você',
  done: 'Terminou',
  error: 'Erro',
  idle: 'Ocioso',
};

/** Quem aparece primeiro no painel, na cena e nas etiquetas. */
export const GROUP = { waiting: 'needs', error: 'needs', thinking: 'working', tool: 'working', typing: 'working', done: 'finished', idle: 'finished' };
const ORDER = ['waiting', 'error', 'tool', 'typing', 'thinking', 'done', 'idle'];
export const byUrgency = (a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status);

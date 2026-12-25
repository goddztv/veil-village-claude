import { t } from './i18n.js';

export const STATUS_LABEL = {
  thinking: t('Pensando'),
  tool: t('Executando'),
  typing: t('Escrevendo resposta'),
  waiting: t('Esperando você'),
  done: t('Terminou'),
  error: t('Erro'),
  idle: t('Ocioso'),
};

/** Quem aparece primeiro no painel, na cena e nas etiquetas. */
export const GROUP = { waiting: 'needs', error: 'needs', thinking: 'working', tool: 'working', typing: 'working', done: 'finished', idle: 'finished' };
const ORDER = ['waiting', 'error', 'tool', 'typing', 'thinking', 'done', 'idle'];
export const byUrgency = (a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status);

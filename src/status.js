// Modelo comum: todo log, de qualquer agente, vira um destes sete status.
export const STATUSES = Object.freeze(['thinking', 'tool', 'typing', 'waiting', 'done', 'error', 'idle']);

export const MINUTE = 60_000;
export const REST_AFTER = 30 * MINUTE; // terminou/errou há muito tempo: vira ocioso
export const ORPHAN_AFTER = 2 * MINUTE; // estava trabalhando, mas o processo não existe mais
const BUSY = new Set(['thinking', 'tool', 'typing']);

/**
 * Junta o que o log diz (facts), o que o processo vivo diz (live) e o relógio.
 * live: undefined = o agente não informa processos; null = informa, e esta sessão não está aberta.
 */
export function resolveStatus(facts, live, now) {
  const age = now - facts.lastEventAt;
  let status = facts.status;

  if (live && live.updatedAt > facts.lastEventAt) {
    if (live.status === 'busy' && (status === 'done' || status === 'idle' || status === 'error')) return 'thinking';
    if (live.status === 'idle' && BUSY.has(status)) status = 'done';
  }
  if (status === 'waiting' || BUSY.has(status)) {
    if (live) return status; // processo aberto: um render pode ficar horas sem escrever no log
    if (live === null) return age > ORPHAN_AFTER ? 'idle' : status;
  }
  return age > REST_AFTER ? 'idle' : status;
}

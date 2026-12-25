// Antigravity: <raiz>/brain/<conversa>/.system_generated/logs/transcript.jsonl
// Campos conferidos em logs reais do aplicativo. Cada passo é gravado depois de concluído e cada
// chamada em tool_calls ganha um passo GENERIC, na mesma ordem. O log não registra "escrevendo"
// nem pedido de aprovação: esses dois status não existem para este agente.

export const ERROR_AFTER = 60_000; // erro de ferramenta só conta se o agente não continuou depois

const time = (row) => Date.parse(row.created_at);

export const hasEnough = (rows) => rows.some((row) => row.type === 'PLANNER_RESPONSE');

export function parseAntigravity({ head, tail }, now) {
  let status = 'idle';
  let model = null;
  let lastEventAt = 0;
  let failed = false;
  let pending = [];
  let recipient = null;

  for (const row of tail) {
    if (!row.type || !row.created_at) continue;
    const at = time(row);
    if (at > lastEventAt) lastEventAt = at;
    if (row.type !== 'CHECKPOINT') failed = false;

    if (row.type === 'PLANNER_RESPONSE') {
      if (row.model) model = row.model;
      pending = row.status === 'CANCELED' ? [] : (row.tool_calls ?? []).map((call) => call.name);
      for (const call of row.tool_calls ?? []) {
        if (call.name === 'send_message' && call.args?.Recipient) recipient = String(call.args.Recipient).replace(/^"|"$/g, '');
      }
      if (row.status === 'CANCELED') status = 'idle';
      else status = pending.length ? 'tool' : 'done';
    } else if (row.type === 'GENERIC') {
      // RUNNING aqui é um comando que foi para segundo plano: o agente já segue em frente.
      pending.shift();
      status = pending.length ? 'tool' : 'thinking';
      failed = row.status === 'ERROR';
    } else if (row.type === 'USER_INPUT' || row.type === 'SYSTEM_MESSAGE') {
      pending = [];
      status = 'thinking';
    }
  }

  if (failed && status === 'thinking' && now - lastEventAt > ERROR_AFTER) status = 'error';

  const first = head.find((row) => row.created_at);
  return {
    status,
    model,
    tool: pending[0] ?? null,
    // Subagente começa por mensagem do sistema e responde ao agente que o chamou.
    parent: first?.type === 'SYSTEM_MESSAGE' ? recipient : null,
    startedAt: first ? time(first) : lastEventAt,
    lastEventAt,
  };
}

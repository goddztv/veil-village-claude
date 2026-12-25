// Claude Code: ~/.claude/projects/<pasta>/<sessão>.jsonl
// Campos conferidos em logs reais das versões 2.1.335 a 2.1.358.

// Ferramentas que só terminam quando a pessoa responde.
// AskUserQuestion foi conferida em log real; ExitPlanMode segue a mesma lógica, mas não apareceu nos logs.
const ASKS_USER = new Set(['AskUserQuestion', 'ExitPlanMode']);

const time = (row) => Date.parse(row.timestamp);
const isMessage = (row) => (row.type === 'assistant' || row.type === 'user') && !!row.message;

export const hasEnough = (rows) => rows.some((row) => row.type === 'assistant' && row.message?.model !== '<synthetic>');

export function parseClaude({ head, tail }) {
  let status = 'idle';
  let model = null;
  let title = null;
  let lastEventAt = 0;
  const cwds = new Set();
  const pending = new Map(); // id da chamada -> nome da ferramenta
  let handback = null; // última chamada de um subagente: entrega o resultado e encerra

  for (const row of head) if (row.cwd) cwds.add(row.cwd);

  for (const row of tail) {
    if (row.type === 'custom-title') title = row.customTitle;
    if (!isMessage(row)) continue;
    if (row.cwd) cwds.add(row.cwd);
    const at = time(row);
    if (at > lastEventAt) lastEventAt = at;
    const { content } = row.message;

    if (row.type === 'assistant') {
      if (row.message.model && row.message.model !== '<synthetic>') model = row.message.model;
      if (row.isApiErrorMessage) {
        pending.clear();
        status = 'error';
        continue;
      }
      const ended = row.message.stop_reason === 'end_turn' || row.message.stop_reason === 'stop_sequence';
      for (const block of content ?? []) {
        if (block.type === 'tool_use') {
          pending.set(block.id, block.name);
          if (block.name === 'SubagentHandback') handback = block.id;
          status = 'tool';
        } else if (block.type === 'text') {
          status = ended ? 'done' : 'typing';
        } else if (block.type === 'thinking') {
          status = ended ? 'typing' : 'thinking'; // pensou e vai encerrar: falta só o texto
        }
      }
      continue;
    }

    const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : content ?? [];
    const results = blocks.filter((block) => block.type === 'tool_result');
    for (const block of results) pending.delete(block.tool_use_id);
    const text = blocks.find((block) => block.type === 'text')?.text ?? '';

    if (text.startsWith('[Request interrupted')) {
      pending.clear();
      status = 'idle';
    } else if (results.length) {
      status = results.some((block) => block.tool_use_id === handback) ? 'done' : 'thinking';
    } else if (text.startsWith('<local-command-stdout>')) {
      status = 'done';
    } else if (!row.isMeta) {
      pending.clear();
      status = 'thinking';
    }
  }

  const names = [...pending.values()];
  if (names.length) status = names.some((name) => ASKS_USER.has(name)) ? 'waiting' : 'tool';

  const first = head.find((row) => row.timestamp);
  return {
    status,
    model,
    title,
    cwds: [...cwds],
    tool: names.at(-1) ?? null,
    startedAt: first ? time(first) : lastEventAt,
    lastEventAt,
  };
}

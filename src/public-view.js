// Última parada antes da página: decide o que cada modo pode mostrar.

/** Para a saída --json: sem título nem caminho completo. O título também é tratado como conteúdo. */
export function withoutConversation({ title, folder, ...session }) {
  return session;
}

// O modo privado só deixa passar nomes desta lista. Um nome fora dela pode carregar dado pessoal
// (servidor MCP com o nome de uma empresa, por exemplo) e vira "Ferramenta".
const KNOWN_TOOLS = new Set(
  `Agent AskUserQuestion Bash Edit ExitPlanMode Glob Grep Monitor NotebookEdit PowerShell Read Skill SubagentHandback Task
  ToolSearch WebFetch WebSearch Write edit_file generate_image invoke_subagent manage_subagents manage_task read_file run_command
  schedule search_web send_message update_focus update_steps webview_browser write_file Pergunta`.split(/\s+/),
);
const KNOWN_AGENTS = new Set(['claude-code', 'antigravity-app', 'antigravity-cli']);
const KNOWN_MODEL = /^(claude|gemini|gpt)-[a-z0-9.-]{1,40}$/i;

/**
 * Ofício pela ferramenta em uso. É uma aproximação pelo nome: o comando em si nunca é lido,
 * então um teste rodado pelo terminal conta como "render" (arena), não como "qa".
 */
export function workFor(tool) {
  if (/image|video/i.test(tool)) return 'assets';
  if (/browser|chrome|screenshot|preview/i.test(tool)) return 'qa';
  if (/^(Bash|PowerShell|Monitor|run_command)$/.test(tool)) return 'render';
  return 'roteiro';
}

/** Devolve a função que transforma as sessões do motor no que a página recebe. */
export function createView({ hidden = false } = {}) {
  const numbers = new Map(); // id real -> número neutro, só na memória
  const names = new Map(); // nome do projeto -> ids que o usam, na ordem em que apareceram
  const works = new Map(); // o ofício continua valendo enquanto o agente pensa entre duas ferramentas

  const numberOf = (id) => {
    if (!numbers.has(id)) numbers.set(id, numbers.size + 1);
    return numbers.get(id);
  };
  const nameOf = (session) => {
    const base = session.name ?? session.project ?? 'Sem projeto';
    if (!names.has(base)) names.set(base, []);
    const users = names.get(base);
    if (!users.includes(session.id)) users.push(session.id);
    const position = users.indexOf(session.id);
    return position ? `${base} ${position + 1}` : base;
  };

  return (sessions) =>
    sessions
      // subagente parado já entregou o trabalho: sai da vila
      .filter((s) => !(s.parentId && s.status === 'idle'))
      .map((s) => {
        if (s.status === 'tool' && s.activity) works.set(s.id, workFor(s.activity));
        const number = numberOf(s.id);
        const work = s.work ?? works.get(s.id) ?? 'roteiro';
        const shared = { work, status: s.status, subagent: Boolean(s.parentId), startedAt: s.startedAt, lastEventAt: s.lastEventAt };
        if (hidden) {
          // montado campo a campo: um campo novo no motor não vaza por esquecimento
          return {
            ...shared,
            id: `agente-${number}`,
            name: `Agente ${number}`,
            agent: KNOWN_AGENTS.has(s.agent) ? s.agent : 'outro',
            model: KNOWN_MODEL.test(s.model) ? s.model : null,
            activity: s.activity && (KNOWN_TOOLS.has(s.activity) ? s.activity : 'Ferramenta'),
          };
        }
        return {
          ...shared,
          id: s.id,
          name: nameOf(s),
          agent: s.agent,
          model: s.model,
          activity: s.activity && s.activity.split('__').at(-1),
          title: s.title,
          project: s.project,
          folder: s.folder ?? null,
          resumeCommand: s.resumeCommand,
        };
      });
}

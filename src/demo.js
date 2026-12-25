// Esquadrão inventado: nenhuma sessão real é lida no modo demo.
const SQUAD = [
  { name: 'Iara', agent: 'claude-code', work: 'roteiro', title: 'Roteiro do episódio piloto', tool: 'Read', status: 'thinking' },
  { name: 'Bento', agent: 'antigravity-app', work: 'assets', title: 'Cartazes da feira de inverno', tool: 'generate_image', status: 'waiting' },
  { name: 'Nilo', agent: 'claude-code', work: 'render', title: 'Render do teaser de abertura', tool: 'Bash', status: 'tool' },
  { name: 'Zuri', agent: 'claude-code', work: 'qa', title: 'Checagem de áudio e legenda', tool: 'Grep', status: 'tool' },
  { name: 'Tomé', agent: 'antigravity-app', work: 'render', title: 'Prévia em baixa resolução', tool: 'run_command', status: 'done' },
  { name: 'Caju', agent: 'claude-code', work: 'assets', title: 'Ícones do menu de receitas', tool: 'Write', status: 'idle' },
  { name: 'Lia', agent: 'antigravity-app', work: 'roteiro', title: 'Falas do segundo ato', tool: 'read_file', status: 'typing' },
];
const CYCLE = ['idle', 'thinking', 'tool', 'waiting', 'typing', 'done'];

export class DemoSquad {
  /** calm: paz antes do erro; war: quanto dura o erro (e a invasão); stagger: intervalo entre trocas. */
  constructor({ calm = 9_000, war = 24_000, stagger = 2_200 } = {}) {
    Object.assign(this, { calm, war, stagger });
    const now = Date.now();
    this.members = SQUAD.map((member, i) => ({ ...member, since: now - (i + 1) * 47_000, startedAt: now - (i + 2) * 700_000 }));
  }

  sessions() {
    return this.members.map(({ name, agent, work, title, tool, status, since, startedAt }, i) => ({
      id: `demo:${i + 1}`,
      parentId: null,
      agent,
      name,
      work,
      title,
      project: 'projeto-ficticio',
      model: 'modelo-ficticio',
      status,
      activity: status === 'tool' ? tool : status === 'waiting' ? 'Pergunta' : null,
      startedAt: new Date(startedAt).toISOString(),
      lastEventAt: new Date(since).toISOString(),
      folder: '~/projeto-ficticio',
      resumeCommand: null,
    }));
  }

  /** Mesma forma do Watcher: chama onChange a cada mudança e devolve a função que encerra. */
  watch(onChange) {
    let timer;
    let stopped = false;
    const set = (member, status) => Object.assign(member, { status, since: Date.now() });
    // uma rodada: paz, um erro (invasão), o erro passa e cada um avança um passo no ciclo
    const round = () => {
      const victim = this.members.find((m) => m.status === 'tool') ?? this.members[0];
      return [
        [this.calm, () => set(victim, 'error')],
        [this.war, () => set(victim, 'thinking')],
        ...this.members.filter((m) => m !== victim).map((member) => [this.stagger, () => set(member, CYCLE[(CYCLE.indexOf(member.status) + 1) % CYCLE.length])]),
      ];
    };
    let steps = round();
    const next = () => {
      if (stopped) return;
      const [wait, act] = steps.shift();
      timer = setTimeout(() => {
        act();
        if (!steps.length) steps = round();
        onChange(this.sessions());
        next();
      }, wait);
    };
    onChange(this.sessions());
    next();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }
}

const REPLIES = {
  pt: [
    (name) => `Aqui é ${name}! Recebi sua mensagem. Esta é uma resposta de demonstração, escrita à mão: nenhum modelo foi chamado.`,
    (name) => `Entendido. Na vila de verdade, aberta com --chat, quem responde é o Claude Code. ${name} volta ao posto.`,
    () => 'Anotado no pergaminho! Se aparecer um rasgo roxo no céu, clique nos invasores para ajudar a defender a vila.',
  ],
  en: [
    (name) => `${name} here! I got your message. This is a demo reply, written by hand: no model was called.`,
    (name) => `Understood. In the real village, opened with --chat, Claude Code answers. ${name} is back to the post.`,
    () => 'Noted on the scroll! If a purple tear shows up in the sky, click the invaders to help defend the village.',
  ],
};
let turn = 0;

/** Conversa de mentira, para a demo funcionar sem conta e sem gastar nada. */
export function runDemoChat({ session, lang }, on) {
  const words = REPLIES[lang === 'en' ? 'en' : 'pt'][turn++ % 3](session.name).split(/(?<= )/);
  const timer = setInterval(() => {
    if (words.length) return on({ delta: words.shift() });
    clearInterval(timer);
    on({ done: '' });
  }, 70);
  return () => {
    clearInterval(timer);
    on({ error: 'Interrompido por você.' });
  };
}

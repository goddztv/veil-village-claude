import { readdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { hasEnough, parseClaude } from '../parsers/claude-code.js';
import { listFiles } from './files.js';

function isRunning(pid) {
  try {
    process.kill(pid, 0); // sinal 0 só pergunta se o processo existe
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

/** Sessões abertas agora. Só abre <pid>.json; os arquivos .key da mesma pasta nunca são lidos. */
async function readLive(dir) {
  let names;
  try {
    names = await readdir(dir);
  } catch {
    return undefined; // versão sem esse registro
  }
  const live = new Map();
  for (const name of names.filter((n) => /^\d+\.json$/.test(n))) {
    try {
      const { pid, sessionId, status, statusUpdatedAt, cwd } = JSON.parse(await readFile(join(dir, name), 'utf8'));
      if (isRunning(pid)) live.set(sessionId, { status, updatedAt: statusUpdatedAt ?? 0, cwd });
    } catch {
      // arquivo sendo trocado neste instante: a próxima leitura resolve
    }
  }
  return live;
}

// O nome da pasta de log é a pasta do projeto com símbolos trocados por "-".
const encode = (cwd) => cwd.replace(/[^a-zA-Z0-9]/g, '-');

export function claudeSource({ root = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude') } = {}) {
  const projects = join(root, 'projects');
  return {
    agent: 'claude-code',
    root: projects,
    parse: parseClaude,
    hasEnough,
    async discover(since) {
      const main = await listFiles(projects, ['*', '*.jsonl'], since);
      const subagents = await listFiles(projects, ['*', '*', 'subagents', '*.jsonl'], since);
      return [...main, ...subagents];
    },
    context: () => readLive(join(root, 'sessions')),
    describe(path, facts, live) {
      const id = basename(path, '.jsonl');
      const isSubagent = basename(dirname(path)) === 'subagents';
      const parent = isSubagent ? basename(dirname(dirname(path))) : null;
      const folder = basename(isSubagent ? dirname(dirname(dirname(path))) : dirname(path));
      const open = live && (live.get(parent ?? id) ?? null);
      const cwd = open?.cwd ?? facts.cwds.find((c) => encode(c) === folder) ?? facts.cwds.at(-1) ?? null;
      return {
        id,
        parent,
        cwd,
        title: facts.title,
        live: isSubagent ? undefined : open, // o processo informa só o status do agente principal
        resumeCommand: isSubagent ? null : `claude --resume ${id}`,
      };
    },
  };
}

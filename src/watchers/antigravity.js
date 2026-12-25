import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hasEnough, parseAntigravity } from '../parsers/antigravity.js';
import { listFiles } from './files.js';

const LOG = ['brain', '*', '.system_generated', 'logs', 'transcript.jsonl'];

// Título e pasta do projeto só existem no índice SQLite do Antigravity. O leitor `node:sqlite` vem no
// Node 22.5+; em versões anteriores estes dois campos ficam vazios e todo o resto funciona igual.
// `immutable=1` impede o SQLite de criar ou tocar nos arquivos -wal/-shm ao lado do banco.
async function readIndex(root) {
  const index = new Map();
  let db;
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const url = pathToFileURL(join(root, 'conversation_summaries.db'));
    url.search = 'mode=ro&immutable=1';
    db = new DatabaseSync(url, { readOnly: true });
    for (const row of db.prepare('SELECT conversation_id, title, workspace_uris, parent_conversation_id FROM conversation_summaries').all()) {
      let cwd = null;
      try {
        cwd = fileURLToPath(JSON.parse(row.workspace_uris)[0]);
      } catch {
        // conversa sem pasta
      }
      index.set(row.conversation_id, { title: row.title || null, cwd, parent: row.parent_conversation_id || null });
    }
  } catch {
    // sem node:sqlite, sem índice, ou índice sendo gravado agora
  } finally {
    db?.close();
  }
  return index;
}

function source(root, agent) {
  return {
    agent,
    root,
    parse: parseAntigravity,
    hasEnough,
    discover: (since) => listFiles(root, LOG, since),
    context: () => readIndex(root),
    describe(path, facts, index) {
      const id = basename(resolve(dirname(path), '..', '..'));
      const info = index?.get(id);
      return {
        id,
        parent: info?.parent ?? facts.parent,
        cwd: info?.cwd ?? null,
        title: info?.title ?? null,
        live: undefined,
        resumeCommand: null, // nenhum comando de retomada foi confirmado
      };
    },
  };
}

/** Aplicativo e CLI são descobertos sozinhos; usa os que existirem neste computador. */
export function antigravitySources({ home = join(homedir(), '.gemini') } = {}) {
  return [
    source(join(home, 'antigravity'), 'antigravity-app'),
    source(join(home, 'antigravity-cli'), 'antigravity-cli'),
  ].filter(({ root }) => existsSync(root));
}

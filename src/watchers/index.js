import { homedir } from 'node:os';
import { basename } from 'node:path';
import { readEnds } from '../log-file.js';
import { MINUTE, resolveStatus } from '../status.js';
import { antigravitySources } from './antigravity.js';
import { claudeSource } from './claude-code.js';

const short = (path) => (path.toLowerCase().startsWith(homedir().toLowerCase()) ? `~${path.slice(homedir().length)}` : path);
const iso = (ms) => (ms ? new Date(ms).toISOString() : null);

export class Watcher {
  constructor({ sources = [claudeSource(), ...antigravitySources()], windowMs = 24 * 60 * MINUTE } = {}) {
    this.sources = sources;
    this.windowMs = windowMs;
    this.cache = new Map(); // caminho -> trecho lido, válido enquanto o arquivo não mudar
  }

  /** Uma fotografia de todas as sessões recentes. Só relê arquivos que mudaram. */
  async scan(now = Date.now()) {
    const sessions = [];
    const seen = new Set();
    for (const source of this.sources) {
      const context = await source.context();
      for (const { path, size, mtimeMs } of await source.discover(now - this.windowMs)) {
        seen.add(path);
        let entry = this.cache.get(path);
        if (!entry || entry.size !== size || entry.mtimeMs !== mtimeMs) {
          try {
            entry = { size, mtimeMs, ends: slim(await readEnds(path, source.hasEnough)) };
          } catch {
            continue; // arquivo sumiu ou está bloqueado: tenta na próxima
          }
          this.cache.set(path, entry);
        }
        const facts = source.parse(entry.ends, now);
        if (facts.lastEventAt < now - this.windowMs) continue; // o arquivo pode ser tocado sem atividade nova
        const info = source.describe(path, facts, context);
        const status = resolveStatus(facts, info.live, now);
        sessions.push({
          id: `${source.agent}:${info.id}`,
          parentId: info.parent ? `${source.agent}:${info.parent}` : null,
          agent: source.agent,
          title: info.title,
          project: info.cwd ? basename(info.cwd) : null,
          folder: info.cwd ? short(info.cwd) : null,
          model: facts.model,
          status,
          activity: status === 'tool' || status === 'waiting' ? facts.tool : null, // só o nome da ferramenta
          startedAt: iso(facts.startedAt),
          lastEventAt: iso(facts.lastEventAt),
          resumeCommand: info.resumeCommand,
        });
      }
    }
    for (const path of this.cache.keys()) if (!seen.has(path)) this.cache.delete(path);
    return sessions.sort((a, b) => b.lastEventAt.localeCompare(a.lastEventAt));
  }

  /** Chama onChange só quando algo mudou. Devolve a função que encerra. */
  watch(onChange, intervalMs = 1000) {
    let previous = '';
    let timer;
    let stopped = false;
    const tick = async () => {
      try {
        const sessions = await this.scan();
        const current = JSON.stringify(sessions);
        if (!stopped && current !== previous) {
          previous = current;
          onChange(sessions);
        }
      } catch {
        // pasta trocada no meio da leitura: a próxima volta resolve, sem derrubar a vila
      }
      if (!stopped) timer = setTimeout(tick, intervalMs);
    };
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }
}

/** Remove da memória o conteúdo das conversas; guarda só o que decide o status. */
function slim({ head, tail }) {
  const block = (b) => ({
    type: b.type,
    id: b.id,
    name: b.name,
    tool_use_id: b.tool_use_id,
    text: b.text?.slice(0, 24), // o suficiente para reconhecer as marcas do próprio Claude Code
  });
  const row = (r) => ({
    type: r.type,
    timestamp: r.timestamp,
    cwd: r.cwd,
    customTitle: r.customTitle,
    isMeta: r.isMeta,
    isApiErrorMessage: r.isApiErrorMessage,
    message: r.message && {
      model: r.message.model,
      stop_reason: r.message.stop_reason,
      content: typeof r.message.content === 'string' ? r.message.content.slice(0, 24) : r.message.content?.map?.(block),
    },
    created_at: r.created_at,
    status: r.status,
    model: r.model,
    tool_calls: r.tool_calls?.map((c) => ({ name: c.name, args: { Recipient: c.args?.Recipient } })),
  });
  return { head: head.slice(0, 50).map(row), tail: tail.map(row) };
}

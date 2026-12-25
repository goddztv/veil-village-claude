// Conversa com o Claude Code, só com --chat. Cada mensagem roda `claude -p` na pasta do projeto.
// Limites de segurança: a sessão original nunca é alterada (--fork-session cria uma cópia), o agente
// só tem ferramentas de leitura, e o texto entra pela entrada padrão, nunca na linha de comando.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

const MAX_TEXT = 4000;
const MAX_RUNNING = 2;
const TIMEOUT = 5 * 60_000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const ARGS = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--restricted', '--strict-mcp-config', '--tools', 'Read,Glob,Grep'];

/** Acha o Claude Code: VEU_CLAUDE, o PATH, a instalação padrão ou o que vem no aplicativo (Windows). */
export function findClaude(env = process.env) {
  const windows = process.platform === 'win32';
  const direct = (file) => ({ file, args: [] });
  if (env.VEU_CLAUDE) return /\.m?js$/.test(env.VEU_CLAUDE) ? { file: process.execPath, args: [env.VEU_CLAUDE] } : direct(env.VEU_CLAUDE);
  const folders = [...(env.PATH ?? env.Path ?? '').split(delimiter).filter(Boolean), join(homedir(), '.local', 'bin')];
  for (const folder of folders) {
    const file = join(folder, windows ? 'claude.exe' : 'claude');
    if (existsSync(file)) return direct(file);
    const script = join(folder, 'node_modules', '@anthropic-ai', 'claude-code', 'cli.js');
    if (windows && existsSync(script)) return { file: process.execPath, args: [script] };
  }
  if (windows && env.LOCALAPPDATA) {
    const found = [];
    const look = (folder, depth) => {
      let entries = [];
      try {
        entries = readdirSync(folder, { withFileTypes: true });
      } catch {
        return; // pasta fechada ou inexistente
      }
      for (const entry of entries) {
        if (entry.name === 'claude.exe') found.push(join(folder, entry.name));
        else if (depth && entry.isDirectory()) look(join(folder, entry.name), depth - 1);
      }
    };
    try {
      const base = join(env.LOCALAPPDATA, 'Claude-Data');
      for (const profile of readdirSync(base)) look(join(base, profile, 'claude-code'), 2);
    } catch {
      // aplicativo não instalado
    }
    found.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
    if (found[0]) return direct(found[0]);
  }
  return null;
}

/** Se a vila foi aberta de dentro de uma sessão do Claude, a conversa não pode herdar a identidade dela. */
function cleanEnv(env) {
  if (!env.CLAUDECODE) return env;
  const keep = /^CLAUDE_CODE_(OAUTH_TOKEN|USE_|GIT_BASH_PATH)/;
  return Object.fromEntries(Object.entries(env).filter(([key]) => !(/^(CLAUDECODE|CLAUDE_CODE_|CLAUDE_AGENT_|CLAUDE_PID|CLAUDE_EFFORT|ANTHROPIC_BASE_URL)/.test(key) && !keep.test(key))));
}

function explain(text) {
  if (/not logged in|\/login|authenticat/i.test(text)) return 'O Claude Code deste computador ainda não está conectado à sua conta. Abra um terminal, rode o Claude Code, digite /login e tente de novo.';
  if (/unknown option/i.test(text)) return 'Esta versão do Claude Code é antiga para a conversa. Atualize e tente de novo.';
  if (/no conversation found/i.test(text)) return 'O Claude Code não achou esta conversa. Limpe e escolha a conversa nova neste projeto.';
  return text.trim().slice(0, 300) || 'O Claude Code encerrou sem responder.';
}

/** Uma mensagem de verdade. Devolve a função que interrompe. */
export function runClaude({ cwd, resume, fork, text }, on) {
  const claude = findClaude();
  if (!claude) {
    on({ error: 'Não encontrei o Claude Code neste computador.' });
    return () => {};
  }
  const args = [...claude.args, ...ARGS, ...(resume ? ['--resume', resume] : []), ...(resume && fork ? ['--fork-session'] : [])];
  const child = spawn(claude.file, args, { cwd, env: cleanEnv(process.env), windowsHide: true });
  let buffer = '';
  let errors = '';
  let ended = false;
  const end = (event) => {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    on(event);
  };
  const timer = setTimeout(() => {
    child.kill();
    end({ error: 'Passou de 5 minutos sem terminar e foi interrompido.' });
  }, TIMEOUT);
  const read = (line) => {
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      return;
    }
    if (UUID.test(row.session_id)) on({ sid: row.session_id });
    const event = row.event;
    if (event?.type === 'content_block_delta' && event.delta?.type === 'text_delta') on({ delta: event.delta.text });
    if (event?.type === 'content_block_start' && event.content_block?.type === 'tool_use') on({ tool: event.content_block.name });
    if (row.type === 'result') end(row.is_error ? { error: explain(String(row.result ?? row.errors ?? '')) } : { done: String(row.result ?? '') });
  };
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (part) => {
    buffer += part;
    const lines = buffer.split('\n');
    buffer = lines.pop();
    lines.filter(Boolean).forEach(read);
  });
  child.stderr.on('data', (part) => (errors = (errors + part).slice(-2000)));
  child.stdin.on('error', () => {}); // encerrou antes de ler: o motivo chega por stderr ou pelo código
  child.on('error', (error) => end({ error: error.message }));
  child.on('close', () => end({ error: explain(errors) }));
  child.stdin.end(text);
  return () => {
    child.kill();
    end({ error: 'Interrompido por você.' });
  };
}

/** Guarda as conversas abertas pela vila, só na memória, e avisa a página a cada novidade. */
export class Chat {
  constructor({ run = runClaude, onChange }) {
    this.run = run;
    this.onChange = onChange;
    this.threads = new Map(); // id da sessão clicada -> conversa
    this.stops = new Map();
  }

  /** A mesma conversa vale para o agente original e para a cópia que nasceu dela. */
  find(id) {
    return this.threads.get(id) ?? [...this.threads.values()].find((t) => t.copy === id);
  }

  list() {
    return [...this.threads.values()];
  }

  /** Devolve null se enviou, ou o motivo da recusa. */
  send(session, text, fresh = false, lang = 'pt') {
    const words = typeof text === 'string' ? text.trim() : '';
    if (!words) return 'Escreva uma mensagem.';
    if (words.length > MAX_TEXT) return `Mensagem longa demais: o limite é ${MAX_TEXT} caracteres.`;
    if (!session) return 'Este agente não está mais na vila.';
    if (session.agent !== 'claude-code' && !session.id.startsWith('demo:')) return 'Só o Claude Code aceita conversa pela vila.';
    if (session.parentId) return 'Subagente não conversa: fale com quem o chamou.';
    const original = session.id.slice(session.id.indexOf(':') + 1);
    const demo = session.id.startsWith('demo:');
    const cwd = session.folder?.replace(/^~/, homedir());
    if (!demo && (!UUID.test(original) || !cwd || !existsSync(cwd))) return 'Não achei a pasta deste projeto.';
    if (this.stops.size >= MAX_RUNNING) return 'Já há duas respostas em andamento. Espere uma terminar.';

    let thread = this.find(session.id);
    if (thread?.busy) return 'Espere a resposta anterior terminar.';
    if (!thread) {
      thread = { id: session.id, copy: null, fresh: Boolean(fresh), busy: false, tool: null, messages: [] };
      this.threads.set(session.id, thread);
    }
    const reply = { who: 'agent', text: '' };
    thread.messages.push({ who: 'you', text: words }, reply);
    thread.busy = true;
    this.onChange(thread);

    const sid = thread.copy?.slice(thread.copy.indexOf(':') + 1);
    const resume = sid ?? (thread.fresh ? null : original);
    let last = 0;
    const stop = this.run({ session, cwd, resume, fork: !sid, text: words, lang }, (event) => {
      if (event.sid && !thread.copy) thread.copy = `claude-code:${event.sid}`;
      if (event.tool) {
        thread.tool = event.tool;
        if (reply.text) reply.text += '\n\n';
      }
      if (event.delta) {
        thread.tool = null;
        reply.text += event.delta;
      }
      const finished = 'done' in event || 'error' in event;
      if (finished) {
        thread.busy = false;
        thread.tool = null;
        this.stops.delete(thread.id);
        if (event.done && !reply.text.trim()) reply.text = event.done;
        if (event.error) {
          if (!reply.text.trim()) thread.messages.pop();
          thread.messages.push({ who: 'notice', text: event.error });
        }
      }
      if (finished || event.tool || Date.now() - last > 120) {
        last = Date.now();
        this.onChange(thread);
      }
    });
    if (thread.busy) this.stops.set(thread.id, stop);
    return null;
  }

  stop(id) {
    this.stops.get(this.find(id)?.id)?.();
    return null;
  }

  /** Esquece a conversa na vila. O que o Claude Code gravou continua com ele. */
  clear(id) {
    const thread = this.find(id);
    if (!thread) return null;
    this.stop(id);
    this.threads.delete(thread.id);
    this.onChange({ ...thread, messages: [], copy: null, busy: false, closed: true });
    return null;
  }

  close() {
    for (const stop of [...this.stops.values()]) stop();
  }
}

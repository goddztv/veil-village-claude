import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chat } from './chat.js';
import { createView } from './public-view.js';

export const HOST = '127.0.0.1';
const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const SCENES = fileURLToPath(new URL('../scenes', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
};

/** Traduz a URL para um arquivo permitido, ou null. Só public/ e scenes/, só tipos conhecidos. */
export function resolveFile(url) {
  let path;
  try {
    path = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  } catch {
    return null;
  }
  if (path === '/') path = '/index.html';
  const inScenes = path.startsWith('/scenes/');
  const root = inScenes ? SCENES : PUBLIC;
  const file = join(root, inScenes ? path.slice('/scenes'.length) : path);
  return file.startsWith(root + sep) && TYPES[extname(file)] ? file : null;
}

/** Lê um corpo JSON pequeno; null se passar do limite ou não for JSON. */
async function readBody(request) {
  let text = '';
  for await (const part of request.setEncoding('utf8')) {
    text += part;
    if (text.length > 20_000) return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** source: qualquer objeto com watch(onChange) -> função que encerra. */
export async function startServer({ source, port, demo = false, hidden = false, chatRunner = null }) {
  // O único script embutido na página é o mapa de módulos; ele entra na regra de segurança pelo hash.
  const html = await readFile(join(PUBLIC, 'index.html'), 'utf8');
  const inline = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html)[1];
  const hash = createHash('sha256').update(inline).digest('base64');
  const headers = {
    'Content-Security-Policy': `default-src 'none'; script-src 'self' 'sha256-${hash}'; style-src 'self'; img-src 'self' blob:; connect-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Cache-Control': 'no-cache',
  };

  // Nada chega à página sem passar por esta visão; o servidor não guarda a versão completa.
  const view = createView({ hidden });
  const clients = new Set();
  let last = null;
  let raw = [];
  const push = (event, data) => {
    const line = `${event ? `event: ${event}\n` : ''}data: ${JSON.stringify(data)}\n\n`;
    for (const client of clients) client.write(line);
    return line;
  };
  // no modo privado a conversa não existe, mesmo que alguém passe um executor
  const chat = chatRunner && !hidden ? new Chat({ run: chatRunner, onChange: (thread) => push('chat', thread) }) : null;
  const stopWatching = source.watch((sessions) => {
    if (chat) raw = sessions;
    last = push(null, { demo, hidden, chat: Boolean(chat), sessions: view(sessions) });
  });
  const beat = setInterval(() => {
    for (const client of clients) client.write(': vivo\n\n');
  }, 15_000);

  const server = createServer(async (request, response) => {
    const send = (code, body, type = 'text/plain; charset=utf-8') => {
      response.writeHead(code, { ...headers, 'Content-Type': type });
      response.end(body);
    };
    // Barra sites de fora que apontem um domínio deles para este computador.
    const allowed = [`127.0.0.1:${server.address().port}`, `localhost:${server.address().port}`];
    if (!allowed.includes(request.headers.host)) return send(403, 'Só acesso local.');

    // O cabeçalho próprio impede que outro site mande encerrar: o navegador bloqueia antes.
    if (request.method === 'POST' && request.url === '/stop' && request.headers['x-veu'] === 'stop') {
      send(200, 'Encerrado.');
      return void close();
    }
    // Mesma proteção na conversa, mais a origem: só a própria página consegue enviar.
    if (chat && request.method === 'POST' && /^\/chat(\/stop|\/clear)?$/.test(request.url) && request.headers['x-veu'] === 'chat') {
      const { origin } = request.headers;
      if (origin && !allowed.includes(origin.replace(/^http:\/\//, ''))) return send(403, 'Só acesso local.');
      const body = await readBody(request);
      if (!body || typeof body.id !== 'string') return send(400, 'Pedido inválido.');
      const problem = request.url === '/chat/stop' ? chat.stop(body.id) : request.url === '/chat/clear' ? chat.clear(body.id) : chat.send(raw.find((s) => s.id === body.id), body.text, body.fresh, body.lang);
      return problem ? send(409, problem) : send(200, 'ok');
    }
    if (request.method !== 'GET') return send(405, 'Somente leitura.');

    if (request.url === '/events') {
      response.writeHead(200, { ...headers, 'Content-Type': 'text/event-stream; charset=utf-8' });
      if (last) response.write(last);
      for (const thread of chat?.list() ?? []) response.write(`event: chat\ndata: ${JSON.stringify(thread)}\n\n`);
      clients.add(response);
      request.on('close', () => clients.delete(response));
      return;
    }
    const file = resolveFile(request.url);
    if (!file) return send(404, 'Não encontrado.');
    try {
      send(200, await readFile(file), TYPES[extname(file)]);
    } catch {
      send(404, 'Não encontrado.');
    }
  });

  function close() {
    stopWatching();
    clearInterval(beat);
    chat?.close();
    for (const client of clients) client.end();
    return new Promise((done) => {
      server.close(done);
      server.closeIdleConnections?.();
    });
  }

  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(port, HOST, done);
  }).catch((error) => {
    stopWatching();
    clearInterval(beat);
    throw error;
  });
  return { url: `http://${HOST}:${server.address().port}`, close };
}

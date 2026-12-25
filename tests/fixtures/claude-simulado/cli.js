// Claude Code de mentira: anota o que recebeu e responde no formato stream-json.
import { appendFileSync } from 'node:fs';

let text = '';
for await (const part of process.stdin.setEncoding('utf8')) text += part;
appendFileSync(process.env.VEU_REGISTRO, `${JSON.stringify({ args: process.argv.slice(2), text, cwd: process.cwd(), nested: process.env.CLAUDECODE ?? null })}\n`);
const say = (row) => console.log(JSON.stringify({ session_id: '00000000-0000-4000-8000-00000000c0b1', ...row }));
const event = (data) => say({ type: 'stream_event', event: data });
say({ type: 'system', subtype: 'init' });
if (text === 'sem login') {
  say({ type: 'result', is_error: true, result: 'Not logged in · Please run /login' });
} else if (text === 'demora') {
  setTimeout(() => {}, 60_000);
} else {
  event({ type: 'content_block_start', content_block: { type: 'tool_use', name: 'Read' } });
  for (const part of ['Resposta ', 'simulada']) event({ type: 'content_block_delta', delta: { type: 'text_delta', text: part } });
  say({ type: 'result', is_error: false, result: 'Resposta simulada' });
}

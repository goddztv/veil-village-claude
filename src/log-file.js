import { open } from 'node:fs/promises';

const MAX_TAIL = 64 * 1024 * 1024;

function parseLines(buffer) {
  const rows = [];
  for (const line of buffer.toString('utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      rows.push(JSON.parse(line));
    } catch {
      // linha cortada no meio ou ainda sendo gravada
    }
  }
  return rows;
}

async function readRange(handle, start, length) {
  const buffer = Buffer.alloc(length);
  const { bytesRead } = await handle.read(buffer, 0, length, start);
  return buffer.subarray(0, bytesRead);
}

/**
 * Lê só o começo e o fim do arquivo (há logs de centenas de MB), sempre em modo leitura.
 * O trecho final cresce até `enough(rows)` ser verdadeiro.
 */
export async function readEnds(path, enough, tailSize = 1024 * 1024) {
  const handle = await open(path, 'r');
  try {
    const { size } = await handle.stat();
    const head = parseLines(await readRange(handle, 0, Math.min(size, 256 * 1024)));
    for (let length = Math.min(size, tailSize); ; length = Math.min(size, length * 4)) {
      const tail = parseLines(await readRange(handle, size - length, length));
      if (enough(tail) || length >= size || length >= MAX_TAIL) return { head, tail };
    }
  } finally {
    await handle.close();
  }
}

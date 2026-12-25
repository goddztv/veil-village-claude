import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const matches = (pattern, name) =>
  pattern === '*' || (pattern.startsWith('*') ? name.endsWith(pattern.slice(1)) : name === pattern);

/** Lista arquivos por um padrão de pastas, só os alterados depois de `since`. */
export async function listFiles(root, pattern, since) {
  let folders = [root];
  const last = pattern.length - 1;
  for (const [depth, part] of pattern.entries()) {
    const next = [];
    for (const folder of folders) {
      if (!part.includes('*')) {
        next.push(join(folder, part));
        continue;
      }
      try {
        for (const entry of await readdir(folder, { withFileTypes: true })) {
          if (matches(part, entry.name) && (depth === last ? entry.isFile() : entry.isDirectory())) next.push(join(folder, entry.name));
        }
      } catch {
        // pasta não existe ou sumiu
      }
    }
    folders = next;
  }
  const found = [];
  for (const path of folders) {
    try {
      const { size, mtimeMs } = await stat(path);
      if (mtimeMs >= since) found.push({ path, size, mtimeMs });
    } catch {
      // arquivo sumiu entre listar e consultar
    }
  }
  return found;
}

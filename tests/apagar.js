import { rmSync } from 'node:fs';

/** Apaga uma pasta temporária. No Windows, ela só sai depois que o último programa que a usa termina de fechar. */
export async function apagar(folder) {
  for (let tries = 50; ; tries--) {
    try {
      return rmSync(folder, { recursive: true, force: true });
    } catch (error) {
      if (!tries) throw error;
      await new Promise((done) => setTimeout(done, 100));
    }
  }
}

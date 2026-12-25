const WORK_STATION = { roteiro: 'missoes', assets: 'selos', render: 'arena', qa: 'santuario' };

/** Regra única de "quem fica onde", conforme docs/TEMA-VILA-DO-VEU.md. */
export function stationFor({ status, work }) {
  if (status === 'waiting') return 'quadro';
  if (status === 'done') return 'cha';
  if (status === 'idle') return 'arvore';
  return WORK_STATION[work] ?? 'missoes';
}

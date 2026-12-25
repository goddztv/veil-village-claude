import { t } from './i18n.js';

// Falas prontas, montadas só com nome e status. Nada daqui vem de prompt ou resposta.
const LINES = {
  thinking: ['Deixa eu meditar sobre isso…', 'Juntando energia azul.', 'Tive uma ideia. Quase.'],
  tool: ['Mãos à obra!', 'Selo aplicado, executando.', 'Ninguém encosta, estou no meio da técnica.'],
  typing: ['Escrevendo o relatório.', 'O pergaminho está saindo.'],
  waiting: ['Ei! Preciso de você no quadro!', 'Só ando com a sua resposta.', 'Tem um pergaminho vermelho te esperando.'],
  done: ['Missão cumprida. Aceita um chá?', 'Terminei! Pode conferir.', 'Entregue. Vou descansar.'],
  error: ['O selo rachou! Invasores!', 'Deu erro aqui, segurem a linha!', 'Rasgaram o Véu! Ajuda!'],
  idle: ['Vou dar uma volta.', 'Que vento bom perto da árvore.', 'Alguém tem missão para mim?'],
};
const GREET = {
  thinking: ['Opa! Estou pensando, já volto.'],
  tool: ['Agora não, técnica em andamento!'],
  typing: ['Só mais uma linha…'],
  waiting: ['Finalmente! Olha o meu pergaminho.'],
  done: ['Tudo pronto. Quer ver?'],
  error: ['Socorro aqui!'],
  idle: ['Oi! Estou livre.'],
};
const STATION = {
  missoes: 'Mapas abertos, ninguém por aqui agora.',
  selos: 'A tinta ainda está fresca.',
  arena: 'Os bonecos de palha agradecem a folga.',
  santuario: 'A barreira está firme.',
  cha: 'A chaleira está no fogo.',
};
const BATTLE = ['Segura a linha!', 'Esse é meu!', 'Pela vila!', 'Voltem para a fenda!', 'Clica neles, ajuda aqui!'];

export const ALL_LINES = [LINES, GREET, STATION, BATTLE].flatMap((group) => Object.values(group).flat());

const pick = (list) => t(list[Math.floor(Math.random() * list.length)]);
export const speak = (status) => pick(LINES[status] ?? LINES.idle);
export const greet = (status) => pick(GREET[status] ?? GREET.idle);
export const battleCry = () => pick(BATTLE);
export const emptyStation = (key) => STATION[key] && t(STATION[key]);

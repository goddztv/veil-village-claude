import { t } from './i18n.js';

// Respostas ao clique na cena. A conversa do esquadrão fica em gossip.js.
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

export const ALL_LINES = [GREET, STATION, BATTLE].flatMap((group) => Object.values(group).flat());

const pick = (list) => t(list[Math.floor(Math.random() * list.length)]);
export const greet = (status) => pick(GREET[status] ?? GREET.idle);
export const battleCry = () => pick(BATTLE);
export const emptyStation = (key) => STATION[key] && t(STATION[key]);

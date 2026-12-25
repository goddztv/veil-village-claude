const GAP = 3;
const hits = (a, b) => a.left < b.left + b.width + GAP && b.left < a.left + a.width + GAP && a.top < b.top + b.height + GAP && b.top < a.top + a.height + GAP;

/**
 * Escolhe a posição de cada etiqueta sem deixar nenhuma por cima de outra. Os agentes escolhem
 * primeiro, por urgência; o nome da estação fica com o espaço que sobrar, ou some.
 */
export function layoutTags(tags, screenWidth) {
  const placed = [];
  for (const tag of [...tags].sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0))) {
    const station = tag.rank === Infinity;
    const spot = { width: tag.width, height: tag.height, left: Math.max(4, Math.min(screenWidth - tag.width - 4, Math.round(tag.x - tag.width / 2))) };
    const base = tag.y - tag.height;
    const tries = station ? 3 : tags.length * 2;
    tag.shown = false;
    for (let i = 0; i < tries && !tag.shown; i++) {
      // 0, uma acima, uma abaixo, duas acima...
      spot.top = base + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * (tag.height + GAP);
      tag.shown = !placed.some((other) => hits(spot, other));
    }
    if (tag.shown) placed.push(Object.assign(tag, spot));
  }
}

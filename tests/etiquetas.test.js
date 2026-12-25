import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutTags } from '../public/tags.js';

test('etiquetas nunca se sobrepõem e todo agente continua com a sua', () => {
  const tags = [];
  for (let i = 0; i < 12; i++) tags.push({ rank: i, x: 300 + (i % 3) * 25, y: 300 + (i % 4) * 6, width: 110, height: 24 });
  for (let i = 0; i < 7; i++) tags.push({ rank: Infinity, x: 260 + i * 30, y: 290, width: 130, height: 24 });
  layoutTags(tags, 640);
  const shown = tags.filter((tag) => tag.shown);
  assert.ok(tags.slice(0, 12).every((tag) => tag.shown));
  for (const a of shown) for (const b of shown) {
    if (a === b) continue;
    assert.ok(a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top);
  }
});

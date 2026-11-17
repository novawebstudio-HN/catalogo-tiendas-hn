import { test } from 'node:test';
import assert from 'node:assert/strict';
import { updateHistory, applyStats } from '../src/history.mjs';

test('applyStats no se cae si el historial de una oferta no termina en su precio de hoy', () => {
  const hist = { v: 1, offers: { 'x:1': [[300, 100], [305, 120]] }, seen: {} };
  const catalog = { products: [{ o: [{ k: 'x:1', p: 90 }] }] };
  assert.doesNotThrow(() => applyStats(hist, catalog, 310));
});
test('historial: guarda un cambio de precio y calcula el anterior', () => {
  const hist = { v: 1, offers: {}, seen: {} };
  updateHistory(hist, { products: [{ o: [{ k: 'a:1', p: 100, r: 100 }] }] }, 300);
  const cat = { products: [{ o: [{ k: 'a:1', p: 80, r: 100 }] }] };
  updateHistory(hist, cat, 305);
  applyStats(hist, cat, 305);
  assert.equal(cat.products[0].o[0].v, 100);
  assert.equal(cat.products[0].o[0].d, 305);
});

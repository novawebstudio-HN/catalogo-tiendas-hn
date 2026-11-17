// Direcciones estables: no cambian al renombrar ni al reagrupar; las viejas redirigen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stableSlugs, resolveMoved } from '../src/urls.mjs';

test('la dirección se conserva aunque cambie el nombre', () => {
  const reg = {};
  const [a] = stableSlugs([{ keys: ['diunsa:1', 'walmart:9'], fresh: 'tv-samsung-50-abc', cat: 'televisores' }], reg, 'p', 100);
  const [b] = stableSlugs([{ keys: ['diunsa:1', 'walmart:9'], fresh: 'televisor-samsung-50-4k-xyz', cat: 'televisores' }], reg, 'p', 101);
  assert.equal(a, 'tv-samsung-50-abc');
  assert.equal(b, 'tv-samsung-50-abc');
});

test('si dos productos se juntan, la dirección que sobra redirige a la que queda', () => {
  const reg = {};
  stableSlugs([{ keys: ['diunsa:1'], fresh: 'a', cat: 'celulares' }, { keys: ['elektra:2'], fresh: 'b', cat: 'celulares' }], reg, 'p', 100);
  const [s] = stableSlugs([{ keys: ['diunsa:1', 'elektra:2'], fresh: 'c', cat: 'celulares' }], reg, 'p', 101);
  assert.equal(s, 'a');
  assert.deepEqual(resolveMoved(reg, 'p', 'b'), { slug: 'a' });
});

test('si un producto desaparece, su dirección manda a la categoría; si vuelve, recupera su dirección', () => {
  const reg = {};
  stableSlugs([{ keys: ['gallo:7'], fresh: 'refri-lg', cat: 'refrigeradoras' }], reg, 'p', 100);
  stableSlugs([], reg, 'p', 101);
  assert.deepEqual(resolveMoved(reg, 'p', 'refri-lg'), { cat: 'refrigeradoras' });
  const [s] = stableSlugs([{ keys: ['gallo:7'], fresh: 'refri-lg', cat: 'refrigeradoras' }], reg, 'p', 102);
  assert.equal(s, 'refri-lg');
  assert.equal(resolveMoved(reg, 'p', 'refri-lg').slug, 'refri-lg');
});

test('dos productos con la misma dirección nueva no chocan', () => {
  const reg = {};
  const [a, b] = stableSlugs([{ keys: ['x:1'], fresh: 'mouse', cat: 'perifericos' }, { keys: ['y:2'], fresh: 'mouse', cat: 'perifericos' }], reg, 'p', 100);
  assert.notEqual(a, b);
});

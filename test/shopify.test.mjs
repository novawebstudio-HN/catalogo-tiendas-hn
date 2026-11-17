import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shopifyItems } from '../src/stores/shopify.mjs';

const prod = (title, variants, extra = {}) => ({ title, handle: title.toLowerCase().replace(/\W+/g, '-'), tags: [], images: [{ id: 1, src: 'https://x.test/a.jpg?v=1' }], variants, ...extra });
test('una oferta por variante (color y capacidad), solo productos nuevos', () => {
  const items = shopifyItems([
    prod('iPhone 17 Normal', [{ id: 11, title: 'Azul / 256GB', price: '28500.00', available: true }, { id: 12, title: 'Azul / 512GB', price: '30500.00', available: false }]),
    prod('iPhone 15 Seminuevo', [{ id: 21, title: 'Default Title', price: '12000.00' }]),
    prod('iPhone 14', [{ id: 31, title: 'Default Title', price: '15000.00' }], { tags: ['usado'] }),
    prod('Producto de prueba', [{ id: 41, title: 'Default Title', price: '1.00' }]),
  ], { id: 'icell', site: 'https://icellhn.com' });
  assert.deepEqual(items.map((i) => i.name), ['iPhone 17 Azul 256GB', 'iPhone 17 Azul 512GB']);
  assert.equal(items[1].available, false);
  assert.equal(items[0].url, 'https://icellhn.com/products/iphone-17-normal?variant=11');
  assert.equal(items[0].img, 'https://x.test/a.jpg');
});

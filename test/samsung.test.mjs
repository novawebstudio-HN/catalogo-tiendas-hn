import { test } from 'node:test';
import assert from 'node:assert/strict';
import { samsungItems } from '../src/stores/samsung.mjs';

test('Samsung: precio en lempiras, modelo del fabricante y URL de la tienda de Honduras', () => {
  const [a, ...rest] = samsungItems([
    { sku: 'SM-A576BDBFGTO-1', name: 'Galaxy A57 5G 256GB ', url_key: 'galaxy-a57-5g-256gb', url_suffix: '.html', stock_status: 'IN_STOCK',
      price_range: { minimum_price: { final_price: { value: 15799, currency: 'HNL' }, regular_price: { value: 16199 } } }, image: { url: 'https://x.test/a.jpg?w=1' } },
    { sku: 'X-1', name: 'Otro país', url_key: 'x', price_range: { minimum_price: { final_price: { value: 100, currency: 'GTQ' }, regular_price: { value: 100 } } } },
  ]);
  assert.equal(rest.length, 0, 'solo lempiras');
  assert.equal(a.price, 15799);
  assert.equal(a.regular, 16199);
  assert.equal(a.model, 'SM-A576BDBFGTO');
  assert.equal(a.url, 'https://shop.samsung.com/latin/cac/hn/galaxy-a57-5g-256gb.html');
  assert.equal(a.img, 'https://x.test/a.jpg');
});

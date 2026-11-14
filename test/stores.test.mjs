// Extractores: si una tienda cambia la estructura de su sitio, estas pruebas lo muestran (con datos de ejemplo,
// sin conectarse a la tienda). Si fallan después de un cambio en el sitio de la tienda, hay que ajustar el extractor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseList as parseSycom, scrapeSycom } from '../src/stores/sycom.mjs';
import { parseLoop } from '../src/stores/gamestation.mjs';
import { parseUnicomerProduct } from '../src/stores/unicomer.mjs';
import { scrapeWalmart } from '../src/stores/walmart.mjs';

const fakeFetch = (routes) => async (url) => {
  const hit = Object.entries(routes).find(([k]) => url.includes(k));
  const body = hit ? hit[1] : '[]';
  return { ok: !!hit, status: hit ? 200 : 404, url, text: async () => body, json: async () => JSON.parse(body), headers: new Map() };
};
const noSleep = async () => {};

const SYCOM_HTML = `<form action="/shop/cart/update" itemscope="itemscope" itemtype="http://schema.org/Product">
  <a itemprop="url" href="/shop/mouse-inalambrico-logitech-m190-carbon-30111"><img itemprop="image" src="/web/image/product.template/30111/image_256"/></a>
  <h6 itemprop="name">Mouse Inalambrico Logitech M190 | Carbon | 910-005902</h6>
  <span itemprop="price" content="349.0"></span>
  <input name="product_template_id" value="30111"/></form>
<form itemtype="http://schema.org/Product"><a itemprop="url" href="/shop/toner-hp-30112"></a><h6 itemprop="name">Toner HP 85A</h6><span itemprop="price" content="1200.0"></span><input name="product_template_id" value="30112"/></form>`;

test('Sycom: lee nombre, precio, foto y código del listado', () => {
  const [p] = parseSycom(SYCOM_HTML);
  assert.equal(p.id, '30111');
  assert.equal(p.price, 349);
  assert.match(p.name, /Logitech M190/);
  assert.match(p.img, /image_256/);
});

test('Sycom: un mouse queda en periféricos y un tóner no se pierde (Otros)', async () => {
  const items = await scrapeSycom({ fetch: fakeFetch({ '/shop?ppg': SYCOM_HTML }), sleep: noSleep });
  const by = Object.fromEntries(items.map((i) => [i.sku, i.cat]));
  assert.equal(by['30111'], 'perifericos');
  assert.equal(by['30112'], 'otros');
  assert.equal(items.find((i) => i.sku === '30111').model, '910-005902');
});

test('Game Station: lee el listado de WooCommerce (precio en oferta y existencia)', () => {
  const html = `<ul><li class="post-123 product type-product product_cat-ps5games instock sale">
    <a href="https://gamestation.hn/product/astro-bot-ps5/" class="woocommerce-LoopProduct-link woocommerce-loop-product__link"><img src="https://gamestation.hn/wp-content/uploads/astro-300x300.jpg"/>
    <h2 class="woocommerce-loop-product__title">Astro Bot &#8211; PS5</h2></a>
    <del><span class="woocommerce-Price-currencySymbol">L</span> 1,599.00</del><ins><span class="woocommerce-Price-currencySymbol">L</span> 1,299.00</ins></li></ul>`;
  const [p] = parseLoop(html);
  assert.equal(p.name, 'Astro Bot - PS5');
  assert.equal(p.price, 1299);
  assert.equal(p.regular, 1599);
  assert.equal(p.available, true);
  assert.equal(p.img, 'https://gamestation.hn/wp-content/uploads/astro.jpg');
});

test('La Curacao / RadioShack: lee la página de producto (JSON-LD + precio)', () => {
  const html = `<script type="application/ld+json">{"@type":"Product","name":"Pantalla Samsung 50&quot; 4K","brand":{"name":"Samsung"},"offers":{"price":"8497"}}</script>
    <meta property="og:image" content="https://www.lacuracaonline.com/media/catalog/product/a.jpg?w=500"/>
    "price_info":{"final_price":8497,"max_price":8997,"max_regular_price":13990,"minimal_regular_price":13990,"special_price":null,"minimal_price":8497,"regular_price":13990 "is_salable":"1"`;
  const p = parseUnicomerProduct(html, 'https://www.lacuracaonline.com/honduras/pantalla-472357700016/p', 'https://www.lacuracaonline.com');
  assert.equal(p.name, 'Pantalla Samsung 50" 4K');
  assert.equal(p.price, 8497);
  assert.equal(p.regular, 13990);
  assert.equal(p.sku, '472357700016');
  assert.equal(p.img, 'https://www.lacuracaonline.com/media/catalog/product/a.jpg');
});

test('Walmart: solo Electrónica; lo que no tiene categoría va a "Otros" y las recargas no', async () => {
  const prod = (id, name) => ({ productId: id, productName: name, brand: 'X', link: `https://www.walmart.com.hn/${id}/p`, items: [{ itemId: id, ean: '', images: [], sellers: [{ commertialOffer: { Price: 500, ListPrice: 500, AvailableQuantity: 3 } }] }] });
  const items = await scrapeWalmart({ fetch: fakeFetch({ 'C:/13/109/517/': JSON.stringify([prod('1', 'Mouse Logitech M170')]), 'C:/13/109/&': JSON.stringify([prod('1', 'Mouse Logitech M170')]), 'C:/13/106/': JSON.stringify([prod('2', 'Recarga Tigo L100'), prod('3', 'Aro de luz LED 10"')]) }), sleep: noSleep });
  const names = Object.fromEntries(items.map((i) => [i.name, i.cat]));
  assert.equal(names['Mouse Logitech M170'], 'otros'); // build.mjs lo pasa a periféricos por el nombre
  assert.equal(names['Aro de luz LED 10"'], 'otros');
  assert.ok(!('Recarga Tigo L100' in names));
});

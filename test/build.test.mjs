// Agrupación: el mismo modelo de varias tiendas en una tarjeta, colores y capacidades como variantes,
// modelos distintos separados, y fotos del color correcto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalog, pickPics } from '../src/build.mjs';

let n = 0;
const item = (store, name, price, extra = {}) => ({ store, cat: 'celulares', brand: '', name, price, regular: price, available: true, url: `https://${store}.test/p/${++n}`, img: `https://${store}.test/img/${n}.jpg`, sku: String(n), model: '', ...extra });
const build = (items) => {
  const raw = {};
  for (const it of items) (raw[it.store] ||= []).push(it);
  return buildCatalog(raw, {}).products;
};
const find = (ps, re) => ps.filter((p) => re.test(p.n));

test('el mismo modelo en dos tiendas queda en una sola tarjeta (código de barras)', () => {
  const ps = build([
    item('diunsa', 'TV LED SAMSUNG 50" UN50U8000HP 4K', 8490, { cat: 'televisores', barcode: '8806095000000' }),
    item('walmart', 'Televisor Samsung 50 pulgadas Crystal UHD', 8695, { cat: 'televisores', barcode: '8806095000000' }),
  ]);
  assert.equal(ps.length, 1);
  assert.deepEqual(ps[0].o.map((o) => o.s).sort(), ['diunsa', 'walmart']);
});

test('128 GB y 256 GB no se mezclan en la misma oferta, pero son variantes de la misma tarjeta', () => {
  const ps = build([
    item('diunsa', 'Celular Samsung Galaxy A27 128GB 8GB Negro', 9990),
    item('gallo', 'Celular Samsung Galaxy A27 256GB 8GB Negro', 11990),
  ]);
  assert.equal(ps.length, 2);
  assert.ok(ps[0].v && ps[0].v === ps[1].v, 'misma familia');
  assert.notEqual(ps[0].cp, ps[1].cp);
});

test('colores del mismo teléfono son variantes de una tarjeta', () => {
  const ps = build([
    item('diunsa', 'Celular Xiaomi Redmi A5 128GB 4GB Negro', 2290),
    item('diunsa', 'Celular Xiaomi Redmi A5 128GB 4GB Azul', 2290),
  ]);
  assert.equal(new Set(ps.map((p) => p.v)).size, 1);
  assert.deepEqual(ps.map((p) => p.cl).sort(), ['Azul', 'Negro']);
});

test('iPhone 17 Pro y 17 Pro Max ("17PROMAX") son productos distintos', () => {
  const ps = build([
    item('diunsa', 'Celular Apple iPhone 17 Pro 256GB Plata', 33990),
    item('walmart', 'Apple iPhone 17PROMAX 256GB Plata', 38990),
  ]);
  assert.equal(find(ps, /Pro Max/).length, 1);
  assert.equal(find(ps, /17 Pro(?! Max)/).length, 1);
});

test('Honor Magic7 y Magic6 no son variantes del mismo producto', () => {
  const ps = build([
    item('diunsa', 'Celular Honor Magic7 Pro 512GB 12GB Negro', 24990),
    item('gallo', 'Celular Honor Magic6 Pro 512GB 12GB Negro', 21990),
  ]);
  assert.equal(ps.length, 2);
  assert.ok(!ps[0].v || ps[0].v !== ps[1].v);
});

test('modelos distintos con nombre parecido no se juntan como colores (Tune710 vs Tune660NC)', () => {
  const ps = build([
    item('diunsa', 'Auricular Inalambrico Bluetooth Tune710 Negro JBL', 1990, { cat: 'audifonos' }),
    item('diunsa', 'Auricular Inalambrico Bluetooth Tune660NC Azul JBL', 2190, { cat: 'audifonos' }),
  ]);
  assert.ok(!ps[0].v || ps[0].v !== ps[1].v);
});

test('al elegir un color, la foto es de ese color y no hay fotos repetidas de otras tiendas', () => {
  const members = [
    { store: 'walmart', name: 'Samsung A27 5g 8gb 256gb Vari', img: 'https://w.test/a27-verde.webp', alts: [] },
    { store: 'diunsa', name: 'CELULAR SAMSUNG A27/256GB/8GB/BLACK', img: 'https://d.test/a27-negro-1.jpg', alts: ['https://d.test/a27-negro-2.jpg', 'https://d.test/a27-verde-3.jpg'] },
    { store: 'gallo', name: 'Celular Samsung Galaxy A27 Negro 8GB RAM 256GB', img: 'https://g.test/a27.jpg', alts: ['https://g.test/a27-b.jpg'] },
  ];
  const { g, ii } = pickPics(members, 'Negro');
  // Walmart va primero en el orden de fotos, pero su oferta es "surtido" (foto verde): se usa una tienda que dice Negro.
  assert.ok(!ii[0].startsWith('https://w.test/'), 'no la foto del surtido');
  assert.ok(!ii.some((u) => /verde/.test(u)), 'sin fotos de otro color');
  const host = new URL(g[0]).host;
  assert.ok(g.every((u) => new URL(u).host === host), 'galería de una sola tienda');
  assert.equal(new Set(g).size, g.length);
});

test('un mouse que la tienda puso en "laptops" pasa a "Mouse, teclados y webcams"', () => {
  const ps = build([item('sycom', 'Mouse Inalambrico Logitech M190', 350, { cat: 'laptops' })]);
  assert.equal(ps[0].c, 'perifericos');
});

test('tecnología sin categoría va a "Otros"; lo que no se enchufa (fundas, papelería) no entra', () => {
  const ps = build([
    item('elektra', 'Proyector Epson PowerLite E20', 9990, { cat: 'otros' }),
    item('elektra', 'Regulador de voltaje Forza 1200VA', 890, { cat: 'otros' }),
    item('diunsa', 'Ventilador de pedestal Brissa 16"', 990, { cat: 'otros' }),
    item('diunsa', 'Funda Samsung S25 Ultra Gris', 450, { cat: 'accesorios' }),
    item('sycom', 'Toner HP 85A Negro', 1200, { cat: 'otros' }),
  ]);
  const by = Object.fromEntries(ps.map((p) => [p.n.split(' ')[0], p.c]));
  assert.deepEqual(by, { Proyector: 'otros', Regulador: 'energia', Ventilador: 'pequenos' });
});

test('el mismo mouse en varias tiendas, con nombres distintos, queda en una tarjeta con sus colores', () => {
  const ps = build([
    item('sycom', 'Mouse Inalambrico Logitech M170 Azul/Negro 910-004800', 390, { cat: 'perifericos', brand: 'Logitech' }),
    item('elektra', 'Mouse Logitech M170 Azul', 187, { cat: 'otros', brand: 'Logitech' }),
    item('elektra', 'Mouse Logitech M170 Negro', 187, { cat: 'otros', brand: 'Logitech' }),
    item('sycom', 'Mouse USB AOC Gaming GM170B/LA Negro', 287, { cat: 'perifericos' }),
  ]);
  const azul = ps.find((p) => p.cl === 'Azul');
  assert.deepEqual(azul.o.map((o) => o.s).sort(), ['elektra', 'sycom']);
  assert.equal(ps.find((p) => p.cl === 'Negro' && /Logitech/.test(p.n)).v, azul.v);
  assert.ok(!ps.find((p) => /AOC/.test(p.n)).v, 'otro modelo, otra tarjeta');
});

test('dos productos con el mismo código de tienda reciben claves de oferta distintas', () => {
  const ps = build([
    item('curacao', 'Proyector Epson EX3280 Blanco', 9557, { cat: 'otros', sku: '471397900011' }),
    item('curacao', 'Proyector Epson PowerLite 118', 12277, { cat: 'otros', sku: '471397900011' }),
  ]);
  const ks = ps.flatMap((p) => p.o.map((o) => o.k));
  assert.equal(new Set(ks).size, 2);
});

test('LG QNED: la misma TV con el código completo o solo con la serie es una tarjeta; series distintas, no', () => {
  const ps = build([
    item('diunsa', 'TV LED LG 65" 65QNED73ASA UHD 4K THINQ', 16590, { cat: 'televisores', brand: 'LG', model: '65QNED73ASAAWP' }),
    item('ladylee', 'TV LG QNED 65 SMART AI THINQ 4K 73A', 17995, { cat: 'televisores', brand: 'LG' }),
    item('diunsa', 'TV QNED LG 65" 65QNED70BSA UHD 4K THINQ', 16990, { cat: 'televisores', brand: 'LG', model: '65QNED70BSAAWP' }),
  ]);
  assert.equal(ps.length, 2);
  const t73 = ps.find((p) => /73/.test(p.n));
  assert.deepEqual(t73.o.map((o) => o.s).sort(), ['diunsa', 'ladylee']);
  assert.notEqual(ps[0].n, ps[1].n, 'el nombre dice el modelo');
});

test('colores distintos del mismo modelo quedan en tarjetas distintas, dentro del mismo selector', () => {
  const ps = build([
    item('diunsa', 'CELULAR MOTOROLA G06/128GB/4GB/T VERDE', 3990),
    item('elektra', 'Celular Motorola G06 4GB RAM + 128GB Azul', 4299),
    item('gallo', 'Celular 4G Motorola G06 Azul 4GB RAM 128GB', 3895),
  ]);
  const verde = find(ps, /Verde/), azul = find(ps, /Azul/);
  assert.equal(verde.length, 1); assert.equal(azul.length, 1);
  assert.deepEqual(azul[0].o.map((o) => o.s).sort(), ['elektra', 'gallo']);
  assert.ok(verde[0].v && verde[0].v === azul[0].v);
});

test('el código del modelo no se lee como color (WH-CH520 no es blanco)', () => {
  const ps = build([
    item('curacao', 'Audífonos Sony WH-CH520 Over Ear Beige', 995, { cat: 'audifonos' }),
    item('curacao', 'Audífonos inalámbricos SONY WH-CH520 On Ear Azul', 995, { cat: 'audifonos' }),
  ]);
  assert.equal(ps.length, 2);
  assert.deepEqual(ps.map((p) => p.cl).sort(), ['Azul', 'Beige']);
});

test('abreviaturas de color de Lady Lee y Diunsa', () => {
  const ps = build([
    item('ladylee', 'CELULAR OPPO A5 5G 8+256GB VD', 8499),
    item('ladylee', 'CELULAR OPPO A5 5G 8+256GB BL', 8499),
    item('diunsa', 'CELULAR XIAOMI REDMI A5 128GB/4GB/MBL', 2490),
    item('diunsa', 'CELULAR SAMSUNG Z FLIP5/6.7"/256GB/8GB/L', 17490),
  ]);
  const names = ps.map((p) => p.n).join(' | ');
  for (const c of ['Verde', 'Blanco', 'Negro', 'Lavanda']) assert.match(names, new RegExp(c));
});

test('La Curacao y RadioShack con el mismo código son el mismo producto', () => {
  const ps = build([
    item('curacao', 'Televisor TCL 55" LED 4K UHD 55V6C', 8997, { cat: 'televisores', sku: '468955800012' }),
    item('radioshack', 'Televisor TCL 55" LED 4K UHD 55V6C', 8997, { cat: 'televisores', sku: '468955800012' }),
  ]);
  assert.equal(ps.length, 1);
});

test('el modelo escrito en la descripción une a Lady Lee con otra tienda, pero no cambia pulgadas ni RAM', () => {
  const ps = build([
    item('diunsa', 'TV LG 55UA7300PSB 55" SMART 4K THINQ', 9990, { cat: 'televisores', model: '55UA7300PSBAWPQ' }),
    item('ladylee', 'TV LG LED 55 SMART AI THINQ 4K UA73', 9995, { cat: 'televisores', desc: 'TV LG LED 55" SMART AI ThinQ 4K UA73 – 55UA7300PSB\nVive una experiencia…' }),
    item('ladylee', 'TV LG LED 65 SMART AI THINQ 4K UA73', 12995, { cat: 'televisores', desc: 'Modelo 55UA7300PSB' }),
    item('gallo', 'Celular Samsung Galaxy A56 Negro 8GB RAM 256GB', 12995),
    item('acosa', 'Celular Samsung A56 6.7 256GB-12GB Negro', 15955),
  ]);
  const tv55 = ps.find((p) => p.o.some((o) => o.s === 'diunsa'));
  assert.deepEqual(tv55.o.map((o) => o.s).sort(), ['diunsa', 'ladylee']);
  assert.equal(ps.filter((p) => p.c === 'celulares').length, 2);
});

test('fuera del catálogo: open box, motos, muebles para TV y asadores', () => {
  const ps = build([
    item('sycom', 'MacBook Neo A18 Pro 6 Core/8GB/256GB SSD/13"/Indigo Open Box', 24995, { cat: 'laptops' }),
    item('curacao', 'AKT AK200TT Negro', 32995, { cat: 'otros', brand: 'AKT' }),
    item('ladylee', 'RACK P/ TV CHECO 65 COCOA/LINO', 8699, { cat: 'televisores' }),
    item('diunsa', 'ASADOR A GAS CHAR-BROIL 4 QUEMADORES 36000 BTUS', 12490, { cat: 'aires' }),
  ]);
  assert.equal(ps.length, 0);
});

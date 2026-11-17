// Páginas estáticas para buscadores (Google no indexa las rutas con #): categorías, marca por categoría,
// modelos (todas las capacidades y colores), productos, "dónde está más barato", sitemap.xml y robots.txt. Se generan al publicar, a partir de site/catalog.json, y no se
// guardan en el repositorio. Cada página es útil por sí sola y enlaza al comparador interactivo.
// Uso: SITE_URL=https://vitrinahn.shop node src/seo.mjs
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { CATEGORIES, STORES } from './taxonomy.mjs';
import { colorOfText } from './build.mjs';
import { loadRegistry, saveRegistry, stableSlugs, resolveMoved } from './urls.mjs';

const SITE = (process.env.SITE_URL || 'https://vitrinahn.shop').replace(/\/$/, '');
const catalog = JSON.parse(await readFile('site/catalog.json', 'utf8'));
const products = catalog.products;
const cats = catalog.categories;
const storeName = (id) => STORES[id]?.name || id;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const money = (v) => 'L ' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const today = new Date(catalog.updated).toISOString().slice(0, 10);
const updatedText = new Date(catalog.updated).toLocaleDateString('es-HN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Tegucigalpa' });

// Mismo cálculo que en index.html (productSlug): nombre + huella corta del id.
export const fnv = (s) => { let h = 0x811c9dc5; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };
export const slugify = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/["”″]/g, '-pulgadas').replace(/\+/g, '-plus').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
export const productSlug = (p) => `${slugify(p.n)}-${fnv(p.id)}`;

const pkey = (p) => p.o.map((o) => o.k).filter(Boolean).sort()[0] || p.id;
const bestOf = (p) => { const av = p.o.filter((o) => o.a); return [...(av.length ? av : p.o)].sort((a, b) => a.p - b.p)[0]; };
const thumb = (p) => (p.t ? `thumbs/${p.t}.webp` : '');
const catName = (id) => cats.find((c) => c.id === id)?.name || id;
// Tiendas que no se pudieron actualizar en más de 36 horas: su precio lleva la fecha en que se tomó.
const staleOf = (id) => { const u = catalog.stores[id]?.updated; return u && Date.parse(catalog.updated) - Date.parse(u) > 36 * 3600e3 ? new Date(u).toLocaleDateString('es-HN', { day: 'numeric', month: 'long', timeZone: 'America/Tegucigalpa' }) : ''; };
// Ficha de cada producto (descripción, características e historial), la misma que usa el comparador.
const DET = {};
for (const c of cats) { try { Object.assign(DET, JSON.parse(await readFile(`site/details/${c.id}.json`, 'utf8'))); } catch {} }
const EPOCH = Date.UTC(2026, 0, 1);
const dayISO = (d) => new Date(EPOCH + d * 864e5).toISOString().slice(0, 10);
const dayText = (d) => new Date(EPOCH + d * 864e5).toLocaleDateString('es-HN', { day: 'numeric', month: 'long', timeZone: 'UTC' });
// Fecha real del último cambio de precio (o de la primera vez que se vio): Google no hace caso de un lastmod que
// cambia todos los días aunque la página no cambie.
const lastmodOf = (list) => { let d = -1; for (const p of list) for (const o of p.o) d = Math.max(d, o.d ?? o.f ?? -1); return d >= 0 ? dayISO(d) : today; };
// Qué productos van al índice de Google: los que se comparan en 2 o más tiendas, y los de compras grandes aunque estén
// en una sola tienda. El resto (accesorios sueltos, juegos, "Otros" de una tienda) es una página delgada que repite la
// de la tienda: se publica con noindex (se puede visitar y sus enlaces cuentan) y no va al sitemap.
const MAIN_CATS = new Set(['celulares', 'laptops', 'tablets', 'monitores', 'impresoras', 'smartwatches', 'computadoras', 'televisores', 'consolas', 'refrigeradoras', 'lavadoras', 'estufas', 'microondas', 'aires', 'camas', 'motos', 'audio', 'audifonos']);
const indexable = (p) => new Set(p.o.map((o) => o.s)).size > 1 || MAIN_CATS.has(p.c);

const LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="15" fill="#059669"/><path d="M13 17.5A4.5 4.5 0 0 1 17.5 13h16.6a4.5 4.5 0 0 1 3.2 1.3l12.9 12.9a4.5 4.5 0 0 1 0 6.4L33.6 50.2a4.5 4.5 0 0 1-6.4 0L14.3 37.3a4.5 4.5 0 0 1-1.3-3.2Z" fill="#fff"/><circle cx="22.5" cy="22.5" r="3.6" fill="#059669"/><path d="M25 35.5l5.5 5.5 11-11" fill="none" stroke="#059669" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CSS = `:root{--ink:#0B1F17;--muted:#56645D;--line:#E3E9E6;--act:#059669;--soft:#E8F7F0}
*{box-sizing:border-box}body{margin:0;background:#fff;color:var(--ink);font:16px/1.55 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
a{color:var(--act)}.wrap{max-width:1040px;margin:0 auto;padding:0 18px}
.top{border-bottom:1px solid var(--line)}.bar{display:flex;align-items:center;justify-content:space-between;gap:12px;height:62px}
.logo{display:inline-flex;align-items:center;gap:9px;font-weight:800;font-size:20px;color:var(--ink);text-decoration:none;letter-spacing:-.02em}.logo svg{width:30px;height:30px}.logo span{color:var(--act);margin-left:-5px}
.cta{background:var(--act);color:#fff;text-decoration:none;font-weight:700;padding:9px 14px;border-radius:10px;font-size:14.5px;white-space:nowrap}
main{padding:22px 0 50px}.crumb{font-size:14px;color:var(--muted)}.crumb a{color:var(--muted)}
h1{font-size:clamp(24px,4vw,34px);line-height:1.15;letter-spacing:-.02em;margin:8px 0 8px}h2{font-size:20px;margin:30px 0 10px}
.lead{color:var(--muted);margin:0 0 18px;max-width:75ch}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;list-style:none;padding:0;margin:0}
.grid li a{display:flex;flex-direction:column;gap:4px;border:1px solid var(--line);border-radius:12px;padding:12px;height:100%;text-decoration:none;color:var(--ink)}
.grid img{width:100%;aspect-ratio:1;object-fit:contain;background:#fff}.grid .n{font-weight:600;font-size:14.5px;line-height:1.3}
.grid .p{font-weight:800;font-size:18px}.grid .s{font-size:13px;color:var(--muted)}
.prod{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:28px;align-items:start}
.prod img{width:100%;max-width:440px;aspect-ratio:1;object-fit:contain;border:1px solid var(--line);border-radius:14px;padding:16px;background:#fff}
.price{font-size:40px;font-weight:800;letter-spacing:-.02em;margin:6px 0 0}.where{color:var(--muted)}
table{width:100%;border-collapse:collapse;margin-top:8px}th,td{text-align:left;padding:10px 8px;border-bottom:1px solid var(--line)}th{font-size:13px;color:var(--muted)}
td.num{white-space:nowrap;font-variant-numeric:tabular-nums}tr.best td{background:var(--soft)}
.chips a{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:4px 11px;margin:0 6px 8px 0;text-decoration:none;color:var(--ink);font-size:14px}
.note{font-size:13px;color:var(--muted);margin-top:10px}
footer{border-top:1px solid var(--line);color:var(--muted);font-size:13.5px}footer .wrap{padding-block:20px 40px}footer a{color:var(--muted)}
@media (max-width:700px){.prod{grid-template-columns:minmax(0,1fr)}.price{font-size:34px}th.h,td.h{display:none}}`;

function page({ path, title, desc, image, body, jsonld, depth, noindex = false }) {
  const up = '../'.repeat(depth);
  const url = `${SITE}/${path}`;
  return `<!doctype html>
<html lang="es-HN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">${noindex ? '\n<meta name="robots" content="noindex,follow">' : ''}
<link rel="icon" href="${up}favicon.svg" type="image/svg+xml"><link rel="icon" href="${up}favicon-96.png" sizes="96x96" type="image/png"><link rel="icon" href="${up}icon-192.png" sizes="192x192" type="image/png"><link rel="apple-touch-icon" href="${up}apple-touch-icon.png">
<meta property="og:type" content="website"><meta property="og:site_name" content="Vitrina HN"><meta property="og:locale" content="es_HN">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${image ? `${SITE}/${image}` : `${SITE}/og.png`}">
<meta name="twitter:card" content="${image ? 'summary' : 'summary_large_image'}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${up}seo.css">
<script src="${up}t.js" defer></script>
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''}
</head><body>
<header class="top"><div class="wrap bar"><a class="logo" href="${up}">${LOGO}Vitrina<span>HN</span></a><a class="cta" href="${up}">Abrir el comparador</a></div></header>
<main class="wrap">${body}</main>
<footer><div class="wrap"><p data-nosnippet>Vitrina HN es un sitio independiente y no está afiliado a ninguna de las tiendas. Precios referenciales actualizados el ${esc(updatedText)}: el precio válido es el que muestra la tienda al comprar. <a href="${up}aviso-legal.html">Aviso legal</a></p>
<p>${cats.map((c) => `<a href="${up}${c.id}/">${esc(c.name)}</a>`).join(' · ')}</p>
<p><a href="${up}guias/">Guías de compra</a> · <a href="${up}black-friday/">Black Friday: ¿de verdad bajó?</a> · <a href="${up}tiendas/">Ofertas por tienda</a> · <a href="${up}mas-barato/">¿Dónde está más barato?</a></p></div></footer>
</body></html>`;
}


// ---- Agrupación por modelo: celulares y tablets por el nombre del modelo; el resto por familia de variantes ----
const MODEL_CATS = new Set(['celulares', 'tablets']);
// Nombre del modelo sin color ni capacidad ("Mouse Inalambrico Logitech M190/Azul" → "Mouse Inalambrico Logitech M190").
const noColor = (n) => n.split(' · ')[0].split(/(\s+|\/)/).filter((t) => !colorOfText(t)).join('').replace(/[\s/]+$/, '').replace(/\s{2,}/g, ' ').trim();
const modelName = (p) => (MODEL_CATS.has(p.c) && p.n.includes(' · ') ? p.n.split(' · ')[0] : (p.v ? noColor(p.n) : ''));
const groups = new Map();
for (const p of products) {
  const key = MODEL_CATS.has(p.c) && p.n.includes(' · ') ? `${p.c}|${modelName(p)}` : (p.v ? `v|${p.v}` : '');
  if (!key) continue;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(p);
}
const modelOf = new Map(); // producto -> { name, slug, items }
for (const [key, items] of groups) {
  if (items.length < 2) continue;
  const name = modelName(items[0]);
  if (!name || name.length < 4) continue;
  const m = { key, name, slug: `${slugify(name)}-${fnv(key)}`, items, c: items[0].c, b: items.find((x) => x.b)?.b || '' };
  for (const p of items) modelOf.set(p, m);
}
const models = [...new Set(modelOf.values())];
// Direcciones estables (src/urls.mjs): se conservan aunque cambie el nombre o el producto se reagrupe.
const reg = await loadRegistry();
const todayN = catalog.today ?? Math.floor((Date.now() - 6 * 3600e3 - Date.UTC(2026, 0, 1)) / 864e5);
const pSlugs = stableSlugs(products.map((p) => ({ keys: p.o.map((o) => o.k).filter(Boolean), fresh: productSlug(p), cat: p.c })), reg, 'p', todayN);
const slugOfP = new Map(products.map((p, i) => [p, pSlugs[i]]));
const pslug = (p) => slugOfP.get(p) || productSlug(p);
const mSlugs = stableSlugs(models.map((m) => ({ keys: m.items.flatMap((p) => p.o.map((o) => o.k)).filter(Boolean), fresh: m.slug, cat: m.c })), reg, 'm', todayN);
models.forEach((m, i) => { m.slug = mSlugs[i]; });
const prodUrl = (p, up) => (modelOf.has(p) ? `${up}m/${modelOf.get(p).slug}/` : `${up}p/${pslug(p)}/`);
const variantLabel = (p, m) => (p.n.startsWith(m.name) && p.n.slice(m.name.length).replace(/^\s*·\s*/, '')) || [p.cp, p.cl].filter(Boolean).join(' · ') || p.n;

function card(p, up, label) {
  const b = bestOf(p);
  return `<li><a href="${up}p/${pslug(p)}/">${p.t ? `<img src="${up}${thumb(p)}" alt="${esc(p.n)}" loading="lazy" width="200" height="200">` : ''}<span class="n">${esc(label || p.n)}</span><span class="p">${money(b.p)}</span><span class="s">${p.o.length > 1 ? `En ${p.o.length} tiendas · más barato en ${esc(storeName(b.s))}` : `En ${esc(storeName(b.s))}`}</span></a></li>`;
}
function modelCard(m, up) {
  const all = m.items.flatMap((p) => p.o.map((o) => ({ ...o, p0: p })));
  const best = m.items.map((p) => [p, bestOf(p)]).sort((a, b) => a[1].p - b[1].p)[0];
  const stores = new Set(all.map((o) => o.s)).size;
  const img = m.items.find((p) => p.t);
  return `<li><a href="${up}m/${m.slug}/">${img ? `<img src="${up}${thumb(img)}" alt="${esc(m.name)}" loading="lazy" width="200" height="200">` : ''}<span class="n">${esc(m.name)}</span><span class="p">Desde ${money(best[1].p)}</span><span class="s">${m.items.length} versiones · ${stores} tienda${stores > 1 ? 's' : ''}</span></a></li>`;
}
// Tarjetas de una lista: un modelo aparece una sola vez.
// skip: cuántas tarjetas saltar (páginas siguientes de una categoría).
function cardsFor(list, up, max, skip = 0) {
  const seen = new Set(); const out = []; const urls = []; let n = 0;
  for (const p of list) {
    const m = modelOf.get(p);
    if (m) { if (seen.has(m)) continue; seen.add(m); }
    if (n++ < skip) continue;
    if (m) { out.push(modelCard(m, up)); urls.push(`${SITE}/m/${m.slug}/`); } else { out.push(card(p, up)); urls.push(`${SITE}/p/${pslug(p)}/`); }
    if (out.length >= max) break;
  }
  return { html: out.join(''), shown: out.length, total: new Set(list.map((p) => modelOf.get(p) || p)).size, urls };
}
// Enlaces a las páginas de una categoría (1 = la página de la categoría; 2… = /<categoría>/pagina/<n>/).
const PER_PAGE = 120;
const pager = (cid, cur, pages, up) => pages < 2 ? '' : `<nav class="chips" aria-label="Páginas">${Array.from({ length: pages }, (_, i) => i + 1).map((n) => n === cur ? `<a aria-current="page" style="background:var(--soft)">${n}</a>` : `<a href="${up}${cid}/${n > 1 ? `pagina/${n}/` : ''}">${n}</a>`).join('')}</nav>`;
// Lista de productos de una página (datos estructurados ItemList), en el mismo orden en que se muestran.
const itemListLd = (urls, name) => ({ '@type': 'ItemList', name, numberOfItems: urls.length, itemListElement: urls.slice(0, 50).map((url, i) => ({ '@type': 'ListItem', position: i + 1, url })) });
// Qué tienda es más barata, entre los productos que están en 2 o más tiendas.
function cheapestStores(list) {
  const multi = list.filter((p) => p.o.filter((o) => o.a).length > 1);
  const wins = {}, present = {};
  for (const p of multi) { const b = bestOf(p); wins[b.s] = (wins[b.s] || 0) + 1; for (const s of new Set(p.o.map((o) => o.s))) present[s] = (present[s] || 0) + 1; }
  return { n: multi.length, rows: Object.keys(present).map((s) => ({ s, wins: wins[s] || 0, present: present[s] })).sort((a, b) => (b.wins - a.wins) || (b.present - a.present)) };
}
const faq = (pairs) => `<h2>Preguntas frecuentes</h2>${pairs.map(([q, a]) => `<h3 style="font-size:16.5px;margin:18px 0 4px">${esc(q)}</h3><p style="margin:0">${a}</p>`).join('')}`;
const faqLd = (pairs) => ({ '@type': 'FAQPage', mainEntity: pairs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/<[^>]+>/g, '') } })) });
const crumbLd = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url })) });

// Limpia lo generado en la corrida anterior.
for (const c of CATEGORIES) await rm(`site/${c.id}`, { recursive: true, force: true });
for (const d of ['p', 'm', 'mas-barato', 'black-friday', 'guias', 'tiendas']) await rm(`site/${d}`, { recursive: true, force: true });
await writeFile('site/seo.css', CSS);
const urls = [{ loc: `${SITE}/`, pri: '1.0' }];
const write = async (path, html, pri, mod = today) => { await mkdir(`site/${path}`, { recursive: true }); await writeFile(`site/${path}index.html`, html); if (pri) urls.push({ loc: `${SITE}/${path}`, pri, mod }); };
const brandSlug = (b) => slugify(b);

// ---- Categorías y marca por categoría ----
const brandPages = [];
for (const c of cats) {
  const list = products.filter((p) => p.c === c.id); // orden del catálogo: marcas conocidas y en varias tiendas primero
  const stores = [...new Set(list.flatMap((p) => p.o.map((o) => o.s)))];
  const minP = Math.min(...list.map((p) => bestOf(p).p));
  const byBrand = list.reduce((m, p) => { if (p.b) (m[p.b] ||= []).push(p); return m; }, {});
  const brands = Object.entries(byBrand).filter(([, l]) => new Set(l.map((p) => modelOf.get(p) || p)).size >= 4).sort((a, b) => b[1].length - a[1].length);
  const cs = cheapestStores(list);
  const name = c.name.toLowerCase();
  const top = cs.rows[0];
  const pairs = [
    [`¿Dónde están más baratos los ${name} en Honduras?`, cs.n ? `Entre los ${cs.n} ${name} que se venden en 2 o más tiendas, <strong>${esc(storeName(top.s))}</strong> tuvo el precio más bajo en ${top.wins} (${Math.round(100 * top.wins / cs.n)}%), según los precios del ${esc(updatedText)}. Depende del producto: revisa la tabla de cada uno.` : `Revisa cada producto: mostramos el precio en cada tienda.`],
    [`¿Cuánto cuestan los ${name} en Honduras?`, `Desde ${money(minP)}. Comparamos ${list.length.toLocaleString('en-US')} productos de ${stores.length} tiendas.`],
    [`¿Qué tiendas comparan?`, esc(stores.map(storeName).join(', ')) + '.'],
  ];
  const cards = cardsFor(list, '../', PER_PAGE);
  const pages = Math.ceil(cards.total / PER_PAGE);
  const catMod = lastmodOf(list);
  const title = `${c.name}: precios en Honduras y dónde comprar más barato | Vitrina HN`;
  const desc = `¿Dónde están más baratos los ${name} en Honduras? Compara ${list.length.toLocaleString('en-US')} productos en ${stores.map(storeName).slice(0, 5).join(', ')} y más. Desde ${money(minP)}. Actualizado a diario.`;
  const body = `<p class="crumb"><a href="../">Inicio</a> › ${esc(c.name)}</p>
<h1>${esc(c.name)}: precios en Honduras y dónde comprar más barato</h1>
<p class="lead">${list.length.toLocaleString('en-US')} productos de ${stores.length} tiendas, con el precio de cada una. Actualizado el ${esc(updatedText)}.</p>
${brands.length ? `<p class="chips">${brands.map(([b]) => `<a href="${brandSlug(b)}/">${esc(c.name)} ${esc(b)}</a>`).join('')}</p>` : ''}
<ul class="grid">${cards.html}</ul>
${cards.total > cards.shown ? `<p class="note">Mostrando ${cards.shown} de ${cards.total.toLocaleString('en-US')}. <a href="../#${c.id}">Ver todos con filtros en el comparador</a>.</p>${pager(c.id, 1, pages, '../')}` : ''}
${cs.n >= 3 ? `<h2>¿Qué tienda es más barata en ${esc(name)}?</h2><p class="lead">Entre los ${cs.n} ${esc(name)} que se venden en 2 o más tiendas:</p><table><thead><tr><th>Tienda</th><th>Más barata en</th><th class="h">Productos comparados</th></tr></thead><tbody>${cs.rows.slice(0, 12).map((r) => `<tr><td>${esc(storeName(r.s))}</td><td class="num">${r.wins} (${Math.round(100 * r.wins / cs.n)}%)</td><td class="num h">${r.present}</td></tr>`).join('')}</tbody></table>` : ''}
${faq(pairs)}`;
  const jsonld = { '@context': 'https://schema.org', '@graph': [{ '@type': 'CollectionPage', name: title, url: `${SITE}/${c.id}/` }, itemListLd(cards.urls, c.name), crumbLd([['Inicio', `${SITE}/`], [c.name, `${SITE}/${c.id}/`]]), faqLd(pairs)] };
  await write(`${c.id}/`, page({ path: `${c.id}/`, title, desc, body, jsonld, depth: 1 }), '0.8', catMod);
  // Páginas siguientes: todos los productos de la categoría quedan enlazados desde alguna página (Google los encuentra
  // navegando, no solo por el sitemap).
  for (let n = 2; n <= pages; n++) {
    const pc = cardsFor(list, '../../../', PER_PAGE, (n - 1) * PER_PAGE);
    const pt = `${c.name} en Honduras: precios comparados, página ${n} | Vitrina HN`;
    const pbody = `<p class="crumb"><a href="../../../">Inicio</a> › <a href="../../">${esc(c.name)}</a> › Página ${n}</p>
<h1>${esc(c.name)}: precios en Honduras (página ${n} de ${pages})</h1>
<ul class="grid">${pc.html}</ul>
${pager(c.id, n, pages, '../../../')}`;
    const pjson = { '@context': 'https://schema.org', '@graph': [{ '@type': 'CollectionPage', name: pt, url: `${SITE}/${c.id}/pagina/${n}/` }, itemListLd(pc.urls, `${c.name} (página ${n})`)] };
    await write(`${c.id}/pagina/${n}/`, page({ path: `${c.id}/pagina/${n}/`, title: pt, desc: `${c.name} en Honduras, página ${n} de ${pages}: precio de cada producto en cada tienda.`, body: pbody, jsonld: pjson, depth: 3 }), '0.5', catMod);
  }

  for (const [b, bl] of brands) {
    const bcs = cheapestStores(bl);
    const bmin = Math.min(...bl.map((p) => bestOf(p).p));
    const bstores = [...new Set(bl.flatMap((p) => p.o.map((o) => o.s)))];
    const bcards = cardsFor(bl, '../../', 120);
    const t = `${c.name} ${b} en Honduras: precios y dónde está más barato | Vitrina HN`;
    const d = `Compara ${bl.length} ${name} ${b} en ${bstores.map(storeName).slice(0, 5).join(', ')}${bstores.length > 5 ? ' y más' : ''}. Desde ${money(bmin)}. Precios actualizados el ${updatedText}.`;
    const bpairs = [[`¿Dónde están más baratos los ${name} ${b} en Honduras?`, bcs.n ? `<strong>${esc(storeName(bcs.rows[0].s))}</strong> tuvo el precio más bajo en ${bcs.rows[0].wins} de ${bcs.n} productos ${esc(b)} que se venden en varias tiendas (${esc(updatedText)}).` : `Revisa cada producto: mostramos el precio en cada tienda.`]];
    const bbody = `<p class="crumb"><a href="../../">Inicio</a> › <a href="../">${esc(c.name)}</a> › ${esc(b)}</p>
<h1>${esc(c.name)} ${esc(b)} en Honduras: precios comparados</h1>
<p class="lead">${bl.length} productos ${esc(b)} en ${bstores.length} tiendas (${esc(bstores.map(storeName).join(', '))}). Desde ${money(bmin)}.</p>
<ul class="grid">${bcards.html}</ul>
${faq(bpairs)}`;
    const bjson = { '@context': 'https://schema.org', '@graph': [{ '@type': 'CollectionPage', name: t, url: `${SITE}/${c.id}/${brandSlug(b)}/` }, itemListLd(bcards.urls, `${c.name} ${b}`), crumbLd([['Inicio', `${SITE}/`], [c.name, `${SITE}/${c.id}/`], [b, `${SITE}/${c.id}/${brandSlug(b)}/`]]), faqLd(bpairs)] };
    await write(`${c.id}/${brandSlug(b)}/`, page({ path: `${c.id}/${brandSlug(b)}/`, title: t, desc: d, body: bbody, jsonld: bjson, depth: 2 }), '0.7', lastmodOf(bl));
    brandPages.push(1);
  }
}

// ---- Modelos: todas las capacidades y colores en una página ("iPhone 17 Pro Max precio Honduras") ----
for (const m of models) {
  const rows = m.items.map((p) => ({ p, b: bestOf(p) })).sort((a, b) => ((a.p.cs || 0) - (b.p.cs || 0)) || (a.b.p - b.b.p));
  const best = [...rows].sort((a, b) => a.b.p - b.b.p)[0];
  const hiAll = Math.max(...m.items.flatMap((p) => p.o.filter((o) => o.a).map((o) => o.p)), best.b.p);
  const stores = [...new Set(m.items.flatMap((p) => p.o.map((o) => o.s)))];
  const caps = [...new Set(m.items.map((p) => p.cp).filter(Boolean))];
  const img = m.items.find((p) => p.t);
  const title = `${m.name} precio en Honduras: ¿dónde está más barato? | Vitrina HN`;
  const desc = `${m.name} en Honduras desde ${money(best.b.p)} en ${storeName(best.b.s)}. Compara ${m.items.length} versiones${caps.length > 1 ? ` (${caps.slice(0, 3).join(', ')})` : ''} en ${stores.map(storeName).slice(0, 5).join(', ')}${stores.length > 5 ? ' y más' : ''}.`;
  const pairs = [
    [`¿Dónde está más barato el ${m.name} en Honduras?`, `En <strong>${esc(storeName(best.b.s))}</strong>, a ${money(best.b.p)} (${esc(variantLabel(best.p, m))}), según los precios del ${esc(updatedText)}.`],
    [`¿Cuánto cuesta el ${m.name} en Honduras?`, `Entre ${money(best.b.p)} y ${money(hiAll)}, según la tienda${caps.length > 1 ? ', la capacidad' : ''} y el color.`],
    [`¿En qué tiendas se vende?`, esc(stores.map(storeName).join(', ')) + '.'],
  ];
  const body = `<p class="crumb"><a href="../../">Inicio</a> › <a href="../../${m.c}/">${esc(catName(m.c))}</a>${m.b ? ` › <a href="../../${m.c}/${brandSlug(m.b)}/">${esc(m.b)}</a>` : ''}</p>
<div class="prod"><div>${img ? `<img src="../../${thumb(img)}" alt="${esc(m.name)}" width="440" height="440">` : ''}</div>
<div><p class="crumb">${esc(m.b || catName(m.c))}</p>
<h1>${esc(m.name)}: precio en Honduras</h1>
<p class="price">Desde ${money(best.b.p)}</p><p class="where">Más barato en ${esc(storeName(best.b.s))} · ${esc(variantLabel(best.p, m))}</p>
<p><a class="cta" href="../../#p/${encodeURIComponent(pkey(best.p))}">Comparar y ver historial</a></p></div></div>
<h2>Precio de cada versión del ${esc(m.name)}</h2>
<table><thead><tr><th>Versión</th><th>Precio más bajo</th><th>Tienda</th><th class="h">Tiendas</th></tr></thead><tbody>${rows.map(({ p, b }) => `<tr class="${p === best.p ? 'best' : ''}"><td><a href="../../p/${pslug(p)}/">${esc(variantLabel(p, m))}</a></td><td class="num"><strong>${money(b.p)}</strong></td><td>${esc(storeName(b.s))}</td><td class="num h">${p.o.length}</td></tr>`).join('')}</tbody></table>
<p class="note">Precios referenciales tomados de cada tienda el ${esc(updatedText)}. El precio válido es el que muestra la tienda al comprar.</p>
${faq(pairs)}`;
  const jsonld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Product', name: m.name, ...(m.b ? { brand: { '@type': 'Brand', name: m.b } } : {}), ...(img ? { image: `${SITE}/${thumb(img)}` } : {}), category: catName(m.c), url: `${SITE}/m/${m.slug}/`,
      offers: { '@type': 'AggregateOffer', priceCurrency: 'HNL', lowPrice: best.b.p, highPrice: hiAll, offerCount: m.items.reduce((n, p) => n + p.o.length, 0), availability: 'https://schema.org/InStock' } },
    crumbLd([['Inicio', `${SITE}/`], [catName(m.c), `${SITE}/${m.c}/`], [m.name, `${SITE}/m/${m.slug}/`]]), faqLd(pairs)] };
  await write(`m/${m.slug}/`, page({ path: `m/${m.slug}/`, title, desc, image: img ? thumb(img) : '', body, jsonld, depth: 2 }), '0.7', lastmodOf(m.items));
}

// ---- Productos ----
let n = 0, noindexed = 0;
for (const p of products) {
  const slug = pslug(p);
  const m = modelOf.get(p);
  const offers = [...p.o].sort((a, b) => (b.a - a.a) || (a.p - b.p));
  const b = bestOf(p);
  const hi = Math.max(...offers.filter((o) => o.a).map((o) => o.p), b.p);
  const multi = offers.length > 1;
  const title = multi ? `${p.n}: dónde está más barato en Honduras (${money(b.p)}) | Vitrina HN` : `${p.n}: precio en Honduras ${money(b.p)} | Vitrina HN`;
  const desc = multi
    ? `¿Dónde está más barato el ${p.n}? Hoy en ${storeName(b.s)} a ${money(b.p)}. Compara ${offers.map((o) => storeName(o.s)).join(', ')}${hi > b.p ? `: ahorra hasta ${money(hi - b.p)}` : ''}.`
    : `${p.n} a ${money(b.p)} en ${storeName(b.s)}. Precio actualizado el ${updatedText}.`;
  const rows = offers.map((o) => `<tr class="${o === b ? 'best' : ''}"><td>${esc(storeName(o.s))}${staleOf(o.s) ? `<br><span style="color:var(--muted);font-size:13px">precio del ${esc(staleOf(o.s))}</span>` : ''}</td><td class="num"><strong>${money(o.p)}</strong></td><td class="num h">${o.r > o.p ? `<s>${money(o.r)}</s>` : '—'}</td><td class="h">${o.a ? 'Disponible' : 'Agotado'}</td><td><a href="${esc(o.u)}" rel="nofollow noopener" target="_blank" data-s="${esc(o.s)}" data-k="${esc(pkey(p))}" data-p="${o.p}" data-c="${esc(p.c)}" data-n="${esc(p.n)}">Ver en tienda ›</a></td></tr>`).join('');
  const siblings = m ? m.items.filter((x) => x !== p) : [];
  const related = products.filter((x) => x !== p && x.c === p.c && x.b === p.b && !siblings.includes(x)).sort((a, x) => Math.abs(bestOf(a).p - b.p) - Math.abs(bestOf(x).p - b.p)).slice(0, 8);
  // Datos propios de la ficha: historial de precios (lo que la tienda no muestra), características y descripción.
  const det = DET[p.id] || {};
  let hist = '';
  const entries = Object.entries(det.h || {}).flatMap(([st, h]) => h.map(([d, pr]) => ({ st, d, pr })));
  if (entries.length) {
    // Primer día con datos (o.f) aunque la ficha pública solo traiga los últimos 60 días.
    const since = Math.min(...entries.map((e) => e.d), ...p.o.map((o) => o.f ?? Infinity));
    const low = entries.reduce((a, e) => (e.pr < a.pr ? e : a));
    const changes = entries.length - Object.keys(det.h).length;
    if (catalog.today - since >= 7) {
      hist = `<h2>Historial de precio</h2><p>Lo seguimos desde el ${esc(dayText(since))}. Precio más bajo registrado: <strong>${money(low.pr)}</strong> en ${esc(storeName(low.st))} (${esc(dayText(low.d))})${low.pr < b.p ? `, ${money(b.p - low.pr)} menos que hoy` : ', igual que hoy'}. ${changes > 0 ? `Cambios de precio registrados: ${changes}.` : 'El precio no ha cambiado en ese tiempo.'}</p>`;
    }
  }
  // Sin precios ni datos de crédito de una tienda ("Precio Contado", "Cuota"): eso ya está en la tabla de precios.
  const specs = (det.s || []).filter(([k]) => !/precio|price|cr[eé]dito|contado|liquidaci|cuota|descuento|promo/i.test(k)).slice(0, 16);
  const specHtml = specs.length ? `<h2>Características</h2><table><tbody>${specs.map(([k, v]) => `<tr><th scope="row" style="width:38%">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>` : '';
  const descHtml = det.d ? `<h2>Descripción</h2>${det.d.slice(0, 900).split('\n').filter(Boolean).slice(0, 8).map((l) => `<p>${esc(l)}</p>`).join('')}` : '';
  const body = `<p class="crumb"><a href="../../">Inicio</a> › <a href="../../${p.c}/">${esc(catName(p.c))}</a>${m ? ` › <a href="../../m/${m.slug}/">${esc(m.name)}</a>` : ''}</p>
<div class="prod"><div>${p.t ? `<img src="../../${thumb(p)}" alt="${esc(p.n)}" width="440" height="440">` : ''}</div>
<div><p class="crumb">${esc(p.b || catName(p.c))}${p.m ? ` · Modelo ${esc(p.m)}` : ''}</p>
<h1>${esc(p.n)}</h1>
<p class="price">${money(b.p)}</p><p class="where">${multi ? 'Más barato en' : 'En'} ${esc(storeName(b.s))}${hi > b.p ? ` · ahorras hasta ${money(hi - b.p)} frente a la tienda más cara` : ''}</p>
<p><a class="cta" href="../../#p/${encodeURIComponent(pkey(p))}">Ver historial y comparar</a></p></div></div>
<h2>Precio en cada tienda</h2>
<table><thead><tr><th>Tienda</th><th>Precio</th><th class="h">Antes</th><th class="h">Disponibilidad</th><th></th></tr></thead><tbody>${rows}</tbody></table>
<p class="note">Precios referenciales tomados de cada tienda el ${esc(updatedText)}. El precio válido es el que muestra la tienda al comprar.</p>
${hist}${specHtml}${descHtml}
${siblings.length ? `<h2>Otras versiones del ${esc(m.name)}</h2><ul class="grid">${siblings.slice(0, 12).map((x) => card(x, '../../', variantLabel(x, m))).join('')}</ul><p class="note"><a href="../../m/${m.slug}/">Ver todas las versiones del ${esc(m.name)}</a></p>` : ''}
${related.length ? `<h2>Otros ${esc(catName(p.c).toLowerCase())} ${esc(p.b)}</h2><ul class="grid">${related.map((x) => card(x, '../../')).join('')}</ul>` : ''}`;
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.n, ...(p.b ? { brand: { '@type': 'Brand', name: p.b } } : {}),
    ...(p.m ? { mpn: p.m } : {}), ...(p.t ? { image: `${SITE}/${thumb(p)}` } : {}), category: catName(p.c), url: `${SITE}/p/${slug}/`,
    offers: { '@type': 'AggregateOffer', priceCurrency: 'HNL', lowPrice: b.p, highPrice: hi, offerCount: offers.length,
      availability: offers.some((o) => o.a) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
  };
  const idx = indexable(p);
  await write(`p/${slug}/`, page({ path: `p/${slug}/`, title, desc, image: p.t ? thumb(p) : '', body, jsonld, depth: 2, noindex: !idx }), idx ? (multi ? '0.6' : '0.4') : '', lastmodOf([p]));
  if (!idx) noindexed++;
  n++;
}

// ---- Ofertas reales: lo que bajó de verdad contra su propio historial y los descuentos que no son reales ----
const T = catalog.today;
const tracked = (o) => (o.f != null ? T - o.f : 0);
// Bajó de verdad: hoy está por debajo de lo más bajo que tuvo en los 30 días anteriores, o bajó en los últimos 14 días.
const realDrop = (o) => {
  if (!o.a) return 0;
  if (o.l != null && o.p < o.l - 1 && tracked(o) >= 7) return o.l - o.p;
  if (o.v != null && o.d != null && T - o.d <= 14 && o.v > o.p * 1.02) return o.v - o.p;
  return 0;
};
// Descuento que no es real: anuncia un precio "antes" mucho más alto, pero no está más barato que en las últimas semanas.
const fakeDiscount = (o) => o.a && o.r > o.p * 1.15 && o.l != null && o.p >= o.l - 1 && tracked(o) >= 14;
const dropsOf = (list, store) => list.flatMap((p) => p.o.filter((o) => (!store || o.s === store) && realDrop(o) >= 100 && realDrop(o) / (o.p + realDrop(o)) >= 0.03 && (!store || o === bestOf(p) || o.p <= bestOf(p).p)).map((o) => ({ p, o, d: realDrop(o) })))
  .sort((a, b) => b.d - a.d);
const dropTable = (rows, up) => `<table><thead><tr><th>Producto</th><th>Hoy</th><th class="h">Antes</th><th>Bajó</th></tr></thead><tbody>${rows.map(({ p, o, d }) => `<tr><td><a href="${up}p/${pslug(p)}/">${esc(p.n)}</a><br><span style="color:var(--muted);font-size:13px">${esc(storeName(o.s))}</span></td><td class="num"><strong>${money(o.p)}</strong></td><td class="num h">${money(o.p + d)}</td><td class="num">${money(d)}</td></tr>`).join('')}</tbody></table>`;
const year = new Date(catalog.updated).getUTCFullYear();
{
  const drops = dropsOf(products).slice(0, 80);
  const fakes = products.flatMap((p) => p.o.filter(fakeDiscount).map((o) => ({ p, o }))).sort((a, b) => (b.o.r - b.o.p) - (a.o.r - a.o.p)).slice(0, 40);
  const title = `Black Friday ${year} en Honduras: ofertas que de verdad bajaron | Vitrina HN`;
  const desc = `${drops.length} productos que hoy están más baratos que en las últimas semanas en Diunsa, La Curacao, Walmart, Elektra y más, y ${fakes.length} descuentos que no son reales. Actualizado el ${updatedText}.`;
  const pairs = [
    ['¿Cómo saben si una oferta es real?', 'Guardamos el precio de cada producto en cada tienda todos los días. Una oferta es real si hoy está por debajo del precio más bajo de los 30 días anteriores, o si bajó en las últimas dos semanas. No usamos el precio "antes" que publica la tienda.'],
    ['¿Qué es un descuento que no es real?', 'Cuando la tienda muestra un precio "antes" mucho más alto, pero el producto no está más barato que en las semanas anteriores: el descuento ya estaba ahí.'],
  ];
  const body = `<p class="crumb"><a href="../">Inicio</a> › Black Friday ${year}</p>
<h1>Black Friday ${year} en Honduras: ¿de verdad bajó?</h1>
<p class="lead">Comparamos el precio de hoy con el historial de cada producto en cada tienda. Actualizado el ${esc(updatedText)}.</p>
<h2>Bajaron de verdad (${drops.length})</h2>
${drops.length ? dropTable(drops, '../') : '<p>Hoy no hay bajadas de precio que superen su historial.</p>'}
<h2>Descuentos que no son reales (${fakes.length})</h2>
${fakes.length ? `<table><thead><tr><th>Producto</th><th>Hoy</th><th class="h">"Antes" según la tienda</th></tr></thead><tbody>${fakes.map(({ p, o }) => `<tr><td><a href="../p/${pslug(p)}/">${esc(p.n)}</a><br><span style="color:var(--muted);font-size:13px">${esc(storeName(o.s))}</span></td><td class="num"><strong>${money(o.p)}</strong></td><td class="num h"><s>${money(o.r)}</s></td></tr>`).join('')}</tbody></table>` : '<p>Ninguno hoy.</p>'}
${faq(pairs)}`;
  const jsonld = { '@context': 'https://schema.org', '@graph': [{ '@type': 'CollectionPage', name: title, url: `${SITE}/black-friday/` }, itemListLd(drops.map(({ p }) => `${SITE}/p/${pslug(p)}/`), `Black Friday ${year}`), faqLd(pairs)] };
  await write('black-friday/', page({ path: 'black-friday/', title, desc, body, jsonld, depth: 1 }), '0.9');
}

// ---- Una página por tienda: "Ofertas de Diunsa esta semana" ----
const bigStores = Object.entries(catalog.stores).filter(([, s]) => !s.minor && s.count > 0).map(([id]) => id);
await rm('site/tiendas', { recursive: true, force: true });
for (const id of bigStores) {
  const name = storeName(id);
  const mine = products.filter((p) => p.o.some((o) => o.s === id));
  const drops = dropsOf(mine, id).slice(0, 60);
  const cheapest = mine.filter((p) => p.o.filter((o) => o.a).length > 1 && bestOf(p).s === id).map((p) => { const av = p.o.filter((o) => o.a).map((o) => o.p).sort((a, b) => a - b); return { p, gap: av[1] - av[0] }; })
    .filter((x) => x.gap >= 100).sort((a, b) => b.gap - a.gap).slice(0, 60);
  const slug = slugify(name);
  const title = `Ofertas de ${name} esta semana: precios que bajaron | Vitrina HN`;
  const desc = `${drops.length} productos que bajaron de verdad en ${name} y ${cheapest.length} donde ${name} es la tienda más barata de Honduras. Actualizado el ${updatedText}.`;
  const body = `<p class="crumb"><a href="../../">Inicio</a> › <a href="../">Tiendas</a> › ${esc(name)}</p>
<h1>Ofertas de ${esc(name)} esta semana</h1>
<p class="lead">Comparamos con el historial de cada producto, no con el precio "antes" de la tienda. ${mine.length.toLocaleString('en-US')} productos de ${esc(name)} en Vitrina HN. Actualizado el ${esc(updatedText)}.</p>
<h2>Bajaron de verdad en ${esc(name)} (${drops.length})</h2>
${drops.length ? dropTable(drops, '../../') : '<p>Esta semana no hay bajadas que superen su historial.</p>'}
<h2>Donde ${esc(name)} es la más barata (${cheapest.length})</h2>
${cheapest.length ? `<table><thead><tr><th>Producto</th><th>${esc(name)}</th><th>Ahorras</th></tr></thead><tbody>${cheapest.map(({ p, gap }) => `<tr><td><a href="../../p/${pslug(p)}/">${esc(p.n)}</a></td><td class="num"><strong>${money(bestOf(p).p)}</strong></td><td class="num">${money(gap)} vs. la siguiente</td></tr>`).join('')}</tbody></table>` : '<p>Ninguno hoy.</p>'}`;
  const jsonld = { '@context': 'https://schema.org', '@graph': [{ '@type': 'CollectionPage', name: title, url: `${SITE}/tiendas/${slug}/` }, itemListLd([...drops.map(({ p }) => p), ...cheapest.map(({ p }) => p)].map((p) => `${SITE}/p/${pslug(p)}/`), `Ofertas de ${name}`), crumbLd([['Inicio', `${SITE}/`], ['Tiendas', `${SITE}/tiendas/`], [name, `${SITE}/tiendas/${slug}/`]])] };
  await write(`tiendas/${slug}/`, page({ path: `tiendas/${slug}/`, title, desc, body, jsonld, depth: 2 }), '0.7');
}
{
  const title = 'Ofertas por tienda en Honduras | Vitrina HN';
  const body = `<p class="crumb"><a href="../">Inicio</a> › Tiendas</p><h1>Ofertas por tienda</h1><p class="lead">Lo que bajó de verdad esta semana en cada tienda, según el historial de precios.</p><p class="chips">${bigStores.map((id) => `<a href="${slugify(storeName(id))}/">Ofertas de ${esc(storeName(id))}</a>`).join('')}</p>`;
  await write('tiendas/', page({ path: 'tiendas/', title, desc: `Ofertas reales de ${bigStores.map(storeName).join(', ')}.`, body, depth: 1 }), '0.6');
}

// ---- Guías por presupuesto y por tamaño (búsquedas reales: "celulares baratos Honduras", "tv 55 pulgadas precio") ----
const inchOf = (n) => { const m = String(n).match(/(\d{2,3})\s?(?:"|”|''|pulgadas|pulg\b)/i); return m ? Number(m[1]) : null; };
const btuOf = (n) => { const s = String(n).toLowerCase(); const m = s.match(/(\d{1,2})[,.]?000\s?btu/) || s.match(/(\d{1,2})\s?k\s?btu/) || s.match(/\b(\d{1,2})\s?(?:mil)\s?btu/); return m ? Number(m[1]) * 1000 : null; };
const ramOf = (n) => { const m = String(n).match(/(\d{1,2})\s?gb\s?(de\s)?ram/i); return m ? Number(m[1]) : null; };
const GUIDES = [
  { slug: 'celulares-menos-de-5000', c: 'celulares', h1: 'Celulares por menos de L 5,000 en Honduras', f: (p, b) => b.p <= 5000 },
  { slug: 'celulares-menos-de-10000', c: 'celulares', h1: 'Celulares por menos de L 10,000 en Honduras', f: (p, b) => b.p > 5000 && b.p <= 10000 },
  { slug: 'laptops-menos-de-15000', c: 'laptops', h1: 'Laptops por menos de L 15,000 en Honduras', f: (p, b) => b.p <= 15000 },
  { slug: 'laptops-16gb-ram', c: 'laptops', h1: 'Laptops con 16 GB de RAM en Honduras: las más baratas', f: (p) => ramOf(p.n) >= 16 },
  { slug: 'televisores-55-pulgadas', c: 'televisores', h1: 'Televisores de 55 pulgadas: precios en Honduras', f: (p) => inchOf(p.n) === 55 },
  { slug: 'televisores-65-pulgadas', c: 'televisores', h1: 'Televisores de 65 pulgadas: precios en Honduras', f: (p) => inchOf(p.n) === 65 },
  { slug: 'aires-12000-btu', c: 'aires', h1: 'Aires acondicionados de 12,000 BTU: precios en Honduras', f: (p) => btuOf(p.n) === 12000 },
  { slug: 'refrigeradoras-menos-de-15000', c: 'refrigeradoras', h1: 'Refrigeradoras por menos de L 15,000 en Honduras', f: (p, b) => b.p <= 15000 },
  { slug: 'audifonos-inalambricos-baratos', c: 'audifonos', h1: 'Audífonos inalámbricos baratos en Honduras', f: (p, b) => b.p <= 1500 && /inal[aá]mbric|bluetooth|tws|buds|airpods/i.test(p.n) },
  { slug: 'mouse-inalambrico-barato', c: 'perifericos', h1: 'Mouse inalámbrico barato en Honduras', f: (p, b) => /mouse|rat[oó]n/i.test(p.n) && !/teclado|combo|kit|pad/i.test(p.n) && /inal[aá]mbric|wireless|bluetooth/i.test(p.n) },
];
await rm('site/guias', { recursive: true, force: true });
const guideLinks = [];
for (const g of GUIDES) {
  const list = products.filter((p) => p.c === g.c && p.o.some((o) => o.a)).map((p) => ({ p, b: bestOf(p) })).filter(({ p, b }) => b.a && g.f(p, b)).sort((a, b) => a.b.p - b.b.p);
  // Un modelo una sola vez (el color o capacidad más barato).
  const seenM = new Set(); const rows = [];
  for (const x of list) { const m = modelOf.get(x.p); if (m) { if (seenM.has(m)) continue; seenM.add(m); } rows.push(x); if (rows.length >= 60) break; }
  if (rows.length < 5) continue;
  const stores = [...new Set(rows.flatMap(({ p }) => p.o.map((o) => o.s)))];
  const title = `${g.h1}: los más baratos hoy | Vitrina HN`;
  const desc = `${rows.length} opciones ordenadas de más barata a más cara, con el precio en ${stores.map(storeName).slice(0, 5).join(', ')}${stores.length > 5 ? ' y más' : ''}. Desde ${money(rows[0].b.p)}. Actualizado el ${updatedText}.`;
  const body = `<p class="crumb"><a href="../../">Inicio</a> › <a href="../../${g.c}/">${esc(catName(g.c))}</a> › Guía</p>
<h1>${esc(g.h1)}</h1>
<p class="lead">${rows.length} opciones disponibles hoy, de la más barata a la más cara. Desde ${money(rows[0].b.p)} en ${esc(storeName(rows[0].b.s))}. Actualizado el ${esc(updatedText)}.</p>
<ul class="grid">${rows.map(({ p }) => card(p, '../../')).join('')}</ul>`;
  const jsonld = { '@context': 'https://schema.org', '@graph': [{ '@type': 'CollectionPage', name: title, url: `${SITE}/guias/${g.slug}/` }, itemListLd(rows.map(({ p }) => `${SITE}/p/${pslug(p)}/`), g.h1), crumbLd([['Inicio', `${SITE}/`], [catName(g.c), `${SITE}/${g.c}/`], [g.h1, `${SITE}/guias/${g.slug}/`]])] };
  await write(`guias/${g.slug}/`, page({ path: `guias/${g.slug}/`, title, desc, body, jsonld, depth: 2 }), '0.8');
  guideLinks.push(g);
}
{
  const body = `<p class="crumb"><a href="../">Inicio</a> › Guías</p><h1>Guías de compra en Honduras</h1><p class="lead">Los más baratos hoy, por presupuesto y por tamaño.</p><p class="chips">${guideLinks.map((g) => `<a href="${g.slug}/">${esc(g.h1)}</a>`).join('')}</p><p><a href="../black-friday/">Black Friday ${year}: ¿de verdad bajó?</a> · <a href="../tiendas/">Ofertas por tienda</a></p>`;
  await write('guias/', page({ path: 'guias/', title: 'Guías de compra en Honduras | Vitrina HN', desc: 'Los productos más baratos hoy por presupuesto y tamaño: celulares, laptops, televisores, aires y más.', body, depth: 1 }), '0.7');
}

// ---- "Dónde está más barato": las mayores diferencias de precio entre tiendas ----
{
  const gaps = products.map((p) => { const av = p.o.filter((o) => o.a); if (av.length < 2) return null; const lo = Math.min(...av.map((o) => o.p)), hi = Math.max(...av.map((o) => o.p)); return { p, lo, hi, gap: hi - lo }; })
    .filter((x) => x && x.gap >= 200 && x.hi / x.lo < 2.2).sort((a, b) => b.gap - a.gap).slice(0, 80);
  const title = '¿Dónde está más barato? Diferencias de precio entre tiendas de Honduras | Vitrina HN';
  const desc = `El mismo producto puede costar miles de lempiras menos en otra tienda. Las ${gaps.length} mayores diferencias de precio entre Diunsa, La Curacao, Walmart, Elektra, Lady Lee y más, actualizadas el ${updatedText}.`;
  const body = `<p class="crumb"><a href="../">Inicio</a> › Dónde está más barato</p>
<h1>¿Dónde está más barato? Las mayores diferencias de precio en Honduras</h1>
<p class="lead">El mismo producto, en la tienda más barata y en la más cara. Actualizado el ${esc(updatedText)}.</p>
<table><thead><tr><th>Producto</th><th>Más barato</th><th class="h">Más caro</th><th>Ahorras</th></tr></thead><tbody>${gaps.map(({ p, lo, hi, gap }) => { const b = bestOf(p); return `<tr><td><a href="../p/${pslug(p)}/">${esc(p.n)}</a></td><td class="num">${money(lo)}<br><span class="s" style="color:var(--muted);font-size:13px">${esc(storeName(b.s))}</span></td><td class="num h">${money(hi)}</td><td class="num"><strong>${money(gap)}</strong></td></tr>`; }).join('')}</tbody></table>`;
  await write('mas-barato/', page({ path: 'mas-barato/', title, desc, body, jsonld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, url: `${SITE}/mas-barato/` }, depth: 1 }), '0.9');
}

// ---- Direcciones viejas: redirigen a la nueva (o a la categoría si el producto ya no está). No van al sitemap. ----
let redirects = 0;
for (const kind of ['p', 'm']) {
  for (const old of Object.keys(reg[kind]?.moved || {})) {
    const dest = resolveMoved(reg, kind, old);
    if (!dest) continue;
    const to = dest.slug ? `${SITE}/${kind}/${dest.slug}/` : `${SITE}/${cats.some((c) => c.id === dest.cat) ? `${dest.cat}/` : ''}`;
    await mkdir(`site/${kind}/${old}`, { recursive: true });
    await writeFile(`site/${kind}/${old}/index.html`, `<!doctype html><html lang="es-HN"><head><meta charset="utf-8"><title>Vitrina HN</title><link rel="canonical" href="${to}"><meta name="robots" content="noindex,follow"><meta http-equiv="refresh" content="0; url=${to}"></head><body><p><a href="${to}">Este producto cambió de dirección: ir a la página</a></p></body></html>`);
    redirects++;
  }
}
await saveRegistry(reg);
// El comparador usa la misma dirección para el botón de compartir (u = solo si es distinta a la de siempre).
for (const p of products) { const u = slugOfP.get(p); if (u && u !== productSlug(p)) p.u = u; else delete p.u; }
await writeFile('site/catalog.json', JSON.stringify(catalog));

await writeFile('site/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `<url><loc>${u.loc}</loc><lastmod>${u.mod || today}</lastmod><priority>${u.pri}</priority></url>`).join('\n')}
</urlset>
`);
// Buscadores sí; rastreadores que copian sitios para entrenar IA o para revender datos, no.
const NO_BOTS = ['GPTBot', 'ChatGPT-User', 'CCBot', 'ClaudeBot', 'anthropic-ai', 'Google-Extended', 'Bytespider', 'PerplexityBot', 'Amazonbot', 'Applebot-Extended', 'meta-externalagent', 'Diffbot', 'ImagesiftBot', 'Omgilibot', 'cohere-ai', 'AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'DataForSeoBot', 'PetalBot'];
await writeFile('site/robots.txt', `User-agent: *\nAllow: /\nDisallow: /captura/\nDisallow: /details/\nDisallow: /calidad/\n\n${NO_BOTS.map((b) => `User-agent: ${b}\nDisallow: /\n`).join('\n')}\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`SEO: ${cats.length} categorías, ${brandPages.length} marcas, ${models.length} modelos, ${n} productos (${noindexed} con noindex); sitemap con ${urls.length} URLs (${SITE}); ${redirects} direcciones viejas redirigidas.`);

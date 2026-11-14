import { catFromName } from '../classify.mjs';
// Tiendas de Grupo Unicomer (La Curacao, RadioShack, Tropigas) — Magento 2 + Live Search.
// Su API de listado está restringida a su propio sitio, así que solo se lee lo que
// la página pública de cada categoría entrega renderizado en el HTML (primeros
// ~20 productos). Cobertura parcial por diseño.

// Extrae el objeto JSON que sigue a "searchResponse: " en el HTML.
export function extractSearchResponse(html) {
  const key = 'searchResponse: ';
  const i = html.indexOf(key);
  if (i < 0) return null;
  const start = i + key.length;
  let depth = 0, inStr = false, esc = false, j = start;
  for (; j < html.length; j++) {
    const c = html[j];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) break; }
  }
  try { return JSON.parse(html.slice(start, j + 1)); } catch { return null; }
}

const KNOWN = ['Samsung', 'LG', 'TCL', 'Hisense', 'Mabe', 'Whirlpool', 'Frigidaire', 'Mastertech', 'Apple', 'Motorola', 'Xiaomi', 'Honor', 'Infinix', 'Tecno', 'ZTE', 'Oppo', 'Realme', 'HP', 'Lenovo', 'Dell', 'Acer', 'Asus', 'Sony', 'JBL', 'Nintendo', 'PlayStation', 'Xbox', 'Oster', 'Ninja', 'Black+Decker', 'Daewoo', 'Panasonic', 'RCA', 'JVC', 'Indurama', 'Electrolux', 'GE', 'Haier', 'Midea', 'Serta', 'Sealy', 'Simmons', 'Therapedic', 'Rest Well', 'Restonic', 'Spring Air', 'Olimpia', 'Huawei', 'Vivo', 'Nokia', 'Alcatel', 'Philips', 'Aiwa', 'Bose', 'Imaco', 'Hamilton Beach', 'Ufesa', 'Cuisinart', 'Epson', 'Canon', 'Brother', 'Logitech', 'Anker', 'Belkin', 'Amazfit', 'Garmin', 'Skullcandy', 'Beats', 'Steren', 'Nedis', 'Genius', 'Klip Xtreme', 'Xtech', 'Argom', 'Honda', 'Yamaha', 'Suzuki', 'Bajaj', 'Italika', 'Genesis', 'Serpento', 'Haojue', 'TVS', 'Hero', 'Kawasaki', 'Nutribullet', 'Proctor Silex', 'Taurus', 'Krups', 'Nespresso', 'Keurig', 'Kitchenaid', 'Sankey', 'Premier', 'Atvio', 'Kalley', 'Hyundai', 'Altice'];
export const brandFromName = (name) => {
  const n = ` ${String(name).toLowerCase()} `;
  return KNOWN.find((b) => n.includes(` ${b.toLowerCase()} `)) || '';
};

// map: { 'ruta/de/categoria': 'categoria-propia' }
export function makeUnicomer({ id, site, map, label }) {
  const abs = (u) => (u ? (u.startsWith('//') ? `https:${u}` : u.startsWith('/') ? new URL(u, site).href : u) : '');
  return async function scrape({ fetch, prev = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
    const out = [];
    const failed = [];
    const seen = new Set();
    const get = (path) => fetch(`${site}/honduras/c/${path}`, { headers: { Accept: 'text/html,application/xhtml+xml' } });
    for (const [path, cat] of Object.entries(map)) {
      let res = await get(path);
      if (!res.ok && res.status !== 404) { await sleep(15000); res = await get(path); }
      if (!res.ok) {
        // Se conservan los productos de la corrida anterior para esta categoría.
        const kept = prev.filter((p) => p.src === path);
        out.push(...kept);
        failed.push(`${path} (${res.status}, ${kept.length} anteriores)`);
        await sleep(4000); continue;
      }
      const sr = extractSearchResponse(await res.text());
      const items = sr?.data?.productSearch?.items || [];
      for (const { product: p } of items) {
        if (!p || seen.has(p.sku)) continue;
        seen.add(p.sku);
        const fin = p?.price_range?.minimum_price?.final_price?.value;
        const reg = p?.price_range?.minimum_price?.regular_price?.value;
        const price = Number(fin ?? reg ?? 0);
        if (!price) continue;
        out.push({
          store: id, cat, brand: brandFromName(p.name || ''), name: p.name || '',
          price, regular: Number(reg ?? price),
          available: true, url: abs(p.canonical_url), img: abs(p.image?.url),
          sku: String(p.sku || ''), model: '', src: path,
        });
      }
      await sleep(3000);
    }
    if (failed.length) console.log(`  ${label}: categorías sin respuesta: ${failed.join(', ')}`);
    if (!out.length) throw new Error(`${label} sin productos (${failed.join(', ')})`);
    return out;
  };
}

// Rutas comunes de Unicomer (las tres tiendas usan la misma estructura).
export const UNICOMER_PATHS = {
  'telefonia/celulares-y-telefonos/celulares': 'celulares',
  'tecnologia/computacion/laptops': 'laptops',
  'tecnologia/computacion/tablets': 'tablets',
  'tecnologia/computacion/impresoras': 'impresoras',
  'tecnologia/tv-y-video/televisores': 'televisores',
  'tecnologia/audio/parlantes': 'audio',
  'tecnologia/audio/barras-de-sonido-y-home-theater': 'audio',
  'tecnologia/audio/minicomponentes': 'audio',
  'tecnologia/audio/audifonos-inalambricos': 'audifonos',
  'tecnologia/audio/audifonos-alambricos': 'audifonos',
  'tecnologia/gaming/consolas': 'consolas',
  'tecnologia/gaming/juegos': 'videojuegos',
  'tecnologia/gaming/controles-y-mandos': 'videojuegos',
  'telefonia/powerbanks-y-cargadores/cargadores-de-pared': 'accesorios',
  'telefonia/powerbanks-y-cargadores/powerbanks': 'accesorios',
  'tecnologia/cables-y-adaptadores/cables': 'accesorios',
  'linea-blanca/refrigeracion/refrigeradoras': 'refrigeradoras',
  'linea-blanca/refrigeracion/congeladores': 'refrigeradoras',
  'linea-blanca/lavadoras-y-secadoras/lavadoras': 'lavadoras',
  'linea-blanca/lavadoras-y-secadoras/secadoras': 'lavadoras',
  'linea-blanca/cocina/estufas': 'estufas',
  'electrodomesticos/microondas': 'microondas',
  'linea-blanca/climatizacion/aires-acondicionados': 'aires',
  'colchones/camas': 'camas',
  'colchones/colchones': 'camas',
  'electrodomesticos/freidoras': 'freidoras',
  'electrodomesticos/licuadoras': 'licuadoras',
  'electrodomesticos/cafeteras': 'licuadoras',
  'automotriz/motocicletas/motocicletas-de-trabajo': 'motos',
  'automotriz/motocicletas/motocicletas-automaticas': 'motos',
  'automotriz/motocicletas/motocicletas-deportivas': 'motos',
  'automotriz/motocicletas/motocicletas-doble-proposito': 'motos',
  'automotriz/motocicletas/motocicletas-scooter': 'motos',
  'automotriz/motocicletas/motocicletas-todo-terreno': 'motos',
};

// ---- Desde noviembre de 2026 las páginas de categoría ya no traen los productos en el HTML (se cargan después con
// su API, que solo responde a su propio sitio). Se usa su mapa de productos (sitemap, que su robots.txt publica) y la
// página pública de cada producto, que sí trae precio, marca, foto y existencia.
// Para no visitar miles de páginas cada día: solo se abren las nuevas o las que el sitemap marca como cambiadas
// (lastmod) y, de las demás, una tanda que rota para refrescar precios; el resto se conserva de la corrida anterior.
const decode = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

export function parseUnicomerProduct(html, url, site) {
  let prod = null;
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { const d = JSON.parse(m[1]); if (d['@type'] === 'Product') { prod = d; break; } } catch {}
  }
  if (!prod) return null;
  const pi = /"price_info":\{"final_price":([\d.]+),"max_price":[\d.]+,"max_regular_price":[\d.]+,"minimal_regular_price":[\d.]+,"special_price":[^,]*,"minimal_price":[\d.]+,"regular_price":([\d.]+)/.exec(html);
  const offer = Array.isArray(prod.offers) ? prod.offers[0] : prod.offers;
  const price = Number(pi?.[1] || offer?.price || prod.price || 0);
  if (!price) return null;
  const regular = Math.max(price, Number(pi?.[2] || price));
  const sal = /"is_salable":"?(\d)/.exec(html);
  const og = /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1];
  let img = og ? decode(og).replace(/\?.*$/, '') : '';
  if (!img && prod.image) img = `${site}/media/catalog/product${String(prod.image).startsWith('/') ? '' : '/'}${prod.image}`;
  const sku = (/-(\d{9,})\/p$/.exec(url) || [])[1] || '';
  return { name: decode(prod.name || '').trim(), brand: prod.brand?.name || brandFromName(prod.name || ''), price, regular, available: sal ? sal[1] === '1' : true, img, sku };
}

export function makeUnicomerSitemap({ id, site, sitemap, label, perRun = Number(process.env.UNICOMER_PER_RUN || 300), refresh = Number(process.env.UNICOMER_REFRESH || 120) }) {
  return async function scrape({ fetch, prev = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
    const res = await fetch(sitemap, { headers: { Accept: '*/*' } });
    if (!res.ok) throw new Error(`${label}: sitemap HTTP ${res.status}`);
    const xml = await res.text();
    const entries = [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g)].map((m) => ({ url: decode(m[1]).trim(), mod: m[2] || '' }));
    if (!entries.length) throw new Error(`${label}: sitemap sin productos`);
    const old = new Map(prev.filter((p) => p.url).map((p) => [p.url, p]));
    // Primero lo que nunca se vio o cambió según el sitemap; después, los más viejos para refrescar su precio.
    // También se vuelven a abrir las páginas que antes se saltaron sin guardar datos (antes de que existiera "Otros").
    const fresh = entries.filter((e) => !old.has(e.url) || (e.mod && e.mod > (old.get(e.url).mod || '')) || (old.get(e.url).skip && !old.get(e.url).name));
    const stale = entries.filter((e) => old.has(e.url) && !fresh.includes(e)).sort((a, b) => String(old.get(a.url).seen || '').localeCompare(String(old.get(b.url).seen || '')));
    // Primera vez (o si se perdió el archivo): se intenta todo, con un límite de tiempo; lo que falte sigue en la próxima corrida.
    const firstFill = old.size < entries.length * 0.5;
    const todo = firstFill ? fresh : [...fresh.slice(0, perRun), ...stale.slice(0, refresh)];
    const deadline = Date.now() + Number(process.env.UNICOMER_MAX_MIN || 25) * 60e3;
    const live = new Set(entries.map((e) => e.url));
    const out = new Map([...old].filter(([u]) => live.has(u)));
    let done = 0, fails = 0;
    const now = new Date().toISOString();
    for (const e of todo) {
      if (Date.now() > deadline) break;
      try {
        const r = await fetch(e.url, { headers: { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' } });
        if (r.status === 404) { out.delete(e.url); continue; }
        if (!r.ok) { fails++; if (fails > 25) break; await sleep(5000); continue; }
        const p = parseUnicomerProduct(await r.text(), e.url, site);
        // Todo su catálogo es tecnología, electrodomésticos y hogar: lo que no tiene categoría propia va a "Otros".
        const cat = p && (catFromName(p.name) || 'otros');
        if (!p) { out.set(e.url, { url: e.url, mod: e.mod, seen: now, skip: true }); }
        else out.set(e.url, { store: id, cat, brand: p.brand, name: p.name, price: p.price, regular: p.regular, available: p.available, url: e.url, img: p.img, sku: p.sku, model: '', mod: e.mod, seen: now });
        done++;
      } catch { fails++; if (fails > 25) break; }
      await sleep(500);
    }
    console.log(`  ${label}: ${entries.length} en el sitemap, ${done} páginas leídas (${fresh.length} nuevas o cambiadas), ${fails} fallas`);
    // Se guardan también las páginas que no son de una categoría propia (skip), para no volver a abrirlas cada día.
    const items = [...out.values()];
    if (!items.some((p) => !p.skip)) throw new Error(`${label} sin productos`);
    return items;
  };
}

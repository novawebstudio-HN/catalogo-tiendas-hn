// Tiendas pequeñas en Shopify (por ejemplo, tiendas de productos Apple): catálogo público /products.json.
// Cada variante (color y capacidad) es una oferta aparte, con su precio y su foto. Solo productos nuevos: se descarta lo
// usado, seminuevo, reacondicionado o de exhibición, y los productos de prueba o sin precio.
import { htmlToText } from './acosa.mjs';
import { catFromName } from '../classify.mjs';

const NOT_NEW = /semi ?nuevo|usad[oa]|reacondicionad|refurbish|renewed|open ?box|exhibici[oó]n|\bcpo\b|como nuevo|grado [abc]\b|pre-?owned|segunda mano/i;
const TEST = /producto de prueba|test product|^prueba\b/i;

// only: categorías que se toman de la tienda (por ejemplo, de una mueblería solo sillas y escritorios).
export function shopifyItems(products, { id, site, only = null }) {
  const out = [];
  for (const p of products) {
    // "iPhone 17 Normal" = iPhone 17 (así lo nombran otras tiendas).
    const title = String(p.title || '').replace(/\bnormal\b/gi, ' ').replace(/\s+/g, ' ').trim();
    const tags = [].concat(p.tags || []).join(' ');
    if (!title || TEST.test(title) || NOT_NEW.test(`${title} ${tags} ${p.product_type || ''}`)) continue;
    if (only && !only.includes(catFromName(title))) continue;
    const imgById = new Map((p.images || []).map((im) => [im.id, String(im.src || '').split('?')[0]]));
    const firstImg = String(p.images?.[0]?.src || '').split('?')[0];
    for (const v of p.variants || []) {
      const price = Number(v.price || 0);
      if (price < 50 || NOT_NEW.test(v.title || '')) continue;
      const vt = v.title && v.title !== 'Default Title' ? ` ${v.title.replace(/\s*\/\s*/g, ' ')}` : '';
      const img = (v.featured_image?.src && String(v.featured_image.src).split('?')[0]) || imgById.get(v.image_id) || firstImg;
      out.push({
        store: id, cat: 'otros', brand: '', name: `${title}${vt}`,
        price, regular: Math.max(price, Number(v.compare_at_price || 0)),
        available: v.available !== false,
        url: `${site}/products/${p.handle}${vt ? `?variant=${v.id}` : ''}`,
        img, alts: [...imgById.values()].filter((u) => u !== img).slice(0, 4),
        sku: String(v.id), model: '', barcode: String(v.barcode || ''),
        desc: htmlToText(p.body_html).slice(0, 900),
      });
    }
  }
  return out;
}

export function makeShopify({ id, site, only = null }) {
  return async function scrape({ fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
    const all = [];
    for (let page = 1; page <= 20; page++) {
      let res;
      // Shopify limita el ritmo (HTTP 429): se espera y se reintenta.
      for (let i = 0; i < 4; i++) { res = await fetch(`${site}/products.json?limit=250&page=${page}`); if (res.status !== 429) break; await sleep(10000 * (i + 1)); }
      if (!res.ok) throw new Error(`${id} HTTP ${res.status}`);
      const { products = [] } = await res.json();
      all.push(...products);
      if (products.length < 250) break;
      await sleep(1500);
    }
    // build.mjs clasifica por nombre (cat 'otros' = se reclasifica: celulares, audífonos, cargadores…).
    return shopifyItems(all, { id, site, only });
  };
}

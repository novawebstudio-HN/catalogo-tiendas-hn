// Samsung Honduras — tienda oficial (shop.samsung.com/latin/cac/hn), Magento. Se lee su API pública de tienda
// (GraphQL, la misma que usa su sitio) con el código de tienda "hn": precios en lempiras con impuesto incluido, igual que
// en la página. Solo productos nuevos (es la tienda oficial). Los combos y accesorios se clasifican al armar el catálogo.
const SITE = 'https://shop.samsung.com/latin/cac/hn';
const PAGE = 100;
const QUERY = (page) => `{ products(search: "", pageSize: ${PAGE}, currentPage: ${page}) { total_count items {
  sku name url_key url_suffix stock_status
  categories { name }
  price_range { minimum_price { final_price { value currency } regular_price { value } } }
  image { url } media_gallery { url }
} } }`;

export function samsungItems(items) {
  const out = [];
  for (const p of items) {
    const price = Number(p.price_range?.minimum_price?.final_price?.value || 0);
    const currency = p.price_range?.minimum_price?.final_price?.currency;
    if (!price || (currency && currency !== 'HNL') || !p.url_key) continue;
    const imgs = [p.image?.url, ...(p.media_gallery || []).map((m) => m.url)].filter((u) => u && !/placeholder/i.test(u)).map((u) => String(u).split('?')[0]);
    out.push({
      store: 'samsung', cat: 'otros', brand: 'Samsung', name: String(p.name || '').replace(/\s+/g, ' ').trim(),
      price, regular: Math.max(price, Number(p.price_range.minimum_price.regular_price?.value || 0)),
      available: p.stock_status !== 'OUT_OF_STOCK',
      url: `${SITE}/${p.url_key}${p.url_suffix ?? '.html'}`,
      img: imgs[0] || '', alts: [...new Set(imgs.slice(1))].slice(0, 4),
      // El SKU de Samsung es el modelo del fabricante (SM-A576BDBFGTO-1 → SM-A576BDBFGTO).
      sku: String(p.sku || ''), model: String(p.sku || '').replace(/-\d+$/, '').replace(/^.*\+.*$/, ''),
    });
  }
  return out;
}

export async function scrapeSamsung({ fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const items = [];
  for (let page = 1; page <= 30; page++) {
    const res = await fetch(`${SITE}/graphql`, { method: 'POST', headers: { 'Content-Type': 'application/json', Store: 'hn', Accept: 'application/json' }, body: JSON.stringify({ query: QUERY(page) }) });
    if (!res.ok) throw new Error(`Samsung HTTP ${res.status}`);
    const j = await res.json();
    if (j.errors?.length) throw new Error(`Samsung: ${j.errors[0].message}`);
    const { items: list = [], total_count: total = 0 } = j.data?.products || {};
    items.push(...list);
    if (!list.length || items.length >= total) break;
    await sleep(1500);
  }
  return samsungItems(items);
}

// URLs estables para las páginas de productos y modelos.
// Una dirección, una vez publicada, se conserva aunque el producto cambie de nombre o se reagrupe con otro: se reconoce
// por los códigos de sus ofertas (tienda + código). Si dos productos se juntan, la dirección que sobra redirige a la que
// queda; si un producto desaparece, su dirección redirige a su categoría. Registro: data/urls.json.
import { readFile, writeFile } from 'node:fs/promises';

const FILE = 'data/urls.json';
const KEEP_MOVED_DAYS = 365;

export async function loadRegistry() {
  try { return JSON.parse(await readFile(FILE, 'utf8')); } catch { return {}; }
}
export async function saveRegistry(reg) { await writeFile(FILE, JSON.stringify(reg)); }

const fnv = (s) => { let h = 0x811c9dc5; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };

// entities: [{ keys: [códigos de oferta], fresh: dirección nueva si nunca tuvo una, cat }]. Devuelve la dirección de cada una.
// reg[kind] = { live: { slug: { k: [códigos], c: categoría, d: día } }, moved: { slugViejo: { to: slug | null, c, d } } }
export function stableSlugs(entities, reg, kind, today) {
  const r = (reg[kind] ||= { live: {}, moved: {} });
  const owner = new Map();
  for (const [slug, e] of Object.entries(r.live)) for (const k of e.k) owner.set(k, slug);
  const used = new Set();
  const out = entities.map((ent) => {
    // La dirección que más ofertas comparte con este producto (empate: la más antigua en orden alfabético).
    const votes = new Map();
    for (const k of ent.keys) { const s = owner.get(k); if (s && !used.has(s)) votes.set(s, (votes.get(s) || 0) + 1); }
    let slug = [...votes].sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]))[0]?.[0];
    if (!slug) {
      slug = ent.fresh;
      // Si esa dirección ya es de otro producto (vivo o redirigido), se le agrega una huella para no chocar.
      if (used.has(slug) || r.live[slug] || r.moved[slug]?.to) slug = `${ent.fresh}-${fnv(ent.keys.slice().sort().join('|'))}`;
    }
    used.add(slug);
    // Las demás direcciones de este producto (se juntó con otro) redirigen a la que queda.
    for (const s of votes.keys()) if (s !== slug) { r.moved[s] = { to: slug, c: ent.cat, d: today }; delete r.live[s]; }
    r.live[slug] = { k: [...new Set(ent.keys)], c: ent.cat, d: today };
    delete r.moved[slug];
    return slug;
  });
  // Productos que ya no están: su dirección redirige a su categoría.
  for (const [slug, e] of Object.entries(r.live)) if (!used.has(slug)) { r.moved[slug] = { to: null, c: e.c, d: today }; delete r.live[slug]; }
  for (const [slug, m] of Object.entries(r.moved)) if (today - m.d > KEEP_MOVED_DAYS) delete r.moved[slug];
  return out;
}

// Destino final de una dirección redirigida (sigue cadenas a→b→c). null = categoría.
export function resolveMoved(reg, kind, slug) {
  const r = reg[kind]; let s = slug;
  for (let i = 0; i < 20; i++) {
    if (r.live[s]) return { slug: s };
    const m = r.moved[s];
    if (!m) return null;
    if (!m.to) return { cat: m.c };
    s = m.to;
  }
  return null;
}

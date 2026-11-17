// Normaliza los productos crudos de todas las tiendas y agrupa los que son el mismo modelo.
import { createHash } from 'node:crypto';
import { CATEGORIES, STORES, ACCESSORY_RE, CHARGER_RE, PRECISE_CATS, NON_TECH_RE, minPrice } from './taxonomy.mjs';
import { typeFromName, catFromName } from './classify.mjs';
import { displayName, brandFromName, phoneKey, canonicalBrand } from './names.mjs';

const STORE_ORDER = Object.keys(STORES);
// Clave estable de una oferta (tienda + código de la tienda); sirve para el historial y los links.
export const offerKey = (p) => `${p.store}:${String(p.sku || createHash('sha1').update(String(p.url)).digest('hex').slice(0, 10)).replace(/[^\w.-]/g, '').slice(0, 40)}`;

const deaccent = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');

const BRAND_ALIASES = { playstation: 'sony', 'sony interactive': 'sony', 'sony playstation': 'sony', xbox: 'microsoft', 'general electric': 'ge', 'black and decker': 'black+decker', 'black & decker': 'black+decker', 'black + decker': 'black+decker', 'b&d': 'black+decker', 'bd': 'black+decker', redmi: 'xiaomi', poco: 'xiaomi', 'sin marca': '' };
export const brandKey = (b) => {
  const k = deaccent(b).toLowerCase().trim();
  return (BRAND_ALIASES[k] ?? k).replace(/[^a-z0-9+]/g, '');
};
const DISPLAY_ALIASES = { iphone: 'Apple', ipad: 'Apple', playstation: 'Sony', 'sony interactive': 'Sony', xbox: 'Xbox', 'general electric': 'GE', 'black and decker': 'Black+Decker', 'black & decker': 'Black+Decker', 'samsung electronics': 'Samsung', redmi: 'Xiaomi', poco: 'Xiaomi' };
const titleBrand = (b) => {
  const s0 = String(b || '').trim();
  const s = DISPLAY_ALIASES[deaccent(s0).toLowerCase()] || s0;
  if (!s || /sin marca/i.test(s)) return '';
  if (s !== s0) return s;
  if (canonicalBrand(s)) return canonicalBrand(s);
  if (s.length <= 4) return s.toUpperCase();
  return s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase());
};

// Tokens que parecen medidas y no modelos.
const UNIT_RE = /^\d+([.,]\d+)?(GB|TB|MB|BTU|BTUS|W|V|HZ|MP|MAH|PULG|IN|KG|LB|LBS|LIBRAS|PIES|FT|CU|L|LTS|CM|MM|P|K|G|MS|RPM|CC|MAX|MBPS|GBPS|KBPS|MHZ|GHZ|MPX|MPX?)?$/;
const STOP = new Set(['SMART', 'INVERTER', 'GOOGLE', 'ANDROID', 'QLED', 'OLED', 'ULTRA', 'GALAXY', 'IPHONE', 'WIFI', 'BLUETOOTH']);

export function modelCandidates(item) {
  // El slug del URL suele traer el modelo completo aunque el nombre venga recortado.
  const slugToks = String(item.url || '').split('?')[0].split('/').filter(Boolean).slice(-2).join(' ').replace(/-/g, ' ');
  const raw = `${item.model || ''} ${item.name || ''} ${slugToks}`.toUpperCase();
  const toks = raw.split(/[\s/,()|+]+/).map((t) => t.replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/g, ''));
  const out = [];
  for (const t of toks) {
    const n = t.replace(/[^A-Z0-9]/g, '');
    if (n.length < 5 || STOP.has(n)) continue;
    if (!/[A-Z]/.test(n) || !/\d/.test(n)) continue;
    if (UNIT_RE.test(n)) continue;
    if ((n.match(/\d/g) || []).length < 2) continue;
    // No son modelos: capacidades/colores ("BLACK256GB"), resoluciones ("1920X1080"),
    // procesadores ("I513420H") ni códigos internos de tienda ("HN4195").
    if (/\d(GB|TB)|(GB|TB)\d|\d+X\d{3,}|^I[3579]\d{4}|^HN\d{3,5}$|BLACK|BLUE|GR[AE]Y|GREEN|WHITE|SILVER|GOLD|PINK|PURPLE|NEGRO|AZUL|GRIS|VERDE|BLANCO|PLATA|ROSA|MORADO/.test(n)) continue;
    out.push(n.replace(/^COMBO/, '').replace(/ESP$/, ''));
  }
  return [...new Set(out)].filter((n) => n.length >= 5);
}

// Capacidad (GB) para no mezclar 128 GB con 256 GB. Acepta "256GB", "256 G", "1TB" y "/128/".
const storage = (name) => {
  const N = String(name).toUpperCase();
  const m = [...N.matchAll(/(\d+)\s?(GB|TB|G|T)\b/g)].map((x) => Number(x[1]) * (x[2].startsWith('T') ? 1024 : 1));
  for (const x of N.matchAll(/\/\s?(32|64|128|256|512)\s?(?=\/|$|\s)/g)) m.push(Number(x[1]));
  const big = m.filter((v) => v >= 32);
  return big.length ? Math.max(...big) : null;
};
const inches = (name) => {
  // "55\"", "55 pulgadas" o, en televisores, "TV LG LED 65 SMART" (el número que sigue a TV/Televisor).
  const m = String(name).match(/(\d{2,3})\s?(?:"|”|''|pulgadas|pulg\b|in\b)/i) || String(name).match(/^\s*(?:smart\s+)?(?:tv|televisor|pantalla)\b\D{0,25}?\b(\d{2,3})\b(?!\s?(?:gb|w|hz|k)\b)/i);
  return m ? Number(m[1]) : null;
};
// Pies cúbicos de una refrigeradora ("23FT", "19 Pies", "19CP", "14'").
const cuft = (name) => {
  const m = String(name).match(/(?<![\d.,])(\d{1,2}(?:[.,]\d+)?)\s?(?:pies|pie|ft|cp|p3|'|’)(?![a-z])/i);
  return m ? Number(m[1].replace(',', '.')) : null;
};
// Laptops y computadoras: procesador (i5, Ryzen 7, Core Ultra 7…) y memoria RAM.
const cpuTier = (name) => {
  const n = String(name).toLowerCase();
  const m = n.match(/core\s*ultra\s*([3579])|\bultra\s*([579])\b/) ;
  if (m) return `u${m[1] || m[2]}`;
  const i = n.match(/\b(?:core\s*)?c?i([3579])\b|\bcore\s*([3579])\b/);
  if (i) return `i${i[1] || i[2]}`;
  const r = n.match(/ryzen\s*([3579])\b|\br([3579])\b/);
  return r ? `r${r[1] || r[2]}` : null;
};
const phoneRam = (name) => {
  const v = [...String(name).matchAll(/(\d{1,2})\s?GB\b/gi)].map((m) => Number(m[1])).filter((n) => n >= 2 && n <= 24);
  return v.length ? Math.max(...v) : null;
};
const ramGB = (name) => {
  const n = String(name);
  const m = n.match(/(\d{1,2})\s?gb\s?(?:de\s)?(?:ram|ddr\d?|lpddr\d?)/i) || n.match(/[-\/·|]\s?(\d{1,2})\s?gb\s?[-\/]\s?\d{3,4}\s?gb/i);
  return m ? Number(m[1]) : null;
};

// Núcleo del modelo: se quitan sufijos de región o empaque que no cambian el producto
// (Samsung UN55U8000FPXPA = UN55U8000F; WA23C3553GWAP = WA23C3553GW).
const REGION_SUFFIX = /(PXPA|PXZA|PXZX|PXPR|PXPE|PXZS|PXP|PXZ|PX|AWP|AP|ESP)$/;
export function cores(models) {
  const out = new Set();
  for (let m of models) {
    if (m.length < 7) continue;
    out.add(m);
    // Algunas tiendas escriben la letra O donde el fabricante usa cero (MSM544LMLSSO = MSM544LMLSS0).
    if (/O/.test(m.slice(2))) out.add(m.slice(0, 2) + m.slice(2).replace(/O/g, '0'));
    for (let k = 0; k < 2; k++) { const s = m.replace(REGION_SUFFIX, ''); if (s === m || s.length < 7) break; m = s; out.add(m); }
  }
  return [...out];
}

// Señales de que dos productos NO son el mismo, aunque compartan código de barras o parte del modelo.
function conflict(a, b) {
  if (a.cat !== b.cat) return true;
  // Algunas tiendas cargan mal la marca; un modelo completo idéntico (9+ caracteres) o el mismo
  // código de barras pesa más que la marca.
  const strong = (a.barcode && a.barcode === b.barcode) || (a.full || a.cores).some((x) => x.length >= 9 && (b.full || b.cores).includes(x));
  if (!strong && a.bk && b.bk && a.bk !== b.bk) return true;
  const sa = storage(a.name), sb = storage(b.name);
  if (sa && sb && sa !== sb) return true;
  // Colores distintos (el negro de una tienda y el violeta de otra) son tarjetas distintas del mismo modelo.
  if (a.cs?.length && b.cs?.length && !a.cs.some((c) => b.cs.includes(c))) return true;
  const ia = inches(a.name), ib = inches(b.name);
  if (ia && ib && ia !== ib) return true;
  if (a.cat === 'refrigeradoras') { const fa = cuft(a.name), fb = cuft(b.name); if (fa && fb && Math.abs(fa - fb) > 1.5) return true; }
  // Celulares y tablets: la RAM es la capacidad chica (≤ 24 GB): "8GB RAM 256GB", "256GB 12GB", "12GB + 256GB".
  if (a.cat === 'celulares' || a.cat === 'tablets') { const ra = phoneRam(a.name), rb = phoneRam(b.name); if (ra && rb && ra !== rb) return true; }
  if (a.cat === 'laptops' || a.cat === 'computadoras') {
    const ca = cpuTier(a.name), cb = cpuTier(b.name); if (ca && cb && ca !== cb) return true;
    const ra = ramGB(a.name), rb = ramGB(b.name); if (ra && rb && ra !== rb) return true;
  }
  if (Math.max(a.price, b.price) / Math.min(a.price, b.price) > 2.5) return true;
  // Misma familia pero variante distinta (UN65U8000F vs UN65U8000H, VX122C1N vs VX122C1U).
  if (a.cores.length && b.cores.length && !a.cores.some((x) => b.cores.includes(x))) {
    for (const x of a.cores) for (const y of b.cores) {
      if (x.length >= 8 && y.length >= 8 && x.slice(0, 6) === y.slice(0, 6) && !x.startsWith(y) && !y.startsWith(x)) return true;
    }
  }
  return false;
}

// Enlace directo: mismo código de barras o mismo núcleo de modelo, sin señales en contra.
function linked(a, b) {
  if (conflict(a, b)) return false;
  if (a.barcode && b.barcode && a.barcode === b.barcode) return true;
  if (a.uk && a.uk === b.uk && a.store !== b.store) return true;
  // Nombre idéntico en dos tiendas, con un código (RNC5, 2201006, Singer 1412) y precio parecido.
  if (a.xk && a.xk === b.xk && a.store !== b.store && Math.max(a.price, b.price) / Math.min(a.price, b.price) <= 1.3) return true;
  if (a.gk && a.gk === b.gk) return true;
  if (a.ck && a.ck === b.ck && !a.ck.includes('bundle?')) return true;
  if (a.nk && a.nk === b.nk) return true;
  if (a.sk && a.sk === b.sk) return true;
  if (a.tk && a.tk === b.tk) return true;
  const fa = a.full || a.cores, fb = b.full || b.cores;
  return fa.some((x) => fb.includes(x));
}

const NOT_NEW = /semi ?nuevo|\busad[oa]s?\b|reacondicionad|refurbish|renewed|open ?box|\bexhibici[oó]n\b|como nuevo|pre-?owned|segunda mano/i;
const FURNITURE_TV = /\b(rack|mueble|centro de entretenimiento|credenza)\b(?!.*\b(de pared|soporte|bracket)\b)/i;
const exactKey = (name, brand) => {
  const n = deaccent(name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return brand && n.split(' ').length >= 3 && /\b(?=[a-z]*\d)[a-z0-9]{3,}\b/.test(n) && /[a-z]/.test(n) ? n : '';
};
// La Curacao, RadioShack y Tropigas (Unicomer) usan el mismo código para el mismo producto.
const UNICOMER = new Set(['curacao', 'radioshack', 'tropigas']);

// Colores abreviados al final del nombre, verificados con las fotos de cada tienda.
// Lady Lee: "CELULAR OPPO A5 5G 8+256GB VD". Diunsa: "CEL XIAOMI REDMI A5 128GB/4GB/MBL", "…/T BLACK", "…/L GOLD".
const LADYLEE_COLOR = { NG: 'Negro', BJ: 'Vino', AZ: 'Azul', VL: 'Violeta', DR: 'Dorado', GR: 'Gris', SL: 'Plata', NR: 'Naranja', BL: 'Blanco', VD: 'Verde' };
const DIUNSA_COLOR = {
  BK: 'Negro', BCK: 'Negro', BLK: 'Negro', BLAC: 'Negro', BLA: 'Negro', NGR: 'Negro', NGRO: 'Negro', NEGR: 'Negro', N: 'Negro', B: 'Negro', MBL: 'Negro', JETBLAK: 'Negro',
  GY: 'Gris', GRI: 'Gris', GR: 'Gris', G: 'Gris', DG: 'Gris', SLTGY: 'Gris', GPH: 'Grafito', GRAPH: 'Grafito',
  GN: 'Verde', GRN: 'Verde', VE: 'Verde', VERD: 'Verde', FG: 'Verde', RD: 'Rojo', WH: 'Blanco', BN: 'Blanco',
  SV: 'Plata', SIL: 'Plata', SILV: 'Plata', SILVE: 'Plata', BLU: 'Azul', BL: 'Azul', AZL: 'Azul', MBLUE: 'Azul', BLUEBER: 'Azul', OB: 'Celeste', A: 'Celeste',
  CMO: 'Naranja', OR: 'Naranja', ORG: 'Naranja', ORANG: 'Naranja', GLD: 'Dorado', SGLD: 'Dorado', PIN: 'Rosado', RG: 'Rosado',
  PURP: 'Morado', PURPU: 'Morado', L: 'Lavanda', M: 'Midnight', STAR: 'Starlight', MOC: 'Café',
};
const COLOR_MODIFIER = new Set(['T', 'M', 'S', 'L', 'D', 'F']); // titanio, mist/midnight, soft, light, dark, forest
function expandColorCode(p) {
  const name = String(p.name);
  if (p.store === 'ladylee') {
    const m = name.match(/\s([A-Z]{2})$/);
    return m && LADYLEE_COLOR[m[1]] ? `${name.slice(0, -2)}${LADYLEE_COLOR[m[1]]}` : name;
  }
  if (p.store === 'diunsa' && name.includes('/')) {
    const tail = name.slice(name.lastIndexOf('/') + 1).trim();
    const toks = tail.toUpperCase().split(/\s+/).filter(Boolean);
    if (!toks.length || toks.length > 2) return name;
    const last = toks[toks.length - 1];
    if (toks.length === 2 && !COLOR_MODIFIER.has(toks[0])) return name;
    const color = DIUNSA_COLOR[last] || (toks.length === 2 && COLOR_NAMES[last.toLowerCase()] ? last : '');
    return color ? `${name.slice(0, name.lastIndexOf('/') + 1)}${color}` : name;
  }
  return name;
}

// Descripciones para el público: sin emojis, sin frases que mencionan a una tienda, y las tablas
// que vienen aplanadas ("Marca / Samsung / Modelo / …") o líneas "clave: valor" pasan a características.
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{20E3}\u{1F1E6}-\u{1F1FF}\u{E000}-\u{F8FF}]/gu;
const STORE_WORDS = /\b(elektra|diunsa|curacao|jetstereo|walmart|lady ?lee|gallo|tropigas|radioshack|radio shack|acosa|game ?station|credigallo|tienda en l[ií]nea|nuestr[ao]s? (tienda|cr[eé]dito|opciones|sucursal)|env[ií]o gratis|cuotas|a cr[eé]dito|compr[aá] (ya|hoy|en)|agr[eé]galo al carrito)\b/i;
export function cleanDesc(text) {
  let lines = String(text || '').replace(EMOJI, '').replace(/\s+:\s+/g, ': ').split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l && !/^[•·\-–]\s*$/.test(l));
  const pairs = [];
  const hi = lines.findIndex((l, i) => /^(especificaci[oó]n(es)?|caracter[ií]stica(s)?)(:)?$/i.test(l) && /^(detalle|descripci[oó]n|valor)(:)?$/i.test(lines[i + 1] || ''));
  if (hi >= 0) {
    const rest = lines.slice(hi + 2);
    for (let i = 0; i + 1 < rest.length; i += 2) pairs.push([rest[i], rest[i + 1]]);
    lines = lines.slice(0, hi);
  }
  const keep = [];
  for (const l of lines) {
    if (/^especificaci[oó]n(es)?(: ?detalle)?:?$/i.test(l)) continue;
    const m = l.match(/^([^:•·\-–][^:]{1,38}):\s*(.{1,120})$/);
    if (m && !/[.!?]$/.test(m[2]) && m[1].split(' ').length <= 5) { pairs.push([m[1].trim(), m[2].trim()]); continue; }
    keep.push(l);
  }
  const d = keep.map((l) => l.split(/(?<=[.!?])\s+/).filter((x) => !STORE_WORDS.test(x)).join(' ').trim()).filter(Boolean).join('\n');
  return { d: d.replace(/\s+([.,;:!?])/g, '$1').slice(0, 1200), pairs: pairs.filter(([k, v]) => k && v && k.length <= 40 && v.length <= 120 && !STORE_WORDS.test(`${k} ${v}`)).slice(0, 16) };
}

// Consolas: "huella" = plataforma + edición + juegos incluidos + color, porque muchas tiendas no
// publican el código de modelo (Diunsa "PS5/HW 2015/GT7/AB/DIGITAL" = Curacao "PS5 Bundle Digital con ASTRO BOT y Gran Turismo 7").
const CONSOLE_COLORS = [[/blanc|white/, 'blanco'], [/negr|black/, 'negro'], [/ne[oó]n/, 'neon'], [/azul|blue/, 'azul'], [/coral/, 'coral'], [/amarill|yellow/, 'amarillo'], [/gris|gray|grey/, 'gris'], [/morad|purple/, 'morado'], [/hyrule/, 'hyrule'], [/roj|red/, 'rojo']];
const BUNDLES = [[/astro ?bot|\bab\b/, 'astrobot'], [/gran turismo|\bgt ?7\b|\bgt\b/, 'gt7'], [/call of duty|black ops|\bcod\b/, 'cod'], [/mario kart|\bmk\b/, 'mariokart'], [/mario (bros\.? )?wonder/, 'mariowonder'], [/pok[eé]mon/, 'pokemon'], [/fortnite/, 'fortnite'], [/\bfc ?2\d|fifa/, 'fc'], [/spider/, 'spiderman'], [/zelda/, 'zelda'], [/donkey kong/, 'dk'], [/minecraft/, 'minecraft'], [/god of war/, 'gow'], [/choose one/, 'chooseone']];
export function consoleKey(name) {
  const n = deaccent(name).toLowerCase().replace(/[\/|,+]/g, ' ');
  let plat = '';
  if (/portal/.test(n)) plat = 'PSPORTAL';
  else if (/ps5|playstation\s*5/.test(n)) plat = /\bpro\b/.test(n) ? 'PS5PRO' : 'PS5';
  else if (/switch\s*2|\bns2\b/.test(n)) plat = 'NS2';
  else if (/switch/.test(n)) plat = /oled/.test(n) ? 'NSWOLED' : /lite/.test(n) ? 'NSWLITE' : 'NSW';
  else if (/xbox series x|\bxsx\b/.test(n)) plat = 'XSX';
  else if (/xbox series s|\bxss\b/.test(n)) plat = 'XSS';
  else if (/ally/.test(n)) plat = /ally x\b/.test(n) ? 'ALLYX' : 'ALLY';
  if (!plat) return '';
  const parts = [plat];
  if (plat.startsWith('PS5')) parts.push(/digital/.test(n) ? 'digital' : 'disco');
  const bundles = BUNDLES.filter(([re]) => re.test(n)).map(([, k]) => k).sort();
  if (!bundles.length && /bundle|pack|\bcon\b|\+/.test(deaccent(name).toLowerCase())) parts.push('bundle?');
  parts.push(bundles.join('+'));
  if (plat.startsWith('NSW') || plat === 'NS2') parts.push(CONSOLE_COLORS.filter(([re]) => re.test(n)).map(([, c]) => c).sort().join('+'));
  return parts.join('|');
}

// ---- Variantes de color: mismo producto en distintos colores (se muestran en una sola tarjeta) ----
const COLOR_NAMES = {
  negro: 'Negro', negra: 'Negro', black: 'Negro', bk: 'Negro', blk: 'Negro', ngr: 'Negro', mbk: 'Negro', onyx: 'Negro', obsidiana: 'Negro',
  blanco: 'Blanco', blanca: 'Blanco', white: 'Blanco', wh: 'Blanco', wht: 'Blanco',
  gris: 'Gris', gray: 'Gris', grey: 'Gris', gry: 'Gris', grafito: 'Grafito', graphite: 'Grafito',
  plata: 'Plata', plateado: 'Plata', plateada: 'Plata', silver: 'Plata', slv: 'Plata',
  azul: 'Azul', blue: 'Azul', celeste: 'Celeste', marino: 'Azul marino', cobalt: 'Azul cobalto', indigo: 'Índigo', zafiro: 'Zafiro', sapphire: 'Zafiro',
  rojo: 'Rojo', roja: 'Rojo', red: 'Rojo', volcanic: 'Rojo volcánico', vino: 'Vino', burdeos: 'Vino',
  rosado: 'Rosado', rosada: 'Rosado', rosa: 'Rosado', pink: 'Rosado', fucsia: 'Fucsia', coral: 'Coral',
  verde: 'Verde', green: 'Verde', menta: 'Menta', mint: 'Menta', jade: 'Jade', olive: 'Oliva', sage: 'Verde salvia', teal: 'Verde azulado',
  morado: 'Morado', morada: 'Morado', purple: 'Morado', violeta: 'Violeta', violet: 'Violeta', lila: 'Lila', lilac: 'Lila', lavanda: 'Lavanda', lavender: 'Lavanda',
  iceblue: 'Celeste', icyblue: 'Celeste', charcoal: 'Gris',
  dorado: 'Dorado', dorada: 'Dorado', oro: 'Dorado', gold: 'Dorado', gld: 'Dorado', champagne: 'Champagne', bronce: 'Bronce', cobre: 'Cobre',
  amarillo: 'Amarillo', amarilla: 'Amarillo', yellow: 'Amarillo', naranja: 'Naranja', orange: 'Naranja',
  cafe: 'Café', beige: 'Beige', crema: 'Crema', cream: 'Crema', arena: 'Arena', sand: 'Arena', turquesa: 'Turquesa', aqua: 'Aqua', cyan: 'Celeste',
  titanio: 'Titanio', titanium: 'Titanio', camuflaje: 'Camuflaje', camouflaje: 'Camuflaje', camo: 'Camuflaje', carbon: 'Grafito', burgundy: 'Vino', glacier: 'Celeste',
  midnight: 'Medianoche', starlight: 'Blanco estelar', cosmic: 'Cósmico', galactic: 'Galáctico', sterling: 'Plata', neon: 'Neón',
  inox: 'Acero inoxidable', inoxidable: 'Acero inoxidable', acero: 'Acero inoxidable',
};
// Códigos de tienda o de fábrica (SM-A175FZKD, DC16255) cambian con el color y no separan productos; los nombres de
// modelo cortos (magic7, iphone17, note14, s25) sí: Magic7 y Magic6 son teléfonos distintos.
// Se ignoran solo los códigos largos (8+ caracteres: SM-A175FZKD, 15-FD0021LA) y los números de parte de Apple
// (MEH34AM, MWW53AM, MDE44LL), que cambian con el color o la capacidad. Los nombres de modelo de hasta 7 caracteres
// (Tune710 y Tune660NC, FZX200 y FZ150A, DC16255 y DC15255) sí separan productos.
const APPLE_PART = /^m[a-z0-9]{4}(ll|am|be|e|ae|la|lz|ci|cl)$/;
const MODELISH = (t) => /\d/.test(t) && /[a-z]/.test(t) && t.length >= 6 && !/^[a-z]{3,}\d{1,2}[a-z]?$/.test(t) && (t.length >= 8 || APPLE_PART.test(t));
// Colores de dos palabras en los nombres normalizados ("Blanco estelar", "Azul marino") se tratan como uno.
const MULTI_COLOR = [[/\b(cable|cables|tarjeta|adaptador|switch|router|puerto|conector|extensor)\s+(de\s+)?red\b/g, '$1 lan'], [/\bde red\b/g, 'de lan'], [/aqua ?saver/g, 'aquasaver'], [/cafe craft/g, 'cafecraft'], [/mist blue|mist azul|\bmist\b/g, 'azul'], [/deep blue/g, 'azul'], [/sky blue/g, 'celeste'], [/light gold/g, 'gold'], [/blanco estelar/g, 'starlight'], [/azul marino/g, 'marino'], [/azul cobalto/g, 'cobalt'], [/verde azulado/g, 'teal'], [/verde oliva/g, 'olive'], [/verde salvia/g, 'sage'], [/rojo volcanico/g, 'volcanic'], [/acero inoxidable/g, 'inox']];
// "iPhone 17PROMAX" o "17Pro" se leen como "17 pro max" / "17 pro".
// Los códigos con guion (WH-CH520, SM-A576B) no dicen color: "WH" ahí no es blanco.
const colorToks = (name) => MULTI_COLOR.reduce((t, [re, w]) => t.replace(re, w), deaccent(name).toLowerCase().replace(/\b[a-z]{1,4}-[a-z]*\d[\w-]*/g, ' ')
  .replace(/(\d|\b)promax\b/g, '$1 pro max').replace(/(\d)(pro|max|plus|ultra|air|mini)\b/g, '$1 $2'));
export function colorFamily(p) {
  const toks = colorToks(p.n).split(/[^a-z0-9]+/).filter(Boolean);
  const colors = [], rest = [];
  for (const t of toks) { if (COLOR_NAMES[t]) { if (!colors.includes(COLOR_NAMES[t])) colors.push(COLOR_NAMES[t]); } else if (!MODELISH(t)) rest.push(t); }
  return { key: `${p.c}|${brandKey(p.b)}|${rest.join(' ')}`, color: colors.join(' / ') };
}
const gbSig = (n) => [...String(n).matchAll(/(\d+)\s?(gb|tb)\b/gi)].map((m) => `${m[1]}${m[2].toLowerCase()}`).sort().join(',');
// Computación y accesorios: el modelo corto que dice el nombre (Logitech M170, K380S, C920E, Tapo C200). Las tiendas
// escriben el resto del nombre distinto, y los números de parte (910-004800) cambian con el color. No cuentan las clases de
// velocidad o de conector (AC1200, AX1800, DDR4, USB3, RTX…): muchos productos distintos las comparten.
const SHORT_MODEL_CATS = new Set(['perifericos', 'almacenamiento', 'redes', 'camaras', 'componentes', 'accesorios', 'sillas', 'audifonos', 'audio', 'smartwatches']);
const NOT_MODEL = /^(ax|ac|ad|be|n|ddr|lpddr|gddr|usb|gen|pcie|cat|rtx|gtx|rx|lga|am|fm|hdmi|dp|ip|cl|class|tb|type|tipo|ps|xbox|wifi|wi|bt|rgb|fhd|qhd|uhd|hd|uhs|sd|ssd|ce|fi|mx|uhs)\d{1,3}$|^(ax|ac|be)\d{3,5}$|^(ddr|gddr|lpddr|pcie|usb|gen|cat|lga|am)\d/;
export function shortModel(name) {
  const toks = deaccent(name).toLowerCase().split(/[\s/|·,()+]+/).map((t) => t.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '').replace(/-/g, ''));
  return toks.find((t) => /^[a-z]{1,4}\d{2,5}[a-z]{0,3}$/.test(t) && !NOT_MODEL.test(t)) || '';
}

// Celulares, tablets y laptops: el mismo modelo en distintos colores y capacidades (almacenamiento y RAM)
// se muestra en una sola tarjeta con selector. La clave es el nombre sin color ni capacidades.
const VARIANT_CATS = new Set(['celulares', 'tablets', 'laptops', 'computadoras']);
const fmtGB = (n) => (n >= 1024 ? `${n / 1024} TB` : `${n} GB`);
export function variantFamily(p) {
  const toks = colorToks(p.n).split(/[^a-z0-9+]+/).filter(Boolean);
  const colors = [], rest = [];
  let storage = 0, ram = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (COLOR_NAMES[t]) { if (!colors.includes(COLOR_NAMES[t])) colors.push(COLOR_NAMES[t]); continue; }
    const cap = /^(\d+)(gb|tb)?$/.exec(t);
    const unit = cap && (cap[2] || ((toks[i + 1] === 'gb' || toks[i + 1] === 'tb') ? toks[i + 1] : ''));
    if (cap && unit) {
      const v = Number(cap[1]) * (unit === 'tb' ? 1024 : 1);
      if (!cap[2]) i++;
      if (toks[i + 1] === 'ram') { ram = v; i++; } else if (v >= 32) storage = Math.max(storage, v); else if (!ram && v <= 24) ram = v;
      continue;
    }
    if (t === 'ssd' || t === 'ram') continue;
    if (!MODELISH(t)) rest.push(t);
  }
  const cap = storage ? [fmtGB(storage), ram ? `${ram} GB RAM` : ''].filter(Boolean).join(' · ') : '';
  return { key: `${p.c}|${brandKey(p.b)}|${rest.join(' ')}`, color: colors.join(' / '), cap, storage, ram };
}

// ---- Características que se leen del nombre, para productos cuya tienda no publica ficha ----
export function nameSpecs(name, cat) {
  const n = deaccent(name).toLowerCase().replace(/(\d),(\d{3})/g, '$1$2');
  const out = [];
  const add = (k, v) => { if (v && !out.some(([x]) => x === k)) out.push([k, v]); };
  const gbs = [...n.matchAll(/(\d+)\s?(gb|tb)\b/g)].map((m) => Number(m[1]) * (m[2] === 'tb' ? 1024 : 1));
  if (['celulares', 'tablets', 'laptops', 'consolas'].includes(cat) && gbs.length) {
    const st = Math.max(...gbs); if (st >= 32) add('Almacenamiento', st >= 1024 ? `${st / 1024} TB` : `${st} GB`);
    const ram = n.match(/(\d+)\s?gb\s?(de\s)?ram|ram\s?(\d+)\s?gb/); const rv = ram ? Number(ram[1] || ram[3]) : gbs.filter((v) => v <= 32 && v < st)[0];
    if (rv) add('Memoria RAM', `${rv} GB`);
  }
  const inch = n.match(/(\d{2,3}(?:\.\d)?)\s?(?:"|”|''|pulgadas|pulg\b)/) || (['televisores', 'monitores'].includes(cat) && n.match(/\b(?:tv|televisor|pantalla|monitor)\D{0,20}?\b(\d{2,3})\b/));
  if (inch && ['televisores', 'monitores', 'celulares', 'tablets', 'laptops'].includes(cat)) add('Pantalla', `${inch[1]}"`);
  if (['televisores', 'monitores'].includes(cat)) {
    const r = /\b8k\b/.test(n) ? '8K' : /\b4k\b|uhd/.test(n) ? '4K UHD' : /fhd|full hd|1080/.test(n) ? 'Full HD' : /\bhd\b/.test(n) ? 'HD' : '';
    add('Resolución', r);
    const panel = /oled/.test(n) ? 'OLED' : /qned/.test(n) ? 'QNED' : /qled/.test(n) ? 'QLED' : /mini ?led/.test(n) ? 'Mini LED' : /\bled\b/.test(n) ? 'LED' : '';
    add('Panel', panel);
    const hz = n.match(/(\d{2,3})\s?hz/); if (hz) add('Frecuencia', `${hz[1]} Hz`);
  }
  if (cat === 'aires') {
    const b = n.match(/(\d{1,2})000\s?btu/) || n.match(/(\d{1,2})\s?(?:mil|k)\s?btu/) || n.match(/\b(\d{1,2})\s?btu/);
    if (b) add('Capacidad', `${Number(b[1]).toLocaleString('en-US')},000 BTU`);
    add('Tecnología', /inverter/.test(n) ? 'Inverter' : /on ?\/? ?off|convencional/.test(n) ? 'Convencional' : '');
    add('Tipo', /portatil/.test(n) ? 'Portátil' : /ventana/.test(n) ? 'Ventana' : /split/.test(n) ? 'Minisplit' : '');
  }
  if (cat === 'refrigeradoras') { const f = n.match(/(\d{1,2}(?:\.\d)?)\s?(?:pies|pie\b|ft|cu|')/); if (f) add('Capacidad', `${f[1]} pies cúbicos`); if (/inverter/.test(n)) add('Tecnología', 'Inverter'); }
  if (cat === 'lavadoras') { const k = n.match(/(\d{2})\s?(?:kg|kilos)\b/); const l = n.match(/(\d{2})\s?(?:lb|lbs|libras)\b/); if (k) add('Capacidad', `${k[1]} kg`); else if (l) add('Capacidad', `${l[1]} libras`); }
  if (cat === 'estufas') { const q = n.match(/(\d)\s?quemador/); if (q) add('Quemadores', q[1]); add('Tipo', /electric|induccion|vitroceram/.test(n) ? 'Eléctrica' : /gas/.test(n) ? 'De gas' : ''); }
  if (cat === 'microondas' || cat === 'freidoras') { const c = n.match(/(\d(?:\.\d)?)\s?(?:pies|ft|cu|')/) || n.match(/(\d(?:\.\d)?)\s?(?:l|lt|litros|qt)\b/); if (c) add('Capacidad', c[0].replace(/\s+/g, ' ')); }
  if (cat === 'motos') { const c = n.match(/(\d{2,4})\s?cc\b/); if (c) add('Cilindraje', `${c[1]} cc`); const y = n.match(/\b(202\d)\b/); if (y) add('Año', y[1]); }
  const w = n.match(/(\d{2,4})\s?w(?:atts?)?\b/); if (w && ['audio', 'licuadoras', 'microondas', 'freidoras'].includes(cat)) add('Potencia', `${w[1]} W`);
  return out;
}

// Juegos: plataforma y título normalizado para emparejar el mismo juego entre tiendas.
const PLATFORMS = [[/switch\s*2|ns2\b/i, 'NS2'], [/ps5|playstation\s*5/i, 'PS5'], [/ps4|playstation\s*4/i, 'PS4'], [/xbox\s*series|xsx/i, 'XSX'], [/xbox\s*one/i, 'XB1'], [/xbox/i, 'XBOX'], [/switch|nintendo/i, 'NSW']];
const PLATFORM_WORDS = /(nintendo\s*)?switch\s*2|\bns2\b|nintendo\s*switch|\bswitch\b|\bps[45]\b|playstation\s*[45]|xbox\s*series\s*[xs](\s*[|/]\s*[xs])?|xbox\s*one|\bxbox\b|\bnsw\b/gi;
const GAME_STOP = new Set(['juego', 'videojuego', 'para', 'de', 'del', 'la', 'el', 'los', 'las', 'the', 'of', 'and', 'y', 'nintendo', 'playstation', 'version', 'usa', 'us', 'latam', 'fisico', 'standard', 'estandar', 'edition', 'edicion', 'sony', 'microsoft', 'game', 'videogame', 'nuevo', 'sellado']);
export function gameKey(name) {
  const plat = PLATFORMS.find(([re]) => re.test(name))?.[1];
  if (!plat) return '';
  const toks = deaccent(name).replace(PLATFORM_WORDS, ' ').toLowerCase().replace(/['’]s\b/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((t) => t && !GAME_STOP.has(t));
  if (toks.length < 1 || toks.join('').length < 4) return '';
  return `${plat}|${[...new Set(toks)].sort().join(' ')}`;
}

const DROP_BY_CAT = {
  aires: /enfriador|ventilador/i,
  laptops: /monitor|impresora|desktop|escritorio|all in one|\baio\b|mouse|teclado|mochila/i,
  licuadoras: /\bvaso\b|cuchilla|jarra de repuesto|filtro/i,
  impresoras: /tinta|cartucho|toner|t[oó]ner|papel|cabezal|repuesto/i,
  motos: /casco|llanta|bater[ií]a|aceite|repuesto|guante|chaqueta|juguete/i,
  smartwatches: /correa|pulso|cargador|protector|funda/i,
  lavadoras: /cabello|pelo|de mano|plancha/i,
  camas: /camarote|litera|cuna|sof[aá] ?cama|almohada|\brespaldo\b|inflable/i,
  refrigeradoras: /\bvitrina|exhibidor|enfriador de (bebidas|botellas|vino)|dispensador|cava\b/i,
};
const CONSOLE_NAME = /\bconsola\b|console|playstation\s*5\s*(slim|pro|digital)|ps5\s*(slim|pro|digital)|switch\s*(2|oled|lite)\b|xbox series [xs]\b/i;
const GAME_GEAR = /\bjuego\b|videojuego|\bcontrol(es)?\b|\bmando\b|dualsense|joy-?con|volante|headset/i;

export function clean(items) {
  const out = [];
  for (const p0 of items) {
    if (!p0 || !p0.name || !p0.price) continue;
    const p = { ...p0 };
    // Solo productos nuevos (Sycom publica "Open Box"; algunas tiendas, exhibición o reacondicionados).
    if (NOT_NEW.test(p.name)) continue;
    // Muebles y racks para TV y asadores de gas: no son tecnología (las tiendas los ponen en Televisores o Aires).
    if (FURNITURE_TV.test(deaccent(p.name)) || /\basador\b|\b(parrilla|grill)\s+(a|de)\s+gas\b/i.test(p.name)) continue;
    // Motos (fuera del catálogo): Curacao publica las AKT sin decir "moto" en el nombre, pero sí en la dirección.
    if (/\bmotocicleta|cuatrimoto/i.test(`${p.name} ${p.url}`) || /^(akt|bajaj|haojue|italika|dayun|serpento|tvs motor)$/i.test(String(p.brand || '').trim())) continue;
    // Sillas de bar o comedor y portabebés ("Cargador Embrace": carrier) no son tecnología ni muebles de oficina.
    if (/\bsilla(s)?\s+(de\s+)?(bar|comedor|plegable de playa)\b|\btaburete\b|\bbanco\s+de\s+bar\b|portabeb|\bembrace\b.*\bknit\b/i.test(deaccent(p.name))) continue;
    // Celulares de Lady Lee: "NOTE 17 6256 GB" es 6 GB de RAM + 256 GB; "A07 4RAM 128GB" es 4 GB de RAM.
    if (['celulares', 'tablets'].includes(p.cat) || /\bcelular\b/i.test(p.name)) {
      p.name = p.name.replace(/\b(2|3|4|6|8|12|16)(32|64|128|256|512)\s?GB\b/i, '$1GB + $2GB').replace(/\b(\d{1,2})\s?RAM\b/i, '$1GB RAM')
        // Acosa: "Celular Samsung A56 6.7 256GB-12GB Verde" (pantalla y capacidades pegadas).
        .replace(/\s\d\.\d{1,2}(?:\s?(?:"|”|''|pulgadas|pulg))?(?=\s)/i, '').replace(/(\d+\s?GB)-(\d+\s?GB)/i, '$1 $2');
    }
    p.name = expandColorCode(p);
    const name = deaccent(p.name);
    // Precios marcador (99999, 999999…) que algunas tiendas usan para productos no a la venta.
    if (/^9{5,}(\.0+)?$/.test(String(p.price))) continue;
    // Covers, bases, discos y otros accesorios que vienen dentro de "consolas".
    if (p.cat === 'consolas' && (/\b(cover|covers|carcasa|tapa|faceplate|placa|skin|funda|estuche|soporte|base|estaci[oó]n|dock|cargador|cable|ssd|memoria|disco duro|lector|ventilador|enfriador|c[aá]mara|vr ?2|volante|mochila|maleta)\b/i.test(name) || p.price < 3000)) p.cat = 'videojuegos';
    // Juegos y controles que vienen dentro de "consolas".
    if (p.cat === 'consolas' && !/\bconsola\b/i.test(name) && (GAME_GEAR.test(name) || (p.price < 4000 && !CONSOLE_NAME.test(name)))) p.cat = 'videojuegos';
    // Baterías portátiles y power banks que algunas tiendas ponen en celulares o audio.
    if (['celulares', 'tablets', 'audio', 'audifonos', 'smartwatches'].includes(p.cat) && /^\s*(bater[ií]a|power ?bank|cargador)\b/i.test(name)) p.cat = 'accesorios';
    // Lo que no es de la categoría donde la tienda lo puso no se pierde: pasa a la categoría que dice su nombre
    // (un mouse dentro de "laptops" va a "Mouse, teclados y webcams") o, si no tiene una, a "Otros".
    // El tipo de producto con que empieza el nombre manda sobre la sección donde la tienda lo puso
    // ("Mouse gamer" en Accesorios Gaming, "Disco duro externo para PS5" en Juegos, "Cable HDMI" en Televisores).
    const type = typeFromName(p.name);
    if (type) p.cat = type;
    // "Otros" que manda la tienda (secciones de tecnología y electro sin categoría propia): se reclasifica por nombre.
    else if (p.cat === 'otros') p.cat = catFromName(p.name) || 'otros';
    const elsewhere = () => { const c = typeFromName(p.name) || catFromName(p.name); return c && c !== p.cat ? c : 'otros'; };
    // Accesorios: los cargadores y cables se quedan; el resto (fundas, micas, mouse…) va a su categoría o a "Otros".
    if (p.cat === 'accesorios') {
      if (!CHARGER_RE.test(name) || /funda|estuche|protector|mica|vidrio|case\b|soporte|holder/i.test(name)) p.cat = elsewhere();
    } else if (!PRECISE_CATS.has(p.cat) && ACCESSORY_RE.test(name)) {
      if (['celulares', 'tablets', 'laptops', 'smartwatches'].includes(p.cat) && CHARGER_RE.test(name) && !/funda|estuche|protector|mica|vidrio|case\b/i.test(name)) p.cat = 'accesorios';
      else p.cat = elsewhere();
    }
    if (DROP_BY_CAT[p.cat]?.test(name)) p.cat = elsewhere();
    // Combos de dos productos (estufa + lavadora, etc.) no se comparan con un producto suelto.
    if (/\bcombo\b/i.test(name) && /\+/.test(name) && !['consolas', 'perifericos'].includes(p.cat)) p.cat = 'otros';
    // Más barato que lo normal en su categoría: casi siempre es un accesorio de ese producto.
    if (p.price < minPrice(p.cat)) p.cat = elsewhere();
    // Motos: fuera del catálogo (no son tecnología ni electrodomésticos).
    if (p.cat === 'motos') continue;
    if (p.price < minPrice(p.cat)) continue;
    // "Otros" es solo tecnología y electrodomésticos: lo que no se enchufa ni lleva batería no entra.
    if (p.cat === 'otros' && NON_TECH_RE.test(name)) continue;
    let brand = titleBrand(p.brand);
    const nb = brandFromName(p.name);
    if (nb && (!brand || (!deaccent(p.name).toLowerCase().includes(deaccent(brand).toLowerCase()) && brandKey(nb) !== brandKey(brand)))) brand = titleBrand(nb);
    // Consolas, juegos y controles: la marca sale de la plataforma si la tienda no la dice.
    if (!brand && ['consolas', 'videojuegos'].includes(p.cat)) brand = /switch|nintendo|joy-?con|amiibo/i.test(name) ? 'Nintendo' : /ps5|ps4|playstation|dualsense|dualshock/i.test(name) ? 'Sony' : /xbox/i.test(name) ? 'Xbox' : '';
    if (!brand) {
      const first = String(p.name).split(/\s+/).find((w) => /^[A-Z][A-Za-z]+$/.test(w) && w.length > 2 && !/^(Cama|Colchon|Colchón|Televisor|Refrigeradora|Lavadora|Estufa|Aire|Bocina|Horno|Microondas|Freidora|Celular|Laptop|Tablet|Consola|Secadora|Congelador|Minicomponente|Individual|Matrimonial|Queen|King|Juego|Control|Cargador|Cable|Monitor|Impresora|Licuadora|Cafetera|Batidora|Motocicleta|Moto|Reloj|Smartwatch|Audifonos|Audífonos|Parlante|Switch|Xbox|Memoria|Adaptador|Power|Joycon|JoyCon|Choose|Pack|Bundle|Edition|Edicion|Edición|Mouse|Teclado|Webcam|Router|Extensor|Disco|Tarjeta|Fuente|Procesador|Silla|Escritorio|Camara|Cámara|Kit|Combo|Docking|Access|Drone|Dron|Inalambrico|Inalámbrico|Alambrico|Alámbrico|Usb|Gamer|Gaming)$/i.test(w));
      brand = first && p.cat !== 'videojuegos' ? titleBrand(first) : '';
    }
    const models = modelCandidates(p);
    out.push({ ...p, brand, bk: brandKey(brand), models, cs: SURTIDO.test(p.name) ? [] : colorSet(p.name), xk: exactKey(p.name, brand), uk: UNICOMER.has(p.store) && p.sku ? String(p.sku) : '', cores: cores(models), barcode: (p.barcode || '').replace(/^0+/, ''), gk: p.cat === 'videojuegos' ? gameKey(p.name) : '', ck: p.cat === 'consolas' ? consoleKey(p.name) : '', nk: ['celulares', 'tablets'].includes(p.cat) ? phoneKey(p.name, brand, p.cat) : '', sk: shortKey(p.cat, brand, p.name), tk: p.cat === 'televisores' ? tvKey(p.name, p.model, brand) : '' });
  }
  return out;
}

// Televisores LG que unas tiendas escriben con el código completo (65QNED73ASA) y otras solo con la serie
// ("TV LG QNED 65 … 73A"): pulgadas + línea + serie.
export function tvKey(name, model, brand) {
  if (brandKey(brand) !== 'lg') return '';
  const s = `${model || ''} ${name}`.toUpperCase().replace(/[\/|,]/g, ' ');
  const code = s.match(/\b(\d{2})(QNED|NANO|OLED[A-Z]?\d?)(\d{2})([A-Z])/);
  const tech = code?.[2]?.replace(/^OLED.*/, 'OLED') || (s.match(/\bQNED\b|\bNANO ?CELL\b|\bNANO\b|\bOLED\b/)?.[0] || '').replace(/\s|CELL/g, '');
  const inch = code?.[1] || (s.match(/(\d{2})\s?(?:"|”|''|PULGADAS|PULG\b)/) || s.match(/\b(?:TV|TELEVISOR|PANTALLA)\D{0,25}?\b(\d{2})\b/) || [])[1];
  const series = code ? code[3] + code[4] : (s.match(/\b(\d{2}[A-Z])\b/) || [])[1];
  return tech && inch && series ? `lg|${inch}|${tech}|${series}` : '';
}

// Mismo producto de computación o accesorio: categoría + marca + modelo corto + color principal.
function shortKey(cat, brand, name) {
  if (!SHORT_MODEL_CATS.has(cat) || !brand) return '';
  const m = shortModel(name);
  return m ? `${cat}|${brandKey(brand)}|${m}|${String(SURTIDO.test(name) ? '' : colorOfText(name))}` : '';
}

// Extensión válida de un código incompleto: color o región (JBLSB580 → JBLSB580BLKAM), dígito de revisión
// (LMA78113CBAB → LMA78113CBAB0) o sufijo corto tipo A01X.
const EXT_OK = (x) => /^[A-Z]{1,6}$/.test(x) || /^\d{1,2}$/.test(x) || /^[A-Z]\d{1,3}[A-Z]?$/.test(x);

// Códigos de modelo escritos en la descripción (primeras líneas) o en el nombre de archivo de las fotos.
const fileWords = (u) => String(u || '').split('?')[0].split('/').pop().replace(/\.\w+$/, '').replace(/[-_]/g, ' ');
export function modelHints(p) {
  const text = `${String(p.desc || '').slice(0, 500)} ${[p.img, ...(p.alts || [])].map(fileWords).join(' ')}`;
  return cores(modelCandidates({ name: text }));
}

// Nombre uniforme: el primero que se pueda armar con la estructura de la categoría; si no, el original limpio.
function bestName(ps) {
  const brand = ps.find((p) => p.brand)?.brand || '';
  let fallback = '';
  for (const p of ps) {
    const d = displayName(p.name, p.cat, brand).replace(/(\d)\s?PRO\s?MAX\b/gi, '$1 Pro Max').replace(/(\d)(PRO|MAX|PLUS|ULTRA)\b/gi, (m, a, b) => `${a} ${b[0]}${b.slice(1).toLowerCase()}`);
    if (d.includes(' · ') || /^(Televisor|Aire acondicionado|Refrigeradora|Congelador|Frigobar|Lavadora|Secadora|Centro de lavado|Laptop) /.test(d)) return d;
    fallback ||= d;
  }
  return fallback;
}

// El nombre armado ("Televisor LG 55\" QNED 4K Smart") es igual para modelos distintos (55QNED70B, 55QNED82A):
// en esas categorías se le agrega el modelo para que no parezcan repetidos.
// Celulares, tablets y laptops: si el nombre armado no dice el color pero las tiendas que lo venden coinciden en uno
// ("Awesome Lilac" en Curacao, "Violeta" en Acosa), se agrega; así entra al selector de colores de su modelo.
function withColor(name, ps) {
  if (!VARIANT_CATS.has(ps[0].cat) || colorSet(name).length) return name;
  const sets = ps.map((p) => p.cs || []).filter((c) => c.length);
  if (!sets.length || new Set(sets.map((c) => c.join('/'))).size > 1 || sets[0].length !== 1) return name;
  const shown = ps.map((p) => colorOfText(p.name)).find(Boolean) || sets[0][0];
  return `${name} · ${shown}`;
}
const MODEL_IN_NAME = new Set(['televisores', 'refrigeradoras', 'lavadoras', 'aires', 'laptops', 'monitores', 'microondas', 'estufas']);
function withModel(name, model, cat) {
  if (!MODEL_IN_NAME.has(cat) || !model || model.length < 5) return name;
  const plain = (x) => String(x).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return plain(name).includes(plain(model)) ? name : `${name} · ${model}`;
}

const IMG_RANK = ['jetstereo', 'walmart', 'elektra', 'curacao', 'radioshack', 'tropigas', 'ladylee', 'gallo', 'acosa', 'sycom', 'gamestation', 'diunsa', 'icell', 'arista', 'ioffice', 'kalea'];

// ---- Fotos ----
// Color que dice el nombre (o el archivo de la foto) de una oferta: "Negro", "Azul"… o '' si no dice.
// "Surtido"/"vari" (color a elegir en la tienda) cuenta como que no dice.
const SURTIDO = /\b(surtido|surtida|vari|variado|assorted|varios colores)\b/i;
// "red" (Cable de red), "bk" y "wh" son demasiado ambiguos sueltos en un nombre o en un archivo.
const AMBIGUOUS_COLOR = new Set(['red', 'bk', 'wh']);
// Colores que dice un nombre, para no juntar en una tarjeta el negro de una tienda con el violeta de otra.
// Abreviaturas de tienda (Diunsa "/BLU", "/SILV", "/PURP") y nombres equivalentes se llevan a un mismo grupo;
// "Titanio" o "Cósmico" son materiales o adjetivos ("Titanium Black", "Cosmic Orange"), no el color.
const COLOR_ABBR = { blu: 'azul', sil: 'plata', silv: 'plata', gy: 'gris', purp: 'morado', orang: 'naranja', grn: 'verde', pnk: 'rosado' };
const SAME_COLOR = { Grafito: 'Gris', Medianoche: 'Negro', 'Blanco estelar': 'Blanco', Crema: 'Beige', Arena: 'Beige', Aqua: 'Celeste', Turquesa: 'Celeste', Fucsia: 'Rosado', Coral: 'Rosado',
  Violeta: 'Morado', Lila: 'Morado', Lavanda: 'Morado', Menta: 'Verde', Jade: 'Verde', Oliva: 'Verde', 'Verde salvia': 'Verde', 'Verde azulado': 'Verde',
  Zafiro: 'Azul', 'Índigo': 'Azul', 'Azul cobalto': 'Azul', 'Azul marino': 'Azul', Champagne: 'Dorado', Bronce: 'Café', Cobre: 'Café', Vino: 'Rojo', 'Rojo volcánico': 'Rojo', Sterling: 'Plata' };
const NOT_A_COLOR = new Set(['Titanio', 'Cósmico', 'Galáctico', 'Neón', 'Camuflaje', 'Acero inoxidable']);
export function colorSet(text) {
  const out = new Set();
  // Los códigos de modelo (WH-CH520, SM-A576B, BL0876-0WDLA) no dicen color: se quitan antes de leer.
  const clean = String(text || '').replace(/\b[a-z]{1,4}-?[a-z]*\d[\w-]*/gi, ' ');
  for (let t of colorToks(clean.replace(/[_/-]+/g, ' ')).split(/[^a-z0-9]+/)) {
    t = COLOR_ABBR[t] || t;
    const c = COLOR_NAMES[t];
    if (c && !NOT_A_COLOR.has(c)) out.add(SAME_COLOR[c] || c);
  }
  return [...out];
}
export const colorOfText = (text) => {
  for (const t of colorToks(String(text || '').replace(/[_-]+/g, ' ')).split(/[^a-z0-9]+/)) if (COLOR_NAMES[t] && !AMBIGUOUS_COLOR.has(t)) return COLOR_NAMES[t];
  return '';
};
const mainColor = (c) => String(c || '').split(' / ')[0];
// Galería de un producto: las fotos de UNA tienda (su foto principal y sus fotos extra), así no se repite la misma foto
// que publican varias tiendas con otro nombre de archivo. Si el producto es de un color, se usa la tienda cuyo nombre
// dice ese color, y se quitan las fotos cuyo archivo dice otro color. Devuelve { g: galería, ii: candidatas para la
// miniatura (la galería primero y después la foto principal de las demás tiendas, por si la primera no descarga) }.
export function pickPics(ps, color = '') {
  const want = mainColor(color);
  const fileColor = (u) => colorOfText(decodeURIComponent(String(u).split('/').pop().split('?')[0]).replace(/\.\w+$/, ''));
  const okPic = (u) => !want || !fileColor(u) || fileColor(u) === want;
  const rank = (p) => {
    const c = SURTIDO.test(p.name) ? '' : colorOfText(p.name);
    // Primero las ofertas del color correcto, después las que no dicen color y al final las de otro color.
    const colorScore = !want ? 0 : c === want ? 0 : !c ? 1 : 2;
    return colorScore * 100 + (SURTIDO.test(p.name) ? 50 : 0) + Math.max(0, IMG_RANK.indexOf(p.store));
  };
  const byImg = [...ps].filter((p) => p.img).sort((a, b) => rank(a) - rank(b));
  const first = byImg.find((p) => okPic(p.img)) || byImg[0];
  if (!first) return { g: [], ii: [] };
  const g = [...new Set([first.img, ...(first.alts || [])].filter((u) => u && (u === first.img || okPic(u))))].slice(0, 8);
  const ii = [...new Set([...g, ...byImg.filter((p) => p !== first && okPic(p.img)).map((p) => p.img)])].slice(0, 8);
  return { g, ii };
}

export function group(items) {
  const parent = items.map((_, i) => i);
  const members = items.map((_, i) => [i]);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  // Solo se unen dos grupos si ningún par de productos entre ellos tiene señales en contra.
  const union = (x, y) => {
    const rx = find(x), ry = find(y);
    if (rx === ry) return false;
    for (const i of members[rx]) for (const j of members[ry]) if (conflict(items[i], items[j])) return false;
    parent[rx] = ry; members[ry].push(...members[rx]); members[rx] = [];
    return true;
  };
  const byCat = {};
  items.forEach((p, i) => (byCat[p.cat] ||= []).push(i));
  for (const idxs of Object.values(byCat)) {
    // 1) Enlaces seguros: código de barras o núcleo de modelo idéntico.
    // Un núcleo es "incompleto" si existe otro que solo le agrega 1-2 letras (UN65U8000 vs UN65U8000F/H).
    // Productos sin un modelo que otra tienda también use: se busca el código en la descripción y en el nombre de las
    // fotos (Lady Lee: "TV LG LED 55 … UA73 – 55UA7300PSB", foto "latin-hd-t4300-un32t4300apxpa.jpg"). Solo se acepta
    // si coincide con un modelo que otra tienda sí publica en la misma categoría; el resto de las señales en contra
    // (pulgadas, capacidad, precio, marca) se revisa igual al unir.
    const owners = new Map();
    for (const i of idxs) for (const c of items[i].cores) (owners.get(c) || owners.set(c, new Set()).get(c)).add(i);
    const known = [...owners.keys()];
    for (const i of idxs) {
      const it = items[i];
      if (it.cores.some((c) => [...owners.get(c)].some((j) => j !== i))) continue;
      // La pista tiene que coincidir con el modelo de OTRA tienda (en una misma tienda, una descripción copiada de otro
      // color uniría el azul con el negro).
      const hints = modelHints(it).filter((h) => !it.cores.includes(h) && known.some((k) => [...owners.get(k)].some((j) => items[j].store !== it.store)
        && (k === h || (k.length > h.length && k.length - h.length <= 6 && k.startsWith(h) && EXT_OK(k.slice(h.length))))));
      if (hints.length) { it.cores = [...it.cores, ...hints]; it.hinted = hints; }
    }
    const all = new Set(idxs.flatMap((i) => items[i].cores));
    // Solo es ambiguo si tiene dos o más versiones completas distintas (sin contar sufijos de región).
    const exts = (c) => new Set([...all].filter((d) => d.length > c.length && d.length - c.length <= 2 && d.startsWith(c) && /^[A-Z]{1,2}$/.test(d.slice(c.length)))
      .map((d) => d.replace(REGION_SUFFIX, '')).filter((d) => d !== c));
    const incomplete = new Set([...all].filter((c) => exts(c).size >= 2));
    for (const i of idxs) items[i].full = items[i].cores.filter((c) => !incomplete.has(c));
    const buckets = {};
    for (const i of idxs) for (const c of items[i].full) (buckets[`m:${c}`] ||= []).push(i);
    for (const i of idxs) if (items[i].barcode) (buckets[`b:${items[i].barcode}`] ||= []).push(i);
    for (const i of idxs) if (items[i].gk) (buckets[`g:${items[i].gk}`] ||= []).push(i);
    for (const i of idxs) if (items[i].ck && !items[i].ck.includes('bundle?')) (buckets[`c:${items[i].ck}`] ||= []).push(i);
    for (const i of idxs) if (items[i].nk) (buckets[`n:${items[i].nk}`] ||= []).push(i);
    for (const i of idxs) if (items[i].sk) (buckets[`s:${items[i].sk}`] ||= []).push(i);
    for (const i of idxs) if (items[i].tk) (buckets[`t:${items[i].tk}`] ||= []).push(i);
    for (const i of idxs) if (items[i].uk) (buckets[`u:${items[i].uk}`] ||= []).push(i);
    for (const i of idxs) if (items[i].xk) (buckets[`x:${items[i].xk}`] ||= []).push(i);
    for (const arr of Object.values(buckets)) {
      for (let x = 0; x < arr.length; x++) for (let y = x + 1; y < arr.length; y++) {
        if (linked(items[arr[x]], items[arr[y]])) union(arr[x], arr[y]);
      }
    }
    // 2) Códigos incompletos (ej. "UN58U8000" sin la letra del año): se unen solo si
    //    existe una única versión completa posible en la misma categoría y marca.
    //    La extensión puede ser de color o región (JBLSB580 → JBLSB580BLKAM), un dígito de revisión
    //    (LMA78113CBAB → LMA78113CBAB0) o un sufijo corto tipo A01X.
    for (const i of idxs) {
      for (const c of items[i].cores) {
        if (c.length < 8) continue;
        const roots = new Set();
        for (const j of idxs) {
          if (i === j || find(i) === find(j)) continue;
          if (items[j].cores.some((d) => d.length > c.length && d.length - c.length <= 6 && d.startsWith(c) && EXT_OK(d.slice(c.length))) && !conflict(items[i], items[j])) roots.add(find(j));
        }
        // Todas las versiones completas de ese código en la categoría (si hay más de una, es ambiguo).
        const exts = new Set(idxs.filter((k) => find(k) !== find(i)).flatMap((k) => items[k].cores.filter((d) => d.length > c.length && d.length - c.length <= 6 && d.startsWith(c) && EXT_OK(d.slice(c.length))).map((d) => d.replace(REGION_SUFFIX, '').replace(/O/g, '0'))));
        const longest = [...exts].filter((d) => ![...exts].some((e) => e !== d && e.startsWith(d)));
        if (roots.size === 1 && longest.length === 1) union(i, [...roots][0]);
      }
    }
  }
  // 3) Juegos y controles: un título contiene al otro (misma plataforma) y lo que sobra no cambia el
  //    producto (editora, "videojuego"…). No se aceptan diferencias de edición, versión, color ni secuela.
  const EXTRA_BLOCK = /^(\d+|ii|iii|iv|vi|deluxe|gold|ultimate|complete|completa|goty|premium|collector|coleccionista|bundle|edge|pro|elite|slim|lite|oled|portal|chroma|negro|black|blanco|white|rojo|red|azul|blue|gris|gray|grey|verde|green|morado|purple|rosa|pink|camo|cosmic|midnight|galactic|starlight|nova|indigo|volcanic|sterling|cobalt|edicion|edition|remastered|remake|definitive|director|cut|plus|season|pass|vr|vr2|dlc|pack|digital|code|codigo|tarjeta|card|amiibo|figura)$/;
  const games = items.map((p, i) => [p, i]).filter(([p]) => p.cat === 'videojuegos' && p.gk);
  const parsed = games.map(([p, i]) => { const [plat, t] = p.gk.split('|'); return { i, plat, toks: new Set(t.split(' ')) }; });
  for (let x = 0; x < parsed.length; x++) for (let y = x + 1; y < parsed.length; y++) {
    const A = parsed[x], B = parsed[y];
    if (A.plat !== B.plat || find(A.i) === find(B.i)) continue;
    const [small, big] = A.toks.size <= B.toks.size ? [A, B] : [B, A];
    if (small.toks.size < 2 || [...small.toks].join('').length < 6) continue;
    if (![...small.toks].every((t) => big.toks.has(t))) continue;
    const extra = [...big.toks].filter((t) => !small.toks.has(t));
    if (extra.length > 3 || extra.some((t) => EXTRA_BLOCK.test(t))) continue;
    const pa = items[A.i].price, pb = items[B.i].price;
    if (Math.max(pa, pb) / Math.min(pa, pb) > 3.5) continue;
    union(A.i, B.i);
  }

  const groups = {};
  items.forEach((p, i) => (groups[find(i)] ||= []).push(p));

  return Object.values(groups).map((ps) => {
    ps.sort((a, b) => STORE_ORDER.indexOf(a.store) - STORE_ORDER.indexOf(b.store));
    const best = {};
    for (const p of ps) if (!best[p.store] || p.price < best[p.store].price) best[p.store] = p;
    const offers = Object.values(best)
      .map((p) => ({ s: p.store, k: offerKey(p), p: p.price, r: Math.max(p.regular || p.price, p.price), u: p.url, a: p.available ? 1 : 0, ...(p.plan ? { q: { ...p.plan, t: String(p.plan.t).replace(/^meses\s+/, '') } } : {}) }))
      .sort((a, b) => (b.a - a.a) || (a.p - b.p));
    // Fotos candidatas de todas las tiendas del grupo; thumbs.mjs usa la primera que funcione.
    // Se prefieren las fotos de las tiendas que suelen usar la foto oficial del color correcto; Diunsa a veces
    // repite una foto genérica o de otro modelo para todos los colores.
    const { g: gallery, ii: pics } = pickPics(ps);
    // Modelo a mostrar: el código completo más repetido entre las tiendas (sin sufijo de región).
    const freq = {};
    for (const p of ps) for (const c of new Set((p.full || p.cores).map((c) => c.replace(REGION_SUFFIX, '')))) freq[c] = (freq[c] || 0) + 1;
    const model = Object.entries(freq).sort((a, b) => (b[1] - a[1]) || (b[0].length - a[0].length))[0]?.[0] || ps.flatMap((p) => p.models)[0] || '';
    // Detalles para la ficha: la descripción más completa y la lista de características más larga.
    // Se prefiere la descripción más completa y mejor ordenada (con líneas o viñetas).
    const score = (x) => Math.min(x.d.length, 900) + 250 * Math.min(6, x.d.split('\n').length - 1);
    const descs = ps.map((p) => cleanDesc(p.desc)).sort((a, b) => score(b) - score(a));
    const desc = descs[0]?.d || '';
    const specs = [...(ps.map((p) => p.specs || []).sort((a, b) => b.length - a.length)[0] || [])].map(([k, v]) => [String(k).replace(EMOJI, '').trim(), String(v).replace(EMOJI, '').trim()]);
    for (const pr of descs.flatMap((x) => x.pairs)) if (specs.length < 18 && !specs.some(([k]) => k.toLowerCase() === pr[0].toLowerCase())) specs.push(pr);
    // Si la tienda no publica ficha, se completan con lo que dice el nombre del producto.
    if (specs.length < 4) for (const pr of nameSpecs(ps[0].name, ps[0].cat)) if (!specs.some(([k]) => k.toLowerCase() === pr[0].toLowerCase())) specs.push(pr);
    // Características cortas y concretas; las frases largas no son una característica.
    for (let i = specs.length - 1; i >= 0; i--) { const [k, v] = specs[i]; if (!k || !v || k.length > 32 || v.length > 90 || (/[.!]$/.test(v) && v.length > 40)) specs.splice(i, 1); }
    const product = {
      id: `${ps[0].store}-${ps[0].sku || ps[0].url}`.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 60),
      c: ps[0].cat, b: ps.find((p) => p.brand)?.brand || '', n: withModel(withColor(bestName(ps), ps), model, ps[0].cat), on: [...new Set(ps.map((p) => p.name.replace(/\s+/g, ' ').trim()))].join(' | ').slice(0, 180),
      m: model, i: pics[0] || '', ii: pics, o: offers,
    };
    Object.defineProperty(product, 'det', { value: { d: desc, s: specs, g: gallery }, enumerable: false });
    Object.defineProperty(product, 'members', { value: ps, enumerable: false });
    return product;
  });
}

// Orden "Más relevantes": marcas conocidas y productos que se venden en varias tiendas primero, sin que sea solo
// lo más caro, y alternando marcas para que el inicio no sea todo de una misma.
const POPULAR = {
  celulares: ['Samsung', 'Apple', 'Xiaomi', 'Honor', 'Motorola', 'Redmi', 'Tecno', 'Infinix', 'Huawei', 'Oppo'],
  tablets: ['Apple', 'Samsung', 'Lenovo', 'Xiaomi', 'Honor', 'Huawei'],
  laptops: ['HP', 'Lenovo', 'Dell', 'Apple', 'Asus', 'Acer', 'MSI'],
  monitores: ['Samsung', 'LG', 'Dell', 'HP', 'Asus', 'Lenovo', 'AOC'],
  impresoras: ['Epson', 'HP', 'Canon', 'Brother'],
  smartwatches: ['Apple', 'Samsung', 'Huawei', 'Xiaomi', 'Amazfit', 'Garmin', 'Honor'],
  televisores: ['Samsung', 'LG', 'Sony', 'TCL', 'Hisense', 'Xiaomi', 'Philips'],
  audio: ['JBL', 'Sony', 'LG', 'Samsung', 'Bose', 'Marshall', 'Ultimate Ears'],
  audifonos: ['Apple', 'Samsung', 'Sony', 'JBL', 'Beats', 'Bose', 'Xiaomi', 'Skullcandy'],
  consolas: ['Sony', 'Nintendo', 'Xbox', 'Microsoft'],
  videojuegos: ['Sony', 'Nintendo', 'Xbox', 'Microsoft'],
  refrigeradoras: ['LG', 'Samsung', 'Whirlpool', 'Mabe', 'Frigidaire', 'Electrolux', 'Indurama', 'Hisense'],
  lavadoras: ['LG', 'Samsung', 'Whirlpool', 'Mabe', 'Frigidaire', 'Electrolux'],
  estufas: ['Mabe', 'Whirlpool', 'Frigidaire', 'Electrolux', 'LG', 'Samsung', 'Indurama'],
  microondas: ['LG', 'Samsung', 'Oster', 'Panasonic', 'Whirlpool', 'Mabe', 'Black+Decker'],
  aires: ['LG', 'Samsung', 'Carrier', 'Mabe', 'Frigidaire', 'Midea', 'Daewoo', 'Hisense'],
  camas: ['Serta', 'Sealy', 'Simmons', 'Spring Air', 'Restonic', 'Therapedic'],
  freidoras: ['Ninja', 'Oster', 'Philips', 'Black+Decker', 'Cosori', 'Hamilton Beach'],
  licuadoras: ['Oster', 'Ninja', 'Nutribullet', 'Black+Decker', 'Hamilton Beach', 'Kitchenaid'],
  motos: ['Honda', 'Yamaha', 'Suzuki', 'Bajaj', 'Italika', 'Genesis'],
  accesorios: ['Apple', 'Samsung', 'Anker', 'Belkin', 'Ugreen', 'Baseus', 'Xiaomi'],
};
// En "Todo", primero lo que más se busca.
const CAT_BONUS = { celulares: 3, televisores: 2.5, laptops: 2, consolas: 2, refrigeradoras: 1.5, aires: 1.5, audifonos: 1, tablets: 1, lavadoras: 1, smartwatches: 0.5, videojuegos: -2, accesorios: -2 };
export function popularOrder(products) {
  const bySorted = {};
  for (const p of products) (bySorted[p.c] ||= []).push(p.o.length ? Math.min(...p.o.map((o) => o.p)) : 0);
  const median = Object.fromEntries(Object.entries(bySorted).map(([c, v]) => { v.sort((a, b) => a - b); return [c, v[Math.floor(v.length / 2)] || 1]; }));
  const score = (p) => {
    const list = POPULAR[p.c] || [];
    const i = list.findIndex((b) => brandKey(b) === brandKey(p.b));
    const brand = i < 0 ? 0 : 8 - Math.min(i, 6);
    const stores = Math.min(p.o.length, 6) * 2.2;
    const price = Math.min(...p.o.map((o) => o.p));
    const far = Math.abs(Math.log(price / median[p.c])); // ni lo más barato ni lo más caro de la categoría
    const avail = p.o.some((o) => o.a) ? 0 : -6;
    return brand + stores - far * 2.5 + avail + (p.i ? 0.5 : -3) + (CAT_BONUS[p.c] || 0);
  };
  const scored = products.map((p) => [p, score(p)]).sort((a, b) => b[1] - a[1]);
  // Alterna marcas: cada repetición seguida de la misma marca en la misma categoría resta puntos.
  const out = []; const seen = {};
  let pool = scored;
  while (pool.length) {
    let bestIdx = 0, bestVal = -Infinity;
    for (let i = 0; i < Math.min(pool.length, 40); i++) {
      const [p, sc] = pool[i]; const k = `${p.c}|${brandKey(p.b)}`;
      const v = sc - (seen[k] || 0) * 1.6;
      if (v > bestVal) { bestVal = v; bestIdx = i; }
    }
    const [p] = pool.splice(bestIdx, 1)[0];
    const k = `${p.c}|${brandKey(p.b)}`; seen[k] = (seen[k] || 0) + 1;
    out.push(p);
  }
  return out;
}

// Productos distintos con el mismo nombre (Diunsa recorta el nombre a 40 letras: cuatro licuadoras Oster "2 velocidades
// jarra de v"): se agrega lo que los distingue, primero el modelo, después el color y si no, las palabras que solo tiene
// ese producto en el nombre que publica la tienda.
const titleWord = (w) => (/\d/.test(w) || w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase());
export function disambiguateNames(products) {
  const by = new Map();
  for (const p of products) { const k = `${p.c}|${p.n.toLowerCase()}`; (by.get(k) || by.set(k, []).get(k)).push(p); }
  for (let ps of by.values()) {
    // Los colores de una familia ya se distinguen en el selector: solo se cambian los productos sueltos.
    ps = ps.filter((p) => !p.v);
    if (ps.length < 2) continue;
    const has = (p, x) => deaccent(p.n).toLowerCase().includes(deaccent(x).toLowerCase());
    const models = ps.map((p) => p.m || '');
    if (models.every((m) => m) && new Set(models).size === ps.length) {
      for (const p of ps) if (!has(p, p.m)) p.n = `${p.n} · ${p.m}`;
      continue;
    }
    // Palabras del nombre que publica la tienda, de las primeras líneas de la descripción y de las características.
    const text = (p) => `${p.on || ''} ${String(p.det?.d || '').slice(0, 300)} ${(p.det?.s || []).slice(0, 8).map(([, v]) => v).join(' ')}`;
    const words = (p) => new Set(deaccent(text(p)).toLowerCase().split(/[^a-z0-9+.]+/).filter((w) => w.length > 1 && !/^[.+]+$/.test(w)));
    const ws = ps.map(words);
    ps.forEach((p, i) => {
      if (p.cl) return;
      const color = colorSet(p.on)[0];
      const others = ps.filter((_, j) => j !== i);
      if (color && others.every((q) => !colorSet(q.on).includes(color))) { if (!has(p, color)) p.n = `${p.n} · ${color}`; return; }
      if (p.m && others.every((q) => q.m !== p.m)) { if (!has(p, p.m)) p.n = `${p.n} · ${p.m}`; return; }
      // Se prefieren palabras con números (potencias, medidas, modelos): "300W", "IPX4".
      const own = [...ws[i]].filter((w) => ws.every((o, j) => j === i || !o.has(w)) && !/^(de|del|la|el|los|las|con|para|por|y|en|un|una|que|su|tu|al)$/.test(w) && !has(p, w))
        .sort((a, b) => (/\d/.test(b) - /\d/.test(a))).slice(0, 2);
      if (own.length) p.n = `${p.n} · ${own.map(titleWord).join(' ')}`;
    });
  }
}

export function buildCatalog(rawByStore, status) {
  const all = clean(Object.values(rawByStore).flat().filter((p) => !p.skip));
  const used = new Set(all.map((p) => p.cat));
  const products = popularOrder(group(all));
  // Familias: mismo nombre salvo el color (y, en celulares, tablets y laptops, salvo la capacidad).
  // Cada combinación color+capacidad aparece una sola vez y los precios deben ser parecidos.
  const fam = {};
  const merged = new Set();
  for (const p of products) {
    const f = VARIANT_CATS.has(p.c) ? variantFamily(p) : { ...colorFamily(p), cap: '', storage: 0, ram: 0 };
    // Computación y accesorios: los colores de un mismo modelo corto (M170 Negro, Azul, Rojo) son una sola tarjeta
    // aunque cada tienda escriba el nombre distinto.
    const sm = SHORT_MODEL_CATS.has(p.c) && p.b && shortModel(p.n);
    if (sm) f.key = `${p.c}|${brandKey(p.b)}|${sm}`;
    if (f.color || f.cap) (fam[f.key] ||= []).push([p, f]);
  }
  for (const [key, list0] of Object.entries(fam)) {
    let list = list0;
    // Si unos integrantes dicen la capacidad y otros no, se agrupan solo los que la dicen.
    if (list.some(([, f]) => f.cap) && list.some(([, f]) => !f.cap)) list = list.filter(([, f]) => f.cap);
    // Misma capacidad y color repetidos (tiendas que no dicen la RAM o el color): se queda el más barato.
    // Si son de tiendas distintas, las ofertas del otro se suman al que se queda (así no queda una tarjeta suelta).
    const best = new Map();
    for (const e of list) {
      // Las capacidades que dice el nombre (64GB, 8GB…) también cuentan: dos memorias de distinta capacidad no se juntan.
      const k = `${e[1].storage}|${e[1].color}|${gbSig(e[0].n)}`; const price = Math.min(...e[0].o.map((o) => o.p));
      const cur = best.get(k);
      if (!cur) { best.set(k, [e, price]); continue; }
      const [keep, drop] = price < cur[1] ? [e, cur[0]] : [cur[0], e];
      const st = new Set(keep[0].o.map((o) => o.s));
      if (drop[0].o.every((o) => !st.has(o.s))) { keep[0].o.push(...drop[0].o); keep[0].o.sort((a, b) => a.p - b.p); merged.add(drop[0]); }
      best.set(k, [keep, Math.min(price, cur[1])]);
    }
    list = [...best.values()].map(([e]) => e);
    // Un integrante sin color, cuando otro de la misma capacidad y de la misma tienda sí lo dice, es casi siempre el mismo
    // producto y se descarta. Si es de otra tienda (Walmart vende "iPhone 17 Pro 256 GB" sin color), se queda en la familia
    // como "Color a elegir" para que todo el modelo aparezca en una sola tarjeta.
    const storesOf = (p) => new Set(p.o.map((o) => o.s));
    list = list.filter(([p, f]) => f.color || !list.some(([q, g]) => g.color && g.storage === f.storage && [...storesOf(p)].some((s) => storesOf(q).has(s))));
    if (list.some(([, f]) => f.color)) for (const e of list) if (!e[1].color) e[1] = { ...e[1], color: 'Color a elegir' };
    if (list.length < 2) continue;
    // Si quedan dos integrantes con el mismo color y capacidad (difieren en algo que el nombre no deja leer), no es una
    // familia segura: cada uno queda en su propia tarjeta.
    if (new Set(list.map(([, f]) => `${f.cap}|${f.color}`)).size < list.length) continue;
    const withCap = list.every(([, f]) => f.cap);
    const prices = list.map(([p]) => Math.min(...p.o.map((o) => o.p)));
    // Con modelo corto (M170, K380S) es seguro que es el mismo producto: se acepta más diferencia de precio entre tiendas.
    const sameModel = SHORT_MODEL_CATS.has(list[0][0].c) && key.split('|').length === 3;
    if (Math.max(...prices) / Math.min(...prices) > (withCap ? 3 : sameModel ? 2.5 : 1.3)) continue;
    const v = createHash('sha1').update(key).digest('hex').slice(0, 10);
    for (const [p, f] of list) { p.v = v; p.cl = f.color; if (f.cap) { p.cp = f.cap; p.cs = f.storage * 1000 + f.ram; } }
    // Fotos del color de cada integrante: al cambiar de color en la tarjeta, la foto tiene que ser de ese color.
    for (const [p] of list) {
      if (!p.members || !p.cl || p.cl === 'Color a elegir') continue;
      const { g, ii } = pickPics(p.members, p.cl);
      if (ii.length) { p.det.g = g; p.ii = ii; p.i = ii[0]; }
    }
    // Dos colores con la misma foto principal (una tienda repite la foto de un color para todos): el que tenga otra
    // foto propia la usa primero.
    const usedBy = new Map();
    for (const [p] of list) if (p.i) (usedBy.get(p.i) || usedBy.set(p.i, []).get(p.i)).push(p);
    for (const ps of usedBy.values()) {
      if (new Set(ps.map((p) => p.cl)).size < 2) continue;
      for (const p of ps.slice(1)) {
        const alt = p.ii.find((u) => !usedBy.has(u));
        if (alt) { p.ii = [alt, ...p.ii.filter((u) => u !== alt)]; p.i = alt; p.det.g = [alt, ...p.det.g.filter((u) => u !== alt)]; }
      }
    }
  }
  disambiguateNames(products);
  // Cada oferta necesita un código único (historial, alertas, enlaces). Algunas tiendas repiten el mismo código en
  // páginas distintas (La Curacao: varios juegos de sábanas con el mismo número): la repetida usa la huella de su URL.
  const keys = new Set();
  for (const p of products) for (const o of p.o) {
    if (keys.has(o.k)) o.k = `${o.s}:u${createHash('sha1').update(String(o.u)).digest('hex').slice(0, 10)}`;
    keys.add(o.k);
  }
  return {
    updated: new Date().toISOString(),
    stores: Object.fromEntries(Object.entries(STORES).map(([id, s]) => [id, {
      name: s.name, site: s.site, count: all.filter((p) => p.store === id).length, ...(s.minor ? { minor: true } : {}),
      ok: status[id]?.ok ?? false, manual: !!status[id]?.manual, updated: status[id]?.updated || null, note: status[id]?.note || '',
    }])),
    categories: CATEGORIES.filter((c) => used.has(c.id)).map(({ id, name, group }) => ({ id, name, group })),
    products: merged.size ? products.filter((p) => !merged.has(p)) : products,
  };
}

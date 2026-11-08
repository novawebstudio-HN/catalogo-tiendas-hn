// Captura desde la Mac de las tiendas que rechazan consultas desde servidores en la nube (GitHub) pero no piden
// ninguna verificación: La Curacao y RadioShack (Unicomer) responden "406" a GitHub desde noviembre de 2026.
// Lee su mapa de productos y sus páginas públicas a ritmo pausado (ver stores/unicomer.mjs) y guarda
// data/manual/<tienda>.json, que la actualización en GitHub usa cuando la consulta directa falla.
// Uso: node src/capture-node.mjs [curacao] [radioshack]   (sin argumentos = ambas)
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { scrapeCuracao } from './stores/curacao.mjs';
import { scrapeRadioShack } from './stores/radioshack.mjs';

const TARGETS = { curacao: scrapeCuracao, radioshack: scrapeRadioShack };
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const politeFetch = (url, opts = {}) => fetch(url, { ...opts, headers: { 'User-Agent': UA, 'Accept-Language': 'es-HN,es;q=0.9', ...(opts.headers || {}) }, signal: AbortSignal.timeout(30000) });
const readJson = async (p, f) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return f; } };

const wanted = process.argv.slice(2).filter((a) => TARGETS[a]);
const ids = wanted.length ? wanted : Object.keys(TARGETS);
await mkdir('data/manual', { recursive: true });
const results = await Promise.all(ids.map(async (id) => {
  const prev = (await readJson(`data/manual/${id}.json`, null))?.items || await readJson(`data/raw/${id}.json`, []);
  try {
    const items = await TARGETS[id]({ fetch: politeFetch, prev });
    await writeFile(`data/manual/${id}.json`, JSON.stringify({ captured: new Date().toISOString(), source: 'mac', items }));
    const n = items.filter((p) => !p.skip).length;
    console.log(`${id}: ${n} productos guardados en data/manual/${id}.json`);
    return `${id}: ${n} productos`;
  } catch (e) { console.error(`${id}: ${e.message}`); return `${id}: error: ${e.message}`; }
}));
const prevSummary = await readFile('/tmp/vitrina-captura-resumen.txt', 'utf8').catch(() => '');
await writeFile('/tmp/vitrina-captura-resumen.txt', [prevSummary.trim(), ...results].filter(Boolean).join('\n'));
if (results.every((r) => r.includes('error'))) process.exit(1);

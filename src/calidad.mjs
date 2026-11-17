// Registro público de calidad de datos (como la rama calidad-datos de Súper Compras): estado de cada tienda, cambios
// bruscos en la cantidad de productos, precios sospechosos y productos sin foto. Se publica en /calidad/ (noindex) y
// guarda un renglón diario por tienda en data/calidad-historial.json para ver la frescura día a día.
// Uso: node src/calidad.mjs   (después de scrape y thumbs)
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const readJson = async (p, f) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return f; } };
const catalog = JSON.parse(await readFile('site/catalog.json', 'utf8'));
const status = await readJson('data/status.json', {});
const HIST = 'data/calidad-historial.json';
const hist = await readJson(HIST, { dias: {} });

const now = Date.parse(catalog.updated);
const day = new Date(now - 6 * 3600e3).toISOString().slice(0, 10); // fecha de Honduras
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const money = (v) => 'L ' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
const storeName = (id) => catalog.stores[id]?.name || id;
const fecha = (iso) => iso ? new Date(iso).toLocaleString('es-HN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Tegucigalpa' }) : '—';

// ---- Tiendas: estado, frescura y cambio en la cantidad de productos frente al día anterior registrado ----
const prevDay = Object.keys(hist.dias).filter((d) => d < day).sort().pop();
const prev = prevDay ? hist.dias[prevDay] : {};
const tiendas = Object.entries(catalog.stores).filter(([id]) => status[id]).map(([id, s]) => {
  const st = status[id];
  const horas = st.updated ? (now - Date.parse(st.updated)) / 36e5 : null;
  const antes = prev[id]?.productos;
  const cambio = antes ? (s.count - antes) / antes : 0;
  const problemas = [];
  if (!st.ok) problemas.push(`falló: ${st.error || 'sin detalle'}`);
  if (horas !== null && horas > 36) problemas.push(`datos de hace ${Math.round(horas / 24)} días`);
  if (antes && cambio < -0.3) problemas.push(`bajó de ${antes} a ${s.count} productos (${Math.round(cambio * 100)}%)`);
  return { id, nombre: s.name, ok: !!st.ok, manual: !!st.manual, actualizado: st.updated || null, horas: horas === null ? null : Math.round(horas * 10) / 10, productos: s.count, antes: antes ?? null, problemas };
});
hist.dias[day] = Object.fromEntries(tiendas.map((t) => [t.id, { ok: t.ok, productos: t.productos, actualizado: t.actualizado }]));
for (const d of Object.keys(hist.dias).sort().slice(0, -120)) delete hist.dias[d]; // 120 días

// ---- Precios sospechosos ----
// 1) Una tienda muy por debajo de las demás en el mismo producto: suele ser un producto mal agrupado o un precio mal leído.
const sospechosos = [];
for (const p of catalog.products) {
  if (p.o.length < 2) continue;
  for (const o of p.o) {
    const otros = p.o.filter((x) => x !== o).map((x) => x.p).sort((a, b) => a - b);
    const med = otros[Math.floor(otros.length / 2)];
    if (o.p < med * 0.45) sospechosos.push({ producto: p.n, categoria: p.c, tienda: o.s, precio: o.p, otras: med, url: o.u });
  }
}
sospechosos.sort((a, b) => a.precio / a.otras - b.precio / b.otras);
// 2) Bajadas de más de 60% en un día (precio anterior v el día d): posible error de la tienda o de la lectura.
const hoy = catalog.today;
const caidas = catalog.products.flatMap((p) => p.o.filter((o) => o.v && o.d >= hoy - 1 && o.p < o.v * 0.4).map((o) => ({ producto: p.n, tienda: o.s, antes: o.v, ahora: o.p, url: o.u })));
// 3) Productos sin foto, por tienda.
const sinFoto = {};
for (const p of catalog.products) if (!p.t) for (const s of new Set(p.o.map((o) => o.s))) sinFoto[s] = (sinFoto[s] || 0) + 1;

const resumen = {
  generado: catalog.updated, dia: day, productos: catalog.products.length,
  tiendas, sospechosos: sospechosos.slice(0, 50), caidas: caidas.slice(0, 50), sinFoto,
  total: { tiendasConProblemas: tiendas.filter((t) => t.problemas.length).length, sospechosos: sospechosos.length, caidas: caidas.length },
};

await writeFile(HIST, JSON.stringify(hist));
await mkdir('site/calidad', { recursive: true });
await writeFile('site/calidad/calidad.json', JSON.stringify(resumen));

const frescura = Object.keys(hist.dias).sort().slice(-14);
const html = `<!doctype html><html lang="es-HN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Calidad de datos | Vitrina HN</title><meta name="robots" content="noindex,follow"><link rel="stylesheet" href="../seo.css">
<link rel="icon" href="../favicon.svg" type="image/svg+xml"></head><body>
<header class="top"><div class="wrap bar"><a class="logo" href="../">Vitrina<span>HN</span></a><a class="cta" href="../">Abrir el comparador</a></div></header>
<main class="wrap"><p class="crumb"><a href="../">Inicio</a> › Calidad de datos</p>
<h1>Calidad de datos</h1>
<p class="lead">Registro público de lo que salió bien y mal en la última actualización (${esc(fecha(catalog.updated))}): ${catalog.products.length.toLocaleString('en-US')} productos. Datos en <a href="calidad.json">calidad.json</a>.</p>
<h2>Tiendas</h2>
<table><thead><tr><th>Tienda</th><th>Productos</th><th class="h">Día anterior</th><th>Actualizada</th><th>Problemas</th></tr></thead><tbody>
${tiendas.map((t) => `<tr${t.problemas.length ? ' class="best"' : ''}><td>${esc(t.nombre)}${t.manual ? ' <span class="s">(captura desde Honduras)</span>' : ''}</td><td class="num">${t.productos.toLocaleString('en-US')}</td><td class="num h">${t.antes ?? '—'}</td><td>${esc(fecha(t.actualizado))}</td><td>${t.problemas.length ? esc(t.problemas.join('; ')) : 'Ninguno'}</td></tr>`).join('')}
</tbody></table>
<h2>Frescura (últimos ${frescura.length} días)</h2>
<table><thead><tr><th>Tienda</th>${frescura.map((d) => `<th class="num">${d.slice(5)}</th>`).join('')}</tr></thead><tbody>
${tiendas.map((t) => `<tr><td>${esc(t.nombre)}</td>${frescura.map((d) => { const r = hist.dias[d][t.id]; return `<td class="num">${!r ? '—' : r.ok ? '✓' : '✗'}</td>`; }).join('')}</tr>`).join('')}
</tbody></table>
<h2>Precios sospechosos (${sospechosos.length})</h2>
<p class="lead">Una tienda a menos de la mitad del precio de las demás en el mismo producto. Puede ser una oferta real, un producto mal agrupado o un precio mal leído.</p>
${sospechosos.length ? `<table><thead><tr><th>Producto</th><th>Tienda</th><th>Precio</th><th class="h">Otras tiendas</th></tr></thead><tbody>${sospechosos.slice(0, 50).map((x) => `<tr><td>${esc(x.producto)}</td><td>${esc(storeName(x.tienda))}</td><td class="num"><a href="${esc(x.url)}" rel="nofollow noopener" target="_blank">${money(x.precio)}</a></td><td class="num h">${money(x.otras)}</td></tr>`).join('')}</tbody></table>` : '<p>Ninguno.</p>'}
<h2>Bajadas de más de 60% en un día (${caidas.length})</h2>
${caidas.length ? `<table><thead><tr><th>Producto</th><th>Tienda</th><th>Antes</th><th>Ahora</th></tr></thead><tbody>${caidas.slice(0, 50).map((x) => `<tr><td>${esc(x.producto)}</td><td>${esc(storeName(x.tienda))}</td><td class="num">${money(x.antes)}</td><td class="num">${money(x.ahora)}</td></tr>`).join('')}</tbody></table>` : '<p>Ninguna.</p>'}
<h2>Productos sin foto</h2>
<p>${Object.entries(sinFoto).sort((a, b) => b[1] - a[1]).map(([s, n]) => `${esc(storeName(s))}: ${n}`).join(' · ') || 'Ninguno.'}</p>
</main></body></html>`;
await writeFile('site/calidad/index.html', html);
console.log(`Calidad: ${resumen.total.tiendasConProblemas} tiendas con problemas, ${sospechosos.length} precios sospechosos, ${caidas.length} bajadas bruscas.`);

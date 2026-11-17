// Vitrina HN — envía por correo las alertas de precio.
// La llama cada hora pg_cron (ver supabase/README.md). Lee el catálogo publicado (vitrinahn.shop/catalog.json),
// compara con las alertas activas y manda un correo por persona con los productos que bajaron.
// Cada alerta se avisa una vez por cada precio nuevo más bajo: llamarla de más no repite correos.
// Si falta RESEND_API_KEY no envía nada y solo cuenta cuántos avisos habría (modo prueba).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const SITE = 'https://vitrinahn.shop';
const FROM = 'Vitrina HN <alertas@vitrinahn.shop>';
// El catálogo se lee del repo público (no de vitrinahn.shop): el sitio está detrás de Cloudflare con Bot Fight Mode,
// que puede desafiar a servidores como este.
const CATALOG = 'https://raw.githubusercontent.com/novawebstudio-HN/vitrinahn-web/main/catalog.json';

type Offer = { s: string; k?: string; p: number; a?: number | boolean };
type Product = { id: string; n: string; o: Offer[] };

const fmt = (n: number) => 'L ' + Math.round(n).toLocaleString('en-US');
const esc = (s: string) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

Deno.serve(async () => {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  // No más de una corrida cada 10 minutos, aunque alguien la llame de más.
  const { data: last } = await db.from('alertas_corridas').select('ts').order('ts', { ascending: false }).limit(1);
  if (last?.[0] && Date.now() - new Date(last[0].ts).getTime() < 10 * 60e3) return Response.json({ omitida: true });
  await db.from('alertas_corridas').insert({});

  const cat = await fetch(`${CATALOG}?${Date.now()}`).then((r) => r.json());
  const stores: Record<string, { name: string }> = cat.stores || {};
  const byOffer = new Map<string, Product>();
  for (const p of cat.products as Product[]) { byOffer.set(p.id, p); for (const o of p.o) if (o.k) byOffer.set(o.k, p); }

  const { data: alertas, error } = await db.from('alertas').select('*').eq('activa', true);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const porPersona = new Map<string, { a: any; p: Product; best: Offer }[]>();
  for (const a of alertas || []) {
    const p = byOffer.get(a.producto);
    if (!p) continue;
    const av = p.o.filter((o) => o.a);
    const best = (av.length ? av : []).sort((x, y) => x.p - y.p)[0];
    if (!best) continue;
    const meta = a.precio_objetivo ?? Math.min(a.precio_ref * 0.98, a.precio_ref - 50);
    if (best.p > meta) continue;
    if (a.precio_avisado != null && best.p >= a.precio_avisado - 1) continue; // ya se avisó este precio
    (porPersona.get(a.user_id) || porPersona.set(a.user_id, []).get(a.user_id)!).push({ a, p, best });
  }

  const key = Deno.env.get('RESEND_API_KEY');
  let enviados = 0, avisos = 0;
  for (const [uid, items] of porPersona) {
    avisos += items.length;
    if (!key) continue;
    const { data: u } = await db.auth.admin.getUserById(uid);
    const email = u?.user?.email;
    if (!email) continue;
    const rows = items.map(({ a, p, best }) => {
      const link = `${SITE}/#p/${encodeURIComponent(a.producto)}`;
      const ahorro = a.precio_ref - best.p;
      return `<tr><td style="padding:12px 0;border-bottom:1px solid #E6EAEE"><a href="${link}" style="color:#141B23;font-weight:600;text-decoration:none">${esc(p.n)}</a><br>
        <span style="font-size:22px;font-weight:800;color:#141B23">${fmt(best.p)}</span>
        <span style="color:#5D6873"> en ${esc(stores[best.s]?.name || best.s)}</span><br>
        <span style="color:#0F7A4B;font-weight:600">${ahorro > 0 ? `Bajó ${fmt(ahorro)} desde que creaste la alerta (${fmt(a.precio_ref)})` : 'Llegó a tu precio'}</span></td></tr>`;
    }).join('');
    const subject = items.length === 1 ? `Bajó de precio: ${items[0].p.n.slice(0, 70)}` : `${items.length} productos que sigues bajaron de precio`;
    const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#141B23">
      <p style="font-size:18px;font-weight:800;margin:0 0 4px">Vitrina <span style="color:#059669">HN</span></p>
      <p style="margin:0 0 8px;color:#5D6873">Un producto que sigues bajó de precio.</p>
      <table width="100%" cellspacing="0" cellpadding="0">${rows}</table>
      <p style="font-size:13px;color:#8A949E;margin-top:18px">Precios referenciales: el válido es el que muestra la tienda al comprar.
      Para cambiar o quitar tus alertas entra a <a href="${SITE}/#alertas" style="color:#059669">vitrinahn.shop/#alertas</a>.</p></div>`;
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [email], subject, html }),
    });
    if (!r.ok) { console.error('Resend', r.status, await r.text()); continue; }
    enviados++;
    for (const { a, best } of items) await db.from('alertas').update({ avisado: new Date().toISOString(), precio_avisado: best.p }).eq('id', a.id);
  }
  return Response.json({ alertas: alertas?.length || 0, avisos, correos: enviados, prueba: !key });
});

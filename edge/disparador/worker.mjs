// Disparo puntual de "Actualizar catálogo" desde Cloudflare.
//
// El cron de GitHub Actions llega con retraso (a veces horas). Este Worker usa un Cron Trigger de Cloudflare, que es
// puntual al minuto, para pedirle a GitHub que arranque el workflow con `workflow_dispatch` (mismo método que
// Súper Compras). Solo dispara: no consulta ninguna tienda.
//
// - Único secreto: GITHUB_DISPATCH_TOKEN, token fine-grained con permiso "Actions: Read and write" SOLO sobre
//   novawebstudio-HN/catalogo-tiendas-hn. Se guarda con `npx wrangler secret put GITHUB_DISPATCH_TOKEN`.
// - No expone ningún endpoint: fetch() responde 404.
// - Reintenta errores transitorios de GitHub (5xx o red) hasta 3 veces; un 4xx (token inválido) no se reintenta.
// - Respaldo: el cron de GitHub sigue en el workflow; si este Worker ya disparó hace poco, esa corrida se salta.

export const OWNER = 'novawebstudio-HN';
export const REPO = 'catalogo-tiendas-hn';
export const WORKFLOW = 'actualizar.yml';
const API = `https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/dispatches`;
const MAX_ATTEMPTS = 3;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function dispatch(env, { fetchImpl = fetch, wait = sleep, retryDelayMs = 20000 } = {}) {
  const token = env && env.GITHUB_DISPATCH_TOKEN;
  if (typeof token !== 'string' || !token.trim()) throw new Error('falta_GITHUB_DISPATCH_TOKEN');
  let last = 'none';
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let res;
    try {
      res = await fetchImpl(API, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token.trim()}`,
          accept: 'application/vnd.github+json',
          'content-type': 'application/json',
          'user-agent': 'vitrinahn-disparador',
          'x-github-api-version': '2022-11-28',
        },
        // tiendas vacío = todas; "cloudflare" queda en el registro de la corrida.
        body: JSON.stringify({ ref: 'main', inputs: { tiendas: '', origen: 'cloudflare' } }),
      });
    } catch {
      last = 'network_error';
      if (attempt < MAX_ATTEMPTS) await wait(retryDelayMs);
      continue;
    }
    if (res.status === 204 || res.status === 200) return { dispatched: true, attempt, status: res.status };
    last = String(res.status);
    if (res.status < 500) break;
    if (attempt < MAX_ATTEMPTS) await wait(retryDelayMs);
  }
  throw new Error(`dispatch_failed:${last}`);
}

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(dispatch(env).then(
      (r) => console.log(JSON.stringify({ event: 'disparado', cron: controller.cron, ...r })),
      (e) => { console.error(JSON.stringify({ event: 'fallo', cron: controller.cron, error: String(e.message || e) })); throw e; },
    ));
  },
  async fetch() {
    return new Response('Not found', { status: 404 });
  },
};

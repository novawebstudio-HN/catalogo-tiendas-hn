# Disparador de Cloudflare

Arranca "Actualizar catálogo" a la hora exacta (el cron de GitHub llega tarde). Cron: `17 6,9,11 * * *` UTC =
12:17 a. m., 3:17 a. m. y 5:17 a. m. hora de Honduras (de madrugada, cuando las tiendas tienen menos visitas). Solo llama a la API de GitHub; no consulta tiendas.

## Instalar (una vez)

1. Token de GitHub: *Settings → Developer settings → Fine-grained tokens → Generate new token*.
   - Repository access: solo `novawebstudio-HN/catalogo-tiendas-hn`.
   - Permissions → Repository → **Actions: Read and write** (nada más).
2. En esta carpeta:
   ```bash
   npx wrangler login
   npx wrangler secret put GITHUB_DISPATCH_TOKEN   # pegar el token cuando lo pida
   npx wrangler deploy
   ```
3. Cloudflare → Workers → `vitrinahn-disparador` → Logs: cada disparo deja `{"event":"disparado"}`.

El plan gratis de Workers alcanza (3 ejecuciones al día). El cron de GitHub sigue como respaldo: si el Worker ya
disparó hace menos de 2 horas, la corrida programada de GitHub se salta (cuesta ~1 minuto en vez de ~10).

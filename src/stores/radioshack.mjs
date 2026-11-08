// RadioShack Honduras — plataforma Unicomer (ver unicomer.mjs): mapa de productos + página de cada producto.
import { makeUnicomerSitemap } from './unicomer.mjs';

export const scrapeRadioShack = makeUnicomerSitemap({
  id: 'radioshack', label: 'RadioShack', site: 'https://www.radioshackla.com',
  sitemap: 'https://www.radioshackla.com/media/sitemap/sitemap_rso_hn_products.xml',
});

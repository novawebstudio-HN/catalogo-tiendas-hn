// La Curacao Honduras — plataforma Unicomer (ver unicomer.mjs): mapa de productos + página de cada producto.
import { makeUnicomerSitemap } from './unicomer.mjs';

export { extractSearchResponse } from './unicomer.mjs';

export const scrapeCuracao = makeUnicomerSitemap({
  id: 'curacao', label: 'La Curacao', site: 'https://www.lacuracaonline.com',
  sitemap: 'https://www.lacuracaonline.com/media/sitemap/sitemap_lco_hn_products.xml',
});

// Tiendas de muebles de oficina en Shopify: de ellas solo se toman sillas y escritorios.
import { makeShopify } from './shopify.mjs';

export const scrapeArista = makeShopify({ id: 'arista', site: 'https://hnshop.aristaint.com', only: ['sillas'] });
export const scrapeIOffice = makeShopify({ id: 'ioffice', site: 'https://iofficehn.com', only: ['sillas'] });
export const scrapeKalea = makeShopify({ id: 'kalea', site: 'https://kalea.com.hn', only: ['sillas'] });

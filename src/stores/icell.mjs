// iCell HN — tienda de productos Apple nuevos (Tegucigalpa y San Pedro Sula), en Shopify.
import { makeShopify } from './shopify.mjs';

export const scrapeICell = makeShopify({ id: 'icell', site: 'https://icellhn.com' });

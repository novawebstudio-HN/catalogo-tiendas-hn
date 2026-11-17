// Taxonomía propia del catálogo. Cada tienda mapea sus categorías a estas claves.
// min: precio mínimo (lempiras) para que un producto cuente en esa categoría.
export const CATEGORIES = [
  { id: 'celulares', name: 'Celulares', group: 'Tecnología' },
  { id: 'laptops', name: 'Laptops', group: 'Tecnología' },
  { id: 'tablets', name: 'Tablets', group: 'Tecnología' },
  { id: 'monitores', name: 'Monitores', group: 'Tecnología' },
  { id: 'impresoras', name: 'Impresoras', group: 'Tecnología' },
  { id: 'smartwatches', name: 'Relojes inteligentes', group: 'Tecnología', min: 500 },
  { id: 'accesorios', name: 'Cargadores y cables', group: 'Tecnología', min: 100 },
  { id: 'computadoras', name: 'Computadoras de escritorio', group: 'Computación', min: 4000 },
  { id: 'perifericos', name: 'Mouse, teclados y webcams', group: 'Computación', min: 100 },
  { id: 'almacenamiento', name: 'Memorias USB, SSD y discos', group: 'Computación', min: 100 },
  { id: 'componentes', name: 'Componentes de PC', group: 'Computación', min: 100 },
  { id: 'redes', name: 'Routers y redes', group: 'Computación', min: 200 },
  { id: 'camaras', name: 'Cámaras y seguridad', group: 'Tecnología', min: 300 },
  { id: 'sillas', name: 'Sillas y escritorios', group: 'Computación', min: 800 },
  { id: 'energia', name: 'UPS y reguladores de voltaje', group: 'Computación', min: 150 },
  { id: 'televisores', name: 'Televisores', group: 'Entretenimiento' },
  { id: 'audio', name: 'Bocinas y audio', group: 'Entretenimiento', min: 300 },
  { id: 'audifonos', name: 'Audífonos', group: 'Entretenimiento', min: 150 },
  { id: 'consolas', name: 'Consolas', group: 'Entretenimiento' },
  { id: 'videojuegos', name: 'Juegos y controles', group: 'Entretenimiento', min: 300 },
  { id: 'refrigeradoras', name: 'Refrigeradoras y congeladores', group: 'Línea blanca' },
  { id: 'lavadoras', name: 'Lavadoras y secadoras', group: 'Línea blanca' },
  { id: 'estufas', name: 'Estufas', group: 'Línea blanca' },
  { id: 'microondas', name: 'Microondas', group: 'Línea blanca' },
  { id: 'aires', name: 'Aires acondicionados', group: 'Climatización' },
  { id: 'pequenos', name: 'Pequeños electrodomésticos', group: 'Hogar', min: 150 },
  { id: 'camas', name: 'Camas y colchones', group: 'Hogar' },
  { id: 'freidoras', name: 'Freidoras de aire', group: 'Hogar' },
  { id: 'licuadoras', name: 'Licuadoras y cafeteras', group: 'Hogar', min: 500 },
  // Todo lo que la tienda vende en sus secciones de tecnología, electro y hogar y no cae en una categoría de arriba:
  // no se pierde y se encuentra con la búsqueda.
  { id: 'otros', name: 'Otros de tecnología y hogar', group: 'Otros', min: 50 },
];
// Categorías nuevas que vienen de reglas precisas por tipo de producto: no pasan por el filtro de accesorios.
export const PRECISE_CATS = new Set(['computadoras', 'perifericos', 'almacenamiento', 'componentes', 'redes', 'camaras', 'sillas', 'pequenos', 'energia', 'otros']);
// Fuera del catálogo: lo que no se enchufa ni lleva batería (papelería, tinta y tóner, fundas y micas, ropa de cama,
// utensilios de cocina, mochilas, juguetes, decoración, muebles…). Solo se aplica a lo que quedó en "Otros".
export const NON_TECH_RE = /\b(motocicleta|moto|cuatrimoto|mototaxi|scooter\s+de\s+gasolina|papel|resma|cuaderno|libreta|l[aá]pi(z|ces)|lapicero|bol[ií]grafo|marcador(es)?|crayon(es)?|tijera|pegamento|folder|agenda|tinta|t[oó]ner|cartucho|cinta|cabezal|funda|estuche|mica|cobertor|skins?|case|protector\s+de\s+pantalla|vidrio\s+templado|sticker|calcoman[ií]a|llavero|mochila|maleta|bolso|bolsa|lonchera|botella|bote|vaso|taza|termo|sart[eé]n|cubiertos?|vajilla|toalla|s[aá]bana|almohada|coj[ií]n|edred[oó]n|manta|cortina|alfombra|juguete|mu[ñn]eca|peluche|figura|amiibo|rompecabezas|bicicleta|pelota|bal[oó]n|camisa|zapato|tenis|gorra|decoraci[oó]n|decorativ[oa]|adorno|maceta|orqu[ií]dea|artificial|vela|cuadro|retratera|ropero|sof[aá]|sill[oó]n|mesa|mueble|organizador|casco|caja\s+de|olla|cuchillo|tabla|recipiente|contenedor|guante|sub\b)/i;

// El orden define cómo se listan las tiendas en la página.
export const STORES = {
  jetstereo: { name: 'Jetstereo', site: 'https://www.jetstereo.com' },
  diunsa: { name: 'Diunsa', site: 'https://www.diunsa.hn' },
  curacao: { name: 'La Curacao', site: 'https://www.lacuracaonline.com/honduras' },
  elektra: { name: 'Elektra', site: 'https://www.elektra.com.hn' },
  ladylee: { name: 'Lady Lee', site: 'https://ladylee.net' },
  walmart: { name: 'Walmart', site: 'https://www.walmart.com.hn' },
  gallo: { name: 'Gallo más Gallo', site: 'https://www.elgallomasgallo.com.hn' },
  radioshack: { name: 'RadioShack', site: 'https://www.radioshackla.com/honduras' },
  tropigas: { name: 'Tropigas', site: 'https://www.almacenestropigas.com.hn/honduras' },
  acosa: { name: 'Acosa', site: 'https://acosa.com.hn' },
  gamestation: { name: 'Game Station', site: 'https://gamestation.hn' },
  sycom: { name: 'Sycom', site: 'https://www.sycomhn.com' },
  // Tiendas pequeñas o de una sola marca: sus precios salen en cada producto, pero no aparecen en el filtro "Tienda".
  icell: { name: 'iCell', site: 'https://icellhn.com', minor: true },
  arista: { name: 'Arista', site: 'https://hnshop.aristaint.com', minor: true },
  ioffice: { name: 'iOffice', site: 'https://iofficehn.com', minor: true },
  kalea: { name: 'Kalea', site: 'https://kalea.com.hn', minor: true },
};

// Filtro de alcance: solo compras grandes / reconocidas.
export const MIN_PRICE = 1000; // lempiras, salvo que la categoría diga otra cosa
export const minPrice = (cat) => CATEGORIES.find((c) => c.id === cat)?.min ?? MIN_PRICE;

// Palabras que delatan accesorios dentro de categorías grandes.
export const ACCESSORY_RE = /\b(funda|estuche|protector|mica|cable|cargador|adaptador|soporte|control remoto|forro|base para|almohada|sabana|sábana|cubre ?colch|protector de colch|repuesto|filtro|cobertor|cubierta|case|skin|correa|lapiz|lápiz|stylus|vidrio templado|tinta|cartucho|toner|tóner|casco|llanta|bateria para moto|batería para moto)\b/i;
// Lo que sí se queda en "Cargadores y cables".
export const CHARGER_RE = /\b(cargador(es)?|cable(s)?|power ?bank|bater[ií]a( (port[aá]til|externa|inal[aá]mbrica|inalam|magn[eé]tica))?|adaptador(es)?|hub|carga inal[aá]mbrica|base de carga)\b/i;

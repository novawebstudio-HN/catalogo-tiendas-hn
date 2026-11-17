// Clasificación por nombre, para productos que la tienda no pone en una categoría reconocible
// (catálogo completo de Lady Lee, electrodomésticos de Acosa, etc.). Conservadora: ante la duda, null.

const NOT = /secadora de (cabello|pelo)|de cabello|tel[eé]fono (ip|inal[aá]mbrico|fijo|de mesa|alambrico|al[aá]mbrico)|\bvoip\b|proyector|proyecci[oó]n|para (perro|gato|mascota|beb[eé]|mu[nñ]eca)|monitor de beb|inflable|colchoneta|juguete|\bjuego de (ollas|sartenes|cuchillos|vasos|platos)|de juguete|miniatura|para piscina|\bfunda\b|protector|repuesto|\bvaso\b|cuchilla|filtro|\bcover\b|\bcable\b|cargador|soporte|base para|control remoto|mochila|maleta|estuche|mica|\bskin\b|\bcase\b/i;

const RULES = [
  [/\baire acondicionado|mini ?split|\bsplit\b.*btu|\d{2}\s?k?btu/i, 'aires'],
  [/refrigerad|congelador|frigobar|\bnevera\b/i, 'refrigeradoras'],
  [/\blavadora|centro de lavado|\bsecadora\b/i, 'lavadoras'],
  [/\bestufa\b|\bcocina\b.*(gas|el[eé]ctrica|quemador|hornilla)|(gas|el[eé]ctrica|quemador|hornilla).*\bcocina\b/i, 'estufas'],
  [/microondas/i, 'microondas'],
  [/freidora/i, 'freidoras'],
  [/licuadora|cafetera|batidora|procesador de alimentos|extractor de jugo|exprimidor el|percolad|\btostador|sandwichera|waflera/i, 'licuadoras'],
  [/\bcelular|smartphone|\biphone\b|\btel[eé]fono\b/i, 'celulares'],
  [/\blaptop|notebook|\bmacbook|chromebook|port[aá]til\b.*(core|ryzen|celeron|intel|amd)/i, 'laptops'],
  [/\btablet|\bipad\b|\btableta\b|galaxy tab|redmi pad|xiaomi pad|honor pad|lenovo tab|\bmatepad/i, 'tablets'],
  // Teléfonos que la tienda nombra sin decir "celular" (Xiaomi Redmi 17 4GB + 128GB, Honor X7e…).
  [/\b(galaxy [asmz]\d|redmi(?! pad)|poco [cfmx]\d|honor (x\d|magic|play|\d{3})|moto(rola)? (g|e|edge)\d*|tecno (spark|camon|pova|pop)|infinix (hot|note|smart|zero|gt)|zte blade|oppo (a|reno)\d*|realme (c|note|gt)?\d|vivo [yvx]\d|huawei (nova|y\d|pura|mate)|pixel \d).*\d+\s?gb/i, 'celulares'],
  [/\bmonitor\b/i, 'monitores'],
  [/impresora|multifuncional/i, 'impresoras'],
  [/reloj inteligente|smart ?watch|smart ?band|\bwatch\b.*(serie|series|ultra|se\b|gt|fit)/i, 'smartwatches'],
  [/televis|smart ?tv|\btv\b|pantalla.*(pulg|")|\d{2}"\s*(uhd|4k|fhd|hd|qled|oled|led)/i, 'televisores'],
  [/aud[ií]fono|auricular|earbuds|\bheadset\b|\bbuds\b/i, 'audifonos'],
  [/\bbocina|parlante|altavoz|barra de sonido|soundbar|minicomponente|equipo de sonido|\btorre de sonido/i, 'audio'],
  [/\bconsola\b.*(playstation|ps5|ps4|xbox|switch|nintendo)|(playstation|ps5|ps4|xbox|switch)\b.*\bconsola\b/i, 'consolas'],
  [/\b(juego|videojuego|control|mando)\b.*(ps5|ps4|playstation|xbox|switch|nintendo)|(ps5|ps4|playstation|xbox|switch|nintendo).*\b(juego|videojuego|control|mando|dualsense|joy-?con)\b/i, 'videojuegos'],
  [/\bcama\b|\bcolch[oó]n(es)?\b|box ?spring/i, 'camas'],
  [/\bmotocicleta|\bmoto\b|cuatrimoto|\bscooter el/i, 'motos'],
];

// ---- Computación y otros tipos de producto que se reconocen por la palabra con que empieza el nombre ----
// Las tiendas nombran "Mouse Logitech M170", "Logitech Mouse M170" o "Kit de teclado y mouse": el tipo va en la
// primera o segunda palabra. Así "Laptop HP 15 · 512GB SSD · teclado numérico" sigue siendo una laptop.
const TYPE_RULES = [
  // Componentes antes que almacenamiento ("Memoria RAM") y que cámaras/procesadores de alimentos.
  [/memoria\s+(ram|ddr\d|sodimm|dimm)|memoria\b.*\bddr\d|desktop\s+\d+\s?gb\s+ddr\d|ram\s+ddr\d|tarjeta\s+(de\s+)?(video|gr[aá]fica|madre)|placa\s+madre|motherboard|tarjeta\s+madre|procesador\s+(intel|amd|core|ryzen)|fuente\s+de\s+(poder|alimentaci[oó]n)|disipador|enfriamiento\s+l[ií]quido|enfriador\s+(l[ií]quido|para\s+(cpu|procesador))|pasta\s+t[eé]rmica|(case|gabinete)\s+(gamer|atx|micro|mid|full|torre|para\s+pc|de\s+pc|de\s+computadora)|ventilador(es|a)?\s+(para\s+)?(case|gabinete|pc|cpu)|tarjeta\s+de\s+captura/, 'componentes'],
  [/(computadora|pc|cpu|equipo)\s+(de\s+)?(escritorio|desktop|all[\s-]?in[\s-]?one|aio|gamer|todo\s+en\s+uno)|all[\s-]?in[\s-]?one|imac\b|mini\s*pc|mac\s+mini|desktop(?!\s+\d+\s?gb)|torre\s+gamer/, 'computadoras'],
  [/mouse|rat[oó]n|teclado|keyboard|webcam|c[aá]mara\s+web|mouse\s*pad|mousepad|alfombrilla|presentador|tableta\s+(gr[aá]fica|digitalizadora)|micr[oó]fono\s+(usb|gamer|para\s+pc|de\s+condensador|streaming)|lector\s+de\s+(huella|tarjetas|memorias)|hub\s+usb|docking|esc[aá]ner|scanner/, 'perifericos'],
  [/memoria\s+(usb|flash|micro\s*sd|sd\b|microsd)|usb\s+(flash|drive|\d+\s?gb)|flash\s*drive|pendrive|pen\s+drive|tarjeta\s+(de\s+memoria|micro\s*sd|sd\b)|micro\s*sd|disco\s+(duro|s[oó]lido|externo|interno|ssd|hdd)|ssd\b|hdd\b|nvme\b|unidad\s+(de\s+estado|ssd|externa)|almacenamiento\s+(externo|port[aá]til)|nas\b|caja\s+(sata|m\.?2|nvme|para\s+disco)|enclosure|memoria\s+port[aá]til/, 'almacenamiento'],
  [/router|enrutador|extensor\s+(de\s+)?(rango|se[ñn]al|red|wi-?fi|cobertura)|repetidor|access\s+point|punto\s+de\s+acceso|sistema\s+mesh|mesh\b|switch\s+(de\s+red|ethernet|gigabit|poe|\d+\s+puertos)|adaptador\s+(wi-?fi|de\s+red|usb\s+wi-?fi|bluetooth\s+usb|ethernet)|tarjeta\s+de\s+red|m[oó]dem|range\s+extender|starlink|tel[eé]fono\s+ip|patch\s+panel/, 'redes'],
  [/c[aá]mara(s)?\b|kit\s+de\s+(\d+\s+)?c[aá]maras|gopro|dash\s*cam|timbre\s+(inteligente|con\s+c[aá]mara|de\s+video|wi-?fi)|video\s*portero|dvr\b|nvr\b|instax|polaroid|dron(e)?\b|cerradura\s+inteligente/, 'camaras'],
  [/silla\b.*\b(gamer|gaming|ergon[oó]mica|oficina|ejecutiva|semi\s*ejecutiva|operativa|secretarial|de\s+visita|giratoria|de\s+espera|escritorio|computadora)|escritorio\b|mesa\s+(de\s+trabajo|para\s+computadora|de\s+oficina|ajustable|el[eé]vable)|standing\s+desk/, 'sillas'],
  // Lo que se enchufa en la casa y no es línea blanca grande: ventiladores, planchas, aspiradoras, ollas eléctricas,
  // cuidado personal eléctrico. Las licuadoras, cafeteras, freidoras y microondas tienen su propia categoría.
  [/ventilador(a|es)?\b|abanico|plancha\s+(a\s+vapor|de\s+ropa|de\s+vapor|seca|vertical|black|oster|hamilton|el[eé]ctrica)|plancha\b(?!.*(alisador|cabello|pelo|cocina|de\s+cocina))|aspiradora|robot\s+aspirador|olla\s+(arrocera|el[eé]ctrica|de\s+presi[oó]n\s+el[eé]ctrica|de\s+cocci[oó]n|multi|instant)|arrocera|hervidor|tetera\s+el[eé]ctrica|parrilla\s+el[eé]ctrica|grill\s+el[eé]ctrico|horno\s+(el[eé]ctrico|tostador)|dispensador\s+de\s+agua|enfriador\s+de\s+(agua|aire)|purificador|humidificador|deshumidificador|calentador|m[aá]quina\s+de\s+coser|vaporizador|hidrolavadora|sart[eé]n\s+el[eé]ctric|secadora\s+de\s+(cabello|pelo)|plancha\s+(alisadora|de\s+cabello|para\s+cabello)|alisador|rizador|cortadora\s+de\s+cabello|rasuradora|afeitadora|recortadora|cepillo\s+(el[eé]ctrico|dental\s+el[eé]ctrico)/, 'pequenos'],
  // Energía: UPS, reguladores y protectores de voltaje, estaciones de energía y plantas eléctricas.
  [/ups\b|no\s*break|regulador(\s+de\s+voltaje)?|supresor|protector\s+de\s+voltaje|estaci[oó]n\s+de\s+energ[ií]a|power\s+station|generador|planta\s+el[eé]ctrica|inversor\s+de\s+corriente/, 'energia'],
  [/cargador(es)?|cable(s)?\b|power\s*bank|bater[ií]a\s+(port[aá]til|externa|magn[eé]tica)|base\s+de\s+carga|carga\s+inal[aá]mbrica|adaptador(es)?\b|convertidor\s+(usb|hdmi|tipo|vga)/, 'accesorios'],
];
// El tipo puede venir después de "Kit de", "Combo" o de una palabra (la marca): "Logitech Mouse M170".
const PREFIX = /^\s*(?:(?:kit|combo|set|pack|paquete)\s+(?:de\s+)?)?(?:[\p{L}\d+&.'-]+\s+)?/u;
const HEAD = TYPE_RULES.map(([re, cat]) => [new RegExp(`${PREFIX.source}(?:${re.source})`, 'iu'), cat]);
// Fundas y juguetes no son el producto; un "teclado" de 61 teclas es un instrumento musical.
const HEAD_NOT = /\b(funda|estuche|protector|mica|skin|repuesto|calcoman[ií]a|sticker|llavero|juguete|teclas|musical|piano)\b/i;

// Clasificación por el tipo de producto con que empieza el nombre (computación, redes, cámaras, cargadores…).
export function typeFromName(name) {
  const n = String(name || '');
  if (!n || HEAD_NOT.test(n)) return null;
  return HEAD.find(([re]) => re.test(n))?.[1] || null;
}

export function catFromName(name) {
  const n = String(name || '');
  if (!n) return null;
  const t = typeFromName(n);
  if (t) return t;
  if (NOT.test(n)) return null;
  return RULES.find(([re]) => re.test(n))?.[1] || null;
}

// Para tiendas o secciones que solo venden tecnología, electro y hogar: lo que no tiene categoría va a "Otros".
export const catOrOther = (name) => catFromName(name) || 'otros';

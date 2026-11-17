# Vitrina HN

Catálogo unificado de 10 tiendas de Honduras — **Diunsa, La Curacao, Elektra, Lady Lee, Walmart, Gallo más Gallo, RadioShack, Acosa, Game Station y Sycom** — en 29 categorías: celulares, laptops, tablets, monitores, impresoras, relojes inteligentes, cargadores y cables, computadoras de escritorio, mouse y teclados, memorias USB y discos, componentes de PC, routers y redes, cámaras y seguridad, sillas de oficina y gamer, televisores, audio, audífonos, consolas, juegos y controles, refrigeradoras, lavadoras, estufas, microondas, aires acondicionados, camas, freidoras de aire, licuadoras y cafeteras, motos, y "Otros de tecnología y hogar" (todo lo demás que las tiendas venden en tecnología y electro, para que se encuentre con la búsqueda).

Cuando el mismo modelo está en varias tiendas, se muestra como un solo producto con el precio de cada una y el más bajo resaltado.

## Funciones de la página

- **Búsqueda tolerante a errores**: entiende "samsumg", "lavdora", "refri", "compu", "tele", plurales y sinónimos.
- **Ficha de cada producto** con link propio (`#p/<tienda:código>`), botón para compartir por WhatsApp, galería, precio en cada tienda, características, descripción y gráfica del historial.
- **Historial de precios**: cada día se guarda el precio de cada oferta (`data/history.json`). Con eso se marca "Bajó L …", "Precio más bajo en 30 días" y "Sin rebaja real" (tiene precio "antes" tachado pero no está más barato que en los días anteriores).
- **Ofertas reales** (`#ofertas`): etiquetas de descuento por tienda vs. bajadas confirmadas, productos que bajaron y mayores diferencias entre tiendas.
- **Favoritos** (`#favoritos`) guardados en el navegador, con aviso al volver si alguno bajó de precio.
- **Comparar** hasta 3 productos lado a lado.
- **Cuotas**: se muestran solo donde la tienda las publica (Walmart: meses sin intereses con BAC). La Curacao, Elektra, Gallo y Diunsa no publican su precio a crédito.

## Cómo funciona

```
GitHub Actions (3 veces de madrugada, ver "Disparo puntual"; también a mano o con un commit que diga [scrape])
  └─ src/scrape.mjs
       ├─ stores/diunsa.mjs      → API del sitio de Diunsa (por grupo, más un recorrido del catálogo completo)
       ├─ stores/unicomer.mjs    → La Curacao y RadioShack: sitemap + página pública de cada producto
       ├─ stores/elektra.mjs     → API pública de catálogo VTEX
       ├─ stores/walmart.mjs     → API pública de catálogo VTEX (código de barras, características, meses sin intereses)
       ├─ stores/ladylee.mjs     → catálogo público de Shopify (colecciones + catálogo completo por nombre)
       ├─ stores/gallo.mjs       → sitemap + datos estructurados (JSON-LD) de categorías y productos
       ├─ stores/acosa.mjs       → API pública de tienda de WooCommerce (/API/wc/store/v1), ramas completas de Tecnología y Electrodomésticos
       ├─ stores/gamestation.mjs → páginas públicas de categoría de WooCommerce (todas las páginas)
       └─ stores/sycom.mjs       → listado público de Odoo (/shop), clasificado por nombre
  └─ src/classify.mjs → clasificación por nombre para productos sin categoría reconocible
  └─ src/build.mjs    → limpia, filtra accesorios y precios mínimos por categoría, agrupa por modelo
  └─ src/history.mjs  → historial de precios y archivos de detalle (site/details/<categoría>.json)
  └─ src/thumbs.mjs   → miniatura WebP de 520 px de cada producto (site/thumbs/)
  └─ src/calidad.mjs  → registro de calidad de datos (site/calidad/)
  └─ src/seo.mjs      → páginas para buscadores y sitemap
  └─ GitHub Pages     → publica la carpeta site/
```

- **Mínimas dependencias**: Node 22 y `fetch` nativo; `sharp` solo para las miniaturas.
- **Tolerante a fallas**: si una tienda falla, se conservan sus últimos datos.
- **Agrupación**: por código de barras, por número de modelo del fabricante o, en juegos, por plataforma + título; con reglas para no mezclar capacidades (GB), tamaños (pulgadas), variantes del mismo modelo ni secuelas.
- **Sin consultas repetidas**: un push solo reconstruye con los datos guardados; las tiendas se consultan una vez al día (o a mano).

### La Curacao y RadioShack (Unicomer)

Se leen con su mapa de productos (sitemap) y la página pública de cada producto, que trae precio, marca, foto y existencia
(`src/stores/unicomer.mjs`). Para no abrir miles de páginas en cada corrida, solo se abren las nuevas o las que el sitemap
marca como cambiadas, más una tanda que rota para refrescar precios; el resto se conserva de la corrida anterior.

### Capturas desde la Mac (`data/manual/`)

Acosa (y, cuando hace falta, La Curacao y RadioShack) se capturan desde la Mac y se guardan en `data/manual/<tienda>.json`;
la actualización en GitHub usa esa captura cuando la consulta directa no responde. La página muestra la fecha del último
precio de cada tienda si tiene más de 36 horas.

**A. Runner de GitHub Actions en la Mac (recomendado)**

GitHub programa la captura (`.github/workflows/captura-mac.yml`, cada 3 horas) y la Mac la ejecuta: los registros quedan en
Actions, GitHub avisa por correo si falla y esos minutos no cuentan contra el plan. Se instala una sola vez con
`bash ~/vitrina-hn/tools/instalar-runner-mac.sh` (también quita la captura por launchd). Si la Mac está apagada, la corrida
espera y la siguiente corre al encenderla.

**B. Captura por launchd**
1. En Terminal, una sola vez: `bash ~/vitrina-hn/tools/instalar-mac.sh` (el repo es privado: en una Mac nueva primero `gh auth login` y `gh repo clone novawebstudio-HN/catalogo-tiendas-hn ~/vitrina-hn`).
2. El instalador clona el repo en `~/vitrina-hn`, conecta GitHub, instala Playwright y programa `tools/captura-mac.sh --auto` cada 3 horas y al encender la Mac. A mano: `bash ~/vitrina-hn/tools/captura-mac.sh`.
3. Cada corrida abre Google Chrome con un perfil propio (`~/.vitrina-hn-chrome`), lee el catálogo, guarda `data/manual/*.json` y hace push. Registro: `~/Library/Logs/vitrina-captura.log`.
4. Para quitarla: `launchctl bootout gui/$(id -u)/com.vitrinahn.captura`.

**C. Botón en el navegador**
1. Crea un marcador y pega como URL el contenido de `tools/bookmarklet-acosa.txt`.
2. Abre acosa.com.hn y haz clic en el marcador; se descarga `acosa.json`.
3. Súbelo con doble clic en `tools/subir-captura.command` (lo copia a `data/manual/` y hace push).

### Disparo puntual (Cloudflare)

`edge/disparador` es un Worker de Cloudflare que arranca "Actualizar catálogo" a la hora exacta (el cron de GitHub llega
tarde). El cron de GitHub queda de respaldo y se salta si hubo una consulta a las tiendas hace menos de 2 horas. Las corridas son de madrugada
(12:17, 3:17 y 5:17 a. m. hora de Honduras), cuando las tiendas tienen menos visitas. Instalación
en `edge/disparador/README.md`.

### Calidad de datos

Cada corrida publica `/calidad/` (y `/calidad/calidad.json`): estado y frescura de cada tienda, caídas en la cantidad de
productos, precios sospechosos entre tiendas, bajadas bruscas y productos sin foto (`src/calidad.mjs`).

## Correr local

```bash
npm install
node src/scrape.mjs              # todas las tiendas
node src/scrape.mjs diunsa gallo # solo esas
node src/scrape.mjs none         # reconstruir sin consultar tiendas
node src/thumbs.mjs              # miniaturas
npx serve site                   # abrir la página
```

## Publicar la página

La página se publica sola en cada corrida del workflow (diaria, o al cambiar el código). Este repo es **privado** (código, scrapers e historial completo). El workflow copia solo la carpeta `site/` (lo mismo que el navegador descarga) al repo **público** `novawebstudio-HN/vitrinahn-web`, que es el que GitHub Pages publica en vitrinahn.shop. La copia se sube con la llave `DEPLOY_KEY` (secreto de Actions de este repo; su parte pública es una deploy key con escritura en `vitrinahn-web`). Si el secreto no existe, publica con GitHub Pages de este repo como antes.

## Agregar o cambiar categorías

1. Agregar la categoría propia en `src/taxonomy.mjs`.
2. Mapear el código de cada tienda en el `MAP` de su archivo en `src/stores/`.

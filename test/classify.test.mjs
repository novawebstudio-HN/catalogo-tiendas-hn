// Clasificación por nombre: categorías nuevas de computación y que no se rompan las de siempre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catFromName, typeFromName } from '../src/classify.mjs';

const cases = [
  ['Mouse Inalámbrico Logitech M170', 'perifericos'],
  ['Logitech Mouse M170 Negro', 'perifericos'],
  ['Kit de teclado y mouse Genius', 'perifericos'],
  ['Teclado Bluetooth para tablet Samsung', 'perifericos'],
  ['Webcam Xtech 1080p', 'perifericos'],
  ['Cámara web Logitech C920', 'perifericos'],
  ['Memoria USB Kingston 64GB', 'almacenamiento'],
  ['Micro SD SanDisk 128GB', 'almacenamiento'],
  ['Disco Duro Externo Seagate 2TB', 'almacenamiento'],
  ['SSD Kingston NV2 1TB', 'almacenamiento'],
  ['Memoria RAM DDR4 8GB Kingston', 'componentes'],
  ['Tarjeta de video RTX 4060 MSI', 'componentes'],
  ['Procesador AMD Ryzen 5 5600', 'componentes'],
  ['Fuente de poder 650W EVGA', 'componentes'],
  ['Router TP-Link Archer C6', 'redes'],
  ['Extensor de rango Wi-Fi TP-Link', 'redes'],
  ['Switch de red 8 puertos TP-Link', 'redes'],
  ['Cámara de seguridad Wi-Fi Ezviz', 'camaras'],
  ['Silla Gamer Xtech', 'sillas'],
  ['Computadora de escritorio HP All in One 24', 'computadoras'],
  ['Cargador Samsung 25W', 'accesorios'],
  ['Cable USB-C a Lightning', 'accesorios'],
  // Las de siempre.
  ['Laptop HP 15 Core i5 16GB 512GB SSD teclado numérico', 'laptops'],
  ['Nintendo Switch OLED consola', 'consolas'],
  ['Procesador de alimentos Oster', 'licuadoras'],
  ['Celular Samsung A15', 'celulares'],
  ['Monitor Samsung 24" para PC', 'monitores'],
  ['Audífonos gamer HyperX Cloud', 'audifonos'],
  ['Bocina para PC Logitech Z313', 'audio'],
  ['Televisor TCL 55 4K', 'televisores'],
  ['Lavadora LG 20kg', 'lavadoras'],
  ['Monitor Extensor Portatil de Doble Pantalla 15.6"', 'monitores'],
];
for (const [name, cat] of cases) test(`${name} → ${cat}`, () => assert.equal(catFromName(name), cat));

test('fundas, juguetes e instrumentos no son periféricos', () => {
  assert.equal(typeFromName('Teclado Funda para iPad'), null);
  assert.equal(typeFromName('Teclado Casio 61 teclas'), null);
  assert.equal(catFromName('Funda para iPhone 15'), null);
});

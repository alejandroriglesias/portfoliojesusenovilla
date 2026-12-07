#!/usr/bin/env node
/**
 * Genera los iconos del sitio: un sello de estampador bermellón, de borde
 * irregular como si estuviera estampado, con las iniciales «JS» en papel y en
 * Instrument Serif (la letra de los títulos de la web). Se lee igual en
 * pestañas claras y oscuras, así que no necesita versión nocturna.
 *
 *   node scripts/generar-favicon.mjs
 *
 * Escribe en public/:
 *   favicon.svg            vectorial
 *   favicon.ico            16, 32 y 48 px
 *   apple-touch-icon.png   180 px, a sangre (iOS redondea las esquinas)
 *   icon-192.png, icon-512.png       para el manifiesto
 *   icon-maskable-512.png  a sangre, con las letras dentro de la zona segura (Android)
 *   site.webmanifest
 */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { create } from 'fontkitten';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publico = join(raiz, 'public');
const PAPEL = '#FAFAF8';
const BERMELLON = '#C8371A';
const LADO = 64;

const fuente = create(
  await readFile(join(raiz, 'node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff'))
);

/**
 * Iniciales como trazados, centradas en (cx, cy) con alto de mayúscula «alto».
 * «grosor» engorda el trazo (en unidades de la fuente) para que se lea a 16 px.
 */
function iniciales(texto, { cx, cy, alto, track, grosor }) {
  const esc = alto / fuente.capHeight;
  let x = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  const partes = [];
  for (const letra of texto) {
    const g = fuente.glyphForCodePoint(letra.codePointAt(0));
    partes.push({ d: g.path.toSVG(), x });
    minX = Math.min(minX, x + g.bbox.minX);
    maxX = Math.max(maxX, x + g.bbox.maxX);
    x += g.advanceWidth + track;
  }
  const x0 = cx - ((maxX - minX) * esc) / 2 - minX * esc;
  const base = cy + alto / 2;
  return partes
    .map(
      (p) =>
        `<path fill="${PAPEL}" stroke="${PAPEL}" stroke-width="${grosor}" stroke-linejoin="round" ` +
        `transform="translate(${(x0 + p.x * esc).toFixed(2)} ${base.toFixed(2)}) scale(${esc.toFixed(5)} ${(-esc).toFixed(5)})" d="${p.d}"/>`
    )
    .join('');
}

// Pseudoaleatorio con semilla fija: el borde sale siempre igual.
let semilla = 11;
const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;

/** Cuadrado con el borde mordido, como la tinta de un sello sobre papel. */
function bordeSello(m, lado, irregularidad) {
  const puntos = [];
  const paso = 2.2;
  const lados = [
    [m, m, 1, 0, 0, -1],
    [m + lado, m, 0, 1, 1, 0],
    [m + lado, m + lado, -1, 0, 0, 1],
    [m, m + lado, 0, -1, -1, 0],
  ];
  for (const [x, y, dx, dy, nx, ny] of lados) {
    for (let t = 0; t < lado; t += paso) {
      const j = (azar() - 0.5) * irregularidad;
      puntos.push([x + dx * t + nx * j, y + dy * t + ny * j]);
    }
  }
  return 'M' + puntos.map((p) => p.map((v) => v.toFixed(2)).join(' ')).join('L') + 'Z';
}

const borde = bordeSello(3, 58, 1.6);
const letras = (escala = 1) =>
  iniciales('JS', { cx: 32, cy: 32.5, alto: 32 * escala, track: -30, grosor: 36 });

/** «sello»: con su borde irregular; «sangre»: el bermellón llena todo el cuadrado. */
const svg = (modo, escalaLetras = 1) =>
  (modo === 'sangre'
    ? `<rect width="${LADO}" height="${LADO}" fill="${BERMELLON}"/>`
    : `<path fill="${BERMELLON}" d="${borde}"/>`) + letras(escalaLetras);

await writeFile(
  join(publico, 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LADO} ${LADO}">${svg('sello')}</svg>`
);

const png = async (contenido, tam) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LADO} ${LADO}" width="${tam}" height="${tam}">${contenido}</svg>`
    )
  )
    .png()
    .toBuffer();

// ICO con PNG dentro (16, 32, 48)
const tams = [16, 32, 48];
const pngs = await Promise.all(tams.map((t) => png(svg('sello'), t)));
const cabecera = Buffer.alloc(6 + 16 * tams.length);
cabecera.writeUInt16LE(0, 0);
cabecera.writeUInt16LE(1, 2);
cabecera.writeUInt16LE(tams.length, 4);
let offset = cabecera.length;
tams.forEach((t, i) => {
  const o = 6 + 16 * i;
  cabecera.writeUInt8(t, o);
  cabecera.writeUInt8(t, o + 1);
  cabecera.writeUInt16LE(1, o + 4);
  cabecera.writeUInt16LE(32, o + 6);
  cabecera.writeUInt32LE(pngs[i].length, o + 8);
  cabecera.writeUInt32LE(offset, o + 12);
  offset += pngs[i].length;
});
await writeFile(join(publico, 'favicon.ico'), Buffer.concat([cabecera, ...pngs]));

await writeFile(join(publico, 'apple-touch-icon.png'), await png(svg('sangre'), 180));
await writeFile(join(publico, 'icon-192.png'), await png(svg('sello'), 192));
await writeFile(join(publico, 'icon-512.png'), await png(svg('sello'), 512));
// Android recorta los «maskable» en círculo: letras más pequeñas, dentro del 80 % central.
await writeFile(join(publico, 'icon-maskable-512.png'), await png(svg('sangre', 0.78), 512));

await writeFile(
  join(publico, 'site.webmanifest'),
  JSON.stringify(
    {
      name: 'Jesús Senovilla — Pintor y grabador',
      short_name: 'J. Senovilla',
      description: 'Óleo, acuarela y grabado de Jesús Senovilla.',
      lang: 'es',
      start_url: '/',
      display: 'browser',
      background_color: PAPEL,
      theme_color: PAPEL,
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    null,
    2
  ) + '\n'
);
console.log('Iconos generados en public/');

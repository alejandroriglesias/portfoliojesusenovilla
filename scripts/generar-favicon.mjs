#!/usr/bin/env node
/**
 * Genera los iconos del sitio: una «J» en Instrument Serif (la letra de los
 * títulos de la web) con el punto bermellón de «Obra.», sobre un cuadrado
 * redondeado de tinta. En modo oscuro se invierte (papel con la J en tinta).
 *
 *   node scripts/generar-favicon.mjs scripts/marca/j-instrument-serif.png
 *
 * <j.png>: la «J» negra sobre blanco, recortada (se obtiene renderizando la
 * fuente con Chrome; ver el historial del proyecto). Se vectoriza con potrace.
 *
 * Escribe en public/:
 *   favicon.svg            vectorial, con versión oscura (prefers-color-scheme)
 *   favicon.ico            16, 32 y 48 px
 *   apple-touch-icon.png   180 px, a sangre (iOS redondea las esquinas)
 *   icon-192.png, icon-512.png       para el manifiesto
 *   icon-maskable-512.png  con margen de seguridad (Android)
 *   site.webmanifest
 */
import { writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import potrace from 'potrace';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const origen = process.argv[2];
if (!origen) throw new Error('Falta la imagen de la J (negra sobre blanco)');
const publico = join(raiz, 'public');
const TINTA = '#141414';
const PAPEL = '#FAFAF8';
const ACENTO = '#C8371A';
const ACENTO_NOCHE = '#E0502F';

// 1. Vectorizar la J
const meta = await sharp(origen).metadata();
const svgJ = await new Promise((ok, mal) =>
  potrace.trace(origen, { threshold: 128, turdSize: 20, optTolerance: 0.4 }, (e, svg) => (e ? mal(e) : ok(svg)))
);
const d = svgJ.match(/ d="([^"]+)"/)[1];

// 2. Colocarla en el cuadrado de 64: la J ocupa ~70 % del alto, algo a la izquierda para el punto
const LADO = 64;
const altoJ = 48;
// Trazo extra (en unidades del cuadrado de 64) para que la J, muy fina, se lea a 16 px
const GROSOR = 2.2;
const escala = altoJ / meta.height;
const anchoJ = meta.width * escala;
const r = 4.6; // radio del punto
const total = anchoJ + 3 + 2 * r;
const x0 = (LADO - total) / 2;
const y0 = (LADO - altoJ) / 2 + 1;
// El punto, a la altura de la línea base (donde acaba el trazo vertical, antes del gancho)
const cx = x0 + anchoJ + 3 + r;
const cy = y0 + altoJ * 0.8;

const svg = (modo) => {
  const [fondo, letra, punto] = modo === 'noche' ? [PAPEL, TINTA, ACENTO] : [TINTA, PAPEL, ACENTO_NOCHE];
  return `<rect width="${LADO}" height="${LADO}" rx="${modo === 'sangre' ? 0 : 14}" fill="${fondo}"/>` +
    `<path transform="translate(${x0.toFixed(2)} ${y0.toFixed(2)}) scale(${escala.toFixed(5)})" fill="${letra}" stroke="${letra}" stroke-width="${(GROSOR / escala).toFixed(1)}" stroke-linejoin="round" d="${d}"/>` +
    `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${r}" fill="${punto}"/>`;
};

// favicon.svg: claro por defecto; en temas oscuros, la versión papel
const faviconSvg =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LADO} ${LADO}">` +
  `<style>.n{display:none}@media (prefers-color-scheme:dark){.d{display:none}.n{display:inline}}</style>` +
  `<g class="d">${svg('dia')}</g><g class="n">${svg('noche')}</g></svg>`;
await writeFile(join(publico, 'favicon.svg'), faviconSvg);

const png = async (contenido, tam, margen = 0) => {
  const interior = Math.round(tam * (1 - 2 * margen));
  const base = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LADO} ${LADO}" width="${interior}" height="${interior}">${contenido}</svg>`);
  const img = await sharp(base).png().toBuffer();
  if (!margen) return img;
  return sharp({ create: { width: tam, height: tam, channels: 4, background: TINTA } })
    .composite([{ input: img, left: Math.round(tam * margen), top: Math.round(tam * margen) }])
    .png()
    .toBuffer();
};

// ICO con PNG dentro (16, 32, 48)
const tams = [16, 32, 48];
const pngs = await Promise.all(tams.map((t) => png(svg('dia'), t)));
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
await writeFile(join(publico, 'icon-192.png'), await png(svg('dia'), 192));
await writeFile(join(publico, 'icon-512.png'), await png(svg('dia'), 512));
await writeFile(join(publico, 'icon-maskable-512.png'), await png(svg('sangre'), 512, 0.1));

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

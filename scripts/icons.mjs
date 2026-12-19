#!/usr/bin/env node
// pnpm icons: renders public/favicon.svg into the PNG and ICO icons browsers and phones ask for. Run it after you change the SVG.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const pub = join(import.meta.dirname, '..', 'public');
const svg = await readFile(join(pub, 'favicon.svg'));
const png = size =>
  sharp(svg, { density: Math.ceil((72 * size) / 64) * 2 })
    .resize(size, size)
    .png()
    .toBuffer();
// home-screen icons are masked by the OS, so they get the square tile without its rounded corners
const square = Buffer.from(svg.toString().replace(/ rx="[\d.]+"/, ''));
const squarePng = size =>
  sharp(square, { density: Math.ceil((72 * size) / 64) * 2 })
    .resize(size, size)
    .png()
    .toBuffer();

await writeFile(join(pub, 'apple-touch-icon.png'), await squarePng(180));
await writeFile(join(pub, 'icon-192.png'), await squarePng(192));
await writeFile(join(pub, 'icon-512.png'), await squarePng(512));

// An ICO is a small directory of images; since Windows Vista each entry may be a whole PNG.
const p32 = await png(32);
const ico = Buffer.alloc(22);
ico.writeUInt16LE(1, 2); // type: icon
ico.writeUInt16LE(1, 4); // one image
ico.writeUInt8(32, 6);
ico.writeUInt8(32, 7);
ico.writeUInt16LE(1, 10); // colour planes
ico.writeUInt16LE(32, 12); // bits per pixel
ico.writeUInt32LE(p32.length, 14);
ico.writeUInt32LE(22, 18); // image data starts after this 22-byte header
await writeFile(join(pub, 'favicon.ico'), Buffer.concat([ico, p32]));
console.log('Wrote apple-touch-icon.png, icon-192.png, icon-512.png and favicon.ico');

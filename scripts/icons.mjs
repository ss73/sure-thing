// Renders every app icon from the master SVG in assets/icon.svg.
// Usage: npm run icons
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const master = readFileSync(join(root, 'assets', 'icon.svg'), 'utf8');
const pub = join(root, 'public');
mkdirSync(join(pub, 'icons'), { recursive: true });

// Rounded tile for ordinary icons; full-bleed square for maskable and Apple icons.
const rounded = master.replace('rx="0"', 'rx="112"');
// Browser tab: the chip alone on a transparent background.
const favicon = master.replace(/<rect id="bg"[^>]*\/>/, '');

const png = (svg, size) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toBuffer();

writeFileSync(join(pub, 'icons', 'icon-192.png'), await png(rounded, 192));
writeFileSync(join(pub, 'icons', 'icon-512.png'), await png(rounded, 512));
writeFileSync(join(pub, 'icons', 'icon-maskable-512.png'), await png(master, 512));
writeFileSync(join(pub, 'icons', 'apple-touch-icon.png'), await sharp(await png(master, 180)).flatten({ background: '#0a3d26' }).png().toBuffer());
writeFileSync(join(pub, 'favicon.svg'), favicon);

// favicon.ico: a single 32 × 32 PNG wrapped in an ICO header.
const ico32 = await png(favicon, 32);
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
header.writeUInt8(32, 6);
header.writeUInt8(32, 7);
header.writeUInt8(0, 8);
header.writeUInt8(0, 9);
header.writeUInt16LE(1, 10);
header.writeUInt16LE(32, 12);
header.writeUInt32LE(ico32.length, 14);
header.writeUInt32LE(22, 18);
writeFileSync(join(pub, 'favicon.ico'), Buffer.concat([header, ico32]));
console.log('Icons written to public/');

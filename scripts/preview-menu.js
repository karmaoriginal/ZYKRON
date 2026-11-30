#!/usr/bin/env node
/**
 * Vista previa del menú en la terminal (sin conectar WhatsApp).
 *
 *   npm run menu            → menú completo
 *   node scripts/preview-menu.js sticker
 */

import { registry } from '../lib/plugins.js';
import { buildMenu, buildCategoryMenu } from '../lib/menu.js';
import { menuImage } from '../lib/menu.js';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../config.js';

const arg = process.argv[2];

await registry.loadAll();

if (arg) {
  const text = buildCategoryMenu(arg, registry.all(), '.');
  console.log(text || `❌ No existe la categoría "${arg}"`);
} else {
  console.log(buildMenu({
    registry: registry.all(),
    prefix: '.',
    pushName: 'Chikitin',
    isOwner: true,
    uptime: 3 * 3600_000,
    totalCmds: 1287
  }));
}

const img = await menuImage();
if (img) {
  const out = path.join(ROOT, 'tmp', 'preview-menu.jpg');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, img);
  console.log(`\n🖼️  Imagen del menú: ${path.relative(ROOT, out)} (${(img.length / 1024).toFixed(0)} KB)`);
}

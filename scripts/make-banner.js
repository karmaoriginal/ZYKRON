#!/usr/bin/env node
/**
 * Genera assets/menu-banner.png — la portada que siempre acompaña al menú.
 * Usa el logo original (assets/zykron.png) + tipografía del bot.
 *
 *   node scripts/make-banner.js
 */

import fs from 'node:fs';
import path from 'node:path';
import { ROOT, bot, paths } from '../config.js';
import { Canvas, drawText, hexToRgb } from '../lib/canvas.js';
import { decodeImage, resizeImage, encodeImage } from '../lib/media.js';

const W = 1000, H = 560;

export async function makeBanner({ output = path.join(ROOT, 'assets', 'menu-banner.jpg') } = {}) {
  const c = new Canvas(W, H, [7, 3, 14, 255]);

  // Fondo con degradado y resplandores neón
  c.gradient(0, 0, W, H, '#1b0738', '#04020a', 'diagonal');
  c.glow(Math.round(W * 0.22), Math.round(H * 0.5), 380, [123, 47, 247], 120);
  c.glow(Math.round(W * 0.82), Math.round(H * 0.22), 320, [236, 72, 153], 70);
  c.glow(Math.round(W * 0.7), Math.round(H * 0.9), 280, [34, 211, 238], 45);

  // Rejilla tenue
  for (let x = 0; x < W; x += 40) c.fillRect(x, 0, 1, H, [60, 30, 100, 26]);
  for (let y = 0; y < H; y += 40) c.fillRect(0, y, W, 1, [60, 30, 100, 26]);

  // Marco doble
  c.strokeRoundRect(6, 6, W - 12, H - 12, 34, 3, [...hexToRgb('#a855f7'), 210]);
  c.strokeRoundRect(16, 16, W - 32, H - 32, 26, 1, [...hexToRgb('#7b2ff7'), 110]);

  // Logo (círculo con aro)
  let logoDrawn = false;
  try {
    const logo = fs.readFileSync(paths.logo);
    const img = await decodeImage(logo, 'png');
    const size = 300;
    const lx = 78, ly = Math.round((H - size) / 2);
    c.fillCircle(lx + size / 2, ly + size / 2, size / 2 + 16, [...hexToRgb('#7b2ff7'), 120]);
    c.fillCircle(lx + size / 2, ly + size / 2, size / 2 + 8, [...hexToRgb('#0b0518'), 255]);
    c.strokeCircle(lx + size / 2, ly + size / 2, size / 2 + 8, 5, [...hexToRgb('#c084fc'), 230]);
    c.strokeCircle(lx + size / 2, ly + size / 2, size / 2 + 22, 2, [...hexToRgb('#7b2ff7'), 120]);
    const sized = await resizeImage(img, size, size, { fit: 'cover' });
    c.drawImage(sized, lx, ly, size, size, { circle: true });
    logoDrawn = true;
  } catch (e) {
    console.warn('⚠️ No se pudo cargar el logo:', e.message);
  }

  const tx = logoDrawn ? 430 : 120;

  // Nombre del bot
  const nameScale = Math.min(11, Math.floor((W - tx - 60) / (bot.name.length * 7)));
  drawText(c, bot.name, tx, 132, { scale: nameScale, color: [255, 255, 255], shadow: [70, 10, 130] });
  // Degradado de color sobre el nombre para efecto metálico
  for (let y = 132; y < 132 + 7 * nameScale; y++) {
    for (let x = tx; x < Math.min(W, tx + bot.name.length * 7 * nameScale); x++) {
      if (!c.inBounds(x, y)) continue;
      const i = c.index(x, y);
      if (c.data[i] > 180 && c.data[i + 1] > 180) {
        const t = (x - tx) / (bot.name.length * 7 * nameScale);
        const col = t < 0.5 ? hexToRgb('#e9d5ff') : hexToRgb('#c084fc');
        c.data[i] = col[0]; c.data[i + 1] = col[1]; c.data[i + 2] = col[2];
      }
    }
  }

  // Línea decorativa
  c.fillRect(tx, 132 + 7 * 13 + 20, 470, 3, [...hexToRgb('#a855f7'), 220]);

  drawText(c, 'BOT DE WHATSAPP', tx, 132 + 7 * 13 + 42, { scale: 3, color: [...hexToRgb('#22d3ee')] });
  drawText(c, `by ${bot.creator}`.toUpperCase(), tx, 132 + 7 * 13 + 96, { scale: 4, color: [255, 215, 120], shadow: [60, 30, 0] });

  // Etiquetas
  const tags = ['MULTIFUNCIÓN', 'TERMUX & PC', `v${bot.version}`];
  let px = tx;
  const py = H - 96;
  for (const tag of tags) {
    const w = [...tag].length * 7 * 2 + 26;
    c.fillRoundRect(px, py, w, 44, 14, [...hexToRgb('#7b2ff7'), 200]);
    c.strokeRoundRect(px, py, w, 44, 14, 2, [...hexToRgb('#c084fc'), 220]);
    drawText(c, tag, px + 14, py + 12, { scale: 2, color: [255, 255, 255] });
    px += w + 14;
  }

  // Puntos de la esquina
  for (let i = 0; i < 3; i++) c.fillCircle(W - 52, 46 + i * 16, 4, [...hexToRgb('#c084fc'), 200]);

  c.noise(6);

  const out = await encodeImage(c.toImageData(), output.endsWith('.jpg') ? 'jpeg' : 'png', { quality: 92 });
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, out);
  return output;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isDirectRun) {
  makeBanner()
    .then(f => {
      const kb = (fs.statSync(f).size / 1024).toFixed(1);
      console.log(`✅ Banner generado: ${path.relative(ROOT, f)} (${kb} KB)`);
    })
    .catch(e => { console.error('❌', e.message); process.exit(1); });
}

export default makeBanner;

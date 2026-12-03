#!/usr/bin/env node
/**
 * Diagnóstico de ZYKRON: revisa entorno, archivos, dependencias y comandos.
 *
 *   npm run doctor
 */

import fs from 'node:fs';
import path from 'node:path';
import { ROOT, bot, paths } from '../config.js';
import { registry } from '../lib/plugins.js';
import { hasFfmpeg } from '../lib/media.js';

const C = { g: '\x1b[32m', r: '\x1b[31m', y: '\x1b[33m', b: '\x1b[36m', d: '\x1b[90m', x: '\x1b[0m', bold: '\x1b[1m' };
const ok = m => console.log(`${C.g}✔${C.x} ${m}`);
const fail = m => { console.log(`${C.r}✖${C.x} ${m}`); problems++; };
const warn = m => console.log(`${C.y}⚠${C.x} ${m}`);
let problems = 0;

console.log(`\n${C.b}${C.bold}🩺 DIAGNÓSTICO DE ${bot.name}${C.x}\n`);

/* 1. Entorno */
const major = Number(process.versions.node.split('.')[0]);
if (major >= 18) ok(`Node.js ${process.version}`);
else fail(`Node.js ${process.version} es demasiado antiguo (necesitas 18+)`);
ok(`Sistema: ${process.platform}/${process.arch} · ${process.release.name}`);
if (process.env.TERMUX_VERSION || fs.existsSync('/data/data/com.termux')) {
  ok('Termux detectado (modo Android)');
}

/* 2. Archivos clave */
const required = [
  'index.js', 'config.js', 'package.json',
  'lib/client.js', 'lib/plugins.js', 'lib/messages.js', 'lib/menu.js',
  'lib/media.js', 'lib/canvas.js', 'lib/database.js'
];
for (const f of required) {
  if (fs.existsSync(path.join(ROOT, f))) ok(`Archivo ${f}`);
  else fail(`Falta ${f}`);
}

/* 3. Logo y banner del menú */
if (fs.existsSync(paths.logo)) {
  const size = fs.statSync(paths.logo).size;
  ok(`Logo del menú: ${(size / 1024 / 1024).toFixed(2)} MB`);
} else {
  fail('No se encontró assets/zykron.png (el menú saldrá sin imagen)');
}
const banner = path.join(ROOT, 'assets', 'menu-banner.jpg');
if (fs.existsSync(banner)) ok(`Portada del menú: ${(fs.statSync(banner).size / 1024).toFixed(0)} KB`);
else warn('No existe assets/menu-banner.jpg → ejecuta: node scripts/make-banner.js');

/* 4. Carpetas */
for (const dir of ['database', 'tmp']) {
  try { fs.mkdirSync(path.join(ROOT, dir), { recursive: true }); ok(`Carpeta ${dir}`); }
  catch (e) { fail(`No se puede crear ${dir}: ${e.message}`); }
}

/* 5. Dependencias */
const modules = ['baileys', 'qrcode', 'qrcode-terminal', 'bwip-js', '@jsquash/webp', '@jsquash/png', '@jsquash/jpeg', '@jsquash/resize', 'pino'];
for (const m of modules) {
  try {
    await import(m);
    ok(`Dependencia ${m}`);
  } catch {
    fail(`Falta la dependencia ${m} → npm install --allow-git=all`);
  }
}

/* 5b. npm y dependencias de tipo git */
try {
  const { execFileSync } = await import('node:child_process');
  const npmV = execFileSync('npm', ['-v'], { encoding: 'utf8', timeout: 15000 }).trim();
  const npmMajor = Number(npmV.split('.')[0]);
  if (npmMajor >= 11) {
    const rc = fs.existsSync(path.join(ROOT, '.npmrc'))
      ? fs.readFileSync(path.join(ROOT, '.npmrc'), 'utf8')
      : '';
    if (/^\s*allow-git\s*=\s*(all|root)\s*$/m.test(rc)) {
      ok(`npm ${npmV} con allow-git configurado (.npmrc)`);
    } else {
      warn(`npm ${npmV} bloquea dependencias git → instala con: npm install --allow-git=all`);
    }
  } else {
    ok(`npm ${npmV}`);
  }
} catch { /* npm no disponible: no es bloqueante */ }

/* 6. Capacidades opcionales */
if (hasFfmpeg()) ok('ffmpeg disponible (stickers animados, conversión de audio/video)');
else warn('ffmpeg no instalado → sin stickers animados ni conversión a MP3\n   Termux: pkg install ffmpeg · Windows: winget install ffmpeg');

/* 7. Imágenes (WASM) */
try {
  const { decodeImage, resizeImage, encodeImage } = await import('../lib/media.js');
  const png = fs.readFileSync(paths.logo);
  const img = await resizeImage(await decodeImage(png, 'png'), 64, 64, { fit: 'cover' });
  const out = await encodeImage(img, 'webp', { quality: 80 });
  if (out.length > 50) ok(`Motor de imágenes WASM funcionando (${out.length} B de prueba)`);
  else fail('El motor de imágenes devolvió un resultado vacío');
} catch (e) {
  fail(`Motor de imágenes: ${e.message}`);
}

/* 8. Comandos */
await registry.loadAll();
const total = registry.all().length;
if (total >= 50) ok(`${total} comandos cargados en ${registry.byCategory().size} categorías`);
else fail(`Solo ${total} comandos cargados (¿faltan archivos en /plugins?)`);

if (registry.errors.length) {
  console.log(`\n${C.y}Archivos con problemas:${C.x}`);
  for (const e of registry.errors) console.log(`   ${C.r}${e.file}${C.x}: ${e.error}`);
  problems++;
}

/* 9. Sesión */
const session = path.join(paths.auth, 'creds.json');
if (fs.existsSync(session)) ok('Sesión de WhatsApp detectada (no pedirá código)');
else console.log(`${C.b}ℹ${C.x} Sin sesión: al iniciar te pedirá el número y dará un código de 8 dígitos`);

/* 10. Espacio en disco */
try {
  const st = fs.statfsSync ? fs.statfsSync(ROOT) : null;
  if (st) {
    const freeMB = (st.bavail * st.bsize) / 1024 / 1024;
    if (freeMB > 100) ok(`Espacio libre: ${(freeMB / 1024).toFixed(1)} GB`);
    else warn(`Poco espacio libre: ${freeMB.toFixed(0)} MB`);
  }
} catch { /* opcional */ }

/* Resultado */
console.log(`\n${'─'.repeat(46)}`);
if (problems === 0) {
  console.log(`${C.g}${C.bold}🎉 Todo listo. Ejecuta: npm start${C.x}\n`);
} else {
  console.log(`${C.r}${C.bold}Se encontraron ${problems} problema(s).${C.x} Revisa los mensajes ✖ de arriba.\n`);
  process.exitCode = 1;
}
process.exit(process.exitCode || 0);

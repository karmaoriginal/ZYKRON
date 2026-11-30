/**
 * Medios: descarga de archivos de WhatsApp, stickers WebP y conversiones.
 * Usa @jsquash (WASM) → no necesita ImageMagick ni librerías nativas.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { paths, limits } from '../config.js';
import { logger } from './logger.js';
import { sniffType } from './utils.js';

/* ─────────────────── WASM loader (una sola vez) ─────────────────── */

let wasmReady;
async function loadWasm() {
  if (!wasmReady) {
    wasmReady = (async () => {
      const [
        { init: initPng, default: decodePng },
        { init: initPngEnc, default: encodePng },
        { init: initWebpDec, default: decodeWebp },
        { init: initWebpEnc, default: encodeWebp },
        { init: initJpegDec, default: decodeJpeg },
        { init: initJpegEnc, default: encodeJpeg },
        resizeModule,
        fsMod
      ] = await Promise.all([
        import('@jsquash/png/decode.js'),
        import('@jsquash/png/encode.js'),
        import('@jsquash/webp/decode.js'),
        import('@jsquash/webp/encode.js'),
        import('@jsquash/jpeg/decode.js'),
        import('@jsquash/jpeg/encode.js'),
        import('@jsquash/resize'),
        Promise.resolve(fs)
      ]).catch(e => { throw new Error(`Faltan dependencias de imagen (npm install): ${e.message}`); });

      const read = rel => fsMod.readFileSync(new URL(`../node_modules/${rel}`, import.meta.url));

      await Promise.all([
        initPng(await WebAssembly.compile(read('@jsquash/png/codec/pkg/squoosh_png_bg.wasm'))),
        initPngEnc(await WebAssembly.compile(read('@jsquash/png/codec/pkg/squoosh_png_bg.wasm'))),
        initWebpDec(await WebAssembly.compile(read('@jsquash/webp/codec/dec/webp_dec.wasm'))),
        initWebpEnc(await WebAssembly.compile(read('@jsquash/webp/codec/enc/webp_enc_simd.wasm'))),
        initJpegDec(await WebAssembly.compile(read('@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm'))),
        initJpegEnc(await WebAssembly.compile(read('@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm'))),
        resizeModule.initResize(await WebAssembly.compile(read('@jsquash/resize/lib/resize/pkg/squoosh_resize_bg.wasm')))
      ]);

      // Registra la resolución de módulos con un número de versión de Baileys
      // para que una actualización futura de la librería no deje caché vieja.
      try {
        const { createRequire } = await import('node:module');
        const req = createRequire(import.meta.url);
        const v = req('baileys/package.json').version;
        logger.debug(`WASM listo (baileys ${v})`);
      } catch { /* opcional */ }

      return {
        decodePng, encodePng, decodeWebp, encodeWebp, decodeJpeg, encodeJpeg,
        resize: resizeModule.default,
        initResize: resizeModule.initResize
      };
    })();
  }
  return wasmReady;
}

/* ─────────────────── Imágenes ─────────────────── */

/** Decodifica cualquier imagen soportada a {width,height,data}. */
export async function decodeImage(buffer, type) {
  const { decodePng, decodeJpeg, decodeWebp } = await loadWasm();
  const t = type || sniffType(buffer) || 'jpeg';
  if (t === 'png') return decodePng(buffer);
  if (t === 'webp') return decodeWebp(buffer);
  if (t === 'gif') {
    if (hasFfmpeg()) return decodeImage(await ffmpegToBuffer(buffer, ['-vframes', '1']), 'png');
    throw new Error('GIF no soportado sin ffmpeg');
  }
  return decodeJpeg(buffer);
}

export async function encodeImage(image, format = 'png', opts = {}) {
  const { encodePng, encodeJpeg, encodeWebp } = await loadWasm();
  if (format === 'webp') return Buffer.from(await encodeWebp(image, { quality: opts.quality ?? 85 }));
  if (format === 'jpeg' || format === 'jpg') return Buffer.from(await encodeJpeg(image, { quality: opts.quality ?? 88 }));
  return Buffer.from(await encodePng(image));
}

/** Redimensiona manteniendo la proporción y rellenando con transparencia/color. */
export async function resizeImage(image, width, height, { fit = 'contain', background = [0, 0, 0, 0] } = {}) {
  const { resize, initResize } = await loadWasm();
  await initResize();
  const sw = image.width, sh = image.height;
  const scale = fit === 'cover'
    ? Math.max(width / sw, height / sh)
    : Math.min(width / sw, height / sh);
  const nw = Math.max(1, Math.round(sw * scale));
  const nh = Math.max(1, Math.round(sh * scale));
  const resized = (nw === sw && nh === sh) ? image : await resize(image, { width: nw, height: nh });
  if (nw === width && nh === height) return resized;

  const out = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) out.set(background, i * 4);
  const ox = Math.floor((width - nw) / 2);
  const oy = Math.floor((height - nh) / 2);
  for (let y = 0; y < nh; y++) {
    const sy = y, ty = y + oy;
    if (ty < 0 || ty >= height) continue;
    const src = (sy * nw) * 4;
    const dst = (ty * width + ox) * 4;
    out.set(resized.data.subarray(src, src + nw * 4), dst);
  }
  return { width, height, data: out };
}

/* ─────────────────── EXIF para pack de stickers ─────────────────── */

/**
 * Añade los metadatos de pack a un WebP (nombre/autor del sticker).
 * Basado en el formato EXIF de WhatsApp.
 */
export function addStickerExif(webp, packName, author, { width = 512, height = 512 } = {}) {
  if (webp.subarray(0, 4).toString() !== 'RIFF' || webp.subarray(8, 12).toString() !== 'WEBP') {
    return webp; // no es WebP: devolvemos el original
  }

  const json = Buffer.from(JSON.stringify({
    'sticker-pack-id': crypto.randomBytes(8).toString('hex'),
    'sticker-pack-name': String(packName || 'ZYKRON').slice(0, 60),
    'sticker-pack-publisher': String(author || 'Chikitin').slice(0, 60),
    emojis: ['👑', '🤖'],
    'android-app-store-link': 'https://play.google.com/store/apps/details?id=com.whatsapp',
    'ios-app-store-link': 'https://apps.apple.com/app/whatsapp-messenger/id310633997'
  }), 'utf8');

  // Cabecera EXIF mínima (little endian, etiqueta 0x5741 de WhatsApp)
  const header = Buffer.from([
    0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00
  ]);
  header.writeUInt32LE(json.length + 6, 16);
  const exif = Buffer.concat([header, json]);

  // Lee los chunks del RIFF
  const chunks = [];
  let offset = 12;
  while (offset + 8 <= webp.length) {
    const fourcc = webp.subarray(offset, offset + 4).toString('latin1');
    const size = webp.readUInt32LE(offset + 4);
    if (offset + 8 + size > webp.length) break;
    chunks.push({ fourcc, data: Buffer.from(webp.subarray(offset + 8, offset + 8 + size)) });
    offset += 8 + size + (size % 2);
  }
  if (!chunks.length) return webp;

  // Quita EXIF/VP8X anteriores y reconstruye VP8X con el flag EXIF + tamaño real.
  const rest = chunks.filter(c => !['EXIF', 'VP8X'].includes(c.fourcc));
  const animated = rest.some(c => ['ANIM', 'ANMF'].includes(c.fourcc));
  const vp8x = Buffer.alloc(10);
  vp8x[0] = 0x08 | (animated ? 0x02 : 0x10); // EXIF + (animación | alpha)
  vp8x.writeUIntLE(Math.max(0, width - 1), 4, 3);
  vp8x.writeUIntLE(Math.max(0, height - 1), 7, 3);

  const ordered = [{ fourcc: 'VP8X', data: vp8x }, ...rest, { fourcc: 'EXIF', data: exif }];
  const body = [];
  for (const c of ordered) {
    const head = Buffer.alloc(8);
    head.write(c.fourcc, 0, 'latin1');
    head.writeUInt32LE(c.data.length, 4);
    body.push(head, c.data, c.data.length % 2 ? Buffer.from([0]) : Buffer.alloc(0));
  }
  const payload = Buffer.concat(body);
  const out = Buffer.alloc(12 + payload.length);
  out.write('RIFF', 0, 'latin1');
  out.writeUInt32LE(4 + payload.length, 4);
  out.write('WEBP', 8, 'latin1');
  payload.copy(out, 12);
  return out;
}

/**
 * Convierte cualquier imagen a sticker WebP 512×512.
 * @param {Buffer} buffer  imagen (png/jpg/webp/gif)
 * @param {object} opts    { animated, pack, author, quality }
 */
export async function toSticker(buffer, { pack = 'ZYKRON', author = 'Chikitin', quality = 82, animated = false } = {}) {
  const type = sniffType(buffer);
  if (!type) throw new Error('El archivo no es una imagen válida');

  // Video/GIF animado → ffmpeg
  if (animated || type === 'gif' || type === 'mp4') {
    if (!hasFfmpeg()) throw new Error('Para stickers animados instala ffmpeg:\n› Termux: pkg install ffmpeg\n› Windows: winget install ffmpeg');
    const out = await ffmpegToBuffer(buffer, [
      '-t', '6', '-vf', 'fps=12,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000',
      '-vcodec', 'libwebp', '-lossless', '0', '-compression_level', '4',
      '-q:v', String(Math.max(10, Math.round(100 - quality))), '-loop', '0',
      '-preset', 'picture', '-an', '-vsync', '0', '-s', '512:512'
    ], 'webp');
    if (out?.length) return addStickerExif(out, pack, author, { width: 512, height: 512 });
  }

  const img = await decodeImage(buffer, type);
  const sticker = await resizeImage(img, 512, 512, { fit: 'contain' });
  const webp = await encodeImage(sticker, 'webp', { quality });
  return addStickerExif(webp, pack, author, { width: 512, height: 512 });
}

/** Convierte un sticker WebP a PNG (estático) o GIF (animado con ffmpeg). */
export async function stickerToImage(buffer) {
  const type = sniffType(buffer);
  if (type !== 'webp') {
    if (type === 'png' || type === 'jpeg') return buffer;
    throw new Error('El archivo no es un sticker WebP');
  }
  const animated = isAnimatedWebp(buffer);
  if (animated) {
    if (!hasFfmpeg()) throw new Error('Sticker animado → instala ffmpeg para convertirlo a MP4/GIF');
    return { buffer: await ffmpegToBuffer(buffer, ['-loop', '0'], 'gif'), ext: 'gif', mime: 'image/gif' };
  }
  const img = await decodeImage(buffer, 'webp');
  const png = await encodeImage(img, 'png');
  return { buffer: png, ext: 'png', mime: 'image/png' };
}

export function isAnimatedWebp(buffer) {
  if (sniffType(buffer) !== 'webp') return false;
  const idx = buffer.indexOf(Buffer.from('ANIM'));
  return idx > 0 && idx < 64;
}

/* ─────────────────── ffmpeg ─────────────────── */

let ffmpegChecked = false, ffmpegOk = false;
export function hasFfmpeg() {
  if (!ffmpegChecked) {
    ffmpegChecked = true;
    try {
      const r = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore', timeout: 5000 });
      ffmpegOk = r.status === 0;
    } catch { ffmpegOk = false; }
  }
  return ffmpegOk;
}

/** Ejecuta ffmpeg con un buffer de entrada y devuelve el buffer de salida. */
export function ffmpegToBuffer(input, args = [], format = 'png') {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(paths.tmp, { recursive: true });
    const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', ...args, '-f', format, 'pipe:1']);
    const chunkOut = [], chunkErr = [];
    const timer = setTimeout(() => { ff.kill('SIGKILL'); reject(new Error('ffmpeg tardó demasiado')); }, 120_000);
    ff.stdout.on('data', d => chunkOut.push(d));
    ff.stderr.on('data', d => chunkErr.push(d));
    ff.on('error', e => { clearTimeout(timer); reject(new Error(`ffmpeg no disponible: ${e.message}`)); });
    ff.on('close', code => {
      clearTimeout(timer);
      if (code === 0) resolve(Buffer.concat(chunkOut));
      else reject(new Error(Buffer.concat(chunkErr).toString().slice(0, 300) || `ffmpeg salió con ${code}`));
    });
    ff.stdin.on('error', () => { /* pipe cerrado */ });
    ff.stdin.end(input);
  });
}

/* ─────────────────── Descarga de medios de WhatsApp ─────────────────── */

const MEDIA_TYPES = { imageMessage: 'image', videoMessage: 'video', audioMessage: 'audio', documentMessage: 'document', stickerMessage: 'sticker' };

/**
 * Descarga el medio de un mensaje de WhatsApp.
 * @param {object} sock  socket de Baileys
 * @param {object} message  WAMessage (con key y message)
 * @param {object} opts { type, maxMB }
 * @returns {Promise<Buffer>}
 */
export async function downloadMedia(sock, message, { maxMB = limits.maxMediaMB } = {}) {
  const { downloadContentFromMessage, getContentType, normalizeMessageContent } = await import('baileys');
  if (!message?.message) throw new Error('Ese mensaje no tiene contenido');
  const content = normalizeMessageContent(message.message);
  const type = getContentType(content);
  const mediaType = MEDIA_TYPES[type];
  if (!mediaType) throw new Error('Ese mensaje no contiene imagen, video, audio ni documento');
  const inner = content[type];
  const size = Number(inner.fileLength || 0);
  if (size && size / 1024 / 1024 > maxMB) throw new Error(`El archivo pesa ${(size / 1024 / 1024).toFixed(1)} MB y el límite es ${maxMB} MB`);
  const stream = await downloadContentFromMessage(inner, mediaType);
  const chunks = [];
  let total = 0;
  for await (const chunk of stream) {
    total += chunk.length;
    if (total / 1024 / 1024 > maxMB) throw new Error(`El archivo supera el límite de ${maxMB} MB`);
    chunks.push(chunk);
  }
  const buf = Buffer.concat(chunks);
  if (!buf.length) throw new Error('No se pudo descargar el archivo (¿expirado?)');
  void sock;
  return buf;
}

/** Guarda un buffer en la carpeta temporal y devuelve la ruta. */
export function saveTemp(buffer, name = `file-${Date.now()}`) {
  fs.mkdirSync(paths.tmp, { recursive: true });
  const file = path.join(paths.tmp, name);
  fs.writeFileSync(file, buffer);
  return file;
}

/** Limpia archivos temporales de más de 1 hora. */
export function cleanTmp() {
  try {
    if (!fs.existsSync(paths.tmp)) return;
    const limit = Date.now() - 3_600_000;
    for (const f of fs.readdirSync(paths.tmp)) {
      const p = path.join(paths.tmp, f);
      try { if (fs.statSync(p).mtimeMs < limit) fs.rmSync(p, { force: true, recursive: true }); } catch { /* */ }
    }
  } catch (e) { logger.debug(`cleanTmp: ${e.message}`); }
}

export function guessExtension(mime = '') {
  const map = {
    'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
    'video/mp4': 'mp4', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg',
    'application/pdf': 'pdf', 'text/plain': 'txt', 'application/zip': 'zip'
  };
  return map[mime] || 'bin';
}

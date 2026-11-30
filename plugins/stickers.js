/**
 * 🎨 STICKERS — crear, convertir y editar stickers
 */

import { db } from '../lib/database.js';
import * as M from '../lib/messages.js';
import { toSticker, stickerToImage, downloadMedia, hasFfmpeg, addStickerExif, decodeImage, resizeImage, encodeImage } from '../lib/media.js';
import { card, rankCard, Canvas, drawText, hexToRgb, logoBanner, drawableText } from '../lib/canvas.js';
import { bot, logoBuffer } from '../config.js';
import { getTarget, freeText } from '../lib/target.js';
import { fetchBuffer, pick, randomInt, numberFromJid } from '../lib/utils.js';

const err = t => `❌ ${t}`;

/** Nombre del pack por defecto (configurable con .setnombre) */
const packName = () => db.bot.name || bot.name;

/** Nombre del pack: configurable por usuario con .setpack */
function packOf(ctx) {
  const u = db.user(ctx.sender);
  return {
    pack: u.stickerPack || packName(),
    author: u.stickerAuthor || bot.creator
  };
}

/** Descarga la imagen/video del mensaje citado, del propio mensaje o de una URL. */
async function getMediaInput(ctx, { allowUrl = true } = {}) {
  const url = (ctx.args || []).find(a => /^https?:\/\//i.test(a));
  if (url && allowUrl) {
    const { buffer } = await fetchBuffer(url, { maxBytes: 25 * 1024 * 1024 });
    return buffer;
  }
  if (ctx.quoted?.message) {
    return downloadMedia(ctx.wa, { key: ctx.quoted.key, message: ctx.quoted.message });
  }
  if (['imageMessage', 'videoMessage', 'stickerMessage', 'documentMessage'].includes(ctx.type)) {
    return downloadMedia(ctx.wa, ctx.waMessage);
  }
  return null;
}

export default [
  {
    name: 'sticker',
    alias: ['s', 'stiker', 'figu', 'stickergen'],
    category: 'stickers',
    description: 'Convierte una imagen, video o GIF en sticker (responde o envía con el comando)',
    usage: 'sticker (responde a una imagen) o sticker https://url-de-imagen',
    examples: ['sticker', 'sticker https://ejemplo.com/foto.jpg'],
    cooldown: 3,
    execute: async (ctx) => {
      await ctx.presence('composing');
      const buf = await getMediaInput(ctx);
      if (!buf) {
        return ctx.reply('🎨 *CÓMO CREAR UN STICKER*\n\n› Responde a una imagen o video con *.sticker*\n› O envía la imagen con el comando en el pie de foto\n› También acepta URLs: *.sticker https://...*');
      }
      const { pack, author } = packOf(ctx);
      const isVideo = ctx.type === 'videoMessage' || ctx.quotedType === 'videoMessage';
      const sticker = await toSticker(buf, { pack, author, animated: isVideo });
      await M.sendSticker(ctx.sock, ctx.chat, sticker, { quoted: ctx.waMessage });
    }
  },
  {
    name: 'take',
    alias: ['steal', 'pack', 'wm', 'firmar'],
    category: 'stickers',
    description: 'Cambia el nombre del pack de un sticker',
    usage: 'take Nombre del pack | Autor',
    examples: ['take Zykron Stickers | Chikitin'],
    execute: async (ctx) => {
      if (!['stickerMessage'].includes(ctx.quotedType || ctx.type)) {
        return ctx.reply(err('Responde a un *sticker* con este comando.'));
      }
      const buf = await ctx.sock.download(ctx.quoted?.message ? { key: ctx.quoted.key, message: ctx.quoted.message } : ctx.waMessage);
      const raw = ctx.text?.trim();
      let pack = packName(), author = bot.creator;
      if (raw) {
        const [p, a] = raw.split('|').map(s => s.trim());
        pack = p || pack;
        author = a || author;
      }
      const sticker = addStickerExif(buf, pack, author);
      await M.sendSticker(ctx.sock, ctx.chat, sticker, { quoted: ctx.waMessage });
    }
  },
  {
    name: 'toimg',
    alias: ['toimage', 'aimagen', 'unsticker'],
    category: 'stickers',
    description: 'Convierte un sticker en imagen PNG (o GIF si es animado)',
    execute: async (ctx) => {
      const type = ctx.quotedType || ctx.type;
      if (type !== 'stickerMessage') return ctx.reply(err('Responde a un *sticker* con este comando.'));
      const buf = await ctx.sock.download(ctx.quoted?.message ? { key: ctx.quoted.key, message: ctx.quoted.message } : ctx.waMessage);
      const out = await stickerToImage(buf);
      if (out.mime === 'image/gif') {
        return M.sendVideo(ctx.sock, ctx.chat, out.buffer, '', { gifPlayback: true, quoted: ctx.waMessage });
      }
      await M.sendImage(ctx.sock, ctx.chat, out.buffer, '🖼️ Sticker convertido a imagen', { quoted: ctx.waMessage });
    }
  },
  {
    name: 'attp',
    alias: ['textosticker', 'stickertexto'],
    category: 'stickers',
    description: 'Crea un sticker con texto de colores y fondo transparente',
    usage: 'attp Tu texto aquí',
    examples: ['attp ZYKRON'],
    cooldown: 4,
    execute: async (ctx) => {
      const text = freeText(ctx);
      if (!text) return ctx.reply(err(`Escribe el texto.\nEjemplo: *${ctx.prefix}attp Hola mundo*`));
      await ctx.presence('composing');
      const t = drawableText(text.slice(0, 80)) || 'ZYKRON';
      const W = 512, H = 512;
      const c = new Canvas(W, H, [0, 0, 0, 0]);
      const colors = ['#a855f7', '#ec4899', '#22d3ee', '#facc15', '#4ade80', '#fb7185'];
      const lines = t.split('\n').flatMap(l => wrap(l, 11)).slice(0, 5);
      const size = Math.min(70, Math.floor(440 / Math.max(4, ...lines.map(l => l.length))) );
      const scale = Math.max(3, Math.floor(size / 5));
      const totalH = lines.length * scale * 9;
      let y = (H - totalH) / 2;
      for (const line of lines) {
        const w = [...line].length * 6 * scale;
        let x = (W - w) / 2;
        for (const ch of line) {
          drawText(c, ch, x, y, { scale, color: [...hexToRgb(pick(colors)), 255], shadow: [20, 0, 40] });
          x += 6 * scale;
        }
        y += scale * 9;
      }
      const { pack, author } = packOf(ctx);
      const webp = await encodeImage(c.toImageData(), 'webp', { quality: 90 });
      const sticker = addStickerExif(webp, pack, author, { width: W, height: H });
      await M.sendSticker(ctx.sock, ctx.chat, sticker, { quoted: ctx.waMessage });
    }
  },
  {
    name: 'stickerlogo',
    alias: ['logosticker', 'stklogo'],
    category: 'stickers',
    description: 'Sticker con el logo oficial de ZYKRON',
    execute: async (ctx) => {
      if (!logoBuffer) return ctx.reply(err('No se encontró el logo del bot.'));
      await ctx.presence('composing');
      const { pack, author } = packOf(ctx);
      const sticker = await toSticker(logoBuffer, { pack, author });
      await M.sendSticker(ctx.sock, ctx.chat, sticker, { quoted: ctx.waMessage });
    }
  },
  {
    name: 'qc',
    alias: ['quote', 'cita'],
    category: 'stickers',
    description: 'Crea un sticker tipo cita con el texto que respondas',
    usage: 'qc (responde a un mensaje)',
    execute: async (ctx) => {
      const text = ctx.quotedText || freeText(ctx);
      if (!text) return ctx.reply(err('Responde al mensaje que quieres citar, o escribe el texto.'));
      await ctx.presence('composing');
      const name = ctx.quotedJid ? numberFromJid(ctx.quotedJid) : (ctx.pushName || 'Alguien');
      const lines = wrap(drawableText(text).slice(0, 180) || 'ZYKRON', 32).slice(0, 7);
      const H = 200 + lines.length * 34;
      const c = new Canvas(512, Math.min(512, Math.max(320, H)), [0, 0, 0, 0]);
      const h = c.height;
      c.fillRoundRect(16, 24, 480, h - 48, 26, [24, 12, 46, 245]);
      c.strokeRoundRect(16, 24, 480, h - 48, 26, 3, [...hexToRgb('#7b2ff7'), 230]);
      // barra de acento
      c.fillRoundRect(16, 24, 14, h - 48, 7, [...hexToRgb('#a855f7'), 255]);
      let y = 60;
      for (const l of lines) {
        drawText(c, l, 52, y, { scale: 2, color: [235, 230, 255] });
        y += 30;
      }
      drawText(c, `- ${name}`.slice(0, 26), 52, y + 14, { scale: 2, color: [...hexToRgb('#22d3ee')] });
      drawText(c, bot.name, 400, h - 74, { scale: 2, color: [150, 120, 200] });
      const { pack, author } = packOf(ctx);
      const webp = await encodeImage(c.toImageData(), 'webp', { quality: 88 });
      await M.sendSticker(ctx.sock, ctx.chat, addStickerExif(webp, pack, author, { width: c.width, height: c.height }), { quoted: ctx.waMessage });
    }
  },
  {
    name: 'brat',
    alias: ['bratstick'],
    category: 'stickers',
    description: 'Sticker estilo "brat" con fondo verde y texto negro',
    usage: 'brat tu texto',
    execute: async (ctx) => {
      const text = freeText(ctx) || ctx.quotedText;
      if (!text) return ctx.reply(err('Escribe el texto para el sticker.'));
      await ctx.presence('composing');
      const c = new Canvas(512, 512, [...hexToRgb('#9df58b'), 255]);
      const lines = wrap(drawableText(text).slice(0, 60).toLowerCase() || 'zykron', 14).slice(0, 6);
      const totalH = lines.length * 52;
      let y = (512 - totalH) / 2;
      for (const l of lines) {
        drawText(c, l, 256, y, { scale: 5, color: [10, 10, 10], align: 'center' });
        y += 52;
      }
      const { pack, author } = packOf(ctx);
      const webp = await encodeImage(c.toImageData(), 'webp', { quality: 90 });
      await M.sendSticker(ctx.sock, ctx.chat, addStickerExif(webp, pack, author), { quoted: ctx.waMessage });
    }
  },
  {
    name: 'setpack',
    alias: ['packname', 'nombrepack'],
    category: 'stickers',
    description: 'Cambia el nombre del pack de tus stickers',
    usage: 'setpack Nombre | Autor',
    examples: ['setpack Mis Stickers | Chikitin'],
    execute: async (ctx) => {
      const raw = ctx.text?.trim();
      if (!raw) {
        const p = packOf(ctx);
        return ctx.reply(`📦 *PACK ACTUAL*\n│ Nombre: *${p.pack}*\n│ Autor : *${p.author}*\n\nUso: *${ctx.prefix}setpack Nombre | Autor*`);
      }
      const [pack, author] = raw.split('|').map(s => s.trim());
      const u = db.user(ctx.sender);
      u.stickerPack = pack.slice(0, 40) || undefined;
      u.stickerAuthor = (author || '').slice(0, 40) || undefined;
      db.touch();
      await ctx.reply(`✅ Pack actualizado.\n│ Nombre: *${u.stickerPack || packName()}*\n│ Autor : *${u.stickerAuthor || bot.creator}*`);
    }
  },
  {
    name: 'emojimix',
    alias: ['mix', 'emojisto'],
    category: 'stickers',
    description: 'Combina dos emojis en un sticker',
    usage: 'emojimix 😎 + 🔥',
    examples: ['emojimix 😎🔥'],
    execute: async (ctx) => {
      const raw = freeText(ctx).replace(/\s*\+\s*/g, '');
      const emojis = [...raw].filter(e => /\p{Emoji}/u.test(e) && e !== '\ufe0f');
      if (emojis.length < 2) {
        return ctx.reply(err(`Escribe dos emojis.\nEjemplo: *${ctx.prefix}emojimix 😎🔥*`));
      }
      const [a, b] = emojis;
      try {
        const { buffer } = await fetchBuffer(`https://emojik.vercel.app/s/${encodeURIComponent(a)}_${encodeURIComponent(b)}?size=512`, { timeoutMs: 15000 });
        if (buffer.length > 200) {
          const { pack, author } = packOf(ctx);
          const sticker = await toSticker(buffer, { pack, author });
          return M.sendSticker(ctx.sock, ctx.chat, sticker, { quoted: ctx.waMessage });
        }
      } catch { /* usa respaldo */ }
      await ctx.reply(`😕 No se pudo combinar *${a}${b}*.\n> Esta función necesita internet.`);
    }
  },
  {
    name: 'stk-info',
    alias: ['stickerinfo'],
    category: 'stickers',
    hidden: true,
    description: 'Muestra información del sticker citado',
    execute: async (ctx) => {
      const type = ctx.quotedType || ctx.type;
      if (type !== 'stickerMessage') return ctx.reply(err('Responde a un sticker.'));
      const buf = await ctx.sock.download(ctx.quoted?.message ? { key: ctx.quoted.key, message: ctx.quoted.message } : ctx.waMessage);
      const { isAnimatedWebp } = await import('../lib/media.js');
      const raw = buf.toString('latin1');
      const packName = raw.match(/"sticker-pack-name":"([^"]+)"/)?.[1] || 'desconocido';
      const publisher = raw.match(/"sticker-pack-publisher":"([^"]+)"/)?.[1] || 'desconocido';
      await ctx.reply(`🎨 *INFO DEL STICKER*\n│ 📦 Pack   : *${packName}*\n│ 👤 Autor  : *${publisher}*\n│ 🎞️ Animado: *${isAnimatedWebp(buf) ? 'Sí' : 'No'}*\n│ 📏 Peso   : *${(buf.length / 1024).toFixed(1)} KB*`);
    }
  }
];

/* ─────────── helpers ─────────── */

function wrap(text, width) {
  const words = String(text).split(/\s+/);
  const out = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > width) { if (line) out.push(line); line = w; }
    else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  return out.length ? out : [''];
}

/**
 * 🖼️ IMAGEN — herramientas de foto, tarjetas, perfiles y edición
 */

import { db } from '../lib/database.js';
import * as M from '../lib/messages.js';
import {
  downloadMedia, decodeImage, encodeImage, resizeImage, hasFfmpeg, ffmpegToBuffer
} from '../lib/media.js';
import { card, rankCard, logoBanner, Canvas, drawText, hexToRgb, drawableText } from '../lib/canvas.js';
import { bot, logoBuffer } from '../config.js';
import { getTarget, freeText } from '../lib/target.js';
import { fetchBuffer, fetchJson, formatNumber, numberFromJid, isImageUrl, pick, progressBar } from '../lib/utils.js';
import { levelFromXp, xpToNext, xpForLevel } from '../lib/client.js';
import { menuImage, logoImageData } from '../lib/menu.js';

const err = t => `❌ ${t}`;

/** Obtiene una imagen de: URL, cita, mensaje propio o avatar de un usuario. */
async function getImage(ctx, { useAvatar = true } = {}) {
  const url = (ctx.args || []).find(a => /^https?:\/\//i.test(a));
  if (url) {
    const { buffer } = await fetchBuffer(url);
    return buffer;
  }
  if (ctx.quoted?.message && ['imageMessage', 'stickerMessage'].includes(ctx.quotedType)) {
    return downloadMedia(ctx.wa, { key: ctx.quoted.key, message: ctx.quoted.message });
  }
  if (['imageMessage', 'stickerMessage'].includes(ctx.type)) {
    return downloadMedia(ctx.wa, ctx.waMessage);
  }
  if (useAvatar) {
    const target = getTarget(ctx, { defaultToSender: true });
    const ppUrl = await ctx.wa.profilePictureUrl(target.jid, 'image').catch(() => null);
    if (ppUrl) {
      const { buffer } = await fetchBuffer(ppUrl, { timeoutMs: 12000 });
      return buffer;
    }
  }
  return null;
}

async function imageToCardImage(buf, w, h, bg = [0, 0, 0, 0]) {
  const img = await decodeImage(buf);
  return resizeImage(img, w, h, { fit: 'cover', background: bg });
}

export default [
  {
    name: 'perfil',
    alias: ['profile', 'yo', 'me'],
    category: 'imagen',
    description: 'Muestra tu tarjeta de perfil con nivel y monedas',
    execute: async (ctx) => {
      const target = getTarget(ctx, { defaultToSender: true });
      const user = db.user(target.jid);
      const rank = rankOf(ctx, target.jid);
      const next = xpToNext(user.xp);
      let avatar = null;
      try {
        const ppUrl = await ctx.wa.profilePictureUrl(target.jid, 'image').catch(() => null);
        if (ppUrl) {
          const { buffer } = await fetchBuffer(ppUrl, { timeoutMs: 10000 });
          avatar = await resizeImage(await decodeImage(buffer), 170, 170, { fit: 'cover' });
        }
      } catch { /* sin foto */ }

      const c = rankCard({
        name: user.name || target.name, level: user.level, xp: user.xp - xpForLevel(user.level),
        nextXp: Math.max(1, next - xpForLevel(user.level)), rank, coins: user.coins, avatar
      });
      const img = await encodeImage(c.toImageData(), 'jpeg', { quality: 88 });
      const text = `👤 *PERFIL DE ${(user.name || target.name).toUpperCase()}*\n\n│ ⭐ Nivel   : *${user.level}*\n│ ✨ XP      : *${user.xp}* (faltan ${Math.max(0, next - user.xp)})\n│ 💰 Monedas : *${formatNumber(user.coins)}*\n│ 🏦 Banco   : *${formatNumber(user.bank)}*\n│ 🏆 Ranking : *#${rank}*\n│ 💍 Pareja  : *${user.marry ? '@' + numberFromJid(user.marry) : 'nadie'}*\n│ ⌨️ Comandos: *${formatNumber(user.commands || 0)}*\n\n> ${bot.emoji} ${bot.name}`;
      await M.sendImage(ctx.sock, ctx.chat, img, text, { quoted: ctx.waMessage });
    }
  },
  {
    name: 'rank',
    alias: ['level', 'xp', 'lvl'],
    category: 'imagen',
    description: 'Muestra tu rango con barra de progreso',
    execute: async (ctx) => {
      const target = getTarget(ctx, { defaultToSender: true });
      const user = db.user(target.jid);
      const lvl = levelFromXp(user.xp);
      const next = xpToNext(user.xp);
      const cur = xpForLevel(lvl);
      const pct = Math.min(100, Math.round(((user.xp - cur) / Math.max(1, next - cur)) * 100));
      await ctx.reply(`🏆 *RANGO DE @${target.number}*\n\n│ ⭐ Nivel: *${lvl}*\n│ ✨ XP: *${formatNumber(user.xp)}*\n│ 📊 Progreso: ${progressBar(pct, 100, 12)}\n│ 🎯 Siguiente nivel: faltan *${Math.max(0, next - user.xp)} XP*\n│ 🏅 Posición global: *#${rankOf(ctx, target.jid)}*`, { mentions: [target.jid] });
    }
  },
  {
    name: 'welcomecard',
    alias: ['bienvenidaimg', 'tarjetabienvenida'],
    category: 'imagen',
    hidden: true,
    description: 'Genera una tarjeta de bienvenida de prueba',
    execute: async (ctx) => {
      const target = getTarget(ctx, { defaultToSender: true });
      let avatar = null;
      try {
        const ppUrl = await ctx.wa.profilePictureUrl(target.jid, 'image').catch(() => null);
        if (ppUrl) avatar = await resizeImage(await decodeImage((await fetchBuffer(ppUrl)).buffer), 132, 132, { fit: 'cover' });
      } catch { /* */ }
      const c = card({ title: 'BIENVENIDO', subtitle: `@${target.number}`, lines: ['GRUPO: ZYKRON', 'MIEMBROS: 100'], badge: 'NUEVO', avatar, footer: `${bot.name} BY ${bot.creator}` });
      await M.sendImage(ctx.sock, ctx.chat, await encodeImage(c.toImageData(), 'jpeg', { quality: 88 }), '👋 Tarjeta de bienvenida', { quoted: ctx.waMessage });
    }
  },
  {
    name: 'logo',
    alias: ['marca', 'banner'],
    category: 'imagen',
    description: 'Genera un banner con el logo de ZYKRON',
    usage: 'logo [texto]',
    execute: async (ctx) => {
      const text = (ctx.text || bot.name).toUpperCase().slice(0, 18);
      const logo = await logoImageData(180);
      const c = logoBanner({ text, sub: 'BOT DE WHATSAPP', logo });
      await M.sendImage(ctx.sock, ctx.chat, await encodeImage(c.toImageData(), 'jpeg', { quality: 90 }), `👑 ${bot.name} · by ${bot.creator}`, { quoted: ctx.waMessage });
    }
  },
  {
    name: 'foto',
    alias: ['pic', 'imagen'],
    category: 'imagen',
    description: 'Obtiene la foto de perfil de un usuario',
    usage: 'foto @usuario',
    execute: async (ctx) => {
      const target = getTarget(ctx, { defaultToSender: true });
      const url = await ctx.wa.profilePictureUrl(target.jid, 'image').catch(() => null);
      if (!url) return ctx.reply(`😕 *@${target.number}* no tiene foto de perfil visible.`, { mentions: [target.jid] });
      const { buffer } = await fetchBuffer(url);
      await M.sendImage(ctx.sock, ctx.chat, buffer, `📸 Foto de perfil de @${target.number}`, { mentions: [target.jid], quoted: ctx.waMessage });
    }
  },
  {
    name: 'gimg',
    alias: ['googleimg', 'buscarimg'],
    category: 'imagen',
    description: 'Busca imágenes en internet',
    usage: 'gimg gatos tiernos',
    examples: ['gimg زykron logo'],
    execute: async (ctx) => {
      const q = freeText(ctx);
      if (!q) return ctx.reply(err(`Escribe qué quieres buscar.\nEjemplo: *${ctx.prefix}gimg gatos*`));
      const { searchImages } = await import('../lib/search.js');
      const results = await searchImages(q, 3);
      if (!results.length) return ctx.reply('😕 No encontré imágenes.');
      for (const r of results) {
        try {
          const { buffer } = await fetchBuffer(r.url, { timeoutMs: 15000 });
          await M.sendImage(ctx.sock, ctx.chat, buffer, `🔍 *${q}*\n${r.title || ''}`.trim());
        } catch { /* siguiente */ }
      }
    }
  },
  {
    name: 'blur',
    alias: ['difuminar'],
    category: 'imagen',
    description: 'Aplica desenfoque a una imagen',
    execute: async (ctx) => {
      const buf = await getImage(ctx);
      if (!buf) return ctx.reply(err('Responde a una imagen o envía una URL.'));
      await ctx.presence('composing');
      if (hasFfmpeg()) {
        const out = await ffmpegToBuffer(buf, ['-vf', 'boxblur=8:2'], 'image2');
        return M.sendImage(ctx.sock, ctx.chat, out, '🌫️ Imagen difuminada', { quoted: ctx.waMessage });
      }
      // Desenfoque con caja sencilla
      const img = await decodeImage(buf);
      const out = boxBlur(img, 4);
      await M.sendImage(ctx.sock, ctx.chat, await encodeImage(out, 'jpeg', { quality: 88 }), '🌫️ Imagen difuminada', { quoted: ctx.waMessage });
    }
  },
  {
    name: 'espejo',
    alias: ['mirror', 'flip'],
    category: 'imagen',
    description: 'Voltea una imagen horizontalmente',
    execute: async (ctx) => {
      const buf = await getImage(ctx);
      if (!buf) return ctx.reply(err('Responde a una imagen.'));
      const img = await decodeImage(buf);
      const out = { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data.length) };
      for (let y = 0; y < img.height; y++) {
        for (let x = 0; x < img.width; x++) {
          const si = (y * img.width + (img.width - 1 - x)) * 4;
          out.data.set(img.data.subarray(si, si + 4), (y * img.width + x) * 4);
        }
      }
      await M.sendImage(ctx.sock, ctx.chat, await encodeImage(out, 'png'), '🪞 Imagen volteada', { quoted: ctx.waMessage });
    }
  },
  {
    name: 'brillo',
    alias: ['brightness', 'aclarar'],
    category: 'imagen',
    description: 'Ajusta el brillo de una imagen',
    usage: 'brillo 30',
    execute: async (ctx) => {
      const buf = await getImage(ctx);
      if (!buf) return ctx.reply(err('Responde a una imagen.'));
      const amount = Number(ctx.args.find(a => /^-?\d+$/.test(a)) || 30);
      const img = await decodeImage(buf);
      for (let i = 0; i < img.data.length; i += 4) {
        img.data[i] = clamp(img.data[i] + amount);
        img.data[i + 1] = clamp(img.data[i + 1] + amount);
        img.data[i + 2] = clamp(img.data[i + 2] + amount);
      }
      await M.sendImage(ctx.sock, ctx.chat, await encodeImage(img, 'jpeg', { quality: 88 }), `🔆 Brillo ${amount > 0 ? '+' : ''}${amount}`, { quoted: ctx.waMessage });
    }
  },
  {
    name: 'tovideo',
    alias: ['videos', 'mp4'],
    category: 'imagen',
    description: 'Convierte un sticker animado en video MP4',
    execute: async (ctx) => {
      const type = ctx.quotedType || ctx.type;
      if (!['stickerMessage', 'imageMessage'].includes(type)) return ctx.reply(err('Responde a un sticker animado o imagen.'));
      if (!hasFfmpeg()) return ctx.reply(err('Necesitas ffmpeg para esto.\n› Termux: *pkg install ffmpeg*\n› PC: *winget install ffmpeg*'));
      const buf = await ctx.sock.download(ctx.quoted?.message ? { key: ctx.quoted.key, message: ctx.quoted.message } : ctx.waMessage);
      const mp4 = await ffmpegToBuffer(buf, ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-vf', 'scale=512:512'], 'mp4');
      await M.sendVideo(ctx.sock, ctx.chat, mp4, '🎬 Sticker convertido a video', { quoted: ctx.waMessage });
    }
  },
  {
    name: 'audio',
    alias: ['tomp3', 'mp3'],
    category: 'imagen',
    description: 'Convierte un video o audio en nota de voz o MP3',
    execute: async (ctx) => {
      const type = ctx.quotedType || ctx.type;
      if (!['videoMessage', 'audioMessage', 'documentMessage'].includes(type)) return ctx.reply(err('Responde a un *video* o *audio*.'));
      if (!hasFfmpeg()) return ctx.reply(err('Necesitas ffmpeg para esto.\n› Termux: *pkg install ffmpeg*'));
      const buf = await ctx.sock.download(ctx.quoted?.message ? { key: ctx.quoted.key, message: ctx.quoted.message } : ctx.waMessage);
      if (ctx.args[0] === 'file') {
        const mp3 = await ffmpegToBuffer(buf, ['-vn', '-c:a', 'libmp3lame', '-b:a', '128k'], 'mp3');
        return M.sendDocument(ctx.sock, ctx.chat, mp3, 'audio/mpeg', `${bot.name.toLowerCase()}.mp3`, '🎵 Audio extraído', { quoted: ctx.waMessage });
      }
      const ogg = await ffmpegToBuffer(buf, ['-vn', '-c:a', 'libopus', '-b:a', '64k', '-ar', '48000', '-ac', '1'], 'ogg');
      await M.sendAudio(ctx.sock, ctx.chat, ogg, { ptt: true, mimetype: 'audio/ogg; codecs=opus' });
    }
  },
  {
    name: 'attp2',
    alias: ['textimage', 'fraseimagen'],
    category: 'imagen',
    description: 'Genera una imagen con texto sobre fondo degradado',
    usage: 'attp2 Tu frase',
    execute: async (ctx) => {
      const text = freeText(ctx) || ctx.quotedText;
      if (!text) return ctx.reply(err('Escribe el texto.'));
      const c = new Canvas(900, 500, [8, 4, 16, 255]);
      c.gradient(0, 0, 900, 500, '#1b0738', '#05030b', 'diagonal');
      c.glow(700, 120, 300, [168, 85, 247], 90);
      const lines = wrap(drawableText(text).slice(0, 160) || 'ZYKRON', 22).slice(0, 6);
      let y = (500 - lines.length * 44) / 2;
      for (const l of lines) {
        drawText(c, l, 450, y, { scale: 5, color: [245, 243, 255], align: 'center', shadow: [30, 0, 60] });
        y += 44;
      }
      drawText(c, `${bot.name} BY ${bot.creator}`, 450, 452, { scale: 2, color: [150, 130, 190], align: 'center' });
      await M.sendImage(ctx.sock, ctx.chat, await encodeImage(c.toImageData(), 'jpeg', { quality: 90 }), '', { quoted: ctx.waMessage });
    }
  },
  {
    name: 'iapfp',
    alias: ['crearperfil', 'pfp'],
    category: 'imagen',
    description: 'Genera una foto de perfil con tu nombre y estilo neón',
    usage: 'iapfp Tu Nombre',
    execute: async (ctx) => {
      const name = drawableText((freeText(ctx) || ctx.pushName || 'ZYKRON').slice(0, 16)) || 'ZYKRON';
      const c = new Canvas(640, 640, [8, 4, 16, 255]);
      c.gradient(0, 0, 640, 640, '#22074a', '#04020a', 'diagonal');
      c.glow(320, 260, 320, [168, 85, 247], 120);
      c.strokeCircle(320, 320, 300, 4, [...hexToRgb('#a855f7'), 200]);
      c.strokeCircle(320, 320, 288, 2, [...hexToRgb('#22d3ee'), 90]);
      // Aro interior con la inicial
      c.fillCircle(320, 292, 156, [...hexToRgb('#1b0738'), 235]);
      c.strokeCircle(320, 292, 156, 4, [...hexToRgb('#c084fc'), 230]);
      c.strokeCircle(320, 292, 168, 2, [...hexToRgb('#7b2ff7'), 120]);
      const initial = [...name][0]?.toUpperCase() || 'Z';
      drawText(c, initial, 320, 292 - 4 * 18, { scale: 18, color: [255, 255, 255], align: 'center', shadow: [90, 10, 150] });
      drawText(c, name.toUpperCase(), 320, 500, { scale: 5, color: [236, 72, 153], align: 'center', shadow: [60, 0, 40] });
      drawText(c, `${bot.name} BY ${bot.creator}`, 320, 570, { scale: 2, color: [150, 130, 190], align: 'center' });
      await M.sendImage(ctx.sock, ctx.chat, await encodeImage(c.toImageData(), 'png'), `🖼️ Foto de perfil para *${name}*`, { quoted: ctx.waMessage });
    }
  },
  {
    name: 'setpp',
    alias: ['setfoto', 'cambiarpfp', 'setpic'],
    category: 'imagen',
    description: 'Cambia la foto de perfil del bot (responde a una imagen)',
    owner: true,
    execute: async (ctx) => {
      const buf = await getImage(ctx, { useAvatar: false });
      if (!buf) return ctx.reply(err('Responde a una imagen con este comando.'));
      await ctx.wa.updateProfilePicture(ctx.wa.user.id, buf);
      await ctx.reply('✅ Foto de perfil del bot actualizada.');
    }
  },
  {
    name: 'setstatus',
    alias: ['estadobot', 'bio'],
    category: 'imagen',
    description: 'Cambia el estado (info) del bot',
    owner: true,
    usage: 'setstatus Nuevo estado',
    execute: async (ctx) => {
      const text = ctx.text?.trim();
      if (!text) return ctx.reply(err('Escribe el nuevo estado.'));
      await ctx.wa.updateProfileStatus(text.slice(0, 139));
      await ctx.reply('✅ Estado del bot actualizado.');
    }
  },
  {
    name: 'setnombre',
    alias: ['setnamebot', 'nombrebot'],
    category: 'imagen',
    owner: true,
    description: 'Cambia el nombre visible del bot',
    usage: 'setnombre ZYKRON',
    execute: async (ctx) => {
      const text = ctx.text?.trim();
      if (!text) return ctx.reply(err('Escribe el nuevo nombre.'));
      db.set('bot.name', text.slice(0, 25));
      await ctx.reply(`✅ Nombre del bot cambiado a *${db.bot.name}*.`);
    }
  },
  {
    name: 'sepiagris',
    alias: ['gris', 'grayscale'],
    category: 'imagen',
    description: 'Convierte una imagen a blanco y negro',
    execute: async (ctx) => {
      const buf = await getImage(ctx);
      if (!buf) return ctx.reply(err('Responde a una imagen.'));
      const img = await decodeImage(buf);
      for (let i = 0; i < img.data.length; i += 4) {
        const g = 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
        img.data[i] = img.data[i + 1] = img.data[i + 2] = g;
      }
      await M.sendImage(ctx.sock, ctx.chat, await encodeImage(img, 'jpeg', { quality: 88 }), '⚫ Imagen en blanco y negro', { quoted: ctx.waMessage });
    }
  },
  {
    name: 'invertir',
    alias: ['negativo', 'invert'],
    category: 'imagen',
    description: 'Invierte los colores de una imagen',
    execute: async (ctx) => {
      const buf = await getImage(ctx);
      if (!buf) return ctx.reply(err('Responde a una imagen.'));
      const img = await decodeImage(buf);
      for (let i = 0; i < img.data.length; i += 4) {
        img.data[i] = 255 - img.data[i];
        img.data[i + 1] = 255 - img.data[i + 1];
        img.data[i + 2] = 255 - img.data[i + 2];
      }
      await M.sendImage(ctx.sock, ctx.chat, await encodeImage(img, 'jpeg', { quality: 88 }), '🎨 Colores invertidos', { quoted: ctx.waMessage });
    }
  },
  {
    name: 'meme',
    alias: ['memegen'],
    category: 'imagen',
    description: 'Crea un meme con la imagen citada y tu texto',
    usage: 'meme texto de arriba | texto de abajo',
    execute: async (ctx) => {
      const buf = await getImage(ctx, { useAvatar: false });
      if (!buf) return ctx.reply(err('Responde a una imagen y escribe el texto.\nEjemplo: *.meme cuando | terminas todo*'));
      const [top = '', bottom = ''] = (ctx.text || ctx.quotedText || '').split('|').map(s => s.trim());
      const img = await decodeImage(buf);
      const scale = Math.max(3, Math.floor(img.width / 260));
      if (top) drawText(img, drawableText(top).slice(0, 30), img.width / 2, 12, { scale, color: [255, 255, 255], align: 'center', shadow: [0, 0, 0] });
      if (bottom) drawText(img, drawableText(bottom).slice(0, 30), img.width / 2, img.height - scale * 14, { scale, color: [255, 255, 255], align: 'center', shadow: [0, 0, 0] });
      await M.sendImage(ctx.sock, ctx.chat, await encodeImage(img, 'jpeg', { quality: 90 }), '', { quoted: ctx.waMessage });
    }
  },
  {
    name: 'video',
    alias: ['playvideo'],
    category: 'imagen',
    hidden: true,
    description: 'Convierte una imagen en video corto',
    execute: async (ctx) => {
      if (!hasFfmpeg()) return ctx.reply(err('Necesitas ffmpeg instalado.'));
      const buf = await getImage(ctx, { useAvatar: false });
      if (!buf) return ctx.reply(err('Responde a una imagen.'));
      const mp4 = await ffmpegToBuffer(buf, ['-loop', '1', '-t', '3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-vf', 'scale=720:-2'], 'mp4');
      await M.sendVideo(ctx.sock, ctx.chat, mp4, '🎬 Video generado', { quoted: ctx.waMessage });
    }
  }
];

/* ─────────── helpers ─────────── */

const clamp = v => Math.max(0, Math.min(255, v));

function rankOf(ctx, jid) {
  const users = Object.entries(db.data.users).map(([k, u]) => ({ jid: k, xp: u.xp || 0 })).sort((a, b) => b.xp - a.xp);
  const idx = users.findIndex(u => u.jid === jid);
  return idx === -1 ? users.length + 1 : idx + 1;
}

function boxBlur(img, radius = 3) {
  const { width: w, height: h, data } = img;
  const out = { width: w, height: h, data: new Uint8ClampedArray(data.length) };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const px = x + dx, py = y + dy;
          if (px < 0 || py < 0 || px >= w || py >= h) continue;
          const i = (py * w + px) * 4;
          r += data[i]; g += data[i + 1]; b += data[i + 2]; a += data[i + 3];
          n++;
        }
      }
      const o = (y * w + x) * 4;
      out.data[o] = r / n; out.data[o + 1] = g / n; out.data[o + 2] = b / n; out.data[o + 3] = a / n;
    }
  }
  return out;
}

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

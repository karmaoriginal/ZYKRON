/**
 * 📥 DESCARGAS — redes sociales y multimedia
 *
 * Nota: las APIs públicas cambian de un día para otro. Cada comando intenta
 * varios proveedores y, si ninguno responde, avisa con un mensaje claro.
 */

import * as M from '../lib/messages.js';
import { db } from '../lib/database.js';
import { bot } from '../config.js';
import { fetchJson, fetchText, fetchBuffer, extractUrls, isUrl, formatBytes } from '../lib/utils.js';
import { freeText } from '../lib/target.js';

const err = t => `❌ ${t}`;
const wait = t => `⏳ ${t}`;

function firstUrl(ctx) {
  const all = extractUrls(ctx.text || '');
  if (all.length) return all[0];
  if (ctx.quotedText) {
    const q = extractUrls(ctx.quotedText);
    if (q.length) return q[0];
  }
  const arg = ctx.args?.find(a => isUrl(a));
  return arg || null;
}

function needUrl(ctx, example) {
  return ctx.reply(err(`Necesito un enlace.\nEjemplo: *${ctx.prefix}${example}*`));
}

export default [
  {
    name: 'play',
    alias: ['ytmp3', 'musica', 'song'],
    category: 'descargas',
    description: 'Busca y descarga audio de YouTube',
    usage: 'play nombre de la canción',
    examples: ['play Bad Bunny Monaco', 'play https://youtu.be/...'],
    cooldown: 15,
    execute: async (ctx) => {
      const query = freeText(ctx);
      if (!query) return needUrl(ctx, 'play nombre de la canción');
      const status = await ctx.reply(wait('Buscando en YouTube'));
      try {
        const { ytSearch, ytAudio } = await import('../lib/ytdl.js');
        const video = isUrl(query) ? await ytSearch(query) : (await ytSearch(query))?.[0];
        const target = Array.isArray(video) ? video[0] : video;
        if (!target) return ctx.edit(status.key, err('No encontré resultados.'));

        await ctx.edit(status.key, `🎵 *${target.title}*\n⏱️ ${target.duration} · 👤 ${target.author}\n\n${wait('Descargando audio')}`);
        const audio = await ytAudio(target.url || target.id);
        if (!audio?.buffer?.length) return ctx.edit(status.key, err('No se pudo descargar el audio.'));
        await M.sendAudio(ctx.sock, ctx.chat, audio.buffer, { ptt: false, mimetype: audio.mimetype || 'audio/mp4' });
        await ctx.reply(`🎧 *${target.title}*\n> Descargado por ${db.bot.name || bot.name}`);
      } catch (e) {
        await ctx.edit(status.key, err(`No pude descargar el audio.\n> ${e.message.slice(0, 150)}`));
      }
    }
  },
  {
    name: 'ytmp4',
    alias: ['ytvideo', 'ytvideo2'],
    category: 'descargas',
    description: 'Descarga un video de YouTube',
    usage: 'ytmp4 https://youtu.be/...',
    cooldown: 20,
    execute: async (ctx) => {
      const url = firstUrl(ctx);
      if (!url) return needUrl(ctx, 'ytmp4 https://youtu.be/dQw4w9WgXcQ');
      const status = await ctx.reply(wait('Analizando video'));
      try {
        const { ytSearch, ytVideo } = await import('../lib/ytdl.js');
        const info = await ytSearch(url);
        const target = Array.isArray(info) ? info[0] : info;
        if (!target) return ctx.edit(status.key, err('Enlace inválido.'));
        await ctx.edit(status.key, `🎬 *${target.title}*\n⏱️ ${target.duration}\n\n${wait('Descargando video (puede tardar)')}`);
        const video = await ytVideo(target.url || target.id);
        if (!video?.buffer?.length) return ctx.edit(status.key, err('No se pudo descargar el video.'));
        if (video.buffer.length > 60 * 1024 * 1024) return ctx.edit(status.key, err('El video pesa demasiado (>60 MB). Prueba uno más corto.'));
        await M.sendVideo(ctx.sock, ctx.chat, video.buffer, `🎬 *${target.title}*`, { quoted: ctx.waMessage });
      } catch (e) {
        await ctx.edit(status.key, err(`No pude descargar el video.\n> ${e.message.slice(0, 150)}`));
      }
    }
  },
  {
    name: 'tiktok',
    alias: ['tt', 'ttdl'],
    category: 'descargas',
    description: 'Descarga un video de TikTok sin marca de agua',
    usage: 'tiktok https://vm.tiktok.com/...',
    cooldown: 15,
    execute: async (ctx) => {
      const url = firstUrl(ctx);
      if (!url || !url.includes('tiktok')) return ctx.reply(err(`Pásame un enlace de TikTok.\n${ctx.prefix}tiktok https://vm.tiktok.com/...`));
      const status = await ctx.reply(wait('Descargando TikTok'));
      try {
        const data = await fetchJson(`https://www.tikwm.com/api/?url=${encodeURIComponent(url)}&hd=1`, { timeoutMs: 25_000 });
        const v = data?.data;
        if (!v) throw new Error('No se pudo procesar el enlace');
        const videoUrl = v.hdplay || v.play || v.wmplay;
        const { buffer } = await fetchBuffer(videoUrl, { maxBytes: 60 * 1024 * 1024 });
        await ctx.edit(status.key, `🎵 *${v.title || 'TikTok'}*\n👤 ${v.author?.nickname || ''}`);
        await M.sendVideo(ctx.sock, ctx.chat, buffer, `🎵 *${v.title || 'Video de TikTok'}*\n👤 ${v.author?.nickname || ''}\n❤️ ${v.digg_count || 0} · 👀 ${v.play_count || 0}`, { quoted: ctx.waMessage });
      } catch (e) {
        await ctx.edit(status.key, err(`No pude descargar el TikTok.\n> ${e.message.slice(0, 120)}`));
      }
    }
  },
  {
    name: 'instagram',
    alias: ['ig', 'igdl', 'reel'],
    category: 'descargas',
    description: 'Descarga fotos o videos de Instagram',
    usage: 'instagram https://instagram.com/p/...',
    cooldown: 15,
    execute: async (ctx) => {
      const url = firstUrl(ctx);
      if (!url || !url.includes('instagram')) return ctx.reply(err('Pásame un enlace de Instagram.'));
      const status = await ctx.reply(wait('Descargando Instagram'));
      try {
        const data = await fetchJson(`https://snapinsta.app/api?url=${encodeURIComponent(url)}`, { timeoutMs: 20_000 }).catch(() => null);
        const media = data?.data || data?.url || data?.media;
        const direct = Array.isArray(media) ? media[0] : typeof media === 'string' ? media : null;
        if (!direct) throw new Error('Proveedor no disponible');
        const { buffer, mime } = await fetchBuffer(direct);
        await ctx.edit(status.key, '✅ Contenido encontrado');
        if (mime.includes('video')) await M.sendVideo(ctx.sock, ctx.chat, buffer, '📸 Instagram', { quoted: ctx.waMessage });
        else await M.sendImage(ctx.sock, ctx.chat, buffer, '📸 Instagram', { quoted: ctx.waMessage });
      } catch {
        await ctx.edit(status.key, err('Instagram bloquea las descargas automáticas con frecuencia.\n> Prueba de nuevo en un rato o usa otro enlace.'));
      }
    }
  },
  {
    name: 'facebook',
    alias: ['fb', 'fbdl'],
    category: 'descargas',
    description: 'Descarga un video de Facebook',
    usage: 'facebook https://facebook.com/...',
    cooldown: 15,
    execute: async (ctx) => {
      const url = firstUrl(ctx);
      if (!url || !/facebook|fb\.watch/.test(url)) return ctx.reply(err('Pásame un enlace de Facebook.'));
      const status = await ctx.reply(wait('Descargando Facebook'));
      try {
        const html = await fetchText(`https://www.getfvid.com/es/downloader?url=${encodeURIComponent(url)}`, { method: 'POST', timeoutMs: 20_000 });
        const mp4 = html.match(/href="(https:\/\/[^"]+\.mp4[^"]*)"/);
        if (!mp4) throw new Error('No se encontró el video');
        const { buffer } = await fetchBuffer(mp4[1], { maxBytes: 60 * 1024 * 1024 });
        await ctx.edit(status.key, '🎬 Video encontrado');
        await M.sendVideo(ctx.sock, ctx.chat, buffer, '📘 Facebook', { quoted: ctx.waMessage });
      } catch {
        await ctx.edit(status.key, err('No pude extraer el video de Facebook. Puede ser privado.'));
      }
    }
  },
  {
    name: 'twitter',
    alias: ['x', 'xdl', 'twdl'],
    category: 'descargas',
    description: 'Descarga videos de Twitter/X',
    usage: 'twitter https://x.com/.../status/...',
    cooldown: 15,
    execute: async (ctx) => {
      const url = firstUrl(ctx);
      if (!url || !/twitter\.com|x\.com/.test(url)) return ctx.reply(err('Pásame un enlace de X/Twitter.'));
      const status = await ctx.reply(wait('Buscando videos'));
      try {
        const data = await fetchJson(`https://api.vxtwitter.com/Twitter/status/${url.match(/status\/(\d+)/)?.[1]}`, { timeoutMs: 20_000 });
        const videos = data?.media_extended?.filter(m => m.type === 'video' || m.type === 'gif');
        if (!videos?.length) return ctx.edit(status.key, err('Ese tweet no tiene video.'));
        const { buffer } = await fetchBuffer(videos[0].url, { maxBytes: 60 * 1024 * 1024 });
        await ctx.edit(status.key, `🐦 ${data.user_name || 'Twitter'}`);
        await M.sendVideo(ctx.sock, ctx.chat, buffer, `🐦 *${data.user_name || 'Twitter'}*\n${data.text?.slice(0, 300) || ''}`, { quoted: ctx.waMessage });
      } catch (e) {
        await ctx.edit(status.key, err('No pude descargar el video de X.'));
      }
    }
  },
  {
    name: 'spotify',
    alias: ['spoti', 'spdl'],
    category: 'descargas',
    description: 'Descarga música de Spotify (busca en YouTube)',
    usage: 'spotify https://open.spotify.com/track/...',
    cooldown: 20,
    execute: async (ctx) => {
      const url = firstUrl(ctx);
      if (!url || !url.includes('spotify')) return ctx.reply(err('Pásame un enlace de Spotify.'));
      const status = await ctx.reply(wait('Buscando la canción'));
      try {
        const html = await fetchText(url, { timeoutMs: 20_000 });
        const title = html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] || '';
        const desc = html.match(/<meta property="og:description" content="([^"]+)"/)?.[1] || '';
        if (!title) throw new Error('No pude leer la canción');
        const { ytSearch, ytAudio } = await import('../lib/ytdl.js');
        const found = await ytSearch(`${title} ${desc}`.slice(0, 100));
        const target = Array.isArray(found) ? found[0] : found;
        if (!target) throw new Error('No la encontré en YouTube');
        await ctx.edit(status.key, `🎵 ${target.title}\n${wait('Descargando')}`);
        const audio = await ytAudio(target.url || target.id);
        await M.sendAudio(ctx.sock, ctx.chat, audio.buffer, { ptt: false, mimetype: audio.mimetype || 'audio/mp4' });
        await ctx.reply(`🎧 *${title}*\n> Encontrado en YouTube por ${ctx.sock.wa?.user?.name || 'ZYKRON'}`);
      } catch (e) {
        await ctx.edit(status.key, err(`No pude descargar la canción.\n> ${e.message.slice(0, 120)}`));
      }
    }
  },
  {
    name: 'imgbb',
    alias: ['subirimg'],
    category: 'descargas',
    description: 'Sube una imagen y obtén su enlace directo',
    execute: async (ctx) => {
      const type = ctx.quotedType || ctx.type;
      if (!['imageMessage', 'stickerMessage'].includes(type)) return ctx.reply(err('Responde a una imagen.'));
      const status = await ctx.reply(wait('Subiendo imagen'));
      try {
        const buf = await ctx.sock.download(ctx.quoted?.message ? { key: ctx.quoted.key, message: ctx.quoted.message } : ctx.waMessage);
        const form = new FormData();
        form.append('image', new Blob([buf]), 'imagen.png');
        const res = await fetch('https://0x0.st', { method: 'POST', body: form });
        const link = (await res.text()).trim();
        if (!/^https?:/.test(link)) throw new Error('El servicio no respondió');
        await ctx.edit(status.key, `🔗 *ENLACE DE LA IMAGEN*\n\n${link}\n\n> Copia y comparte (el servidor borra archivos viejos).`);
      } catch (e) {
        await ctx.edit(status.key, err('No se pudo subir la imagen en este momento.'));
      }
    }
  },
  {
    name: 'resize',
    alias: ['redimensionar', 'tamano'],
    category: 'descargas',
    description: 'Redimensiona una imagen',
    usage: 'resize 512',
    execute: async (ctx) => {
      const type = ctx.quotedType || ctx.type;
      if (type !== 'imageMessage') return ctx.reply(err('Responde a una imagen.'));
      const size = Number(ctx.args.find(a => /^\d+$/.test(a)) || 512);
      if (size < 16 || size > 4000) return ctx.reply(err('Usa un tamaño entre 16 y 4000.'));
      const { decodeImage, resizeImage, encodeImage } = await import('../lib/media.js');
      const buf = await ctx.sock.download(ctx.quoted?.message ? { key: ctx.quoted.key, message: ctx.quoted.message } : ctx.waMessage);
      const img = await resizeImage(await decodeImage(buf), size, size);
      await M.sendImage(ctx.sock, ctx.chat, await encodeImage(img, 'jpeg', { quality: 90 }), `🖼️ Imagen de ${size}×${size}`, { quoted: ctx.waMessage });
    }
  }
];

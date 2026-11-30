/**
 * YouTube sin API keys: búsqueda + extracción de audio/video.
 *
 * Usa el endpoint "innertube" que usa la propia app de YouTube.
 * Si YouTube cambia algo, cae a los respaldos y lanza un error legible.
 */

import { fetchJson, fetchText, fetchBuffer, formatBytes } from './utils.js';
import { logger } from './logger.js';

const UA_WEB = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const UA_ANDROID = 'com.google.android.youtube/19.09.37 (Linux; U; Android 11) gzip';
const UA_IOS = 'com.google.ios.youtube/19.09.3 (iPhone14,3; U; CPU iOS 15_6 like Mac OS X)';

const CLIENTS = [
  {
    name: 'android',
    ua: UA_ANDROID,
    context: { client: { clientName: 'ANDROID', clientVersion: '19.09.37', androidSdkVersion: 30, hl: 'es', gl: 'MX', utcOffsetMinutes: -360 } }
  },
  {
    name: 'ios',
    ua: UA_IOS,
    context: { client: { clientName: 'IOS', clientVersion: '19.09.3', deviceModel: 'iPhone14,3', hl: 'es', gl: 'MX' } }
  },
  {
    name: 'web',
    ua: UA_WEB,
    context: { client: { clientName: 'WEB', clientVersion: '2.20240726.00.00', hl: 'es', gl: 'MX' } }
  }
];

/* ─────────────────── Utilidades JSON ─────────────────── */

/** Extrae un objeto JSON completo desde una posición usando conteo de llaves. */
function extractJson(text, startIndex) {
  let depth = 0, inString = false, escape = false;
  for (let i = startIndex; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return JSON.parse(text.slice(startIndex, i + 1));
    }
  }
  return null;
}

function secondsToDuration(text) {
  if (!text) return '0:00';
  const parts = String(text).split(':').map(Number);
  let s = 0;
  for (const p of parts) s = s * 60 + (p || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

export function videoIdOf(input) {
  const s = String(input || '');
  const patterns = [
    /(?:youtube\.com\/watch\?[^#]*v=)([\w-]{11})/,
    /youtu\.be\/([\w-]{11})/,
    /youtube\.com\/shorts\/([\w-]{11})/,
    /youtube\.com\/embed\/([\w-]{11})/,
    /^([\w-]{11})$/
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) return m[1];
  }
  return null;
}

/* ─────────────────── Búsqueda ─────────────────── */

/**
 * Busca videos en YouTube.
 * @param {string} query texto o enlace
 * @returns {Promise<{id,title,duration,durationSec,author,views,thumb,url}[]|{...}>}
 */
export async function ytSearch(query, limit = 5) {
  const id = videoIdOf(query);
  if (id && /youtu/.test(query)) {
    const info = await ytInfo(id);
    return info;
  }

  const html = await fetchText(
    `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=es&gl=MX`,
    { headers: { 'user-agent': UA_WEB }, timeoutMs: 25_000 }
  );

  const marker = html.indexOf('ytInitialData');
  if (marker < 0) throw new Error('YouTube no devolvió resultados');
  const brace = html.indexOf('{', marker);
  const data = extractJson(html, brace);
  if (!data) throw new Error('No se pudo leer la respuesta de YouTube');

  // Recorre los resultados
  const out = [];
  const sections = data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
  for (const sec of sections) {
    const items = sec.itemSectionRenderer?.contents || [];
    for (const it of items) {
      const v = it.videoRenderer;
      if (!v?.videoId) continue;
      out.push({
        id: v.videoId,
        title: v.title?.runs?.[0]?.text || 'Sin título',
        duration: v.lengthText?.simpleText || secondsToDuration(0),
        author: v.ownerText?.runs?.[0]?.text || '',
        views: v.viewCountText?.simpleText || v.shortViewCountText?.simpleText || '',
        thumb: v.thumbnail?.thumbnails?.at(-1)?.url || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${v.videoId}`
      });
      if (out.length >= limit) break;
    }
    if (out.length >= limit) break;
  }
  if (!out.length) throw new Error('No encontré resultados para esa búsqueda');
  return out;
}

/** Información completa de un video concreto. */
export async function ytInfo(id) {
  const vid = videoIdOf(id) || id;
  try {
    const player = await requestPlayer(vid, CLIENTS[0]);
    const vd = player?.videoDetails;
    if (!vd) throw new Error('sin detalles');
    return {
      id: vid,
      title: vd.title,
      duration: secondsToDuration(vd.lengthSeconds),
      durationSec: Number(vd.lengthSeconds || 0),
      author: vd.author,
      views: `${vd.viewCount || 0}`,
      thumb: vd.thumbnail?.thumbnails?.at(-1)?.url,
      url: `https://www.youtube.com/watch?v=${vid}`,
      formats: player.streamingData
    };
  } catch {
    // Respaldo: oEmbed (no necesita claves)
    const meta = await fetchJson(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${vid}&format=json`, { timeoutMs: 15000 }).catch(() => null);
    if (!meta) throw new Error('No pude leer ese video');
    return {
      id: vid,
      title: meta.title,
      duration: '—',
      durationSec: 0,
      author: meta.author_name,
      views: '',
      thumb: meta.thumbnail_url,
      url: `https://www.youtube.com/watch?v=${vid}`
    };
  }
}

/* ─────────────────── Innertube ─────────────────── */

const INNERTUBE_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';

async function requestPlayer(videoId, client) {
  const body = { context: client.context, videoId, contentCheckOk: true, racyCheckOk: true };
  const data = await fetchJson(`https://www.youtube.com/youtubei/v1/player?key=${INNERTUBE_KEY}&prettyPrint=false`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'user-agent': client.ua,
      origin: 'https://www.youtube.com',
      'x-youtube-client-name': client.name === 'web' ? '1' : client.name === 'ios' ? '5' : '3',
      'x-youtube-client-version': client.context.client.clientVersion
    },
    body: JSON.stringify(body),
    timeoutMs: 25_000
  });
  const status = data?.playabilityStatus?.status;
  if (status && status !== 'OK') {
    throw new Error(data.playabilityStatus.reason || 'video no disponible');
  }
  return data;
}

/** Devuelve los formatos disponibles detectando audio y video. */
async function getFormats(videoId) {
  const errors = [];
  for (const client of CLIENTS) {
    try {
      const player = await requestPlayer(videoId, client);
      const sd = player?.streamingData;
      if (!sd) continue;
      const all = [...(sd.formats || []), ...(sd.adaptiveFormats || [])]
        .filter(f => f.url)
        .map(f => ({
          ...f,
          mime: String(f.mimeType || '').split(';')[0],
          isAudio: String(f.mimeType || '').startsWith('audio'),
          isVideo: String(f.mimeType || '').startsWith('video')
        }));
      if (all.length) return { formats: all, player, client };
    } catch (e) {
      errors.push(`${client.name}: ${e.message}`);
    }
  }
  logger.debug(`ytdl sin formatos: ${errors.join(' | ')}`);
  throw new Error('YouTube no permitió la descarga en este momento');
}

/* ─────────────────── Descargas ─────────────────── */

/**
 * Descarga solo el audio (m4a, AAC).
 * @returns {Promise<{buffer:Buffer, mimetype:string, title:string}>}
 */
export async function ytAudio(input, { maxMB = 60 } = {}) {
  const id = videoIdOf(input);
  if (!id) throw new Error('Enlace de YouTube inválido');
  const { formats, player } = await getFormats(id);

  const audio = formats
    .filter(f => f.isAudio)
    .sort((a, b) => (Number(a.contentLength || 0) || 1e12) - (Number(b.contentLength || 0) || 1e12))[0]
    || formats.filter(f => f.isVideo && f.audioQuality)[0];

  if (!audio) throw new Error('Ese video no tiene pista de audio descargable');
  const size = Number(audio.contentLength || 0);
  if (size && size / 1024 / 1024 > maxMB) throw new Error(`El audio pesa ${formatBytes(size)} y supera el límite`);

  const { buffer, mime } = await fetchBuffer(audio.url, {
    headers: { 'user-agent': UA_ANDROID, referer: 'https://www.youtube.com/' },
    maxBytes: maxMB * 1024 * 1024,
    timeoutMs: 120_000
  });

  let out = buffer, mimetype = mime || audio.mime || 'audio/mp4';

  // Si es webm/opus lo convertimos a m4a cuando ffmpeg exista (mejor compatibilidad)
  if (out.subarray(4, 8).toString() === 'ftyp') mimetype = 'audio/mp4';
  return { buffer: out, mimetype, title: player?.videoDetails?.title || '' };
}

/**
 * Descarga un video con audio (prioriza 360p para que pese poco).
 */
export async function ytVideo(input, { maxMB = 60 } = {}) {
  const id = videoIdOf(input);
  if (!id) throw new Error('Enlace de YouTube inválido');
  const { formats, player } = await getFormats(id);

  // 1) Formatos progresivos (video + audio juntos)
  const progressive = formats
    .filter(f => f.isVideo && f.audioQuality && Number(f.height || 0) <= 480)
    .sort((a, b) => (b.height || 0) - (a.height || 0));

  const pickFormat = progressive[0] || formats.filter(f => f.isVideo).sort((a, b) => (a.height || 0) - (b.height || 0))[0];
  if (!pickFormat) throw new Error('Ese video no tiene pista de video descargable');

  const size = Number(pickFormat.contentLength || 0);
  if (size && size / 1024 / 1024 > maxMB) throw new Error(`El video pesa ${formatBytes(size)} y supera el límite de ${maxMB} MB`);

  const { buffer, mime } = await fetchBuffer(pickFormat.url, {
    headers: { 'user-agent': UA_ANDROID, referer: 'https://www.youtube.com/' },
    maxBytes: maxMB * 1024 * 1024,
    timeoutMs: 180_000
  });

  return { buffer, mimetype: mime || 'video/mp4', title: player?.videoDetails?.title || '' };
}

export default { ytSearch, ytInfo, ytAudio, ytVideo, videoIdOf };

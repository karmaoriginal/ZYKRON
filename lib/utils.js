/**
 * Utilidades generales del bot (sin dependencias de WhatsApp).
 */

import { timeZone, locale } from '../config.js';

/* ───────────────────────── Tiempo ───────────────────────── */

export const delay = ms => new Promise(r => setTimeout(r, Number(ms) || 0));

/** Reintenta una función asíncrona con backoff. */
export async function retry(fn, { tries = 3, base = 800 } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try { return await fn(i); } catch (e) {
      lastErr = e;
      if (i < tries - 1) await delay(base * 2 ** i);
    }
  }
  throw lastErr;
}

/** Tiempo de espera para una promesa. */
export function timeout(promise, ms, label = 'tiempo de espera agotado') {
  let t;
  return Promise.race([
    promise.finally(() => clearTimeout(t)),
    new Promise((_, rej) => { t = setTimeout(() => rej(new Error(label)), ms); })
  ]);
}

export function now() { return Date.now(); }
export const unix = () => Math.floor(Date.now() / 1000);

export function dateFormat(ts = Date.now(), opts = {}) {
  const d = ts instanceof Date ? ts : new Date(ts);
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    day: '2-digit', month: '2-digit', year: 'numeric',
    ...opts
  }).format(d);
}

export function timeFormat(ts = Date.now(), opts = {}) {
  const d = ts instanceof Date ? ts : new Date(ts);
  return new Intl.DateTimeFormat(locale, {
    timeZone, hour: '2-digit', minute: '2-digit', hour12: opts.hour12 ?? false
  }).format(d);
}

export function fechaLarga(ts = Date.now()) {
  const d = ts instanceof Date ? ts : new Date(ts);
  const s = new Intl.DateTimeFormat('es-MX', {
    timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  }).format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function dayName(ts = Date.now()) {
  return new Intl.DateTimeFormat('es-MX', { timeZone, weekday: 'long' }).format(new Date(ts));
}

/** Convierte segundos a "1d 2h 3m 4s" */
export function formatDuration(totalSeconds) {
  let s = Math.max(0, Math.floor(totalSeconds));
  const d = Math.floor(s / 86400); s %= 86400;
  const h = Math.floor(s / 3600); s %= 3600;
  const m = Math.floor(s / 60); s %= 60;
  const out = [];
  if (d) out.push(`${d}d`);
  if (h) out.push(`${h}h`);
  if (m) out.push(`${m}m`);
  out.push(`${s}s`);
  return out.join(' ');
}

export function formatUptime(ms) { return formatDuration(Math.floor(ms / 1000)); }

export function formatDateFromSeconds(sec) {
  return new Date(Number(sec) * 1000).toISOString().replace('T', ' ').slice(0, 19);
}

/* ───────────────────────── Números y texto ───────────────────────── */

export const formatNumber = n => new Intl.NumberFormat(locale).format(Number(n) || 0);

export const compactNumber = n => new Intl.NumberFormat(locale, {
  notation: 'compact', maximumFractionDigits: 1
}).format(Number(n) || 0);

export function formatBytes(bytes, decimals = 2) {
  const b = Number(bytes) || 0;
  if (b < 1) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(b) / Math.log(k)), sizes.length - 1);
  return `${parseFloat((b / k ** i).toFixed(decimals))} ${sizes[i]}`;
}

export const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
export const randomFloat = (min, max) => Math.random() * (max - min) + min;
export const pick = arr => (Array.isArray(arr) && arr.length ? arr[Math.floor(Math.random() * arr.length)] : undefined);
export const pickMany = (arr, n) => shuffle([...arr]).slice(0, n);

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function chance(percent) { return Math.random() * 100 < percent; }

export function randId(len = 8) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

export function chunk(arr, size = 10) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export const titleCase = s => String(s).toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

export function slugify(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export const escapeRegExp = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Barra de progreso textual: ▓▓▓▓▓░░░░░ 50% */
export function progressBar(value, max = 100, size = 10, filled = '▓', empty = '░') {
  const pct = Math.max(0, Math.min(100, (Number(value) / (Number(max) || 1)) * 100));
  const n = Math.round((pct / 100) * size);
  return filled.repeat(n) + empty.repeat(size - n);
}

export function truncate(str, len = 100, suffix = '…') {
  const s = String(str ?? '');
  return s.length > len ? s.slice(0, len - suffix.length) + suffix : s;
}

export function wordWrap(text, width = 40) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > width) {
      if (line) lines.push(line);
      line = w;
    } else line = (line + ' ' + w).trim();
  }
  if (line) lines.push(line);
  return lines.join('\n');
}

/** Alinea columnas (aproximado, contempla emojis como ancho 2). */
export function padEnd(str, len, char = ' ') {
  const width = [...String(str)].reduce((acc, c) => {
    const cp = c.codePointAt(0);
    return acc + (cp >= 0x1f000 || (cp >= 0x2600 && cp <= 0x27bf) ? 2 : 1);
  }, 0);
  return String(str) + char.repeat(Math.max(0, len - width));
}

/** Tabla simple de dos columnas. */
export function table(rows, gap = 2) {
  const max = Math.max(...rows.map(r => [...String(r[0])].length));
  return rows.map(([a, b]) => `${padEnd(a, max + gap)}${b}`).join('\n');
}

/* ───────────────────────── URLs ───────────────────────── */

export const URL_REGEX = /https?:\/\/[^\s<>"']+/gi;

export function isUrl(text) {
  try { return ['http:', 'https:'].includes(new URL(String(text).trim()).protocol); }
  catch { return false; }
}

export const extractUrls = text => String(text).match(URL_REGEX) || [];

export function isImageUrl(url) {
  return /\.(png|jpe?g|gif|webp|bmp|svg)(\?.*)?$/i.test(String(url));
}

/* ───────────────────────── HTTP ───────────────────────── */

/**
 * Petición HTTP con tiempo límite que devuelve el cuerpo en texto o JSON.
 * Usa el fetch nativo de Node (18+) → cero dependencias extra.
 */
export async function fetchText(url, { headers = {}, timeoutMs = 25_000, method = 'GET', body, redirect } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method, body, redirect: redirect ?? 'follow',
      headers: {
        'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36',
        ...headers
      },
      signal: ctrl.signal
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return text;
  } finally { clearTimeout(t); }
}

export async function fetchJson(url, opts = {}) {
  const txt = await fetchText(url, opts);
  try { return JSON.parse(txt); } catch { throw new Error('La respuesta no es JSON válido'); }
}

export async function fetchBuffer(url, { headers = {}, timeoutMs = 30_000, maxBytes = 40 * 1024 * 1024 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': 'Mozilla/5.0 (Termux; Linux) ZYKRONBot', ...headers },
      signal: ctrl.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    const len = Number(res.headers.get('content-length') || 0);
    if (len && len > maxBytes) throw new Error(`El archivo pesa ${formatBytes(len)} y supera el límite`);
    const buf = Buffer.from(await res.arrayBuffer());
    return { buffer: buf, mime: (res.headers.get('content-type') || '').split(';')[0], url: res.url };
  } finally { clearTimeout(t); }
}

/* ───────────────────────── Registro de conversión ───────────────────────── */

/** Detecta el tipo de archivo por su firma (magic bytes). */
export function sniffType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  const hex = buffer.subarray(0, 12).toString('hex').toUpperCase();
  if (hex.startsWith('FFD8FF')) return 'jpeg';
  if (hex.startsWith('89504E47')) return 'png';
  if (hex.startsWith('47494638')) return 'gif';
  if (hex.startsWith('52494646') && buffer.subarray(8, 12).toString() === 'WEBP') return 'webp';
  if (hex.startsWith('25504446')) return 'pdf';
  if (hex.startsWith('504B0304')) return 'zip';
  if (hex.startsWith('664C6143')) return 'flac';
  if (hex.startsWith('494433') || hex.startsWith('FFFB') || hex.startsWith('FFF3')) return 'mp3';
  if (hex.startsWith('4F676753')) return 'ogg';
  if (buffer.subarray(4, 8).toString() === 'ftyp') return 'mp4';
  return null;
}

export const typeToMime = {
  jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
  pdf: 'application/pdf', zip: 'application/zip', mp3: 'audio/mpeg',
  flac: 'audio/flac', ogg: 'audio/ogg', mp4: 'video/mp4'
};

/* ───────────────────────── JID / menciones ───────────────────────── */

/** 5216671234567@s.whatsapp.net */
export const toJid = n => `${String(n).replace(/\D/g, '')}@s.whatsapp.net`;
export const numberFromJid = jid => String(jid || '').split('@')[0].split(':')[0];
export const isGroupJid = jid => String(jid || '').endsWith('@g.us');
export const isUserJid = jid => String(jid || '').endsWith('@s.whatsapp.net');

/** Menciona a un jid en el texto (WhatsApp necesita el texto @numero además). */
export function mention(jid) { return `@${numberFromJid(jid)}`; }

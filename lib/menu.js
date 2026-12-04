/**
 * Constructor del menú y la ayuda del bot.
 * El logo (assets/zykron.png) se envía siempre como imagen del menú.
 */

import { bot, logoBuffer, timeZone, ROOT } from '../config.js';
import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { db } from './database.js';
import { fechaLarga, timeFormat, formatUptime, formatNumber } from './utils.js';

/* ─────────────────── Metadatos de categorías ─────────────────── */

export const CATEGORIES = {
  general: { emoji: '🏠', label: 'GENERAL', desc: 'Información, menú y utilidades del bot' },
  admin: { emoji: '🛡️', label: 'ADMIN / GRUPO', desc: 'Control total del grupo' },
  owner: { emoji: '👑', label: 'OWNER', desc: 'Solo el dueño del bot' },
  diversión: { emoji: '🎮', label: 'DIVERSIÓN', desc: 'Juegos y entretenimiento' },
  economia: { emoji: '💰', label: 'ECONOMÍA', desc: 'Monedas, banco y trabajo' },
  stickers: { emoji: '🎨', label: 'STICKERS', desc: 'Crea, convierte y edita stickers' },
  imagen: { emoji: '🖼️', label: 'IMAGEN', desc: 'Herramientas de imagen y foto' },
  descargas: { emoji: '📥', label: 'DESCARGAS', desc: 'Redes sociales y descargas' },
  ia: { emoji: '🤖', label: 'INTELIGENCIA ARTIFICIAL', desc: 'ChatGPT, imágenes y análisis' },
  herramientas: { emoji: '🛠️', label: 'HERRAMIENTAS', desc: 'Utilidades para el día a día' },
  seguridad: { emoji: '🔒', label: 'SEGURIDAD', desc: 'Apodos, filtros, antilink, warnings' },
  texto: { emoji: '✍️', label: 'TEXTO', desc: 'Transformaciones y datos curiosos' },
  info: { emoji: '📊', label: 'INFORMACIÓN', desc: 'Perfil, stats, ping y estado' }
};

/* ─────────────────── Piezas de diseño ─────────────────── */

const T = '╭', TR = '╮', B = '╰', BR = '╯', H = '─', V = '│';

function catHeader(key) {
  const c = CATEGORIES[key] || { emoji: '📦', label: key.toUpperCase() };
  const title = `${c.emoji} ${c.label}`;
  const line = H.repeat(Math.max(6, 30 - title.length * 1.4));
  return `${T}${H.repeat(2)}「 ${title} 」${line}${TR}`;
}
const catFooter = () => `${B}${H.repeat(28)}${BR}`;

/* ─────────────────── Menú principal ─────────────────── */

const ORDER = ['general', 'info', 'diversión', 'economia', 'stickers', 'imagen', 'descargas', 'ia', 'herramientas', 'texto', 'seguridad', 'admin'];

function groupCommands(registry, isOwner) {
  const visible = registry.filter(p =>
    !p.hidden &&
    (!p.owner || isOwner) &&
    (!p.admin || isOwner) &&
    p.category !== 'owner'
  );
  const groups = new Map();
  for (const p of visible) {
    const k = p.category || 'general';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  const keys = [...groups.keys()].sort((a, b) => {
    const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
  return { groups, keys, visible };
}

function saludo() {
  const full = fechaLarga();            // "Lunes, 30 de noviembre de 2026"
  const dia = (full.split(',')[0] || '').toLowerCase();
  if (dia === 'sábado' || dia === 'domingo') return '¡Feliz fin de semana';
  const h = Number(new Intl.DateTimeFormat('es-MX', { timeZone, hour: '2-digit', hour12: false }).format(new Date()));
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

/**
 * Menú principal.
 * @param {object} opts { compact } — compact = versión corta para pie de foto
 */
export function buildMenu({ registry = [], prefix = '.', pushName = '', isOwner = false, uptime = 0, totalCmds = 0, compact = false } = {}) {
  const { groups, keys, visible } = groupCommands(registry, isOwner);
  const total = registry.length;
  const now = Date.now();
  const name = pushName ? pushName.split(' ')[0] : '';
  const mode = db.bot.public ? '🌐 Público' : '🔒 Privado';
  const botName = db.bot.name || bot.name;

  let out = `╭${'─'.repeat(30)}╮\n`;
  out += `│   ${bot.emoji} *${botName}* · Bot de WhatsApp\n`;
  out += `│   👑 Creador: *${bot.creator}*\n`;
  out += `╰${'─'.repeat(30)}╯\n\n`;
  out += `${saludo()}${name ? `, *${name}*` : ''}! 👋\n`;
  out += `📅 ${fechaLarga(now)} · 🕐 ${timeFormat(now)}\n\n`;
  out += `│ 🧩 Comandos: *${total}*\n`;
  out += `│ 🔣 Prefijo: *${prefix}* ( + / # ! )\n`;
  out += `│ ⏱️ Activo: *${formatUptime(uptime)}*\n`;
  out += `│ 🌐 Modo: ${mode}\n`;

  if (compact) {
    out += `\n┏━━━ 「 📂 CATEGORÍAS 」 ━━━\n`;
    for (const key of keys) {
      const c = CATEGORIES[key] || { emoji: '📦', label: key.toUpperCase() };
      out += `┃ ${c.emoji} ${c.label} — *${groups.get(key).length}*\n`;
    }
    out += `┗━━━━━━━━━━━━━━━━━━━━━━━\n\n`;
    out += `💡 *${prefix}menu <categoría>* → lista completa\n`;
    out += `💡 *${prefix}help <comando>* → cómo se usa\n`;
  } else {
    for (const key of keys) {
      const names = [...new Set(groups.get(key).map(p => p.name))];
      out += `\n${catHeader(key)}\n`;
      for (let i = 0; i < names.length; i += 3) {
        out += `${V} ${names.slice(i, i + 3).map(n => `◦ ${n}`).join('  ')}\n`;
      }
      out += `${catFooter()}\n`;
    }
    out += `\n${T}${H.repeat(3)}「 💡 AYUDA 」${H.repeat(14)}${TR}\n`;
    out += `${V} ${prefix}help <comando>  → detalle\n`;
    out += `${V} ${prefix}menu <categoría> → por categoría\n`;
    out += `${B}${H.repeat(27)}${BR}\n`;
  }

  out += `\n        👑 *${botName}* · by *${bot.creator}*`;
  return out;
}

/* ─────────────────── Menú de una categoría ─────────────────── */

export function buildCategoryMenu(key, registry = [], prefix = '.') {
  const cat = CATEGORIES[key];
  const plugins = registry.filter(p => (p.category || 'general') === key);
  if (!plugins.length) return null;
  let out = `${T}${H.repeat(2)}「 ${cat.emoji} ${cat.label} 」${H.repeat(6)}${TR}\n`;
  out += `${V} ${cat.desc}\n`;
  out += `${V} ${plugins.length} comandos\n`;
  out += `${B}${H.repeat(28)}${BR}\n\n`;
  for (const p of plugins.sort((a, b) => a.name.localeCompare(b.name))) {
    const alias = p.alias?.length ? ` (${p.alias.slice(0, 3).map(a => `${prefix}${a}`).join(' · ')})` : '';
    out += `${cat.emoji} *${prefix}${p.name}*${alias}${p.owner ? ' 👑' : p.admin ? ' 🛡️' : ''}\n`;
    out += `   ${V} ${p.description || 'Sin descripción'}\n`;
  }
  out += `\n👑 *${bot.name}* · by *${bot.creator}*`;
  return out;
}

/* ─────────────────── Ayuda de un comando ─────────────────── */

export function buildHelp(plugin, prefix = '.') {
  if (!plugin) return null;
  const alias = plugin.alias?.length ? plugin.alias.map(a => `${prefix}${a}`).join(', ') : 'ninguno';
  const c = CATEGORIES[plugin.category] || { emoji: '📦', label: 'GENERAL' };
  let out = `${T}${H.repeat(2)}「 ${plugin.emoji || c.emoji} ${plugin.name.toUpperCase()} 」${H.repeat(4)}${TR}\n`;
  out += `${V} 📝 ${plugin.description || 'Sin descripción'}\n`;
  out += `${V} 📂 Categoría: ${c.label}\n`;
  out += `${V} 🔤 Alias: ${alias}\n`;
  out += `${V} 🎯 Uso: ${prefix}${plugin.usage || plugin.name}\n`;
  if (plugin.examples?.length) {
    out += `${V} 💡 Ejemplos:\n`;
    for (const e of plugin.examples.slice(0, 4)) out += `${V}    ${prefix}${e}\n`;
  }
  out += `${V} 👑 ${plugin.owner ? 'Solo owner' : plugin.admin ? 'Solo admins' : 'Todos'}\n`;
  out += `${B}${H.repeat(30)}${BR}`;
  return out;
}

/* ─────────────────── Logo para el menú ─────────────────── */

let cachedLogo = null;

/**
 * Imagen que siempre acompaña al menú.
 * Prioriza el banner generado (assets/menu-banner.jpg); si no existe,
 * crea uno al vuelo con el logo original.
 */
export async function menuImage() {
  if (cachedLogo) return cachedLogo;
  try {
    const bannerPath = path.join(ROOT, 'assets', 'menu-banner.jpg');
    if (existsSync(bannerPath)) {
      cachedLogo = readFileSync(bannerPath);
      return cachedLogo;
    }
  } catch { /* sigue */ }

  if (!logoBuffer) return null;
  try {
    const { decodeImage, resizeImage, encodeImage } = await import('./media.js');
    const img = await decodeImage(logoBuffer, 'png');
    const squared = await resizeImage(img, 720, 720, { fit: 'cover' });
    cachedLogo = await encodeImage(squared, 'jpeg', { quality: 84 });
    return cachedLogo;
  } catch {
    cachedLogo = logoBuffer;
    return cachedLogo;
  }
}

/** Logo pequeño (para tarjetas y stickers del menú). */
export async function logoImageData(max = 256) {
  if (!logoBuffer) return null;
  try {
    const { decodeImage, resizeImage } = await import('./media.js');
    const img = await decodeImage(logoBuffer, 'png');
    return await resizeImage(img, max, max, { fit: 'cover' });
  } catch { return null; }
}

export default { CATEGORIES, buildMenu, buildCategoryMenu, buildHelp, menuImage, logoImageData };

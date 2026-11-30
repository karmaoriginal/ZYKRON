/**
 * Piezas de diseño reutilizables para que todos los mensajes del bot
 * se vean con el mismo estilo (morado / ZYKRON).
 */

import { bot } from '../config.js';
import { db } from './database.js';

export const BRAND = `${bot.emoji} *${bot.name}* · by *${bot.creator}*`;
export const NAME = () => db.bot.name || bot.name;
export const CREATOR = bot.creator;

const H = '─';

/** Título de sección: ┌──「 👑 TÍTULO 」──────┐ */
export function header(title, width = 34) {
  const t = String(title).toUpperCase();
  const pad = Math.max(2, width - t.length - 4);
  return `╭${H.repeat(2)}「 ${t} 」${H.repeat(pad)}╮`;
}

export function headerEnd(width = 34) {
  return `╰${H.repeat(width)}╯`;
}

/** Cuadro completo con título y líneas. */
export function box(title, lines = [], width = 34) {
  return [header(title, width), ...lines.map(l => `│ ${l}`), headerEnd(width)].join('\n');
}

/** Separador decorativo. */
export function divider(label = '') {
  if (!label) return H.repeat(26);
  return `───「 ${label} 」${H.repeat(Math.max(2, 20 - label.length))}`;
}

export function footer(text = '') {
  return text ? `\n\n> ${text}\n> ${BRAND}` : `\n\n> ${BRAND}`;
}

/* ─────────── Mensajes de estado ─────────── */

export const ok = (text) => `✅ ${text}`;
export const err = (text) => `❌ ${text}`;
export const warn = (text) => `⚠️ ${text}`;
export const info = (text) => `ℹ️ ${text}`;
export const wait = (text = 'Procesando') => `⏳ ${text}…`;

export function successBox(title, lines = []) {
  return `✅ *${title}*\n` + lines.map(l => `│ ${l}`).join('\n') + footer();
}

export function errorMsg(text) {
  return `❌ *UPS…*\n│ ${text}${footer()}`;
}

/** Lista numerada con viñetas. */
export function list(items, bullet = '•') {
  return items.map((it, i) => `${bullet} ${typeof it === 'string' ? it : `${i + 1}. ${it}`}`).join('\n');
}

/** Cita bonita. */
export function quoteBlock(text) {
  return String(text).split('\n').map(l => `> ${l}`).join('\n');
}

/** Tabla de clave → valor. */
export function kv(rows, sep = ' : ') {
  return rows.filter(Boolean).map(([k, v]) => `│ ${k}${sep}*${v}*`).join('\n');
}

/** Mensaje de comando no reconocido con sugerencias. */
export function notFound(cmd, suggestions = [], prefix = '.') {
  let out = `🤔 No conozco el comando *${cmd}*.\n`;
  if (suggestions.length) {
    out += `\n¿Quizá buscabas?\n`;
    out += suggestions.slice(0, 5).map(s => `› ${prefix}${s}`).join('\n');
  }
  out += `\n\nEscribe *${prefix}menu* para ver todo lo que puedo hacer.`;
  return out;
}

/** Texto de "falta un argumento". */
export function usage(plugin, prefix = '.') {
  return `📝 *USO CORRECTO*\n│ ${prefix}${plugin.usage || plugin.name}\n\nEjemplo:\n${(plugin.examples || []).map(e => `› ${prefix}${e}`).join('\n') || `› ${prefix}${plugin.name}`}${footer()}`;
}

/** Barra de progreso visual. */
export function bar(value, max, size = 12) {
  const pct = Math.max(0, Math.min(1, (Number(value) || 0) / (Number(max) || 1)));
  const filled = Math.round(pct * size);
  return `${'▓'.repeat(filled)}${'░'.repeat(size - filled)} ${Math.round(pct * 100)}%`;
}

/** Marca de tiempo relativa: "hace 3 min". */
export function ago(ts) {
  const s = Math.floor((Date.now() - Number(ts)) / 1000);
  if (s < 10) return 'ahora';
  if (s < 60) return `hace ${s} s`;
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  return `hace ${Math.floor(s / 86400)} d`;
}

export default {
  BRAND, NAME, CREATOR, header, headerEnd, box, divider, footer,
  ok, err, warn, info, wait, successBox, errorMsg, list, quoteBlock, kv,
  notFound, usage, bar, ago
};

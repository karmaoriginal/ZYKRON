/**
 * ┌──────────────────────────────────────────────────────────────┐
 * │  ZYKRON BOT  ·  config.js                                    │
 * │  Ajusta aquí todo el bot sin tocar el código de los comandos. │
 * └──────────────────────────────────────────────────────────────┘
 *
 * Creador: Chikitin
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';

export const ROOT = path.dirname(fileURLToPath(import.meta.url));

/* ────────────── Identidad del bot ────────────── */
export const bot = {
  name: 'ZYKRON',
  creator: 'Chikitin',
  emoji: '👑',
  version: '1.0.0',
  channel: 'https://whatsapp.com/channel/0029VaZYKRON',
  repo: 'https://github.com/karmaoriginal/ZYKRON',
  description: 'Bot de WhatsApp multifunción con 249 comandos.',
  // Se usa para los IDs internos de la base de datos (no lo cambies después).
  id: 'zykron'
};

/* ────────────── Prefijos ────────────── */
// Puedes usar varios prefijos a la vez.
export const prefixes = ['.', '/', '#', '!'];

// Respuestas rápidas SIN prefijo (solo frases exactas, en minúsculas).
export const noPrefix = new Set([
  'menu', 'menú', 'help', 'ayuda', 'hola', 'hi', 'hello',
  'buenas', 'buenos días', 'buenas tardes', 'buenas noches',
  'bot', 'ping', 'zikron', 'zykron', 'chikitin', 'gracias', 'thanks'
]);

/* ────────────── Formato de fecha ────────────── */
export const timeZone = 'America/Mexico_City';
export const locale = 'es-MX';

/* ────────────── Archivos y carpetas ────────────── */
export const paths = {
  logo: path.join(ROOT, 'assets', 'zykron.png'),
  authors: path.join(ROOT, 'assets', 'authors.json'),
  auth: path.join(ROOT, 'database', 'session'),
  store: path.join(ROOT, 'database', 'store.json'),
  database: path.join(ROOT, 'database', 'db.json'),
  tmp: path.join(ROOT, 'tmp')
};

// Logo oficial del bot (siempre se usa en el menú y mensajes de marca)
export const logoBuffer = (() => {
  try {
    if (existsSync(paths.logo)) return readFileSync(paths.logo);
  } catch { /* ignora */ }
  return null;
})();

/* ────────────── Conexión ────────────── */
export const connection = {
  // 'code' → vinculación con código de 8 dígitos (ÚNICO método soportado)
  //          WhatsApp → Dispositivos vinculados → Vincular con número de teléfono
  // (el QR quedó desactivado a propósito; ver legacyQr)
  method: process.env.ZYKRON_METHOD || 'code',
  /** método antiguo por QR: apagado salvo que se pida explícitamente */
  legacyQr: process.env.ZYKRON_QR === '1',
  /** preguntas de vinculación: número y código ingresado por el usuario */
  pairingPrompt: true,
  phoneNumber: process.env.ZYKRON_PHONE || '', // ej: 5216671234567
  browser: ['ZYKRON', 'Chrome', '1.0.0'],
  // Reconexión automática exponencial (ms)
  retry: {
    min: 2_000,
    max: 60_000
  }
};

/* ────────────── Dueños y control de acceso ────────────── */
// Números con permisos totales (formato internacional sin + ni espacios).
// Se puede ampliar con el comando .addowner a los owners registrados.
export const owners = (
  process.env.ZYKRON_OWNERS || ''
).split(',').map(s => s.replace(/\D/g, '')).filter(Boolean);

/* ────────────── Comportamiento por defecto ────────────── */
export const defaults = {
  public: false, // 🔒 false = modo privado (solo dueños y admins). Ver .modo público
  prefixRequired: true,
  antiLink: false,
  antiSpam: true,
  antiDelete: false,
  autoSticker: false,
  autoRead: false,
  autoTyping: true, // se lee y escribe justo antes de responder
  welcome: true,
  goodbye: true,
  cooldown: 0, // segundos entre comandos por usuario
  menuStyle: 'v2' // 'v1' = clásico · 'v2' = tarjeta con logo
};

/* ────────────── APIs externas (se editan con .setapi) ────────────── */
// Estas son las claves de respaldo; el dueño puede sustituirlas con .setapi.
export const apis = {
  // Proveedor de IA OpenAI-compatible (funciona con Groq, Google AI Studio, OpenRouter…)
  ai: {
    url: process.env.ZYKRON_AI_URL || 'https://text.pollinations.ai',
    key: process.env.ZYKRON_AI_KEY || '',
    model: process.env.ZYKRON_AI_MODEL || 'openai'
  }
};

/* ────────────── Límites ────────────── */
export const limits = {
  maxMediaMB: 30,
  maxCommandsPerMessage: 5,
  downloadTimeout: 20_000,
  httpTimeout: 25_000
};

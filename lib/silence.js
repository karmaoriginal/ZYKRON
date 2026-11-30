/**
 * Silenciador de los logs internos de «libsignal».
 *
 * libsignal es la librería de cifrado que usa Baileys y escribe sus trazas con
 * console.error/console.info directamente, ignorando el logger de Baileys:
 *
 *   Failed to decrypt message with any known session...
 *   Session error:Error: Bad MAC Error: Bad MAC (stack completo)
 *   Closing open session in favor of incoming prekey bundle
 *   Closing session: SessionEntry { ...volcado de claves... }
 *
 * Esas trazas son normales (un mensaje que no se puede descifrar y WhatsApp lo
 * reenvía), pero inundan la terminal de Termux y pueden llenar la memoria en
 * sesiones largas. Aquí las resumimos en una sola línea cada pocos segundos y
 * las contamos para el comando .sesion.
 *
 * Se instala ANTES de cargar Baileys (ver index.js).
 */

const original = {
  error: console.error.bind(console),
  warn: console.warn.bind(console),
  info: console.info.bind(console)
};

/** Prefijos de libsignal que se resumen en el contador */
const NOISE = [
  'Failed to decrypt message with any known session',
  'Session error:',
  'Closing open session in favor of incoming prekey bundle',
  'Closing session:',
  'Session already closed',
  'Session already open',
  'Opening session:',
  'Removing old closed session:',
  'Decrypted message with closed session',
  'V1 session storage migration error',
  'Migrating session to:',
  'Unhandled bucket type',
  'WARNING: Expected pubkey of length 33'
];

const MAC_ERRORS = ['Bad MAC', 'verifyMAC'];

const stats = {
  undecryptable: 0,
  mac: 0,
  rekeys: 0,
  other: 0,
  lastAt: 0,
  /** ¿el usuario pidió ver el detalle? (--debug o ZYKRON_DEBUG=1) */
  verbose: process.env.ZYKRON_DEBUG === '1',
  /** callbacks que quieren enterarse de un mensaje perdido */
  onUndecryptable: null
};

let flushTimer = null;

function summarise() {
  const parts = [];
  if (stats.undecryptable) parts.push(`${stats.undecryptable} mensaje(s) sin descifrar`);
  if (stats.rekeys) parts.push(`${stats.rekeys} sesión(es) renovada(s)`);
  if (stats.other) parts.push(`${stats.other} aviso(s)`);
  return parts.join(' · ');
}

/** Agrupa las trazas en un resumen cada 5 s para no spamear. */
function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    const summary = summarise();
    stats.undecryptable = 0;
    stats.rekeys = 0;
    stats.other = 0;
    if (!summary) return;
    if (!stats.verbose) {
      original.warn(`\x1b[90m[WhatsApp] ${summary} (normal; WhatsApp reenvía esos mensajes)\x1b[0m`);
    }
  }, 5000);
  flushTimer.unref?.();
}

function isNoise(args) {
  const first = args[0];
  if (typeof first !== 'string') return false;
  return NOISE.some(n => first.startsWith(n));
}

/** Cuenta el ruido; siempre devuelve true (era ruido de libsignal). */
function swallow(args) {
  const text = String(args[0] || '') + ' ' + String(args[1]?.message || '');
  stats.lastAt = Date.now();

  if (text.includes('Failed to decrypt message')) {
    // Una línea por mensaje perdido (Baileys lo vuelve a pedir al teléfono)
    stats.undecryptable++;
    if (typeof stats.onUndecryptable === 'function') {
      try { stats.onUndecryptable(); } catch { /* */ }
    }
  } else if (MAC_ERRORS.some(m => text.includes(m))) {
    stats.mac++; // detalle del error anterior, no se cuenta aparte
  } else if (text.includes('Closing open session') || text.includes('Closing session') || text.includes('Opening session')) {
    stats.rekeys++;
  } else {
    stats.other++;
  }
  scheduleFlush();
  return true;
}

/** Resumen para el comando .sesion */
export function signalStats() {
  return { ...stats };
}

/** Permite que el cliente sepa cuándo se perdió un mensaje */
export function onUndecryptable(cb) {
  stats.onUndecryptable = cb;
}

let installed = false;

export function silenceSignalLogs() {
  if (installed) return;
  installed = true;

  console.error = (...args) => {
    if (isNoise(args)) return swallow(args);
    original.error(...args);
  };

  console.info = (...args) => {
    if (isNoise(args)) return swallow(args);
    original.info(...args);
  };

  console.warn = (...args) => {
    if (isNoise(args)) return swallow(args);
    original.warn(...args);
  };
}

export default silenceSignalLogs;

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

/** silencio total opcional (ZYKRON_QUIET=1): no imprime nada */
const quiet = process.env.ZYKRON_QUIET === '1';

/* Estos avisos NO son un problema: se muestran poco y en tono tranquilo.
   Antes salía una línea cada 5 s, lo que asustaba en Termux. */
const FIRST_AFTER_MS = 60_000;   // primer aviso: 1 minuto después
const REPEAT_AFTER_MS = 30 * 60_000; // luego como mucho cada 30 minutos

const totals = { undecryptable: 0, rekeys: 0, other: 0 };
let pending = { undecryptable: 0, rekeys: 0, other: 0 };
let firstAt = 0;
let lastNoticeAt = 0;
let notices = 0;
let lastNotice = '';

function tokensFrom(n) {
  const parts = [];
  if (n.undecryptable) parts.push(`${n.undecryptable} mensaje${n.undecryptable === 1 ? '' : 's'} sin descifrar`);
  if (n.rekeys) parts.push(`${n.rekeys} ${n.rekeys === 1 ? 'sesión renovada' : 'sesiones renovadas'}`);
  if (n.other) parts.push(`${n.other} aviso${n.other === 1 ? '' : 's'}`);
  return parts.join(' · ');
}

function resetPending() {
  pending = { undecryptable: 0, rekeys: 0, other: 0 };
}

function flush(force = false) {
  const summary = tokensFrom(pending);
  if (!summary) return;
  const now = Date.now();
  const sinceFirst = firstAt ? now - firstAt : Infinity;

  // Primera vez tras 1 min; después, como mucho cada 30 min
  if (!force && sinceFirst < FIRST_AFTER_MS) return;
  if (!force && notices > 0 && now - lastNoticeAt < REPEAT_AFTER_MS) return;

  resetPending();
  lastNotice = summary;
  lastNoticeAt = now;
  notices++;
  if (quiet || stats.verbose) return;

  original.warn(`\x1b[90m[WhatsApp] ${summary}\x1b[0m`);
  original.warn(`\x1b[90m   No es un problema: WhatsApp los reenvía solo y el bot sigue normal.\x1b[0m`);
  original.warn(`\x1b[90m   Detalles: .sesion   ·   Ocultar estos avisos: ZYKRON_QUIET=1\x1b[0m`);
}

function scheduleFlush() {
  if (!firstAt) firstAt = Date.now();
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flush();
    // Si sigue habiendo pendientes, reintenta en un rato (no cada 5 s)
    if (pending.undecryptable || pending.rekeys || pending.other) scheduleFlush();
  }, FIRST_AFTER_MS);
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
    totals.undecryptable++;
    pending.undecryptable++;
    if (typeof stats.onUndecryptable === 'function') {
      try { stats.onUndecryptable(); } catch { /* */ }
    }
  } else if (MAC_ERRORS.some(m => text.includes(m))) {
    stats.mac++; // detalle del error anterior, no se cuenta aparte
  } else if (text.includes('Closing open session') || text.includes('Closing session') || text.includes('Opening session')) {
    stats.rekeys++;
    totals.rekeys++;
    pending.rekeys++;
  } else {
    stats.other++;
    totals.other++;
    pending.other++;
  }
  scheduleFlush();
  return true;
}

/** Resumen para el comando .sesion (totales reales de la ejecución) */
export function signalStats() {
  return {
    ...stats,
    undecryptable: totals.undecryptable,
    rekeys: totals.rekeys,
    other: totals.other,
    mac: stats.mac,
    notices,
    lastNotice
  };
}

/** Permite que el cliente sepa cuándo se perdió un mensaje */
export function onUndecryptable(cb) {
  stats.onUndecryptable = cb;
}

/**
 * Al conectar se descifra el historial: pueden llegar muchos mensajes viejos
 * de golpe. Se llama desde el cliente para emitir UN aviso tranquilo y
 * dejar la terminal limpia el resto de la sesión.
 */
export function markConnected() {
  if (pending.undecryptable || pending.rekeys || pending.other) {
    flush(true);
  }
  firstAt = Date.now();
  clearTimeout(flushTimer);
  flushTimer = null;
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

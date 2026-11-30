/**
 * Logger bonito con colores ANSI (funciona en Termux, Windows 10+ y Linux).
 */

import { db } from './database.js';

const enabled = process.env.ZYKRON_LOG !== 'off';

const C = {
  reset: '\x1b[0m', dim: '\x1b[2m', bold: '\x1b[1m',
  red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m',
  blue: '\x1b[34m', magenta: '\x1b[35m', cyan: '\x1b[36m', gray: '\x1b[90m'
};

const prefix = ` ${C.magenta}»${C.reset} `;

function stamp() {
  return new Date().toLocaleTimeString('es-MX', { timeZone: 'America/Mexico_City', hour12: false });
}

function write(color, icon, msg) {
  if (!enabled) return;
  const line = `${C.gray}${stamp()}${C.reset} ${color}${icon}${C.reset} ${msg}`;
  console.log(line);
  appendLog('info', `${icon} ${msg}`);
}

/* Registro en memoria para el comando .logs */
const ring = [];
function appendLog(level, msg) {
  ring.push({ t: Date.now(), level, msg: String(msg).slice(0, 500) });
  if (ring.length > 300) ring.shift();
}

export const logger = {
  /** Guarda en el archivo logs del comando /logs */
  recent: (n = 30) => ring.slice(-n),
  info: (msg) => write(C.cyan, 'ℹ', msg),
  success: (msg) => write(C.green, '✔', msg),
  warn: (msg) => write(C.yellow, '⚠', msg),
  error: (msg) => write(C.red, '✖', msg),
  cmd: (user, cmd, extra = '') => write(C.blue, '⌘', `${C.bold}${cmd}${C.reset} ${C.gray}· ${user}${extra ? ' · ' + extra : ''}${C.reset}`),
  msg: (field) => write(C.magenta, '✉', field),
  raw: (msg) => { if (enabled) console.log(msg); },
  /** Log de depuración (solo con --debug o ZYKRON_DEBUG=1) */
  debug: (msg) => {
    if (process.env.ZYKRON_DEBUG === '1') write(C.gray, '·', msg);
  }
};

/** Cabecera artística al iniciar. */
export function banner({ name, creator, version }) {
  const line = `${C.magenta}${'═'.repeat(52)}${C.reset}`;
  console.log(`
${line}
${C.magenta}   ███████╗██╗   ██╗██╗  ██╗██████╗  ██████╗ ███╗   ██╗${C.reset}
${C.magenta}   ╚══███╔╝╚██╗ ██╔╝██║ ██╔╝██╔══██╗██╔═══██╗████╗  ██║${C.reset}
${C.magenta}     ███╔╝  ╚████╔╝ █████╔╝ ██████╔╝██║   ██║██╔██╗ ██║${C.reset}
${C.magenta}    ███╔╝    ╚██╔╝  ██╔═██╗ ██╔══██╗██║   ██║██║╚██╗██║${C.reset}
${C.magenta}   ███████╗   ██║   ██║  ██╗██║  ██║╚██████╔╝██║ ╚████║${C.reset}
${C.magenta}   ╚══════╝   ╚═╝   ╚═╝  ╚═╝╚═╝  ╚═╝ ╚═════╝ ╚═╝  ╚═══╝${C.reset}
${line}
${C.cyan}   ${name}${C.reset} ${C.gray}v${version} · by ${C.yellow}${creator}${C.reset}
${C.gray}   Bot de WhatsApp · Baileys · Termux & PC${C.reset}
${line}`);
}

export default logger;

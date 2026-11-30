/**
 * 🛡️ Escudo anti-restricción de WhatsApp.
 *
 * WhatsApp restringe cuentas cuando detecta «spam, mensajes automáticos o
 * mensajería masiva». Las causas típicas en un bot son:
 *
 *   • responder a TODO el mundo (modo público) en la primera hora de vida
 *   • enviar a números que nunca le escribieron al bot
 *   • muchos envíos en pocos segundos, sin pausas humanas
 *   • el mensaje idéntico repetido decenas de veces (broadcast/tagall)
 *   • escribirle a contactos recién importados o a desconocidos
 *
 * Este módulo aplica límites conservadores y se puede ajustar con
 *   .seguridad            → ver estado
 *   .seguridad max 40     → mensajes por minuto
 *   .seguridad auto off   → apagar
 *
 * Todo es configurable en database/db.json → bot.seguridad.
 */

import { db } from './database.js';
import { delay } from './utils.js';

const DEFAULTS = {
  /** límite global de mensajes enviados por minuto */
  maxPorMinuto: 30,
  /** segundos de pausa automática entre envíos */
  pausaMs: 900,
  /** el bot solo responde a gente que YA le habló (recomendado al empezar) */
  soloConocidos: true,
  /** horas desde el arranque en las que se es más estricto */
  calentamientoHoras: 24,
  /** máximo de chats distintos por hora (broadcast) */
  maxChatsPorHora: 20,
  /** no mandar el mismo texto más de N veces por hora */
  maxRepetidos: 8,
  /** bloquea envíos si la cuenta ya recibió un aviso de restricción */
  enPausa: false
};

export const shield = {
  /** marcas de tiempo de envíos (últimos 5 min) */
  sent: [],
  /** texto → cuántas veces se envió en la última hora */
  fingerprints: new Map(),
  /** chats a los que ya se escribió en la última hora */
  chatsHora: [],
  /** bloqueos evitados (para .seguridad) */
  blocked: 0,
  reasons: {},
  startedAt: Date.now(),
  lastSendAt: 0
};

function cfg() {
  const c = db.data?.bot?.seguridad || {};
  return { ...DEFAULTS, ...c };
}

/** Guarda un cambio de configuración */
export function shieldConfig(patch) {
  const current = { ...cfg(), ...patch };
  db.set('bot.seguridad', current);
  return current;
}

export function shieldConfigCurrent() {
  return cfg();
}

/** ¿Estamos en la ventana de calentamiento (cuenta nueva)? */
export function isWarmingUp() {
  const c = cfg();
  const hours = (Date.now() - (db.data?.stats?.startedAt || shield.startedAt)) / 3_600_000;
  return hours < c.calentamientoHoras;
}

/** Límite efectivo por minuto (más bajo en calentamiento) */
export function effectiveLimit() {
  const c = cfg();
  return isWarmingUp() ? Math.max(8, Math.round(c.maxPorMinuto * 0.6)) : c.maxPorMinuto;
}

function prune(now) {
  shield.sent = shield.sent.filter(t => now - t < 60_000);
  shield.chatsHora = shield.chatsHora.filter(e => now - e.at < 3_600_000);
  for (const [k, v] of shield.fingerprints) {
    v.times = v.times.filter(t => now - t < 3_600_000);
    if (!v.times.length) shield.fingerprints.delete(k);
  }
}

/** Huella del texto: normaliza para detectar el mismo mensaje repetido */
function fingerprint(content) {
  const raw = typeof content === 'string'
    ? content
    : content?.text || content?.caption || content?.image?.caption || JSON.stringify(Object.keys(content || {}));
  return String(raw || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 160);
}

/**
 * Decide si se puede enviar ahora.
 * @returns {{ok: boolean, reason?: string, waitMs?: number}}
 */
export function canSend(jid, content) {
  // En la suite de pruebas se desactiva salvo que el propio test lo pida
  if (process.env.ZYKRON_TEST_DB === '1' && !shield.enforceInTest) return { ok: true };

  const c = cfg();
  const now = Date.now();
  prune(now);

  if (c.enPausa) return { ok: false, reason: 'Cuenta en pausa: WhatsApp restringió el número. No envío nada hasta que se levante.' };

  const limit = effectiveLimit();
  if (shield.sent.length >= limit) {
    const oldest = shield.sent[0];
    return { ok: false, reason: `Límite de ${limit} mensajes/minuto alcanzado (protección anti-spam).`, waitMs: Math.max(1000, 60_000 - (now - oldest)) };
  }

  const chat = String(jid || '');
  const chats = shield.chatsHora.filter(e => e.jid === chat).length;
  const distinct = new Set(shield.chatsHora.map(e => e.jid)).size;
  if (distinct >= c.maxChatsPorHora && !shield.chatsHora.some(e => e.jid === chat)) {
    return { ok: false, reason: `Ya escribí a ${distinct} chats distintos esta hora (máx ${c.maxChatsPorHora}).` };
  }

  const fp = fingerprint(content);
  if (fp.length > 12) {
    const times = shield.fingerprints.get(fp)?.times?.length || 0;
    if (times >= c.maxRepetidos) {
      return { ok: false, reason: 'Ese mismo texto ya se envió demasiadas veces esta hora (variálo un poco).' };
    }
  }

  return { ok: true };
}

/** Se llama después de cada envío correcto */
export function markSent(jid, content) {
  const now = Date.now();
  shield.sent.push(now);
  shield.lastSendAt = now;
  const chat = String(jid || '');
  shield.chatsHora.push({ jid: chat, at: now });

  const fp = fingerprint(content);
  if (fp.length > 12) {
    const entry = shield.fingerprints.get(fp) || { times: [] };
    entry.times.push(now);
    shield.fingerprints.set(fp, entry);
  }
}

/** Cuenta un envío bloqueado (para el reporte) */
export function markBlocked(reason) {
  shield.blocked++;
  const key = String(reason).split('(')[0].trim().slice(0, 40);
  shield.reasons[key] = (shield.reasons[key] || 0) + 1;
}

/**
 * ¿Ya hablamos con este chat? (el usuario escribió al bot alguna vez)
 * Los grupos se consideran conocidos: el bot fue añadido ahí.
 */
export function isKnownChat(jid) {
  try {
    if (!jid) return false;
    if (jid.endsWith('@g.us') || jid.endsWith('@broadcast') || jid.endsWith('@newsletter')) return true;
    return Boolean(db.data?.chats?.[jid]?.firstSeen);
  } catch { return false; }
}

/**
 * Pausa envíos cada N mensajes para imitar a un humano.
 * Se llama antes de enviar (no bloquea el mensaje del usuario más de ~1 s).
 */
export async function throttle() {
  if (process.env.ZYKRON_TEST_DB === '1') return; // la suite no espera
  const c = cfg();
  const now = Date.now();
  const since = now - shield.lastSendAt;
  const target = isWarmingUp() ? Math.max(c.pausaMs, 3000) : c.pausaMs;
  if (shield.lastSendAt && since < target) {
    await delay(target - since);
  }
}

/** Razón legible para el usuario cuando se bloquea un envío */
export function blockMessage(reason) {
  return `🛡️ *Envío bloqueado por seguridad*\n\n${reason}\n\n> Esto evita que WhatsApp restrinja la cuenta. Ajusta los límites con *${db.data?.bot?.prefix || '.'}seguridad*`;
}

/** Reporte para .seguridad */
export function shieldReport() {
  const c = cfg();
  const now = Date.now();
  prune(now);
  return {
    ...c,
    limiteEfectivo: effectiveLimit(),
    calentando: isWarmingUp(),
    enviadosUltimoMinuto: shield.sent.length,
    chatsUltimaHora: new Set(shield.chatsHora.map(e => e.jid)).size,
    bloqueados: shield.blocked,
    motivos: { ...shield.reasons }
  };
}

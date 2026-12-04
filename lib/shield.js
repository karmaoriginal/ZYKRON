/**
 * 🛡️ ESCUDO ANTI-RESTRICCIÓN (v2) — todo lo que hace que WhatsApp no restrinja
 * la cuenta.
 *
 * WhatsApp restringe cuentas por «spam, mensajes automáticos o mensajería
 * masiva». Un bot cae en eso por:
 *
 *   1. responder a desconocidos (modo público recién vinculado)
 *   2. muchos envíos por minuto / sin pausas
 *   3. el mismo texto repetido (broadcast, tagall, menús en bucle)
 *   4. escribir a números que nunca le hablaron, o a contactos nuevos
 *   5. difundir a todos (usa WhatsApp Business API, no un bot personal)
 *   6. publicar estados/historias automáticamente
 *   7. crear grupos y añadir gente que no lo pidió
 *   8. aceptar invitaciones a grupos de desconocidos (spam de invitaciones)
 *   9. abrir chats que no existen / escribir a números inventados
 *  10. enviar siempre a la misma hora, al segundo (patrón de máquina)
 *  11. insistir cuando WhatsApp ya avisó (reintentos en bucle)
 *
 * Este módulo aplica TODAS esas capas y las hace visibles/ajustables con
 * `.seguridad` (nivel, límites, excepciones, contactos de confianza…).
 * Todo se guarda en database/db.json → bot.seguridad, así que sobrevive
 * reinicios y `npm run update`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { db } from './database.js';
import { delay, numberFromJid } from './utils.js';
import { timeZone, paths, owners as configOwners } from '../config.js';

/* ─────────────────── Valores por defecto ─────────────────── */

const DEFAULTS = {
  /** nivel global: 'estricto' | 'normal' | 'relajado' */
  nivel: 'estricto',
  /** límite global de mensajes enviados por minuto */
  maxPorMinuto: 20,
  /** pausa automática entre envíos (ms) */
  pausaMs: 1200,
  /** el bot solo responde a gente que YA le habló (recomendado al empezar) */
  soloConocidos: true,
  /** horas desde el arranque en las que se es más estricto */
  calentamientoHoras: 24,
  /** máximo de chats distintos por hora */
  maxChatsPorHora: 15,
  /** no mandar el mismo texto más de N veces por hora */
  maxRepetidos: 5,
  /** bloquea envíos si la cuenta ya recibió un aviso de restricción */
  enPausa: false,
  /** tope de mensajes por hora, además del de por minuto */
  maxPorHora: 300,

  /* — capas concretas — */
  /** 🚫 difusiones (broadcast) a varios chats a la vez */
  permitirDifusion: false,
  /** 📸 publicar estados/historias desde el bot */
  permitirEstados: false,
  /** ➕ crear grupos y añadir gente */
  permitirCrearGrupos: false,
  /** 👋 expulsar a muchos de golpe (riesgo de reporte masivo) */
  maxKickPorComando: 10,
  /** 🎫 aceptar invitaciones de grupos (cualquiera podría meter el bot) */
  permitirInvitaciones: false,
  /** 🕐 horario de silencio: no enviar nada de madrugada (hora local del bot) */
  horarioSilencio: { desde: 1, hasta: 7 },
  /** 😴 en el silencio nocturno tampoco contestar a nadie salvo dueños y confianza */
  silencioSalvoDuenos: true,
  /** 👥 aplicar el silencio también dentro de los grupos (por defecto NO:
      en un grupo alguien te habló, no es el bot el que inicia) */
  silencioEnGrupos: false,
  /** 🔀 variar milisegundos de los envíos (nunca al segundo exacto) */
  jitterMs: 400,
  /** 📣 máximo de personas que se pueden mencionar de golpe con tagall/hidetag */
  maxMenciones: 50,
  /** 📞 rechazar llamadas sin responder con mensaje (responder a una llamada es raro) */
  respuestaALlamadas: false,
  /** 🧊 enfriamiento tras vincular: minutos en modo ultra estricto */
  enfriamientoMin: 60,
  /** 📇 números a los que NUNCA escribir (excepciones) */
  bloqueados: [],
  /** ✅ números con los que se puede hablar siempre (confianza total) */
  confianza: [],
  /** 🔍 verificar en el servidor que el número existe antes de escribir */
  verificarExistencia: true,
  /** 🔢 máximo de números distintos NUEVOS por día (los conocidos no cuentan) */
  maxNuevosPorDia: 10,
  /** 👋 avisos proactivos en grupos (bienvenidas, despedidas, recordatorios) */
  avisosEnGrupos: true,
  /** 👋 máximo de bienvenidas/despedidas por hora (protege si añaden a 40 de golpe) */
  maxAvisosHora: 8,
  /** 📅 antigüedad MÍNIMA del bot en un grupo antes de escribirle sin que le hablen */
  minDiasEnGrupo: 2
};

/** Lo que hace cada nivel */
const NIVELES = {
  estricto: { maxPorMinuto: 20, pausaMs: 1200, maxChatsPorHora: 15, maxRepetidos: 5, maxPorHora: 300, calentamientoHoras: 48 },
  normal: { maxPorMinuto: 40, pausaMs: 800, maxChatsPorHora: 30, maxRepetidos: 10, maxPorHora: 600, calentamientoHoras: 24 },
  relajado: { maxPorMinuto: 80, pausaMs: 400, maxChatsPorHora: 60, maxRepetidos: 20, maxPorHora: 1200, calentamientoHoras: 0 }
};

/* ─────────────────── Estado en memoria ─────────────────── */

export const shield = {
  /** marcas de tiempo de envíos (últimos 60 min) */
  sent: [],
  /** texto → { times: [] } en la última hora */
  fingerprints: new Map(),
  /** { jid, at } de la última hora */
  chatsHora: [],
  /** números nuevos contactados hoy (para el tope diario) */
  nuevosHoy: { dia: '', jids: [] },
  /** bloqueos evitados (para .seguridad) */
  blocked: 0,
  reasons: {},
  startedAt: Date.now(),
  lastSendAt: 0,
  /** el propio test decide si se valida el escudo */
  enforceInTest: false,
  /** aviso único cuando entra el horario de silencio */
  quietNotified: false,
  /** caché de existencia de números (jid → { ok, at }) */
  exists: new Map()
};

/**
 * ¿Estamos dentro de la suite de pruebas? La suite apaga el escudo salvo
 * que el propio test lo active con `shield.enforceInTest = true`.
 */
const inTest = () => process.env.ZYKRON_TEST_DB === '1' && !shield.enforceInTest;

/* ─────────────────── Configuración ─────────────────── */

/** Configuración efectiva (defaults + nivel + ajustes del usuario). */
function cfg() {
  const raw = db.data?.bot?.seguridad || {};
  const nivel = NIVELES[raw.nivel] ? raw.nivel : (NIVELES[DEFAULTS.nivel] ? DEFAULTS.nivel : 'estricto');
  return { ...DEFAULTS, ...NIVELES[nivel], ...raw, nivel };
}

/** Cambia la configuración (y la guarda). */
export function shieldConfig(patch) {
  const current = { ...(db.data?.bot?.seguridad || {}), ...patch };
  db.set('bot.seguridad', current);
  return cfg();
}

export function shieldConfigCurrent() {
  return cfg();
}

/**
 * 🎯 MODO GRUPO: la configuración recomendada cuando el bot vive en un grupo
 * (su caso más común) y no atiende privados de desconocidos.
 *
 * Un grupo es mucho más seguro que el privado porque el bot solo habla donde
 * lo invitaron, pero tiene sus propios riesgos: menciones masivas, escribirle
 * a gente que nunca le habló, difundir en varios grupos a la vez y contestar
 * a desconocidos que le escriben por privado.
 */
export const MODO_GRUPO = {
  nivel: 'estricto',
  maxPorMinuto: 20,
  pausaMs: 1200,
  maxChatsPorHora: 15,
  maxRepetidos: 5,
  maxPorHora: 300,
  calentamientoHoras: 48,
  soloConocidos: true,
  soloGruposConocidos: true,
  ignorarPrivadosDeDesconocidos: true,
  permitirDifusion: false,
  permitirEstados: false,
  permitirCrearGrupos: false,
  permitirInvitaciones: false,
  verificarExistencia: true,
  respuestaALlamadas: false,
  maxMenciones: 50,
  maxNuevosPorDia: 10,
  silencioEnGrupos: false,
  horarioSilencio: { desde: 1, hasta: 7 }
};

/** Aplica el modo grupo (y lo recuerda). */
export function setGroupMode(on = true) {
  shieldConfig(on ? { ...MODO_GRUPO, modo: 'grupo' } : { modo: 'libre' });
  return cfg();
}

/** Aplica un nivel completo: estricto / normal / relajado. */
export function setShieldLevel(nivel) {
  const key = String(nivel || '').toLowerCase();
  if (!NIVELES[key]) return null;
  shieldConfig({ nivel: key, ...NIVELES[key] });
  return cfg();
}

/** ¿Cuánto lleva el bot en marcha (desde que se vinculó/arrancó)? */
function hoursOnline() {
  const started = db.data?.stats?.startedAt || shield.startedAt;
  return (Date.now() - started) / 3_600_000;
}

/** ¿Sigue en la ventana de calentamiento (cuenta nueva)? */
export function isWarmingUp() {
  const c = cfg();
  return hoursOnline() < Number(c.calentamientoHoras || 0);
}

/**
 * ¿Está en los primeros minutos tras VINCULAR? (modo ultra estricto)
 * Se mide por la fecha del archivo de sesión, no por el arranque: reiniciar el
 * bot no debe devolverlo a 5 mensajes/minuto, pero una cuenta recién vinculada
 * sí necesita ir despacio.
 */
export function isCoolingDown() {
  const c = cfg();
  const min = Number(c.enfriamientoMin || 0);
  if (min <= 0) return false;
  const ageMs = sessionAgeMs();
  if (!Number.isFinite(ageMs)) return false; // sin sesión todavía
  return ageMs < min * 60_000;
}

/** Antigüedad de la sesión vinculada (ms) o Infinity si no hay. */
export function sessionAgeMs() {
  try {
    const f = path.join(paths.auth, 'creds.json');
    return Date.now() - fs.statSync(f).mtimeMs;
  } catch { return Infinity; }
}

/** Límite efectivo por minuto (más bajo en calentamiento / enfriamiento). */
export function effectiveLimit() {
  const c = cfg();
  const mode = isCoolingDown() ? 'frio' : isWarmingUp() ? 'caliente' : 'normal';
  return limitFor(c.maxPorMinuto, mode);
}

/**
 * Límite efectivo según el momento (función pura, fácil de probar).
 * El resultado NUNCA supera el límite configurado: el calentamiento solo
 * aprieta, jamás afloja.
 * @param {number} base límite configurado por el usuario
 * @param {'frio'|'caliente'|'normal'} mode
 */
export function limitFor(base, mode = 'normal') {
  const b = Math.max(1, Number(base) || 20);
  if (mode === 'frio') return Math.max(1, Math.min(b, Math.round(b * 0.25)));
  if (mode === 'caliente') return Math.max(1, Math.min(b, Math.round(b * 0.6)));
  return b;
}

/* ─────────────────── Horario de silencio ─────────────────── */

/**
 * Hora y minutos en la zona horaria DEL BOT (config.js → timeZone), no la del
 * sistema: en Termux el reloj suele estar en UTC y el silencio se calcularía
 * 6 horas corrido.
 */
function clock(now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone, hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(now);
    const h = Number(parts.find(p => p.type === 'hour')?.value ?? now.getHours());
    const m = Number(parts.find(p => p.type === 'minute')?.value ?? now.getMinutes());
    return { h: h % 24, m };
  } catch {
    return { h: now.getHours(), m: now.getMinutes() };
  }
}

/** ¿Estamos en horario de silencio? */
export function inQuietHours(now = new Date()) {
  const c = cfg();
  const { desde, hasta } = c.horarioSilencio || {};
  if (desde === undefined || desde === null || hasta === undefined || hasta === null) return false;
  const d = Number(desde);
  const t = Number(hasta);
  if (Number.isNaN(d) || Number.isNaN(t) || d === t) return false;
  const { h } = clock(now);
  // ventana que cruza medianoche (1 → 7) o al revés
  return d < t ? h >= d && h < t : h >= d || h < t;
}

/** ¿Se aplica el silencio en este chat? (los grupos pueden quedar fuera) */
export function silenceApplies(jid) {
  if (!inQuietHours()) return false;
  const c = cfg();
  if (isGroupJid(jid) && c.silencioEnGrupos !== true) return false;
  return true;
}

/** Minutos que faltan para salir del silencio (0 si no aplica). */
export function quietMinutesLeft(now = new Date()) {
  if (!inQuietHours(now)) return 0;
  const c = cfg();
  const hasta = Number(c.horarioSilencio?.hasta ?? 7);
  const { h, m } = clock(now);
  let diff = (hasta - h + 24) % 24;
  if (diff === 0) diff = 24;
  return diff * 60 - m;
}

/* ─────────────────── Listas de confianza ─────────────────── */

const asList = v => (Array.isArray(v) ? v : []).map(x => String(x));

/** ¿Este número está en la lista de bloqueo del escudo? */
export function isBlockedNumber(jid) {
  const num = numberFromJid(jid);
  return asList(cfg().bloqueados).some(b => numberFromJid(b) === num || String(b) === String(jid));
}

/**
 * ¿Es el dueño del bot (o el propio número del bot)?
 * El dueño NUNCA debe quedarse sin respuesta por los límites: si a las 3 de la
 * mañana pide `.menu`, tiene que recibirlo.
 */
export function isOwnerJid(jid) {
  const num = numberFromJid(jid);
  if (!num) return false;
  const propios = [
    ...configOwners,
    ...asList(db.data?.bot?.owners),
    String(db.data?.bot?.phoneNumber || '')
  ].map(n => String(n).replace(/\D/g, '')).filter(Boolean);
  return propios.includes(num);
}

/** ¿Este número es de confianza (no se le aplican todos los límites)? */
export function isTrusted(jid) {
  const num = numberFromJid(jid);
  return asList(cfg().confianza).some(b => numberFromJid(b) === num || String(b) === String(jid));
}

/* ─────────────────── Ventanas deslizantes ─────────────────── */

function prune(now) {
  shield.sent = shield.sent.filter(t => now - t < 3_600_000);
  shield.chatsHora = shield.chatsHora.filter(e => now - e.at < 3_600_000);
  for (const [k, v] of shield.fingerprints) {
    v.times = v.times.filter(t => now - t < 3_600_000);
    if (!v.times.length) shield.fingerprints.delete(k);
  }
  for (const [k, v] of shield.exists) if (now - v.at > 24 * 3_600_000) shield.exists.delete(k);
}

/** Huella del texto: normaliza para detectar el mismo mensaje repetido. */
function fingerprint(content) {
  const raw = typeof content === 'string'
    ? content
    : content?.text || content?.caption || content?.image?.caption || JSON.stringify(Object.keys(content || {}));
  return String(raw || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 160);
}

/** Un chat de grupo / difusión cuenta distinto que un número. */
const isGroupJid = jid => String(jid || '').endsWith('@g.us');
const isStatusJid = jid => String(jid || '') === 'status@broadcast';

/** Día local en formato YYYY-MM-DD (para el tope diario). */
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** ¿Cuántos números NUEVOS se contactaron hoy? */
export function newContactsToday() {
  if (shield.nuevosHoy.dia !== today()) shield.nuevosHoy = { dia: today(), jids: [] };
  return shield.nuevosHoy.jids.length;
}

/* ─────────────────── La decisión ─────────────────── */

/**
 * Decide si se puede enviar ahora.
 * @returns {{ok: boolean, reason?: string, waitMs?: number, code?: string}}
 */
export function canSend(jid, content, { proactivo = false } = {}) {
  if (inTest()) return { ok: true };

  const c = cfg();
  const now = Date.now();
  prune(now);
  const chat = String(jid || '');

  /* 0. número bloqueado por el propio usuario */
  if (!isGroupJid(chat) && isBlockedNumber(chat)) {
    return { ok: false, code: 'bloqueado', reason: 'Ese número está en la lista de bloqueo del escudo.' };
  }

  /* 1. el dueño y su propio chat no se bloquean nunca por volumen ni horario */
  if (isOwnerJid(chat)) return { ok: true, trusted: true };

  /* 2. pausa tras un aviso real de WhatsApp */
  if (c.enPausa) {
    return { ok: false, code: 'pausa', reason: 'Cuenta en pausa: WhatsApp restringió el número. No envío nada hasta que se levante.' };
  }

  /* 2. horario de silencio (nadie escribe a las 3 de la mañana todos los días) */
  if (inQuietHours() && !(isGroupJid(chat) && c.silencioEnGrupos !== true)) {
    return {
      ok: false,
      code: 'silencio',
      reason: `Horario de silencio (${c.horarioSilencio.desde}:00–${c.horarioSilencio.hasta}:00). Escribir de madrugada es una señal de spam.`,
      waitMs: quietMinutesLeft() * 60_000
    };
  }

  /* 3. estados/historias automáticos */
  if (isStatusJid(chat) && c.permitirEstados !== true) {
    return { ok: false, code: 'estado', reason: 'Publicar estados desde el bot está bloqueado por seguridad (parece difusión). Actívalo con .seguridad estados on si de verdad lo quieres.' };
  }

  /* 4. los números de confianza se saltan los límites de volumen */
  if (isTrusted(chat)) return { ok: true, trusted: true };

  /* 5. límites de volumen */
  const limit = effectiveLimit();
  const lastMinute = shield.sent.filter(t => now - t < 60_000).length;
  if (lastMinute >= limit) {
    const oldest = shield.sent.find(t => now - t < 60_000) || now;
    return { ok: false, code: 'minuto', reason: `Límite de ${limit} mensajes/minuto alcanzado (protección anti-spam).`, waitMs: Math.max(1000, 60_000 - (now - oldest)) };
  }
  if (shield.sent.length >= Number(c.maxPorHora)) {
    return { ok: false, code: 'hora', reason: `Límite de ${c.maxPorHora} mensajes/hora alcanzado.`, waitMs: 60_000 };
  }

  /* 6. chats distintos por hora (evita parecer difusión) */
  const distinct = new Set(shield.chatsHora.map(e => e.jid)).size;
  if (distinct >= Number(c.maxChatsPorHora) && !shield.chatsHora.some(e => e.jid === chat)) {
    return { ok: false, code: 'chats', reason: `Ya escribí a ${distinct} chats distintos esta hora (máx ${c.maxChatsPorHora}).` };
  }

  /* 7. números nuevos por día (los que nunca nos escribieron). Un grupo
        también cuenta: escribirle a un grupo recién añadido avisa a decenas
        de personas que no conocen al bot. */
  if (!isKnownChat(chat)) {
    const maxNuevos = Number(c.maxNuevosPorDia || 0);
    if (maxNuevos > 0 && newContactsToday() >= maxNuevos && !shield.nuevosHoy.jids.includes(chat)) {
      return { ok: false, code: 'nuevos', reason: `Escribir a chats nuevos está limitado a ${maxNuevos} por día (hoy ya usaste el cupo).` };
    }
  }
  /* 8. grupos recién añadidos: el bot NO habla primero hasta que el grupo
        lo conozca (responder sí puede). Un bot que entra y publica de
        inmediato es la señal más obvia de automatización. */
  if (proactivo && isGroupJid(chat) && c.soloGruposConocidos !== false) {
    const dias = Number(c.minDiasEnGrupo || 0);
    const seen = db.data?.chats?.[chat]?.firstSeen;
    if (dias > 0 && seen && (now - seen) / 86_400_000 < dias) {
      const faltan = Math.max(1, Math.ceil(dias - (now - seen) / 86_400_000));
      return { ok: false, code: 'grupo-nuevo', reason: `Llevo poco en este grupo: espera ${faltan} día(s) antes de que escriba sin que me hablen.` };
    }
  }

  /* 8. el mismo texto repetido */
  const fp = fingerprint(content);
  if (fp.length > 12) {
    const times = shield.fingerprints.get(fp)?.times?.length || 0;
    if (times >= Number(c.maxRepetidos)) {
      return { ok: false, code: 'repetido', reason: 'Ese mismo texto ya se envió demasiadas veces esta hora (variálo un poco).' };
    }
  }

  return { ok: true };
}

/**
 * ¿Se puede hacer una acción de alto riesgo (difundir, crear grupo, aceptar
 * invitación, publicar estado)? Se usa ANTES de empezar, para no hacer nada.
 */
export function canDoAction(action) {
  if (inTest()) return { ok: true };
  const c = cfg();
  switch (String(action)) {
    case 'difusion':
    case 'broadcast':
      if (c.permitirDifusion !== true) {
        return { ok: false, reason: 'Las difusiones están bloqueadas: enviar el mismo texto a muchos chats es la causa #1 de restricción. Actívalas con .seguridad difusion on (y úsalo poco).' };
      }
      break;
    case 'crear-grupo':
    case 'crearGrupo':
      if (c.permitirCrearGrupos !== true) {
        return { ok: false, reason: 'Crear grupos y añadir gente desde el bot está bloqueado: es una de las señales más fuertes de spam. Actívalo con .seguridad grupos on.' };
      }
      break;
    case 'invitacion':
    case 'join':
      if (c.permitirInvitaciones !== true) {
        return { ok: false, reason: 'Aceptar invitaciones está bloqueado: cualquiera podría meter el bot en un grupo de spam. Actívalo con .seguridad invitaciones on.' };
      }
      break;
    case 'estado':
    case 'status':
      if (c.permitirEstados !== true) {
        return { ok: false, reason: 'Publicar estados está bloqueado por seguridad. Actívalo con .seguridad estados on.' };
      }
      break;
    case 'kickall': {
      if (inQuietHours()) return { ok: false, reason: 'No expulso a nadie de madrugada: los reportes masivos llegan en ese momento.' };
      break;
    }
    default: break;
  }
  return { ok: true };
}

/**
 * ¿Se puede mencionar a N personas de golpe? (tagall / hidetag)
 * Mencionar a 500 personas es el ejemplo de manual de spam.
 */
export function canMention(count) {
  if (inTest()) return { ok: true };
  if (inQuietHours()) return { ok: false, reason: 'No menciono a todos de madrugada: es cuando llegan los reportes.' };
  const max = Number(cfg().maxMenciones || 50);
  const n = Number(count || 0);
  if (n > max) {
    return {
      ok: false,
      reason: `Mencionar a *${n}* personas de golpe es spam para WhatsApp (máximo ${max}).\nSube el tope con *.seguridad menciones ${n}* solo si el grupo es tuyo.`
    };
  }
  return { ok: true };
}

/* ─────────────────── Registro de envíos ─────────────────── */

/** Se llama después de cada envío correcto. */
export function markSent(jid, content) {
  const now = Date.now();
  shield.sent.push(now);
  shield.lastSendAt = now;
  const chat = String(jid || '');
  shield.chatsHora.push({ jid: chat, at: now });

  if (!isGroupJid(chat) && !isKnownChat(chat) && !shield.nuevosHoy.jids.includes(chat)) {
    if (shield.nuevosHoy.dia !== today()) shield.nuevosHoy = { dia: today(), jids: [] };
    shield.nuevosHoy.jids.push(chat);
  }

  const fp = fingerprint(content);
  if (fp.length > 12) {
    const entry = shield.fingerprints.get(fp) || { times: [] };
    entry.times.push(now);
    shield.fingerprints.set(fp, entry);
  }
}

/** Cuenta un envío bloqueado (para el reporte). */
export function markBlocked(reason) {
  shield.blocked++;
  const key = String(reason).split('(')[0].trim().slice(0, 40);
  shield.reasons[key] = (shield.reasons[key] || 0) + 1;
}

/* ─────────────────── Conocidos y existencia ─────────────────── */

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
 * Interpreta la respuesta de `wa.onWhatsApp()`.
 * @returns {boolean} true = existe (o no hubo respuesta y no hay que bloquear)
 */
export function existsFromResult(res) {
  if (!Array.isArray(res) || !res.length) return true; // sin respuesta → no bloquear
  return res.some(r => r?.exists === true);
}

/**
 * Comprueba en el servidor que el número existe antes de escribirle.
 * Escribir a números inventados es una señal clarísima de bot.
 * @returns {Promise<boolean>} true si existe o si no se pudo comprobar
 */
export async function ensureExists(wa, jid) {
  if (inTest()) return true;
  const c = cfg();
  if (c.verificarExistencia === false) return true;
  const chat = String(jid || '');
  if (isGroupJid(chat) || isStatusJid(chat) || isKnownChat(chat)) return true;
  if (typeof wa?.onWhatsApp !== 'function') return true;

  const now = Date.now();
  const hit = shield.exists.get(chat);
  if (hit && now - hit.at < 24 * 3_600_000) return hit.ok;

  try {
    const res = await Promise.race([wa.onWhatsApp(numberFromJid(chat)), delay(8000).then(() => null)]);
    const ok = existsFromResult(res);
    /* Sin respuesta del servidor no se memoriza: puede ser la red, no un número
       inexistente, y no queremos bloquear para siempre un chat válido. */
    if (Array.isArray(res) && res.length) shield.exists.set(chat, { ok, at: now });
    return ok;
  } catch {
    return true;
  }
}

/* ─────────────────── Ritmo humano ─────────────────── */

/**
 * Pausa envíos para imitar a un humano: nunca dos mensajes al segundo exacto.
 */
export async function throttle() {
  if (inTest()) return;
  const c = cfg();
  const now = Date.now();
  const since = now - shield.lastSendAt;

  let base = Number(c.pausaMs || 0);
  if (isCoolingDown()) base = Math.max(base, 4000);
  else if (isWarmingUp()) base = Math.max(base, 2500);

  const jitter = Math.max(0, Number(c.jitterMs || 0));
  const target = base + (jitter ? Math.floor(Math.random() * jitter) : 0);

  if (shield.lastSendAt && since < target) await delay(target - since);
}

/* ─────────────────── Mensajes para el usuario ─────────────────── */

/** Razón legible para el usuario cuando se bloquea un envío. */
export function blockMessage(reason) {
  const p = db.data?.bot?.prefix || '.';
  return `🛡️ *Envío bloqueado por seguridad*\n\n${reason}\n\n> Esto evita que WhatsApp restrinja la cuenta. Ajusta los límites con *${p}seguridad*`;
}

/** Reporte para `.seguridad`. */
export function shieldReport() {
  const c = cfg();
  const now = Date.now();
  prune(now);
  const lastMinute = shield.sent.filter(t => now - t < 60_000).length;
  return {
    ...c,
    limiteEfectivo: effectiveLimit(),
    calentando: isWarmingUp(),
    enfriando: isCoolingDown(),
    enSilencio: inQuietHours(),
    enviadosUltimoMinuto: lastMinute,
    enviadosUltimaHora: shield.sent.length,
    chatsUltimaHora: new Set(shield.chatsHora.map(e => e.jid)).size,
    nuevosHoy: newContactsToday(),
    bloqueados: shield.blocked,
    motivos: { ...shield.reasons },
    horasEnLinea: hoursOnline()
  };
}

/**
 * Aviso único cuando entra el horario de silencio (lo usa index.js).
 * Devuelve el texto o null si no hay que avisar.
 */
export function quietNotice() {
  if (!inQuietHours()) { shield.quietNotified = false; return null; }
  if (shield.quietNotified) return null;
  shield.quietNotified = true;
  const c = cfg();
  const left = quietMinutesLeft();
  const h = Math.floor(left / 60), m = left % 60;
  return `😴 Horario de silencio (${c.horarioSilencio.desde}:00–${c.horarioSilencio.hasta}:00).\n` +
    `   No enviaré mensajes durante ~${h ? `${h} h ` : ''}${m} min salvo a los dueños.\n` +
    `   Motivo: escribir de madrugada es una señal de spam para WhatsApp.\n` +
    `   Ajustar: .seguridad silencio 23 8   ·   desactivar: .seguridad silencio off`;
}

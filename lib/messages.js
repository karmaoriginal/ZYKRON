/**
 * Envío de mensajes: texto, medios, stickers, encuestas, botones interactivos,
 * tarjetas nativas y reacciones.
 */

import { generateMessageID, prepareWAMessageMedia } from 'baileys';
import { logger } from './logger.js';
import { delay } from './utils.js';
import { canSend, markSent, markBlocked, throttle, ensureExists, canDoAction, isKnownChat } from './shield.js';

/* ─────────────────── Tipografía ─────────────────── */

export const bold = s => `*${s}*`;
export const italic = s => `_${s}_`;
export const strike = s => `~${s}~`;
export const mono = s => `\`\`\`${s}\`\`\``;
export const inlineCode = s => `\`${s}\``;
export const quote = s => String(s).split('\n').map(l => `> ${l}`).join('\n');
export const spoiler = s => `||${s}||`;

/* ─────────────────── Utilidades de envío ─────────────────── */

/**
 * Envía cualquier contenido aceptando la clase "sock" del bot
 * (que ya tiene `wa` = socket de Baileys).
 */
const real = sock => sock?.wa || sock;

export async function send(sock, jid, content, options = {}) {
  const s = real(sock);

  /* 🛡️ Escudo anti-restricción: WhatsApp banea por mandar mucho o muy rápido.
     Los envíos de control (borrar, reaccionar, presencia) no se limitan. */
  const isControl = Boolean(content?.delete || content?.react || content?.edit || content?.presence);

  if (!isControl) {
    /* Proactivo = el bot habla primero (sin citar un mensaje). Responder a
       alguien es mucho menos sospechoso que iniciar la conversación. */
    const proactivo = !options?.quoted;
    const verdict = canSend(jid, content, { proactivo });
    if (!verdict.ok) {
      markBlocked(verdict.reason);
      logger.debug(`🛡️ envío bloqueado (${verdict.code || 'limite'}): ${verdict.reason}`);
      const blocked = new Error(verdict.reason);
      blocked.shield = true; // los plugins la ignoran en silencio
      blocked.code = verdict.code;
      throw blocked;
    }

    /* 🔍 Escribir a un número que no existe es una señal clarísima de bot.
       Solo se comprueba en el PRIMER mensaje a números desconocidos. */
    if (!isKnownChat(jid) && !(await ensureExists(s, jid))) {
      const err = new Error('Ese número no tiene WhatsApp (o no existe). No envío nada.');
      err.shield = true;
      err.code = 'no-existe';
      markBlocked('Número inexistente');
      throw err;
    }

    await throttle();
  }

  try {
    const result = await s.sendMessage(jid, content, options);
    if (!isControl) markSent(jid, content);
    return result;
  } catch (e) {
    logger.error(`sendMessage → ${e.message}`);
    throw e;
  }
}

/* ─────────────────── Aviso de seguridad ─────────────────── */

/** Último aviso de seguridad enviado por chat (para no repetirlo). */
const noticeAt = new Map();

/**
 * Envía un aviso de seguridad SALTÁNDOSE el escudo (si no, el propio aviso
 * quedaría bloqueado) pero como máximo una vez cada `everyMs` por chat.
 */
export async function sendNotice(sock, jid, text, { everyMs = 10 * 60_000 } = {}) {
  const now = Date.now();
  const last = noticeAt.get(jid) || 0;
  if (now - last < everyMs) return null;
  if (noticeAt.size > 500) noticeAt.clear();
  noticeAt.set(jid, now);
  try {
    return await real(sock).sendMessage(jid, { text: String(text) });
  } catch { return null; }
}

export async function sendText(sock, jid, text, { mentions = [], quoted, ...rest } = {}) {
  return send(sock, jid, { text: String(text), mentions: mentions.length ? mentions : undefined }, { quoted, ...rest });
}

/** Responde citando el mensaje original. */
export async function reply(sock, msg, text, { mentions = [] } = {}) {
  return send(sock, msg.key.remoteJid, { text: String(text), mentions: mentions.length ? mentions : undefined }, { quoted: msg.waMessage || msg });
}

/** "Escribe…" y envía. Hace la conversación mucho más natural. */
export async function replyTyping(sock, msg, text, opts = {}) {
  const jid = msg.key.remoteJid;
  try { await real(sock).sendPresenceUpdate('composing', jid); } catch { /* opcional */ }
  await delay(Math.min(1200, 250 + String(text).length * 4));
  return reply(sock, msg, text, opts);
}

export async function sendImage(sock, jid, image, caption = '', { mentions = [], quoted, ...rest } = {}) {
  return send(sock, jid, { image, caption, mentions: mentions.length ? mentions : undefined, ...rest }, { quoted });
}

export async function sendVideo(sock, jid, video, caption = '', { gifPlayback = false, quoted, mentions = [] } = {}) {
  return send(sock, jid, { video, caption, gifPlayback, mentions: mentions.length ? mentions : undefined }, { quoted });
}

export async function sendAudio(sock, jid, audio, { ptt = true, mimetype = 'audio/mp4' } = {}) {
  return send(sock, jid, { audio, ptt, mimetype });
}

export async function sendSticker(sock, jid, sticker, { quoted } = {}) {
  return send(sock, jid, { sticker }, { quoted });
}

export async function sendDocument(sock, jid, document, mimetype, fileName, caption = '', { quoted } = {}) {
  return send(sock, jid, { document, mimetype, fileName, caption }, { quoted });
}

export async function sendContact(sock, jid, contacts, { quoted } = {}) {
  return send(sock, jid, { contacts: { displayName: contacts.length > 1 ? `${contacts.length} contactos` : contacts[0].displayName, contacts } }, { quoted });
}

export async function sendLocation(sock, jid, degreesLatitude, degreesLongitude, name, address) {
  return send(sock, jid, { location: { degreesLatitude, degreesLongitude, name, address } });
}

/** Reacciona a un mensaje con un emoji. */
export async function react(sock, msg, emoji) {
  const s = real(sock);
  try {
    return await s.sendMessage(msg.key.remoteJid, {
      react: { text: emoji, key: msg.key }
    });
  } catch (e) { logger.debug(`react: ${e.message}`); }
}

/** Marca el mensaje como leído. */
export async function markRead(sock, msg) {
  const s = real(sock);
  try {
    const keys = Array.isArray(msg) ? msg : [msg];
    await s.readMessages(keys.map(m => m.key));
  } catch { /* opcional */ }
}

/** Presencia: composing | recording | paused | available | unavailable */
export async function presence(sock, jid, type = 'composing', ms = 0) {
  const s = real(sock);
  try {
    await s.sendPresenceUpdate(type, jid);
    if (ms) { await delay(ms); await s.sendPresenceUpdate('paused', jid); }
  } catch { /* opcional */ }
}

/* ─────────────────── Stickers ─────────────────── */

export async function sendStickerSmart(sock, jid, buffer, { pack, author, quoted } = {}) {
  const { toSticker } = await import('./media.js');
  const sticker = await toSticker(buffer, { pack, author });
  return sendSticker(sock, jid, sticker, { quoted });
}

/* ─────────────────── Encuestas ─────────────────── */

export async function sendPoll(sock, jid, name, values, selectableCount = 1) {
  return send(sock, jid, { poll: { name, values, selectableCount } });
}

/* ─────────────────── Botones y tarjetas ─────────────────── */

const btn = {
  quick: (text, id) => ({ name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: text, id }) }),
  url: (text, url) => ({ name: 'cta_url', buttonParamsJson: JSON.stringify({ display_text: text, url, merchant_url: url }) }),
  copy: (text, code) => ({ name: 'cta_copy', buttonParamsJson: JSON.stringify({ display_text: text, copy_code: String(code) }) }),
  call: (text, phone) => ({ name: 'cta_call', buttonParamsJson: JSON.stringify({ display_text: text, phone_number: `+${String(phone).replace(/\D/g, '')}` }) })
};

export const buttons = btn;

/**
 * Envía una tarjeta con botones nativos (interactiveMessage).
 * Si el cliente no los muestra, igual queda el texto con las opciones.
 */
export async function sendButtons(sock, jid, { title = '', text = '', footer = '', list = [], image = null, quoted, mentions = [] } = {}) {
  const s = real(sock);
  let headerImage = null;
  if (image) {
    try {
      const media = await prepareWAMessageMedia({ image }, { upload: s.waUploadToServer });
      headerImage = media.imageMessage;
    } catch (e) { logger.debug(`imagen de cabecera: ${e.message}`); }
  }
  const message = {
    interactiveMessage: {
      header: headerImage
        ? { title, hasMediaAttachment: true, imageMessage: headerImage }
        : { title, hasMediaAttachment: false },
      body: { text },
      footer: { text: footer },
      nativeFlowMessage: {
        buttons: (list || []).slice(0, 3).map(b => b.quick
          ? btn.quick(b.text, b.id)
          : b.url ? btn.url(b.text, b.url)
            : b.copy ? btn.copy(b.text, b.code)
              : btn.quick(b.text, b.id || b.text)),
        messageParamsJson: JSON.stringify({ limited_time_offer: null, in_thread_buttons_limit: 0, bottom_sheet_title: title || 'ZYKRON', button_payload: '' })
      }
    }
  };

  try {
    return await s.relayMessage(jid, message, { messageId: generateMessageID() });
  } catch (e) {
    logger.debug(`botones no soportados (${e.message}), usando texto`);
    const fallback = [title && bold(title), text, footer, ...(list || []).map((b, i) => `${i + 1}. ${b.text}`)].filter(Boolean).join('\n\n');
    return sendText(sock, jid, fallback, { quoted, mentions });
  }
}

/**
 * Tarjeta con imagen de encabezado y botones (estilo "card").
 * La imagen debe venir ya preparada con prepareWAMessageMedia.
 */
export async function sendCard(sock, jid, { title, text, footer = 'ZYKRON · by Chikitin', list = [], media = null, quoted } = {}) {
  const s = real(sock);
  const header = media
    ? { title, hasMediaAttachment: true, ...media }
    : { title, hasMediaAttachment: false };

  try {
    return await s.relayMessage(jid, {
      interactiveMessage: {
        header,
        body: { text },
        footer: { text: footer },
        nativeFlowMessage: {
          buttons: list.slice(0, 3).map(b => btn.quick(b.text, b.id)),
          messageParamsJson: '{"limited_time_offer":null,"in_thread_buttons_limit":0,"bottom_sheet_title":"ZYKRON"}'
        }
      }
    }, { messageId: generateMessageID() });
  } catch { /* cae al texto */ }
  return reply(sock, { key: { remoteJid: jid }, waMessage: quoted }, [bold(title || ''), text, footer].filter(Boolean).join('\n\n'));
}

/** Lista desplegable nativa (puede no mostrarse en clientes nuevos). */
export async function sendList(sock, jid, { title, text, footer, buttonText = 'Ver opciones', sections = [] } = {}) {
  const s = real(sock);
  try {
    return await s.sendMessage(jid, {
      text,
      title,
      buttonText,
      footer,
      sections
    });
  } catch (e) {
    logger.debug(`lista no soportada: ${e.message}`);
    const body = sections.map(sec => `${bold(sec.title)}\n` + sec.rows.map(r => `• ${r.title}${r.description ? ` — ${r.description}` : ''}`).join('\n')).join('\n\n');
    return sendText(sock, jid, `${text}\n\n${body}`);
  }
}

/* ─────────────────── Reenvíos y edición ─────────────────── */

export async function editMessage(sock, jid, key, newText) {
  return send(sock, jid, { text: newText, edit: key });
}

export async function deleteMessage(sock, jid, key) {
  return send(sock, jid, { delete: key });
}

export async function forwardMessage(sock, jid, waMessage) {
  return send(sock, jid, { forward: waMessage });
}

export default {
  send, sendText, reply, replyTyping, sendImage, sendVideo, sendAudio,
  sendSticker, sendStickerSmart, sendDocument, sendContact, sendLocation,
  react, markRead, presence, sendPoll, sendButtons, sendCard, sendList,
  editMessage, deleteMessage, forwardMessage, bold, italic, strike, mono,
  inlineCode, quote, spoiler, buttons
};

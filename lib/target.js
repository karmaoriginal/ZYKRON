/**
 * Ayudas para resolver "¿a quién va dirigido este comando?":
 * mención → mensaje citado → número escrito → autor del mensaje.
 */

import { numberFromJid, toJid } from './utils.js';

/** @returns {{jid:string, number:string, name:string, source:string}|null} */
export function getTarget(ctx, { defaultToSender = false } = {}) {
  // 1) Menciones del mensaje
  if (ctx.mentions?.length) {
    const jid = ctx.mentions[0];
    return { jid, number: numberFromJid(jid), name: numberFromJid(jid), source: 'mention' };
  }
  // 2) Mensaje citado
  if (ctx.quotedJid) {
    return { jid: ctx.quotedJid, number: numberFromJid(ctx.quotedJid), name: numberFromJid(ctx.quotedJid), source: 'quoted' };
  }
  // 3) Número escrito en el comando
  const maybe = (ctx.args || []).find(a => /^\+?\d{7,15}$/.test(a.replace(/\D/g, '')) && a.replace(/\D/g, '').length >= 7);
  if (maybe) {
    const num = maybe.replace(/\D/g, '');
    return { jid: toJid(num), number: num, name: num, source: 'argument' };
  }
  // 4) Autor
  if (defaultToSender) {
    return { jid: ctx.sender, number: numberFromJid(ctx.sender), name: ctx.pushName || numberFromJid(ctx.sender), source: 'sender' };
  }
  return null;
}

/** Todos los objetivos posibles (menciones + citado). */
export function getTargets(ctx) {
  const out = [...(ctx.mentions || [])];
  if (ctx.quotedJid && !out.includes(ctx.quotedJid)) out.push(ctx.quotedJid);
  return out;
}

/** Texto libre tras el comando, sin contar números de teléfono iniciales. */
export function freeText(ctx) {
  return (ctx.args || []).join(' ').trim();
}

/** Quita la primera palabra (usado en comandos con subcomando). */
export function afterFirstWord(text) {
  const m = String(text || '').match(/^\S+\s+([\s\S]*)$/);
  return m ? m[1].trim() : '';
}

export function isPhoneNumber(str) {
  const digits = String(str || '').replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function mentionList(jids = []) {
  return jids.map(j => `@${numberFromJid(j)}`).join(' ');
}

export default { getTarget, getTargets, freeText, afterFirstWord, isPhoneNumber, mentionList };

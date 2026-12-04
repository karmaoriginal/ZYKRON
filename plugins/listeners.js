/**
 * 🔔 LISTENERS — eventos silenciosos: filtros, respuestas automáticas,
 * anti-spam y reacciones del bot.
 *
 * Un listener exporta { event, run(ctx) }. Si run devuelve true,
 * el mensaje no se procesa como comando.
 */

import { db } from '../lib/database.js';
import * as M from '../lib/messages.js';
import { extractUrls, numberFromJid, delay, chance } from '../lib/utils.js';
import { bot } from '../config.js';

/** Cuenta mensajes por usuario para detectar spam ráfaga. */
const burst = new Map();

export default [
  {
    name: 'filtros',
    event: 'message',
    run: async (ctx) => {
      if (!ctx.isGroup) return false;
      const words = db.get(`filters.${ctx.chat}`, []);
      if (!words.length) return false;
      if (ctx.isAdmin) return false;
      const text = String(ctx.text || '').toLowerCase();
      if (!text) return false;
      const hit = words.find(w => text.includes(String(w).toLowerCase()));
      if (!hit) return false;

      try { await ctx.wa.sendMessage(ctx.chat, { delete: ctx.key }); } catch { /* */ }
      await M.sendText(ctx.sock, ctx.chat, `🚫 *MENSAJE ELIMINADO*\n│ 👤 @${numberFromJid(ctx.sender)}\n│ 🔍 Contenido no permitido: \`${hit}\``, { mentions: [ctx.sender] });
      return true;
    }
  },
  {
    name: 'autoresponder',
    event: 'message',
    run: async (ctx) => {
      const map = db.get(`autoresponders.${ctx.chat}`, {});
      const keys = Object.keys(map);
      if (!keys.length) return false;
      const text = String(ctx.text || '').toLowerCase().trim();
      if (!text) return false;

      // Coincidencia exacta o por inicio de frase
      const key = keys.find(k => text === k || text.startsWith(k + ' ') || (k.length > 4 && text.includes(k)));
      if (!key) return false;

      // evita responder a sí mismo en bucle
      const replyText = map[key];
      if (replyText === ctx.text) return false;

      await delay(600);
      await M.sendText(ctx.sock, ctx.chat, replyText, { quoted: ctx.waMessage });
      return true;
    }
  },
  {
    name: 'antiflood',
    event: 'message',
    run: async (ctx) => {
      if (!db.bot.antiSpam || ctx.isOwner) return false;
      const now = Date.now();
      const arr = (burst.get(ctx.sender) || []).filter(t => now - t < 4000);
      arr.push(now);
      burst.set(ctx.sender, arr);
      // Limpieza para no crecer sin control en grupos grandes
      if (burst.size > 2000) {
        for (const [k, v] of burst) if (!v.some(t => now - t < 10_000)) burst.delete(k);
      }
      if (arr.length === 12) {
        if (ctx.isGroup) {
          await M.sendText(ctx.sock, ctx.chat, `🚦 @${numberFromJid(ctx.sender)} baja el ritmo, estás saturando el chat.`, { mentions: [ctx.sender] });
        }
        return false;
      }
      if (arr.length > 20) return true; // silencia temporalmente el resto
      return false;
    }
  },
  {
    name: 'bienvenida-personal',
    event: 'message',
    run: async () => false
  },
  {
    name: 'reaccion-aleatoria',
    event: 'message',
    run: async (ctx) => {
      // De vez en cuando el bot reacciona con un emoji a mensajes del grupo
      if (!ctx.isGroup) return false;
      if (!db.bot.autoReact) return false;
      if (ctx.type !== 'conversation' && ctx.type !== 'extendedTextMessage') return false;
      if (!chance(4)) return false;
      const emojis = ['👑', '🔥', '💜', '😎', '✨', '🤖', '⚡'];
      try { await ctx.react(emojis[Math.floor(Math.random() * emojis.length)]); } catch { /* */ }
      return false;
    }
  },
  {
    name: 'soporte-privado',
    event: 'message',
    run: async (ctx) => {
      // En privado, si escribe algo que no es comando, ofrece ayuda
      if (ctx.isGroup || ctx.fromMe) return false;
      const text = String(ctx.text || '').trim();
      if (!text || text.startsWith('.')) return false;
      if (ctx.isOwner) return false;
      const greetings = /^(hola|hi|hello|buenas|hey|que tal|qué tal|informes|info)\b/i;
      if (!greetings.test(text)) return false;
      await delay(800);
      await M.sendText(ctx.sock, ctx.chat, `¡Hola${ctx.pushName ? ' ' + ctx.pushName.split(' ')[0] : ''}! 👋 Soy *${bot.name}*.\n\nEscribe *${ctx.prefix}menu* para ver todo lo que puedo hacer, o *${ctx.prefix}help <comando>* para más detalles.\n\n> ${bot.emoji} by ${bot.creator}`, { quoted: ctx.waMessage });
      return true;
    }
  },
  {
    name: 'enlace-reporte',
    event: 'message',
    run: async (ctx) => {
      // Etiqueta enlaces peligrosos conocidos en privado (solo aviso, no bloquea)
      if (!ctx.isGroup) return false;
      if (!db.bot.warnSuspicious) return false;
      const urls = extractUrls(ctx.text || '');
      if (!urls.length) return false;
      const risky = urls.filter(u => /bit\.ly|tinyurl|t\.co|goo\.gl|adf\.ly|shorturl/i.test(u));
      if (!risky.length) return false;
      await M.sendText(ctx.sock, ctx.chat, `⚠️ *ENLACE ACORTADO*\n> No abras enlaces acortados si no confías en quien los envía.`, { quoted: ctx.waMessage });
      return false;
    }
  },
  {
    name: 'contador-grupos',
    event: 'message',
    run: async (ctx) => {
      if (ctx.isGroup) {
        const g = db.group(ctx.chat);
        g.messages = (g.messages || 0) + 1;
        if (!g.name && ctx.pushName) g.name = '';
        db.touch();
      }
      return false;
    }
  }
];

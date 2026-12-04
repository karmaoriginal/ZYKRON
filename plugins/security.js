/**
 * 🔒 SEGURIDAD — apodos, filtros, advertencias y moderación
 */

import { db } from '../lib/database.js';
import * as M from '../lib/messages.js';
import { getTarget, freeText } from '../lib/target.js';
import { numberFromJid, extractUrls, escapeRegExp } from '../lib/utils.js';

const err = t => `❌ ${t}`;
const ok = t => `✅ ${t}`;

export default [
  {
    name: 'apodo',
    alias: ['nick', 'setnick', 'apodar'],
    category: 'seguridad',
    admin: true,
    group: true,
    description: 'Guarda un apodo para un miembro (y lo usa en los avisos)',
    usage: 'apodo @usuario El Crack',
    examples: ['apodo @Juan Zorro'],
    execute: async (ctx) => {
      const target = getTarget(ctx);
      if (!target) return ctx.reply(err('Menciona a quién apodar.'));
      const nick = ctx.args.slice(1).join(' ').replace(/@\S+/g, '').trim();
      if (!nick) return ctx.reply(err(`Escribe el apodo.\nEjemplo: *${ctx.prefix}apodo @Juan El Crack*`));
      const g = db.group(ctx.chat);
      g.apodos = g.apodos || {};
      g.apodos[target.number] = nick.slice(0, 30);
      db.touch();
      await ctx.reply(ok(`Apodo de @${target.number} ahora es *${nick.slice(0, 30)}*.`), { mentions: [target.jid] });
    }
  },
  {
    name: 'delapodo',
    alias: ['quitarapodo'],
    category: 'seguridad',
    admin: true,
    group: true,
    description: 'Borra el apodo de un miembro',
    execute: async (ctx) => {
      const target = getTarget(ctx);
      if (!target) return ctx.reply(err('Menciona a quién.'));
      const g = db.group(ctx.chat);
      g.apodos = g.apodos || {};
      delete g.apodos[target.number];
      db.touch();
      await ctx.reply(ok(`Apodo eliminado de @${target.number}.`), { mentions: [target.jid] });
    }
  },
  {
    name: 'ban',
    alias: ['bloquear', 'blacklist'],
    category: 'seguridad',
    admin: true,
    owner: true,
    description: 'Bloquea a un usuario del bot',
    usage: 'ban @usuario',
    execute: async (ctx) => {
      const target = getTarget(ctx);
      if (!target) return ctx.reply(err('Menciona a quién banear.'));
      const u = db.user(target.jid);
      u.banned = true;
      db.touch();
      await ctx.reply(`🚫 *USUARIO BANEADO*\n│ 👤 @${target.number}\n│ 🛡️ Por: ${ctx.pushName || 'owner'}\n\n> Ya no podrá usar el bot.`, { mentions: [target.jid] });
      await M.sendText(ctx.sock, target.jid, '🚫 Has sido bloqueado del bot. Contacta al creador si crees que es un error.').catch(() => { });
    }
  },
  {
    name: 'unban',
    alias: ['desbanear', 'quitarban'],
    category: 'seguridad',
    admin: true,
    owner: true,
    description: 'Desbloquea a un usuario del bot',
    execute: async (ctx) => {
      const target = getTarget(ctx);
      if (!target) return ctx.reply(err('Menciona a quién desbloquear.'));
      const u = db.user(target.jid);
      u.banned = false;
      db.touch();
      await ctx.reply(ok(`@${target.number} puede volver a usar el bot.`), { mentions: [target.jid] });
    }
  },
  {
    name: 'addfiltro',
    alias: ['filtro', 'addfilter'],
    category: 'seguridad',
    admin: true,
    group: true,
    description: 'Borra automáticamente mensajes con una palabra',
    usage: 'addfiltro palabra',
    examples: ['addfiltro spam', 'addfiltro http://'],
    execute: async (ctx) => {
      const word = freeText(ctx).toLowerCase().trim();
      if (!word) return ctx.reply(err(`Escribe la palabra a filtrar.\nEjemplo: *${ctx.prefix}addfiltro grosería*`));
      const key = `filters.${ctx.chat}`;
      const list = db.get(key, []);
      if (list.includes(word)) return ctx.reply(`ℹ️ *${word}* ya está en la lista.`);
      list.push(word.slice(0, 60));
      db.set(key, list);
      await ctx.reply(ok(`Palabra añadida al filtro: \`${word}\`\n│ 📋 Filtros activos: *${list.length}*`));
    }
  },
  {
    name: 'delfiltro',
    alias: ['quitarfiltro', 'delfilter'],
    category: 'seguridad',
    admin: true,
    group: true,
    description: 'Quita una palabra del filtro',
    usage: 'delfiltro palabra',
    execute: async (ctx) => {
      const word = freeText(ctx).toLowerCase().trim();
      const key = `filters.${ctx.chat}`;
      const list = db.get(key, []);
      const idx = list.indexOf(word);
      if (idx === -1) return ctx.reply(err('Esa palabra no está en el filtro.'));
      list.splice(idx, 1);
      db.set(key, list);
      await ctx.reply(ok(`Palabra eliminada del filtro. Quedan *${list.length}*.`));
    }
  },
  {
    name: 'filtros',
    alias: ['listafiltros'],
    category: 'seguridad',
    group: true,
    description: 'Lista las palabras filtradas del grupo',
    execute: async (ctx) => {
      const list = db.get(`filters.${ctx.chat}`, []);
      if (!list.length) return ctx.reply(`📋 No hay filtros configurados.\n> Un admin puede añadirlos con *${ctx.prefix}addfiltro palabra*`);
      await ctx.reply(`📋 *FILTROS DEL GRUPO*\n\n${list.map((w, i) => `│ ${i + 1}. \`${w}\``).join('\n')}`);
    }
  },
  {
    name: 'autoresponder',
    alias: ['responder', 'auto'],
    category: 'seguridad',
    admin: true,
    group: true,
    description: 'Respuestas automáticas a frases exactas',
    usage: 'autoresponder hola = Hola, ¿cómo estás?',
    examples: ['autoresponder buenos dias = ¡Buenos días! ☀️'],
    execute: async (ctx) => {
      const raw = ctx.text?.trim();
      if (!raw || !raw.includes('=')) {
        const map = db.get(`autoresponders.${ctx.chat}`, {});
        const keys = Object.keys(map);
        return ctx.reply(`🤖 *RESPUESTAS AUTOMÁTICAS*\n\n${keys.length ? keys.map(k => `│ \`${k}\` → ${map[k].slice(0, 40)}`).join('\n') : 'Sin respuestas configuradas.'}\n\nUso: *${ctx.prefix}autoresponder frase = respuesta*\nPara borrar: *${ctx.prefix}delautoresponder frase*`);
      }
      const [trigger, ...rest] = raw.split('=');
      const reply = rest.join('=').trim();
      if (!trigger.trim() || !reply) return ctx.reply(err('Formato: *frase = respuesta*'));
      const map = db.get(`autoresponders.${ctx.chat}`, {});
      map[trigger.trim().toLowerCase().slice(0, 60)] = reply.slice(0, 400);
      db.set(`autoresponders.${ctx.chat}`, map);
      await ctx.reply(ok(`Respuesta automática guardada para: \`${trigger.trim()}\``));
    }
  },
  {
    name: 'delautoresponder',
    alias: ['quitarrespuesta'],
    category: 'seguridad',
    admin: true,
    group: true,
    description: 'Borra una respuesta automática',
    execute: async (ctx) => {
      const trigger = freeText(ctx).toLowerCase().trim();
      const map = db.get(`autoresponders.${ctx.chat}`, {});
      if (!map[trigger]) return ctx.reply(err('Esa frase no tiene respuesta automática.'));
      delete map[trigger];
      db.set(`autoresponders.${ctx.chat}`, map);
      await ctx.reply(ok('Respuesta automática eliminada.'));
    }
  },
  {
    name: 'antidelete',
    alias: ['antieliminar', 'antidel'],
    category: 'seguridad',
    admin: true,
    description: 'Activa/desactiva el registro de mensajes borrados en grupos',
    usage: 'antidelete on|off',
    execute: async (ctx) => {
      const arg = ctx.args[0]?.toLowerCase();
      if (!['on', 'off'].includes(arg)) return ctx.reply(`🕵️ Anti-borrado global: *${db.bot.antiDelete ? 'ON' : 'OFF'}*\n\nUso: *${ctx.prefix}antidelete on*`);
      db.set('bot.antiDelete', arg === 'on');
      await ctx.reply(ok(`Anti-borrado ${arg === 'on' ? 'activado 🕵️' : 'desactivado'} (global).`));
    }
  },
  {
    name: 'autosticker',
    alias: ['autofig'],
    category: 'seguridad',
    owner: true,
    description: 'Convierte automáticamente las imágenes en stickers',
    usage: 'autosticker on|off',
    execute: async (ctx) => {
      const arg = ctx.args[0]?.toLowerCase();
      if (!['on', 'off'].includes(arg)) return ctx.reply(`🎨 Auto-sticker: *${db.bot.autoSticker ? 'ON' : 'OFF'}*`);
      db.set('bot.autoSticker', arg === 'on');
      await ctx.reply(ok(`Auto-sticker ${arg === 'on' ? 'activado' : 'desactivado'}.`));
    }
  },
  {
    name: 'warnmax',
    alias: ['limitewarn'],
    category: 'seguridad',
    admin: true,
    group: true,
    hidden: true,
    description: 'Configura el máximo de advertencias',
    execute: async (ctx) => {
      const n = Number(ctx.args[0]) || 3;
      db.group(ctx.chat).warnMax = Math.min(10, Math.max(1, n));
      db.touch();
      await ctx.reply(ok(`Máximo de advertencias: *${db.group(ctx.chat).warnMax}*`));
    }
  },
  {
    name: 'modo',
    alias: ['mode', 'publico'],
    category: 'seguridad',
    owner: true,
    description: 'Cambia entre modo público y privado',
    usage: 'modo publico|privado',
    execute: async (ctx) => {
      const arg = (ctx.args[0] || '').toLowerCase();
      if (!['publico', 'público', 'privado', 'public', 'private'].includes(arg)) {
        return ctx.reply(`⚙️ *MODO DEL BOT*\n│ Actual: *${db.bot.public ? 'Público 🌐' : 'Privado 🔒'}*\n\nUso: *${ctx.prefix}modo publico* o *${ctx.prefix}modo privado*`);
      }
      const pub = arg.startsWith('pub');
      db.set('bot.public', pub);
      await ctx.reply(ok(`Modo *${pub ? 'público 🌐' : 'privado 🔒'}* activado.\n> ${pub ? 'Todos pueden usar el bot.' : 'Solo dueños y admins de grupo.'}`));
    }
  },
  {
    name: 'ignorar',
    alias: ['ignore', 'silenciarcontacto'],
    category: 'seguridad',
    owner: true,
    hidden: true,
    description: 'Ignora a un chat o usuario',
    usage: 'ignorar @usuario',
    execute: async (ctx) => {
      const target = getTarget(ctx) || { jid: ctx.chat, number: numberFromJid(ctx.chat) };
      const list = db.get('bot.ignored', []);
      if (list.includes(target.jid)) {
        db.set('bot.ignored', list.filter(x => x !== target.jid));
        return ctx.reply(ok(`Ya no ignoro a *${target.number}*.`));
      }
      list.push(target.jid);
      db.set('bot.ignored', list);
      await ctx.reply(ok(`Ahora ignoro a *${target.number}*.`));
    }
  },
  {
    name: 'segsugerencias',
    alias: ['seguridadtips'],
    hidden: true,
    category: 'seguridad',
    description: 'Consejos de seguridad',
    execute: async (ctx) => ctx.reply('🛡️ Usa *.sfw* para un consejo aleatorio de seguridad.')
  }
];

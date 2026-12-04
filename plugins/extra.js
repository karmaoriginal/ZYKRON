/**
 * ✨ EXTRA — funciones nuevas: AFK, notas, fijar mensajes, contactos,
 * ubicación, reacciones y estados (historias) del bot.
 */

import { db } from '../lib/database.js';
import * as M from '../lib/messages.js';
import { getTarget, freeText } from '../lib/target.js';
import { numberFromJid, formatDuration, toJid } from '../lib/utils.js';
import { bot } from '../config.js';
import { canDoAction } from '../lib/shield.js';

const err = t => `❌ ${t}`;
const ok = t => `✅ ${t}`;

export default [
  {
    name: 'afk',
    alias: ['ausente', 'ocupado'],
    category: 'general',
    description: 'Avisa que estarás ausente (el bot contesta por ti)',
    usage: 'afk Estudiando',
    examples: ['afk', 'afk dormido'],
    execute: async (ctx) => {
      const u = db.user(ctx.sender);
      const reason = freeText(ctx);
      if (['off', 'no', 'stop'].includes(reason.toLowerCase())) {
        if (!u.afk) return ctx.reply('ℹ️ No estabas AFK.');
        u.afk = null;
        db.touch();
        return ctx.reply(ok('AFK desactivado. ¡Bienvenido de vuelta!'));
      }
      u.afk = { since: Date.now(), reason: reason || 'sin motivo' };
      db.touch();
      await ctx.reply(`💤 *MODO AFK ACTIVADO*\n│ 📝 Motivo: *${reason || 'sin motivo'}*\n│ ⏰ Desde: *ahora*\n\n> Si te mencionan, avisaré que estás ausente.\n> Para volver escribe *.afk off*`);
    }
  },
  {
    name: 'save',
    alias: ['guardarnota'],
    category: 'general',
    group: true,
    admin: true,
    description: 'Guarda una nota en el grupo',
    usage: 'save wifi La contraseña es 1234',
    examples: ['save reglas Respeto ante todo'],
    execute: async (ctx) => {
      const raw = ctx.text?.trim();
      if (!raw || !raw.includes(' ')) return ctx.reply(err(`Uso: *${ctx.prefix}save <nombre> <texto>*`));
      const [name, ...rest] = raw.split(/\s+/);
      const content = rest.join(' ');
      if (!content) return ctx.reply(err('Falta el contenido de la nota.'));
      db.set(`notes.${ctx.chat}.${name.toLowerCase()}`, content.slice(0, 2000));
      await ctx.reply(ok(`Nota *${name.toLowerCase()}* guardada.\n> Léela con *${ctx.prefix}get ${name.toLowerCase()}*`));
    }
  },
  {
    name: 'get',
    alias: ['vernota', 'leernota'],
    category: 'general',
    group: true,
    description: 'Lee una nota guardada del grupo',
    usage: 'get wifi',
    execute: async (ctx) => {
      const name = (ctx.args[0] || '').toLowerCase();
      const notes = db.get(`notes.${ctx.chat}`, {});
      if (!name) return ctx.reply(`📒 Notas disponibles:\n${Object.keys(notes).map(n => `› ${n}`).join('\n') || 'ninguna'}`);
      const content = notes[name];
      if (!content) return ctx.reply(err(`No existe la nota *${name}*.`));
      await ctx.reply(`📒 *NOTA: ${name.toUpperCase()}*\n\n${content}`);
    }
  },
  {
    name: 'delnote',
    alias: ['delguardar', 'quitarnota'],
    category: 'general',
    group: true,
    admin: true,
    description: 'Elimina una nota del grupo',
    usage: 'delnote wifi',
    execute: async (ctx) => {
      const name = (ctx.args[0] || '').toLowerCase();
      if (!name) return ctx.reply(err('Escribe el nombre de la nota.'));
      const okDel = db.del(`notes.${ctx.chat}.${name}`);
      await ctx.reply(okDel ? ok(`Nota *${name}* eliminada.`) : err(`No existe la nota *${name}*.`));
    }
  },
  {
    name: 'pin',
    alias: ['fijar', 'anclar'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Fija un mensaje en el chat (24 h, 7 d o 30 d)',
    usage: 'pin (responde al mensaje)   ·   pin 7d',
    examples: ['pin', 'pin 7d'],
    execute: async (ctx) => {
      if (!ctx.quoted && !ctx.key) return ctx.reply(err('Responde al mensaje que quieres fijar.'));
      const arg = (ctx.args[0] || '').toLowerCase();
      const time = arg === '7d' || arg === '7' ? 604800 : arg === '30d' || arg === '30' ? 2592000 : 86400;
      const type = ctx.waMessage?.message?.pinInChatMessage ? 1 : 0; // 0 = pin para todos
      try {
        await ctx.send({ pin: ctx.quoted?.key || ctx.key, type, time });
        await ctx.reply(ok(`📌 Mensaje fijado por *${time === 86400 ? '24 horas' : time === 604800 ? '7 días' : '30 días'}*.`));
      } catch {
        await ctx.reply(err('No pude fijar el mensaje (¿soy admin?).'));
      }
    }
  },
  {
    name: 'unpin',
    alias: ['desfijar'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Quita el mensaje fijado',
    execute: async (ctx) => {
      try {
        await ctx.send({ pin: ctx.quoted?.key || ctx.key, type: 2, time: 86400 });
        await ctx.reply(ok('📌 Mensaje desfijado.'));
      } catch {
        await ctx.reply(err('No pude desfijar el mensaje.'));
      }
    }
  },
  {
    name: 'vcard',
    alias: ['contacto', 'tarjeta'],
    category: 'herramientas',
    description: 'Comparte el contacto de un número',
    usage: 'vcard 5216671234567 Juan Pérez',
    examples: ['vcard 5216671234567 Chikitin'],
    execute: async (ctx) => {
      const raw = ctx.text?.trim();
      const num = raw?.match(/\d{7,15}/)?.[0];
      if (!num) return ctx.reply(err(`Uso: *${ctx.prefix}vcard 5216671234567 Nombre*`));
      const name = raw.replace(num, '').trim() || num;
      await M.sendContact(ctx.sock, ctx.chat, [{
        displayName: name,
        vcard: `BEGIN:VCARD\nVERSION:3.0\nFN:${name}\nTEL;type=CELL;type=VOICE;waid=${num}:+${num}\nEND:VCARD`
      }], { quoted: ctx.waMessage });
      await ctx.react('📇');
    }
  },
  {
    name: 'ubicacion',
    alias: ['location', 'mapa'],
    category: 'herramientas',
    description: 'Comparte una ubicación en el chat',
    usage: 'ubicacion 27.4861 -109.9408 Ciudad Obregón',
    examples: ['ubicacion 19.4326 -99.1332 CDMX'],
    execute: async (ctx) => {
      const nums = (ctx.text || '').match(/-?\d+(\.\d+)?/g) || [];
      if (nums.length < 2) return ctx.reply(err(`Uso: *${ctx.prefix}ubicacion 19.4326 -99.1332 CDMX*`));
      const [lat, lon] = nums.map(Number);
      if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return ctx.reply(err('Coordenadas fuera de rango.'));
      const name = (ctx.text || '').replace(/-?\d+(\.\d+)?/g, '').trim() || 'Ubicación';
      await M.sendLocation(ctx.sock, ctx.chat, lat, lon, name, '');
      await ctx.react('📍');
    }
  },
  {
    name: 'reaccionar',
    alias: ['reaccion', 'react'],
    category: 'herramientas',
    description: 'Reacciona con un emoji al mensaje citado',
    usage: 'reaccionar 🔥',
    execute: async (ctx) => {
      const emoji = (ctx.args[0] || '🔥').slice(0, 4);
      try {
        await ctx.sock.wa.sendMessage(ctx.chat, { react: { text: emoji, key: ctx.quoted?.key || ctx.key } });
        await ctx.react(emoji);
      } catch {
        await ctx.reply(err('No pude reaccionar al mensaje.'));
      }
    }
  },
  {
    name: 'postestado',
    alias: ['story', 'statuspost', 'publicarestado'],
    category: 'owner',
    owner: true,
    description: 'Publica un estado (historia) desde el bot',
    usage: 'estado Texto del estado   ·   estado (responde a una imagen)',
    execute: async (ctx) => {
      const type = ctx.quotedType || ctx.type;
      const text = ctx.text?.trim() || ctx.quotedText || '';
      const veto = canDoAction('estado');
      if (!veto.ok) return ctx.reply(err(veto.reason));
      try {
        const groups = await ctx.wa.groupFetchAllParticipating().catch(() => ({}));
        const mentions = [...Object.keys(db.data.users), ...Object.keys(groups)].slice(0, 200);
        if (['imageMessage', 'videoMessage'].includes(type)) {
          const buf = await ctx.sock.download(ctx.quoted?.message ? { key: ctx.quoted.key, message: ctx.quoted.message } : ctx.waMessage);
          const isVideo = type === 'videoMessage';
          await ctx.wa.sendMessage('status@broadcast', {
            [isVideo ? 'video' : 'image']: buf,
            caption: text.slice(0, 500)
          }, { statusJidList: mentions });
        } else {
          if (!text) return ctx.reply(err(`Escribe el estado o responde a una imagen.\nEjemplo: *${ctx.prefix}estado Hoy hay soporte*`));
          await ctx.wa.sendMessage('status@broadcast', { text: text.slice(0, 500) }, { statusJidList: mentions });
        }
        await ctx.reply(ok(`Estado publicado a *${mentions.length}* contactos/chats.`));
      } catch (e) {
        await ctx.reply(err(`No pude publicar el estado.\n> ${e.message.slice(0, 120)}`));
      }
    }
  },
  {
    name: 'autoreact',
    alias: ['reaccionauto'],
    category: 'owner',
    owner: true,
    hidden: true,
    description: 'El bot reacciona de vez en cuando a los mensajes del grupo',
    usage: 'autoreact on|off',
    execute: async (ctx) => {
      const arg = ctx.args[0]?.toLowerCase();
      if (!['on', 'off'].includes(arg)) return ctx.reply(`😎 Auto-reacción: *${db.bot.autoReact ? 'ON' : 'OFF'}*`);
      db.set('bot.autoReact', arg === 'on');
      await ctx.reply(ok(`Auto-reacción ${arg === 'on' ? 'activada' : 'desactivada'}.`));
    }
  },
  {
    name: 'avisos',
    alias: ['warnsuspicious'],
    category: 'owner',
    owner: true,
    hidden: true,
    description: 'Avisar cuando alguien comparte enlaces acortados sospechosos',
    usage: 'avisos on|off',
    execute: async (ctx) => {
      const arg = ctx.args[0]?.toLowerCase();
      if (!['on', 'off'].includes(arg)) return ctx.reply(`⚠️ Avisos de enlaces: *${db.bot.warnSuspicious ? 'ON' : 'OFF'}*`);
      db.set('bot.warnSuspicious', arg === 'on');
      await ctx.reply(ok(`Avisos ${arg === 'on' ? 'activados' : 'desactivados'}.`));
    }
  },
  {
    name: 'recordatorios',
    alias: ['misrecordatorios', 'reminders'],
    category: 'herramientas',
    description: 'Lista tus recordatorios pendientes',
    execute: async (ctx) => {
      const list = (db.get('reminders', []) || []).filter(r => r.sender === ctx.sender && r.at > Date.now());
      if (!list.length) return ctx.reply('📭 No tienes recordatorios pendientes.');
      await ctx.reply(`⏰ *TUS RECORDATORIOS*\n\n${list.map(r => `│ #${r.id} — ${r.what}\n│ ⏳ en ${formatDuration((r.at - Date.now()) / 1000)}`).join('\n\n')}`);
    }
  },
  {
    name: 'miid',
    hidden: true,
    alias: [],
    category: 'info',
    description: 'Muestra el ID de tu usuario y del grupo actual',
    execute: async (ctx) => {
      const extra = ctx.isGroup
        ? `\n👥 Grupo: \`${ctx.chat}\`\n🔗 Enlace: ${await ctx.wa.groupInviteCode(ctx.chat).then(c => `https://chat.whatsapp.com/${c}`).catch(() => 'solo admins lo pueden ver')}`
        : '';
      await ctx.reply(`🆔 Tu número: \`${ctx.sender}\`\n💬 Chat: \`${ctx.chat}\`${extra}`);
    }
  }
];

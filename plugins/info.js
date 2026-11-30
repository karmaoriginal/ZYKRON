/**
 * 📊 INFO — Wikipedia, búsqueda web, diccionario, recetas, GitHub y más
 */

import * as M from '../lib/messages.js';
import { db } from '../lib/database.js';
import { freeText, getTarget } from '../lib/target.js';
import { fetchBuffer, formatNumber, truncate, fechaLarga, timeFormat, formatUptime } from '../lib/utils.js';
import { bot } from '../config.js';
import { levelFromXp, xpToNext } from '../lib/client.js';

const err = t => `❌ ${t}`;

export default [
  {
    name: 'wiki',
    alias: ['wikipedia', 'buscar'],
    category: 'info',
    description: 'Busca en Wikipedia (resumen + imagen)',
    usage: 'wiki agujero negro',
    examples: ['wiki Zykron', 'wiki Revolución Mexicana'],
    cooldown: 3,
    execute: async (ctx) => {
      const query = freeText(ctx) || ctx.quotedText;
      if (!query) return ctx.reply(err(`¿Qué quieres buscar?\nEjemplo: *${ctx.prefix}wiki tipos de gatos*`));
      const status = await ctx.reply('🔎 Buscando en Wikipedia…');
      try {
        const { wiki } = await import('../lib/search.js');
        const r = await wiki(query);
        if (!r) return ctx.edit(status.key, err(`No encontré nada sobre *${query}*.`));
        const text = `📚 *${r.title}*\n${'─'.repeat(26)}\n\n${truncate(r.extract, 1200)}\n\n🔗 ${r.url}\n\n> ${bot.emoji} ${bot.name}`;
        if (r.thumbnail) {
          const { buffer } = await fetchBuffer(r.thumbnail).catch(() => ({ buffer: null }));
          if (buffer) return M.sendImage(ctx.sock, ctx.chat, buffer, text, { quoted: ctx.waMessage });
        }
        await ctx.edit(status.key, text);
      } catch (e) {
        await ctx.edit(status.key, err(`No pude buscar en Wikipedia.\n> ${e.message.slice(0, 100)}`));
      }
    }
  },
  {
    name: 'google',
    alias: ['web', 'search', 'buscarweb'],
    category: 'info',
    description: 'Busca en la web (DuckDuckGo)',
    usage: 'google mejores laptops 2026',
    cooldown: 4,
    execute: async (ctx) => {
      const query = freeText(ctx) || ctx.quotedText;
      if (!query) return ctx.reply(err(`¿Qué busco?\nEjemplo: *${ctx.prefix}google recetas veganas*`));
      const status = await ctx.reply('🔎 Buscando en la web…');
      try {
        const { webSearch } = await import('../lib/search.js');
        const results = await webSearch(query, 5);
        if (!results.length) return ctx.edit(status.key, err('No encontré resultados.'));
        const text = `🔍 *RESULTADOS PARA:* ${truncate(query, 60)}\n${'─'.repeat(26)}\n\n${results.map((r, i) => `*${i + 1}. ${truncate(r.title, 70)}*\n${truncate(r.snippet, 140)}\n🔗 ${r.url}`).join('\n\n')}\n\n> ${bot.emoji} ${bot.name}`;
        await ctx.edit(status.key, truncate(text, 3800));
      } catch (e) {
        await ctx.edit(status.key, err(`No pude buscar.\n> ${e.message.slice(0, 100)}`));
      }
    }
  },
  {
    name: 'diccionario',
    alias: ['definir', 'significado', 'dict'],
    category: 'info',
    description: 'Busca el significado de una palabra',
    usage: 'diccionario efímero',
    cooldown: 3,
    execute: async (ctx) => {
      const word = (ctx.args[0] || ctx.quotedText || '').trim();
      if (!word) return ctx.reply(err(`¿Qué palabra busco?\nEjemplo: *${ctx.prefix}diccionario resiliencia*`));
      const status = await ctx.reply('📖 Buscando significado…');
      try {
        const { dictionary } = await import('../lib/search.js');
        const r = await dictionary(word);
        if (!r) return ctx.edit(status.key, err(`No encontré *${word}*.`));
        const text = `📖 *${r.word.toUpperCase()}*${r.phonetic ? ` · ${r.phonetic}` : ''}\n${'─'.repeat(24)}\n│ 🏷️ Tipo: *${r.type || '—'}*\n\n${truncate(r.definition, 800)}${r.example ? `\n\n💬 *Ejemplo:* ${truncate(r.example, 200)}` : ''}${r.synonyms?.length ? `\n\n🔗 *Sinónimos:* ${r.synonyms.join(', ')}` : ''}${r.source ? `\n\n🔗 ${r.source}` : ''}`;
        await ctx.edit(status.key, text);
      } catch {
        await ctx.edit(status.key, err('No pude consultar el diccionario ahora.'));
      }
    }
  },
  {
    name: 'receta',
    alias: ['comida', 'cocina', 'recipe'],
    category: 'info',
    description: 'Busca una receta o trae una aleatoria',
    usage: 'receta pasta',
    execute: async (ctx) => {
      const query = freeText(ctx);
      const status = await ctx.reply('🍳 Buscando receta…');
      try {
        const { recipe } = await import('../lib/search.js');
        const r = await recipe(query);
        if (!r) throw new Error('sin resultados');
        const text = `🍽️ *${r.name}*\n│ 🌎 ${r.area} · ${r.category}\n${'─'.repeat(24)}\n*INGREDIENTES*\n${r.ingredients.map(i => `│ • ${i}`).join('\n')}\n\n*PREPARACIÓN*\n${truncate(r.instructions, 1500)}\n\n🔗 ${r.link}`;
        if (r.image) {
          const { buffer } = await fetchBuffer(r.image).catch(() => ({ buffer: null }));
          if (buffer) return M.sendImage(ctx.sock, ctx.chat, buffer, text, { quoted: ctx.waMessage });
        }
        await ctx.edit(status.key, truncate(text, 3800));
      } catch {
        await ctx.edit(status.key, err('No encontré recetas ahora. Intenta con otro término.'));
      }
    }
  },
  {
    name: 'github',
    alias: ['gh', 'git'],
    category: 'info',
    description: 'Información de un usuario o repositorio de GitHub',
    usage: 'github usuario  |  github usuario/repo',
    examples: ['github karmaoriginal', 'github karmaoriginal/ZYKRON'],
    execute: async (ctx) => {
      const raw = (ctx.args[0] || '').trim();
      if (!raw) return ctx.reply(err(`Uso: *${ctx.prefix}github usuario* o *${ctx.prefix}github usuario/repo*`));
      const status = await ctx.reply('🐙 Consultando GitHub…');
      try {
        const { githubUser, githubRepo } = await import('../lib/search.js');
        if (raw.includes('/')) {
          const r = await githubRepo(raw);
          if (!r) return ctx.edit(status.key, err('No encontré ese repositorio.'));
          await ctx.edit(status.key, `🐙 *${r.full_name}*\n│ 📝 ${r.description || 'sin descripción'}\n${'─'.repeat(24)}\n│ ⭐ Estrellas: *${formatNumber(r.stars)}*\n│ 🍴 Forks: *${formatNumber(r.forks)}*\n│ 💻 Lenguaje: *${r.language || '—'}*\n│ 🐛 Issues: *${r.open_issues}*\n│ 👤 Owner: *${r.owner}*\n\n🔗 ${r.url}`);
        } else {
          const u = await githubUser(raw);
          if (!u) return ctx.edit(status.key, err('No encontré ese usuario.'));
          const text = `🐙 *${u.name || u.login}* (@${u.login})\n│ 📝 ${u.bio || 'sin bio'}\n${'─'.repeat(24)}\n│ 📦 Repos: *${u.repos}*\n│ 👥 Seguidores: *${formatNumber(u.followers)}*\n│ 👤 Siguiendo: *${formatNumber(u.following)}*\n│ 📅 Desde: *${new Date(u.created).getFullYear()}*\n\n🔗 ${u.url}`;
          const { buffer } = await fetchBuffer(u.avatar).catch(() => ({ buffer: null }));
          if (buffer) return M.sendImage(ctx.sock, ctx.chat, buffer, text, { quoted: ctx.waMessage });
          await ctx.edit(status.key, text);
        }
      } catch {
        await ctx.edit(status.key, err('No pude consultar GitHub ahora.'));
      }
    }
  },
  {
    name: 'fecha',
    alias: ['date', 'hoy'],
    category: 'info',
    description: 'Fecha y hora actual del bot',
    execute: async (ctx) => {
      const now = new Date();
      await ctx.reply(`📅 *FECHA Y HORA*\n│ 📆 ${fechaLarga(now)}\n│ 🕐 ${timeFormat(now)}\n│ 🌎 Zona: *America/Mexico_City*\n│ ⏱️ Uptime: *${formatUptime(ctx.sock.uptime())}*\n\n> ${bot.emoji} ${bot.name}`);
    }
  },
  {
    name: 'quiensoy',
    alias: ['whoami', 'mi2'],
    category: 'info',
    description: 'Muestra tus datos de WhatsApp y del bot',
    execute: async (ctx) => {
      const u = db.user(ctx.sender);
      const admin = ctx.isGroup ? (ctx.isAdmin ? 'Sí 👑' : 'No') : '—';
      await ctx.reply(`🪪 *TU INFORMACIÓN*\n${'─'.repeat(24)}\n│ 👤 Nombre: *${ctx.pushName || u.name || '—'}*\n│ 🆔 JID: \`${ctx.sender}\`\n│ 💬 Chat: \`${ctx.chat}\`\n│ 👥 Grupo: *${ctx.isGroup ? 'Sí' : 'No'}*\n│ 🛡️ Admin del grupo: *${admin}*\n│ 👑 Owner del bot: *${ctx.isOwner ? 'Sí' : 'No'}*\n│ 💎 Premium: *${u.premium ? 'Sí' : 'No'}*\n│ ⭐ Nivel: *${levelFromXp(u.xp)}* (${u.xp} XP)\n│ 💰 Monedas: *${formatNumber(u.coins)}*`);
    }
  },
  {
    name: 'id',
    alias: ['jid', 'chatid'],
    category: 'info',
    description: 'Muestra el ID del chat o de un usuario',
    execute: async (ctx) => {
      const target = getTarget(ctx);
      const lines = [`│ 💬 Chat: \`${ctx.chat}\``, `│ 👤 Tú: \`${ctx.sender}\``];
      if (target) lines.push(`│ 🎯 Objetivo: \`${target.jid}\``);
      if (ctx.quotedJid) lines.push(`│ 💬 Citado: \`${ctx.quotedJid}\``);
      await ctx.reply(`🆔 *IDENTIFICADORES*\n${lines.join('\n')}`);
    }
  },
  {
    name: 'infogrupo',
    alias: ['grupodatos'],
    category: 'info',
    group: true,
    hidden: true,
    description: 'Resumen rápido del grupo',
    execute: async (ctx) => {
      const meta = await ctx.wa.groupMetadata(ctx.chat);
      await ctx.reply(`📊 *${meta.subject}*\n│ 👥 Miembros: *${meta.participants.length}*\n│ 👑 Admins: *${meta.participants.filter(p => p.admin).length}*\n│ 📅 Creado: *${new Date(meta.creation * 1000).toLocaleDateString('es-MX')}*`);
    }
  },
  {
    name: 'speed',
    alias: ['velocidad', 'net'],
    category: 'info',
    hidden: true,
    description: 'Mide la velocidad de respuesta del bot',
    execute: async (ctx) => {
      const t0 = Date.now();
      const m = await ctx.reply('⚡ Midiendo…');
      const ping = Date.now() - t0;
      await ctx.edit(m.key, `⚡ *VELOCIDAD*\n│ 🏓 Ping: *${ping} ms*\n│ 🧠 RAM: *${(process.memoryUsage().rss / 1024 / 1024).toFixed(0)} MB*\n│ ⚙️ Node: *${process.versions.node}*`);
    }
  },
  {
    name: 'nivel',
    alias: ['milevel', 'mexp'],
    category: 'info',
    hidden: true,
    description: 'Tu nivel y XP (versión texto)',
    execute: async (ctx) => {
      const t = getTarget(ctx, { defaultToSender: true });
      const u = db.user(t.jid);
      const lvl = levelFromXp(u.xp);
      const next = xpToNext(u.xp);
      await ctx.reply(`⭐ *NIVEL DE @${t.number}*\n│ 🏅 Nivel: *${lvl}*\n│ ✨ XP: *${formatNumber(u.xp)}*\n│ 🎯 Próximo: faltan *${Math.max(0, next - u.xp)} XP*\n\n> Usa *${ctx.prefix}rank* para ver la tarjeta gráfica`, { mentions: [t.jid] });
    }
  }
];

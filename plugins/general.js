/**
 * 👑 GENERAL — menú, ayuda, ping, estado
 */

import { bot } from '../config.js';
import { buildMenu, buildCategoryMenu, buildHelp, menuImage, CATEGORIES } from '../lib/menu.js';
import { registry } from '../lib/plugins.js';
import { db } from '../lib/database.js';
import * as M from '../lib/messages.js';
import { formatUptime, formatNumber as formatoNumero } from '../lib/utils.js';

export default [
  {
    name: 'menu',
    alias: ['menú', 'ayuda', 'comandos', 'cmds'],
    category: 'general',
    description: 'Muestra el menú completo con el logo y todos los comandos',
    usage: 'menu [categoría]',
    examples: ['menu', 'menu juegos'],
    execute: async (ctx) => {
      const cat = (ctx.args[0] || '').toLowerCase();
      const key = normalizeCategory(cat);

      if (key) {
        const text = buildCategoryMenu(key, registry.all(), ctx.prefix);
        if (!text) return ctx.reply(`❌ No hay comandos en la categoría *${cat}*.`);
        const img = await menuImage();
        return img
          ? M.sendImage(ctx.sock, ctx.chat, img, text, { quoted: ctx.waMessage })
          : ctx.reply(text);
      }

      const full = buildMenu({
        registry: registry.all(),
        prefix: ctx.prefix,
        pushName: ctx.pushName,
        isOwner: ctx.isOwner,
        uptime: ctx.sock.uptime(),
        totalCmds: db.data.stats.commandsTotal || 0
      });
      const compact = buildMenu({
        registry: registry.all(),
        prefix: ctx.prefix,
        pushName: ctx.pushName,
        isOwner: ctx.isOwner,
        uptime: ctx.sock.uptime(),
        totalCmds: db.data.stats.commandsTotal || 0,
        compact: true
      });
      const img = await menuImage();
      if (!img) return ctx.reply(full);

      // WhatsApp limita los pies de foto (~1024 caracteres).
      // Si el menú completo no cabe, se envía la imagen con el resumen
      // y luego el listado completo en un mensaje aparte.
      if (full.length <= 1000) {
        return M.sendImage(ctx.sock, ctx.chat, img, full, { quoted: ctx.waMessage });
      }
      await M.sendImage(ctx.sock, ctx.chat, img, compact, { quoted: ctx.waMessage });
      await M.sendText(ctx.sock, ctx.chat, `${'━'.repeat(14)}\n${full}`);
    }
  },
  {
    name: 'categorias',
    alias: ['cats', 'secciones'],
    category: 'general',
    description: 'Lista todas las categorías de comandos',
    execute: async (ctx) => {
      const groups = registry.byCategory();
      const lines = Object.entries(CATEGORIES)
        .filter(([k]) => groups.has(k) || k === 'owner')
        .map(([k, c]) => `│ ${c.emoji} *${k}*${' '.repeat(Math.max(1, 14 - k.length))}${groups.get(k)?.length || 0} comandos`);
      await ctx.reply(`╭──「 📂 CATEGORÍAS 」──────╮\n${lines.join('\n')}\n╰${'─'.repeat(26)}╯\n\nUsa *${ctx.prefix}menu <categoría>* para ver sus comandos.`);
    }
  },
  {
    name: 'help',
    alias: ['h', 'detalle'],
    category: 'general',
    description: 'Explica en detalle cómo se usa un comando',
    usage: 'help <comando>',
    examples: ['help sticker', 'help ban'],
    execute: async (ctx) => {
      const name = (ctx.args[0] || '').replace(/^[./#!]/, '').toLowerCase();
      if (!name) {
        return ctx.reply(`📝 *AYUDA*\n\nEscribe *${ctx.prefix}help <comando>* para ver su uso detallado.\nEjemplo: *${ctx.prefix}help sticker*\n\nTambién puedes usar *${ctx.prefix}menu* para ver todo.`);
      }
      const plugin = registry.get(name);
      if (!plugin) {
        return ctx.reply(`❌ El comando *${name}* no existe.\n\nEscribe *${ctx.prefix}menu* para ver todos los comandos.`);
      }
      await ctx.reply(buildHelp(plugin, ctx.prefix));
    }
  },
  {
    name: 'ping',
    alias: ['p', 'latencia'],
    category: 'general',
    description: 'Mide el tiempo de respuesta del bot',
    execute: async (ctx) => {
      const start = Date.now();
      const sent = await ctx.reply('🏓 Calculando…');
      const latency = Date.now() - start;
      const mem = process.memoryUsage().rss / 1024 / 1024;
      const text = `🏓 *PONG!*\n\n│ ⚡ Latencia  : *${latency} ms*\n│ 🧠 RAM        : *${mem.toFixed(1)} MB*\n│ ⏱️ Activo     : *${formatUptime(ctx.sock.uptime())}*\n│ 🧩 Comandos   : *${registry.all().length}*\n\n> ${bot.emoji} ${bot.name}`;
      await M.editMessage(ctx.sock, ctx.chat, sent.key, text);
    }
  },
  {
    name: 'uptime',
    alias: ['activo', 'encendido'],
    category: 'general',
    description: 'Tiempo que lleva encendido el bot',
    execute: async (ctx) => {
      const up = ctx.sock.uptime();
      const start = new Date(Date.now() - up);
      await ctx.reply(`⏱️ *TIEMPO ACTIVO*\n\n│ 🕐 Uptime: *${formatUptime(up)}*\n│ 📅 Desde: *${start.toLocaleString('es-MX')}*\n│ 🧮 Comandos ejecutados: *${formatoNumero(db.data.stats.commandsTotal || 0)}*\n\n> ${bot.emoji} ${bot.name}`);
    }
  },
  {
    name: 'estado',
    alias: ['status', 'botinfo', 'info'],
    category: 'general',
    description: 'Información completa del bot y su estado',
    execute: async (ctx) => {
      const mem = process.memoryUsage();
      const stats = db.stats();
      const text = `╭──「 ${bot.emoji} ${bot.name.toUpperCase()} 」──────╮
│ 📦 Versión    : *${bot.version}*
│ 👑 Creador    : *${bot.creator}*
│ 🌐 Modo       : *${db.bot.public ? 'Público' : 'Privado'}*
│ 🔣 Prefijo    : *${ctx.prefix}*
│ 🧩 Comandos   : *${registry.all().length}*
│ 🕐 Activo     : *${formatUptime(ctx.sock.uptime())}*
╰${'─'.repeat(24)}╯
╭──「 📊 ESTADÍSTICAS 」─────╮
│ 👥 Usuarios   : *${stats.users}*
│ 👨‍👩‍👧 Grupos     : *${stats.groups}*
│ 💬 Mensajes   : *${formatoNumero(stats.messages)}*
│ ⌨️ Comandos   : *${formatoNumero(stats.commandsTotal)}*
│ 🧠 RAM        : *${(mem.rss / 1024 / 1024).toFixed(1)} MB*
│ ⚙️ Node       : *${process.versions.node}*
│ 🖥️ Plataforma : *${process.platform}*
╰${'─'.repeat(24)}╯

> ${bot.emoji} *${bot.name}* · by *${bot.creator}*`;
      await ctx.reply(text);
    }
  },
  {
    name: 'donar',
    alias: ['apoyar', 'donacion'],
    category: 'general',
    description: 'Ver formas de apoyar al creador del bot',
    execute: async (ctx) => {
      await ctx.reply(`💜 *APOYA A ${bot.name}*\n\nEste bot es y será gratis. Si quieres apoyar el desarrollo:\n\n│ ☕ Invita un café al creador\n│ ⭐ Dale estrella en GitHub\n│ 📣 Comparte el bot con tus amigos\n\n👑 Creador: *${bot.creator}*\n🔗 ${bot.repo}`);
    }
  },
  {
    name: 'creador',
    alias: ['creditos', 'owner', 'chikitin'],
    category: 'general',
    description: 'Información del creador del bot',
    execute: async (ctx) => {
      await ctx.reply(`╭──「 👑 CREADOR 」──────╮
│ 👤 Nombre : *${bot.creator}*
│ 🤖 Bot    : *${bot.name} v${bot.version}*
│ 🔗 Repo   : ${bot.repo}
│ 📣 Canal  : ${bot.channel}
╰${'─'.repeat(22)}╯

${bot.name} es un bot de WhatsApp creado con mucho cariño por ${bot.creator}.
Funciona en Termux 📱 y en computadora 💻.`);
    }
  },
  {
    name: 'soporte',
    alias: ['contacto-bot', 'ayudame'],
    category: 'general',
    description: 'Botones rápidos de soporte (menú, ping, creador)',
    execute: async (ctx) => {
      await M.sendButtons(ctx.sock, ctx.chat, {
        title: `${bot.emoji} ${db.bot.name || bot.name}`,
        text: '¿En qué te ayudo? Toca un botón o escribe *.menu*',
        footer: `by ${bot.creator}`,
        list: [
          { text: '📋 Menú', id: `${ctx.prefix}menu` },
          { text: '🏓 Ping', id: `${ctx.prefix}ping` },
          { text: '👑 Creador', id: `${ctx.prefix}creador` }
        ],
        quoted: ctx.waMessage
      });
    }
  },
  {
    name: 'reporte',
    alias: ['bug', 'sugerencia'],
    category: 'general',
    description: 'Reporta un error o sugiere una mejora',
    usage: 'reporte <texto>',
    execute: async (ctx) => {
      const text = ctx.text?.trim();
      if (!text) return ctx.reply('📝 Escribe el error o sugerencia después del comando.\nEjemplo: *.reporte el comando sticker falla con videos*');
      db.push('bot.reports', { from: ctx.sender, chat: ctx.chat, text, at: Date.now() });
      db.bot.reports = db.bot.reports || [];
      await ctx.reply('✅ *¡Gracias por tu reporte!*\n> Se guardó para que el creador lo revise.');
      // Avisa a los owners
      for (const o of db.bot.owners || []) {
        await M.sendText(ctx.sock, `${o}@s.whatsapp.net`, `📩 *NUEVO REPORTE*\n\nDe: +${ctx.sender.split('@')[0]}\nChat: ${ctx.isGroup ? 'grupo' : 'privado'}\n\n${text}`).catch(() => { });
      }
    }
  },
  {
    name: 'reglas',
    alias: ['rules', 'normas'],
    category: 'general',
    description: 'Muestra las reglas del grupo',
    group: true,
    execute: async (ctx) => {
      const rules = db.group(ctx.chat).rules;
      if (!rules) {
        return ctx.reply(`📜 Este grupo no tiene reglas configuradas.\n> Un admin puede añadirlas con *${ctx.prefix}setrules <texto>*`);
      }
      await ctx.reply(`📜 *REGLAS DEL GRUPO*\n\n${rules}\n\n> ${bot.emoji} ${bot.name}`);
    }
  }
];

/* ─────────── utilidades del archivo ─────────── */

function normalizeCategory(input) {
  if (!input) return null;
  const clean = input.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const map = {
    general: 'general', info: 'general', informacion: 'info',
    admin: 'admin', administracion: 'admin', grupo: 'admin', grupos: 'admin', mod: 'admin',
    owner: 'owner', dueno: 'owner',
    diversion: 'diversión', juegos: 'diversión', juego: 'diversión', fun: 'diversión',
    economia: 'economia', dinero: 'economia', economia2: 'economia', banco: 'economia',
    stickers: 'stickers', sticker: 'stickers', stiker: 'stickers',
    imagen: 'imagen', fotos: 'imagen', foto: 'imagen', edicion: 'imagen',
    descargas: 'descargas', descarga: 'descargas', download: 'descargas',
    ia: 'ia', ai: 'ia', inteligencia: 'ia', gpt: 'ia',
    herramientas: 'herramientas', utilidades: 'herramientas', tools: 'herramientas',
    seguridad: 'seguridad', filtros: 'seguridad', proteccion: 'seguridad',
    texto: 'texto', textos: 'texto', diversidad: 'texto'
  };
  return map[clean] || (CATEGORIES[input.toLowerCase()] ? input.toLowerCase() : null);
}

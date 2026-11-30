/**
 * 💰 ECONOMÍA — monedas, banco, trabajo, casino y parejas
 */

import { db } from '../lib/database.js';
import * as M from '../lib/messages.js';
import { getTarget } from '../lib/target.js';
import { numberFromJid, randomInt, pick, formatNumber, formatDuration, chance, delay } from '../lib/utils.js';
import { bot } from '../config.js';
import { levelFromXp } from '../lib/client.js';

const err = t => `❌ ${t}`;
const ok = t => `✅ ${t}`;
const H = '─';

const TRABAJOS = [
  { job: 'repartidor de tacos 🌮', pay: [40, 90] },
  { job: 'streamer de Minecraft 🎮', pay: [20, 150] },
  { job: 'vendedor de stickers 🎨', pay: [30, 110] },
  { job: 'programador de bots 🤖', pay: [60, 200] },
  { job: 'cantante en la ducha 🎤', pay: [10, 80] },
  { job: 'recolector de monedas 💰', pay: [25, 95] },
  { job: 'entrenador de perritos 🐕', pay: [35, 120] },
  { job: 'barista en la esquina ☕', pay: [30, 100] },
  { job: 'jardinero de neón 🌿', pay: [20, 90] },
  { job: 'probador de videojuegos 🕹️', pay: [50, 170] }
];

function profile(ctx) {
  const u = db.user(ctx.sender);
  if (u.name == null) u.name = ctx.pushName || '';
  u.coins = Number(u.coins) || 0;
  u.bank = Number(u.bank) || 0;
  return u;
}

export default [
  {
    name: 'perfilmoney',
    alias: ['perfildinero'],
    category: 'economia',
    description: 'Tu perfil económico (nivel, cartera y banco)',
    execute: async (ctx) => {
      const u = profile(ctx);
      const lvl = levelFromXp(u.xp);
      await ctx.reply(`👤 *${(u.name || ctx.pushName || 'Usuario').toUpperCase()}*\n${'─'.repeat(22)}\n│ ⭐ Nivel: *${lvl}*\n│ ✨ XP: *${formatNumber(u.xp)}*\n│ 💰 Cartera: *${formatNumber(u.coins)}*\n│ 🏦 Banco: *${formatNumber(u.bank)}*\n│ 💎 Premium: *${u.premium ? 'Sí' : 'No'}*\n│ 💍 Pareja: *${u.marry ? '@' + numberFromJid(u.marry) : 'nadie'}*`);
    }
  },
  {
    name: 'daily',
    alias: ['diario', 'reclamar', 'cofre'],
    category: 'economia',
    description: 'Reclama tu recompensa diaria',
    cooldown: 3,
    execute: async (ctx) => {
      const u = profile(ctx);
      const now = Date.now();
      const last = Number(u.lastDaily) || 0;
      const diff = now - last;
      const day = 24 * 3600_000;
      if (diff < day) {
        const left = formatDuration((day - diff) / 1000);
        return ctx.reply(`⏳ Ya reclamaste hoy.\n│ ⏰ Vuelve en: *${left}*`);
      }
      // Bonus por racha
      const streak = diff < day * 1.5 && last > 0 ? (u.streak || 0) + 1 : 1;
      const base = 100;
      const bonus = Math.min(100, (streak - 1) * 10);
      const reward = base + bonus + randomInt(0, 50);
      u.coins += reward;
      u.lastDaily = now;
      u.streak = streak;
      u.xp += 10;
      db.touch();
      await ctx.reply(`🎁 *RECOMPENSA DIARIA*\n${H.repeat(24)}\n│ 💰 Base: *${base}*\n│ 🔥 Racha: *${streak} día(s)* (+${bonus})\n│ 🎲 Bonus: *+${reward - base - bonus}*\n${H.repeat(24)}\n│ 🏆 Total: *+${formatNumber(reward)} monedas*\n│ 💼 Cartera: *${formatNumber(u.coins)}*\n\n> Vuelve mañana para mantener la racha 🔥`);
    }
  },
  {
    name: 'work',
    alias: ['trabajar', 'chamba'],
    category: 'economia',
    description: 'Trabaja para ganar monedas (cada 15 min)',
    cooldown: 5,
    execute: async (ctx) => {
      const u = profile(ctx);
      const now = Date.now();
      const wait = 15 * 60_000;
      if (now - (u.lastWork || 0) < wait) {
        const left = formatDuration((wait - (now - u.lastWork)) / 1000);
        return ctx.reply(`😮‍💨 Estás cansado.\n│ ⏰ Descansa: *${left}*`);
      }
      const job = pick(TRABAJOS);
      const pay = randomInt(job.pay[0], job.pay[1]);
      u.coins += pay;
      u.lastWork = now;
      u.xp += 6;
      db.touch();
      await ctx.reply(`💼 *TRABAJO*\n\n│ 🧑‍🏭 Trabajaste de: *${job.job}*\n│ 💰 Pago: *+${formatNumber(pay)} monedas*\n│ 💼 Cartera: *${formatNumber(u.coins)}*\n\n> ¡Buen trabajo! 🎉`);
    }
  },
  {
    name: 'balance',
    alias: ['cartera', 'saldo', 'wallet', 'coins'],
    category: 'economia',
    description: 'Muestra tu dinero y el de tu banco',
    execute: async (ctx) => {
      const t = getTarget(ctx, { defaultToSender: true });
      const u = db.user(t.jid);
      const total = (u.coins || 0) + (u.bank || 0);
      await ctx.reply(`💳 *BALANCE DE @${t.number}*\n${H.repeat(24)}\n│ 👛 Cartera: *${formatNumber(u.coins)}*\n│ 🏦 Banco: *${formatNumber(u.bank)}*\n${H.repeat(24)}\n│ 💰 Total: *${formatNumber(total)} monedas*\n│ 🏆 Nivel: *${levelFromXp(u.xp)}*\n\n> ${bot.emoji} ${bot.name}`, { mentions: [t.jid] });
    }
  },
  {
    name: 'depositar',
    alias: ['deposito', 'dep', 'guardar'],
    category: 'economia',
    description: 'Guarda monedas en el banco',
    usage: 'depositar 500  |  depositar all',
    execute: async (ctx) => {
      const u = profile(ctx);
      const arg = (ctx.args[0] || '').toLowerCase();
      const amount = arg === 'all' || arg === 'todo' ? u.coins : Number(arg.replace(/\D/g, ''));
      if (!amount || amount <= 0) return ctx.reply(err(`Indica cuánto depositar.\nEjemplo: *${ctx.prefix}depositar 200*`));
      if (amount > u.coins) return ctx.reply(err(`Solo tienes *${formatNumber(u.coins)}* en la cartera.`));
      u.coins -= amount;
      u.bank += amount;
      db.touch();
      await ctx.reply(ok(`Depositaste *${formatNumber(amount)}* monedas.\n│ 🏦 Banco: *${formatNumber(u.bank)}*\n│ 👛 Cartera: *${formatNumber(u.coins)}*`));
    }
  },
  {
    name: 'retirar',
    alias: ['retiro', 'sacarplata', 'with'],
    category: 'economia',
    description: 'Retira monedas del banco',
    usage: 'retirar 200  |  retirar all',
    execute: async (ctx) => {
      const u = profile(ctx);
      const arg = (ctx.args[0] || '').toLowerCase();
      const amount = arg === 'all' || arg === 'todo' ? u.bank : Number(arg.replace(/\D/g, ''));
      if (!amount || amount <= 0) return ctx.reply(err(`Indica cuánto retirar.\nEjemplo: *${ctx.prefix}retirar 100*`));
      if (amount > u.bank) return ctx.reply(err(`Solo tienes *${formatNumber(u.bank)}* en el banco.`));
      u.bank -= amount;
      u.coins += amount;
      db.touch();
      await ctx.reply(ok(`Retiraste *${formatNumber(amount)}* monedas.\n│ 👛 Cartera: *${formatNumber(u.coins)}*`));
    }
  },
  {
    name: 'pagar',
    alias: ['transferir', 'enviar', 'pay'],
    category: 'economia',
    description: 'Transfiere monedas a otro usuario',
    usage: 'pagar @usuario 100',
    examples: ['pagar @Juan 50'],
    execute: async (ctx) => {
      const target = getTarget(ctx);
      if (!target) return ctx.reply(err(`Menciona a quién pagar.\nEjemplo: *${ctx.prefix}pagar @Juan 100*`));
      if (target.jid === ctx.sender) return ctx.reply(err('No puedes pagarte a ti mismo.'));
      const amount = Number((ctx.args.find(a => /^\d+$/.test(a)) || 0));
      if (!amount) return ctx.reply(err('Indica la cantidad.'));
      const from = profile(ctx);
      if (from.coins < amount) return ctx.reply(err(`No tienes suficientes monedas (${formatNumber(from.coins)}).`));
      const to = db.user(target.jid);
      from.coins -= amount;
      to.coins = (to.coins || 0) + amount;
      db.touch();
      await ctx.reply(ok(`Transferiste *${formatNumber(amount)}* monedas a @${target.number}.\n│ 👛 Tu saldo: *${formatNumber(from.coins)}*`), { mentions: [target.jid] });
    }
  },
  {
    name: 'robar',
    alias: ['rob', 'steal', 'atraco'],
    category: 'economia',
    description: 'Intenta robar monedas (con riesgo)',
    usage: 'robar @usuario',
    cooldown: 60,
    execute: async (ctx) => {
      const target = getTarget(ctx);
      if (!target) return ctx.reply(err('Menciona a quién quieres robar.'));
      if (target.jid === ctx.sender) return ctx.reply(err('Robarte a ti mismo no cuenta 😅'));
      const thief = profile(ctx);
      const victim = db.user(target.jid);
      if ((victim.coins || 0) < 20) return ctx.reply(`🕵️ @${target.number} no tiene nada que robar.`, { mentions: [target.jid] });
      if (!chance(45)) {
        const fine = Math.min(thief.coins, randomInt(20, 80));
        thief.coins -= fine;
        victim.coins += fine;
        db.touch();
        return ctx.reply(`🚔 *¡TE ATRAPARON!*\n\nIntentaste robar a @${target.number} y fallaste.\n│ 💸 Multa: *-${formatNumber(fine)} monedas*\n│ 👛 Cartera: *${formatNumber(thief.coins)}*`, { mentions: [target.jid] });
      }
      const loot = randomInt(10, Math.max(20, Math.floor(victim.coins * 0.3)));
      thief.coins += loot;
      victim.coins -= loot;
      db.touch();
      await ctx.reply(`🕵️ *¡ROBO EXITOSO!*\n\nLe robaste *${formatNumber(loot)}* monedas a @${target.number}.\n│ 👛 Cartera: *${formatNumber(thief.coins)}*\n\n> 🤫 Nadie sabe nada…`, { mentions: [target.jid] });
    }
  },
  {
    name: 'apostar',
    alias: ['bet', 'apuesta'],
    category: 'economia',
    description: 'Apuesta monedas al 50/50',
    usage: 'apostar 100',
    cooldown: 10,
    execute: async (ctx) => {
      const u = profile(ctx);
      const amount = Number((ctx.args.find(a => /^\d+$/.test(a)) || 50));
      if (amount < 10) return ctx.reply(err('La apuesta mínima es 10 monedas.'));
      if (u.coins < amount) return ctx.reply(err(`No tienes *${formatNumber(amount)}* monedas.\n│ Saldo: *${formatNumber(u.coins)}*`));
      const win = Math.random() < 0.48;
      if (win) {
        u.coins += amount; db.touch();
        return ctx.reply(`🎉 *¡GANASTE!*\n│ 💰 +${formatNumber(amount)} monedas\n│ 👛 Cartera: *${formatNumber(u.coins)}*`);
      }
      u.coins -= amount; db.touch();
      await ctx.reply(`💀 *PERDISTE*\n│ 💸 -${formatNumber(amount)} monedas\n│ 👛 Cartera: *${formatNumber(u.coins)}*\n\n> La casa siempre gana… o casi 😏`);
    }
  },
  {
    name: 'ranking',
    alias: ['topdinero', 'leaderboard', 'lb'],
    category: 'economia',
    description: 'Top 10 de usuarios con más monedas',
    execute: async (ctx) => {
      const users = Object.entries(db.data.users)
        .map(([jid, u]) => ({ jid, total: (u.coins || 0) + (u.bank || 0), name: u.name }))
        .sort((a, b) => b.total - a.total).slice(0, 10);
      if (!users.length) return ctx.reply('📭 Aún no hay usuarios con monedas.');
      const medals = ['🥇', '🥈', '🥉'];
      const lines = users.map((u, i) => `${medals[i] || `${i + 1}.`} @${numberFromJid(u.jid)} — *${formatNumber(u.total)}* 💰`);
      await ctx.reply(`🏆 *RANKING DE RIQUEZA*\n${H.repeat(24)}\n${lines.join('\n')}\n${H.repeat(24)}\n\n> ${bot.emoji} ${bot.name}`, { mentions: users.map(u => u.jid) });
    }
  },
  {
    name: 'bangko',
    hidden: true,
    alias: ['banco'],
    category: 'economia',
    description: 'Alias del banco',
    execute: async (ctx) => {
      const u = db.user(ctx.sender);
      await ctx.reply(`🏦 *BANCO ZYKRON*\n${H.repeat(22)}\n│ 👛 Cartera: *${formatNumber(u.coins)}*\n│ 🏦 Banco: *${formatNumber(u.bank)}*\n${H.repeat(22)}\n│ 📥 *${ctx.prefix}depositar <cantidad>*\n│ 📤 *${ctx.prefix}retirar <cantidad>*`);
    }
  },
  {
    name: 'premio',
    alias: ['regalo'],
    category: 'economia',
    owner: true,
    description: 'Regala monedas a un usuario (solo owner)',
    usage: 'premio @usuario 500',
    execute: async (ctx) => {
      const target = getTarget(ctx);
      const amount = Number((ctx.args.find(a => /^\d+$/.test(a)) || 0));
      if (!target || !amount) return ctx.reply(err(`Uso: *${ctx.prefix}premio @usuario 500*`));
      const u = db.user(target.jid);
      u.coins = (u.coins || 0) + amount;
      db.touch();
      await ctx.reply(ok(`Regalaste *${formatNumber(amount)}* monedas a @${target.number}.`), { mentions: [target.jid] });
    }
  },
  {
    name: 'premium',
    alias: ['vip'],
    category: 'economia',
    owner: true,
    description: 'Activa/desactiva premium a un usuario',
    usage: 'premium @usuario on|off',
    execute: async (ctx) => {
      const target = getTarget(ctx);
      if (!target) return ctx.reply(err('Menciona a un usuario.'));
      const mode = (ctx.args.find(a => /^(on|off)$/i.test(a)) || 'on').toLowerCase();
      const u = db.user(target.jid);
      u.premium = mode === 'on';
      db.touch();
      await ctx.reply(ok(`Premium ${u.premium ? 'activado 💎' : 'desactivado'} para @${target.number}.`), { mentions: [target.jid] });
    }
  },
  {
    name: 'marry',
    alias: ['casar', 'casarme'],
    category: 'economia',
    description: 'Pide matrimonio a otro usuario',
    usage: 'marry @usuario',
    execute: async (ctx) => {
      const target = getTarget(ctx);
      if (!target) return ctx.reply(err('Menciona a la persona.'));
      if (target.jid === ctx.sender) return ctx.reply(err('No puedes casarte contigo mismo 😅'));
      const u = profile(ctx);
      if (u.marry) return ctx.reply(err(`Ya estás casado/a con *@${numberFromJid(u.marry)}*.`));
      const other = db.user(target.jid);
      if (other.marry) return ctx.reply(err(`@${target.number} ya está casado/a.`, { mentions: [target.jid] }));
      // Aceptación simulada con probabilidad
      u.pendingMarry = target.jid;
      db.touch();
      if (!chance(60)) {
        return ctx.reply(`💔 *@${target.number} dijo NO.*\n\n> Inténtalo de nuevo con flores 🌹`, { mentions: [target.jid] });
      }
      u.marry = target.jid;
      other.marry = ctx.sender;
      u.pendingMarry = null;
      db.touch();
      await ctx.reply(`💍 *¡BODA EN ${bot.name.toUpperCase()}!* 💍\n\n@${numberFromJid(ctx.sender)} ❤️ @${target.number}\n\n¡Felicidades a la pareja!\n> ${bot.emoji} ${bot.name}`, { mentions: [ctx.sender, target.jid] });
    }
  },
  {
    name: 'divorce',
    alias: ['divorcio', 'separar'],
    category: 'economia',
    description: 'Termina tu matrimonio',
    execute: async (ctx) => {
      const u = profile(ctx);
      if (!u.marry) return ctx.reply(err('No estás casado/a.'));
      const ex = u.marry;
      const other = db.user(ex);
      u.marry = null;
      other.marry = null;
      db.touch();
      await ctx.reply(`💔 *DIVORCIO CONCLUIDO*\n\nSe terminó la relación con @${numberFromJid(ex)}.\n\n> Cada uno por su lado 🥲`, { mentions: [ex] });
    }
  },
  {
    name: 'casamiento',
    alias: ['casadxs', 'mimarried'],
    category: 'economia',
    description: 'Muestra tu pareja actual',
    execute: async (ctx) => {
      const t = getTarget(ctx, { defaultToSender: true });
      const u = db.user(t.jid);
      if (!u.marry) return ctx.reply(`💔 *@${t.number}* está soltero/a.\n> Usa *${ctx.prefix}marry @alguien* para casarte.`, { mentions: [t.jid] });
      await ctx.reply(`💍 *PAREJA*\n\n│ 👤 @${t.number}\n│ ❤️ @${numberFromJid(u.marry)}\n\n> ${bot.name} bendice esta unión 💜`, { mentions: [t.jid, u.marry] });
    }
  },
  {
    name: 'minar',
    alias: ['mine', 'mineria'],
    category: 'economia',
    description: 'Minar monedas (ganancia aleatoria)',
    cooldown: 45,
    execute: async (ctx) => {
      const u = profile(ctx);
      const items = [
        { name: 'piedra', icon: '🪨', value: [1, 5] },
        { name: 'carbón', icon: '⚫', value: [5, 15] },
        { name: 'hierro', icon: '⚙️', value: [10, 30] },
        { name: 'oro', icon: '🥇', value: [25, 60] },
        { name: 'diamante', icon: '💎', value: [60, 150] },
        { name: 'ZYKRONITA', icon: '👑', value: [100, 400] }
      ];
      const roll = Math.random();
      const rarity = roll < 0.4 ? 0 : roll < 0.65 ? 1 : roll < 0.82 ? 2 : roll < 0.94 ? 3 : roll < 0.99 ? 4 : 5;
      const item = items[rarity];
      const gain = randomInt(item.value[0], item.value[1]);
      u.coins += gain;
      u.xp += 8;
      db.touch();
      await ctx.reply(`⛏️ *MINERÍA*\n\n│ 🕳️ Picaste… y encontraste: ${item.icon} *${item.name}*\n│ 💰 Valor: *+${formatNumber(gain)} monedas*\n│ 👛 Cartera: *${formatNumber(u.coins)}*\n\n> ${rarity >= 4 ? '🔥 ¡QUÉ SUERTE!' : 'Sigue minando ⛏️'}`);
    }
  },
  {
    name: 'pescar',
    alias: ['fish'],
    category: 'economia',
    description: 'Pesca y vende lo que atrapes',
    cooldown: 40,
    execute: async (ctx) => {
      const u = profile(ctx);
      const peces = [
        { n: 'una bota vieja', e: '🥾', v: [1, 3] },
        { n: 'una lata', e: '🥫', v: [1, 5] },
        { n: 'una sardina', e: '🐟', v: [5, 12] },
        { n: 'un pez payaso', e: '🐠', v: [10, 25] },
        { n: 'un pulpo', e: '🐙', v: [20, 45] },
        { n: 'un tiburón', e: '🦈', v: [50, 120] },
        { n: 'una sirena', e: '🧜‍♀️', v: [100, 300] }
      ];
      const roll = Math.random();
      const idx = roll < 0.15 ? 0 : roll < 0.32 ? 1 : roll < 0.6 ? 2 : roll < 0.8 ? 3 : roll < 0.92 ? 4 : roll < 0.985 ? 5 : 6;
      const p = peces[idx];
      const gain = randomInt(p.v[0], p.v[1]);
      u.coins += gain;
      db.touch();
      await ctx.reply(`🎣 *PESCA*\n\n│ 🎣 Atrapaste: ${p.e} *${p.n}*\n│ 💰 Vendida por: *+${formatNumber(gain)} monedas*\n│ 👛 Cartera: *${formatNumber(u.coins)}*`);
    }
  },
  {
    name: 'crimenes',
    hidden: true,
    alias: ['asaltos'],
    category: 'economia',
    description: 'Alias de .robar',
    execute: async (ctx) => ctx.reply(`🕵️ Usa *${ctx.prefix}robar @alguien*`)
  }
];

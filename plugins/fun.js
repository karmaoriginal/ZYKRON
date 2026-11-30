/**
 * 🎮 DIVERSIÓN — juegos, retos, frases y pruebas
 */

import { db } from '../lib/database.js';
import * as M from '../lib/messages.js';
import { getTarget } from '../lib/target.js';
import { numberFromJid, randomInt, pick, delay, shuffle, formatNumber, chance } from '../lib/utils.js';
import {
  getChiste, getReto, getVerdad, getPirobo, getConsejo, getReflexion, getCuriosidad,
  getPrediccion, getFraseSuerte, triviaQuestion, checkTrivia, respuestas8ball,
  tragamonedas, palosPpt, resultadoPpt, trabalenguas, palabrasOrdenar, frasesPct, normalizeAnswer
} from '../lib/content.js';
import { Canvas } from '../lib/canvas.js';
import { encodeImage } from '../lib/media.js';
import { bot } from '../config.js';
import { xpForLevel, levelFromXp, xpToNext } from '../lib/client.js';

/* ─────────────────── Sesiones de trivia ─────────────────── */
const triviaSessions = new Map();

/** % pseudo-aleatorio pero estable para un par de usuarios */
function stablePercent(a, b, salt = '') {
  const s = [a, b].sort().join('|') + salt;
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100000;
  return h % 101;
}

function barPct(pct, size = 12) {
  const n = Math.round((pct / 100) * size);
  return '█'.repeat(n) + '░'.repeat(size - n);
}

function prefixOf(ctx) { return ctx.prefix || '.'; }

export default [
  /* ─────────── Frases ─────────── */
  {
    name: 'chiste',
    alias: ['broma', 'joke'],
    category: 'diversión',
    description: 'Cuenta un chiste aleatorio',
    cooldown: 3,
    execute: async (ctx) => ctx.reply(`😂 *CHISTE DEL DÍA*\n\n${getChiste()}\n\n> ${bot.emoji} ${bot.name}`)
  },
  {
    name: 'piropo',
    alias: ['piropo2', 'flirt', 'amor'],
    category: 'diversión',
    description: 'Dedica un piropo (puedes mencionar a alguien)',
    execute: async (ctx) => {
      const t = getTarget(ctx);
      const piropo = getPirobo();
      await ctx.reply(t ? `${piropo}\n\n> Dedicado a @${t.number} 💜` : piropo, t ? { mentions: [t.jid] } : {});
    }
  },
  {
    name: 'reto',
    alias: ['dare', 'reto2'],
    category: 'diversión',
    description: 'Un reto aleatorio para el grupo',
    execute: async (ctx) => {
      const t = getTarget(ctx);
      await ctx.reply(`🔥 *RETO*${t ? ` para @${t.number}` : ''}\n\n${getReto()}\n\n> ¿Te atreves? 😏`, t ? { mentions: [t.jid] } : {});
    }
  },
  {
    name: 'verdad',
    alias: ['truth'],
    category: 'diversión',
    description: 'Una pregunta de verdad para romper el hielo',
    execute: async (ctx) => {
      const t = getTarget(ctx);
      await ctx.reply(`💬 *VERDAD*${t ? ` para @${t.number}` : ''}\n\n${getVerdad()}\n\n> Responde con honestidad 😏`, t ? { mentions: [t.jid] } : {});
    }
  },
  {
    name: 'consejo',
    alias: ['tip'],
    category: 'diversión',
    description: 'Un consejo útil del día',
    execute: async (ctx) => ctx.reply(`💡 *CONSEJO*\n\n${getConsejo()}`)
  },
  {
    name: 'reflexion',
    alias: ['frase', 'motivacion', 'pensamiento'],
    category: 'diversión',
    description: 'Frase de reflexión / motivación',
    execute: async (ctx) => ctx.reply(`✨ *REFLEXIÓN*\n\n${getReflexion()}\n\n> ${bot.emoji} ${bot.name}`)
  },
  {
    name: 'sabias',
    alias: ['curiosidad', 'datos'],
    category: 'diversión',
    description: 'Dato curioso aleatorio',
    execute: async (ctx) => ctx.reply(`🧠 *¿SABÍAS QUE…?*\n\n${getCuriosidad()}`)
  },
  {
    name: 'frasesuerte',
    alias: ['suerte', 'fortuna'],
    category: 'diversión',
    description: 'Tu frase de la suerte de hoy',
    execute: async (ctx) => ctx.reply(`🍀 *SUERTE DE HOY*\n\n${getFraseSuerte()}\n\n│ 🎲 Probabilidad de suerte: *${randomInt(40, 100)}%*\n│ 🍀 Número: *${randomInt(1, 99)}*`)
  },
  {
    name: 'trabalenguas',
    alias: ['traba'],
    category: 'diversión',
    description: 'Un trabalenguas para practicar',
    execute: async (ctx) => ctx.reply(`🗣️ *TRABALENGUAS*\n\n${pick(trabalenguas)}\n\n> Manda un audio diciéndolo 😏`)
  },

  /* ─────────── Juegos ─────────── */
  {
    name: '8ball',
    alias: ['bola8', 'oraculo', 'pregunta'],
    category: 'diversión',
    description: 'La bola mágica responde tu pregunta',
    usage: '8ball ¿me irá bien mañana?',
    cooldown: 3,
    execute: async (ctx) => {
      const q = ctx.text?.trim();
      if (!q) return ctx.reply(`🎱 Hazme una pregunta.\nEjemplo: *${ctx.prefix}8ball ¿voy a aprobar?*`);
      await ctx.presence('composing');
      await delay(700);
      await ctx.reply(`🎱 *BOLA MÁGICA*\n\n│ ❓ ${q.slice(0, 150)}\n│ 🎯 Respuesta: *${pick(respuestas8ball).replace('🎱 ', '')}*\n\n> ${bot.name}`);
    }
  },
  {
    name: 'dado',
    alias: ['dados', 'dice'],
    category: 'diversión',
    description: 'Lanza uno o varios dados',
    usage: 'dado 2',
    execute: async (ctx) => {
      const n = Math.min(10, Math.max(1, Number(ctx.args[0]) || 1));
      const rolls = Array.from({ length: n }, () => randomInt(1, 6));
      const total = rolls.reduce((a, b) => a + b, 0);
      const faces = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
      await ctx.reply(`🎲 *DADOS*\n\n${rolls.map(r => faces[r - 1]).join(' ')}\n\n│ 🎯 Resultados: *${rolls.join(', ')}*\n│ ∑ Total: *${total}*`);
    }
  },
  {
    name: 'volado',
    alias: ['coinflip', 'caraocruz', 'monedita'],
    category: 'diversión',
    description: 'Lanza una moneda al aire',
    execute: async (ctx) => {
      const cara = Math.random() < 0.5;
      await ctx.reply(`🪙 *LANZAMIENTO DE MONEDA*\n\n${cara ? '👑 *CARA*' : '🌟 *CRUZ*'}\n\n> ¿Acertaste?`);
    }
  },
  {
    name: 'ppt',
    alias: ['piedrapapel', 'jugarppt'],
    category: 'diversión',
    description: 'Piedra, papel o tijera',
    usage: 'ppt piedra',
    cooldown: 3,
    execute: async (ctx) => {
      const map = { piedra: 'piedra', papel: 'papel', tijera: 'tijera', tijeras: 'tijera', p: 'piedra', pa: 'papel', t: 'tijera', r: 'piedra' };
      const mia = map[(ctx.args[0] || '').toLowerCase()];
      if (!mia) return ctx.reply(`✊ Usa: *${ctx.prefix}ppt piedra*, *papel* o *tijera*`);
      const rival = pick(['piedra', 'papel', 'tijera']);
      const res = resultadoPpt(mia, rival);
      const u = db.user(ctx.sender);
      if (res === 'ganaste') { u.coins += 5; u.xp += 3; }
      db.touch();
      await ctx.reply(`✊ *PIEDRA PAPEL TIJERA*\n\n│ 👤 Tú  : ${palosPpt[mia]}\n│ 🤖 Bot : ${palosPpt[rival]}\n\n${res === 'ganaste' ? '🎉 ¡Ganaste! +5 monedas' : res === 'perdiste' ? '💀 Perdiste… intenta otra vez' : '🤝 ¡Empate!'}`);
    }
  },
  {
    name: 'trivia',
    alias: ['quiz', 'pregunta2'],
    category: 'diversión',
    description: 'Trivia con recompensa en monedas',
    usage: 'trivia  |  trivia responder <respuesta>',
    examples: ['trivia', 'trivia responder tokio'],
    cooldown: 5,
    execute: async (ctx) => {
      const sub = (ctx.args[0] || '').toLowerCase();
      if (['responder', 'answer', 'r'].includes(sub)) {
        const session = triviaSessions.get(ctx.chat);
        if (!session) return ctx.reply('🤔 No hay ninguna trivia activa.\nInicia una con *.trivia*');
        if (Date.now() > session.expires) {
          triviaSessions.delete(ctx.chat);
          return ctx.reply(`⏰ La trivia expiró. La respuesta era *${session.t.a}*.`);
        }
        const answer = ctx.args.slice(1).join(' ');
        if (checkTrivia(session.t, answer)) {
          triviaSessions.delete(ctx.chat);
          const u = db.user(ctx.sender);
          u.coins += 25; u.xp += 15;
          db.touch();
          return ctx.reply(`✅ *¡CORRECTO!* 🎉\n\n@${numberFromJid(ctx.sender)} ganó *25 monedas* y *15 XP*.\n\n│ ✅ Respuesta: *${session.t.a}*\n│ 💡 ${session.t.hint}`, { mentions: [ctx.sender] });
        }
        return ctx.reply(`❌ *Incorrecto*, sigue intentando.\n> La trivia sigue activa (${Math.round((session.expires - Date.now()) / 1000)} s restantes).`);
      }

      const t = triviaQuestion();
      triviaSessions.set(ctx.chat, { t, expires: Date.now() + 90_000, startedBy: ctx.sender });
      await ctx.reply(`🧠 *TRIVIA — ${bot.name}*\n\n❓ ${t.q}\n\n💡 *Pista:* ${t.hint}\n\n> Responde con *${ctx.prefix}trivia responder <tu respuesta>*\n> ⏰ Tienes 90 segundos · 🏆 Premio: 25 monedas`);
    }
  },
  {
    name: 'slots',
    alias: ['tragaperras', 'casino', 'maquina'],
    category: 'diversión',
    description: 'Juega a la máquina tragamonedas',
    usage: 'slots 50',
    cooldown: 5,
    execute: async (ctx) => {
      const u = db.user(ctx.sender);
      const bet = Math.min(Math.max(1, Number(ctx.args.find(a => /^\d+$/.test(a)) || 10)), u.coins || 1);
      if ((u.coins || 0) < bet) return ctx.reply(`💸 No tienes suficientes monedas.\n│ 💰 Tu saldo: *${formatNumber(u.coins)}*\n\n> Consigue más con *.daily*, *.work* o *.trivia*`);
      const spin = () => pick(tragamonedas);
      let a, b, c;
      const msg = await ctx.reply('🎰 *GIRANDO…*\n\n❓ ❓ ❓');
      for (let i = 0; i < 4; i++) {
        a = spin(); b = spin(); c = spin();
        await ctx.edit(msg.key, `🎰 *GIRANDO…*\n\n${a} ${b} ${c}`);
        await delay(400);
      }
      let win = 0;
      if (a === b && b === c) win = bet * (a === '💎' ? 10 : a === '👑' ? 8 : 5);
      else if (a === b || b === c || a === c) win = bet * 2;
      u.coins = Math.max(0, (u.coins || 0) - bet + win);
      if (win > 0) u.xp += 5;
      db.touch();
      const result = a === b && b === c ? '🎉 *¡JACKPOT!*' : win > 0 ? '✨ *¡Ganaste!*' : '💀 *Perdiste*';
      await ctx.edit(msg.key, `🎰 *TRAGAPERRAS*\n\n${'╭─────────────╮'}\n   ${a}  ${b}  ${c}\n${'╰─────────────╯'}\n\n${result}\n│ 🎯 Apostaste: *${bet}*\n│ 💰 Ganaste: *${win}*\n│ 🏦 Saldo: *${formatNumber(u.coins)}*`);
    }
  },
  {
    name: 'ruleta',
    alias: ['ruletarusa', 'roulette'],
    category: 'diversión',
    description: 'Ruleta rusa con monedas (riesgo de perderlas)',
    usage: 'ruleta 100',
    cooldown: 10,
    execute: async (ctx) => {
      const u = db.user(ctx.sender);
      const bet = Math.min(Math.max(1, Number(ctx.args.find(a => /^\d+$/.test(a)) || 20)), u.coins || 1);
      if ((u.coins || 0) < bet) return ctx.reply(`💸 Necesitas *${bet}* monedas.\n│ Saldo: *${formatNumber(u.coins)}*`);
      const survive = Math.random() < 0.55;
      if (survive) {
        u.coins += bet;
        db.touch();
        return ctx.reply(`🔫 *CLIC…* 😮‍💨\n\nSobreviviste y ganaste *${bet}* monedas.\n│ 🏦 Saldo: *${formatNumber(u.coins)}*`);
      }
      u.coins = Math.max(0, u.coins - bet);
      db.touch();
      await ctx.reply(`💥 *BANG* 💀\n\nPerdiste *${bet}* monedas.\n│ 🏦 Saldo: *${formatNumber(u.coins)}*`);
    }
  },
  {
    name: 'ship',
    alias: ['amor2', 'pareja', 'love'],
    category: 'diversión',
    description: 'Calcula la compatibilidad entre dos personas',
    usage: 'ship @a @b',
    execute: async (ctx) => {
      const targets = ctx.mentions.length >= 2 ? ctx.mentions.slice(0, 2) : ctx.mentions.length === 1 ? [ctx.sender, ctx.mentions[0]] : null;
      if (!targets) return ctx.reply(`💘 Menciona a dos personas.\nEjemplo: *${ctx.prefix}ship @Juan @María*`);
      const pct = stablePercent(numberFromJid(targets[0]), numberFromJid(targets[1]), 'ship');
      const verdict = pct > 85 ? '💍 ¡Boda ya! Almas gemelas.' : pct > 65 ? '💖 Hay mucha química.' : pct > 45 ? '💛 Podría funcionar.' : pct > 25 ? '💔 Mejor como amigos.' : '🚫 No hay química, ni con pegamento.';
      const emoji = pct > 70 ? '💘' : pct > 40 ? '💛' : '💔';
      await ctx.reply(`${emoji} *COMPATIBILIDAD*\n\n│ 💑 @${numberFromJid(targets[0])}\n│ 💑 @${numberFromJid(targets[1])}\n│\n│ 📊 ${barPct(pct)} *${pct}%*\n│\n│ ${verdict}\n\n> ${bot.name} ❤️`, { mentions: targets });
    }
  },
  {
    name: 'iq',
    alias: ['inteligencia', 'ci'],
    category: 'diversión',
    description: 'Calcula tu "IQ" (por diversión)',
    execute: async (ctx) => {
      const t = getTarget(ctx, { defaultToSender: true });
      const iq = 70 + stablePercent(t.number, 'iq', ctx.chat);
      const level = iq > 140 ? '🧠 Genio' : iq > 120 ? '🤓 Muy inteligente' : iq > 100 ? '😎 Normalito' : iq > 85 ? '🥴 Ahorrando neuronas' : '🪨 IQ de piedra';
      await ctx.reply(`🧠 *TEST DE IQ*\n\n│ 👤 @${t.number}\n│ 📊 IQ: *${iq}*\n│ 🏷️ ${level}\n\n> Solo por diversión 😄`, { mentions: [t.jid] });
    }
  },
  {
    name: 'gay',
    alias: ['gaymeter'],
    category: 'diversión',
    description: 'Mide el nivel (por diversión)',
    execute: async (ctx) => {
      const t = getTarget(ctx, { defaultToSender: true });
      const pct = stablePercent(t.number, 'gay', ctx.chat);
      await ctx.reply(`🌈 *EL MEDIDOR* 🌈\n\n│ 👤 @${t.number}\n│ 📊 ${barPct(pct)}\n│ 🎯 *${pct}%*\n│ ${pct > 75 ? '🏳️‍🌈 Bastante' : pct > 50 ? '😏 Algo se nota' : pct > 25 ? '🙂 Un poquito' : '🤷 Casi nada'}\n\n> Todo sea por diversión 💜`, { mentions: [t.jid] });
    }
  },
  {
    name: 'porcentaje',
    alias: ['pct', 'medidor'],
    category: 'diversión',
    description: 'Mide lo que quieras con un porcentaje',
    usage: 'porcentaje @usuario de ser millonario',
    examples: ['porcentaje @Juan de ganar la lotería'],
    execute: async (ctx) => {
      const t = getTarget(ctx, { defaultToSender: true });
      const what = (ctx.text || '').replace(new RegExp(`@?${t.number}`, 'g'), '').replace(/^de\s+/i, '').trim() || 'algo';
      const pct = stablePercent(t.number, what, ctx.chat);
      await ctx.reply(`📊 *MEDIDOR*\n\n│ 👤 @${t.number}\n│ 📝 ${what}\n│ ${barPct(pct)}\n│ 🎯 *${pct}%*\n\n> ${bot.name}`, { mentions: [t.jid] });
    }
  },
  {
    name: 'verdaderoofalso',
    alias: ['vf', 'quiz2'],
    category: 'diversión',
    hidden: true,
    description: 'Dato curioso con votación',
    execute: async (ctx) => {
      const dato = getCuriosidad();
      await M.sendPoll(ctx.sock, ctx.chat, `¿Es verdad? ${dato}`, ['✅ Verdadero', '❌ Falso'], 1);
    }
  },
  {
    name: 'horoscopofun',
    hidden: true,
    alias: [],
    category: 'diversión',
    description: 'Predicción rápida',
    execute: async (ctx) => ctx.reply(`🔮 ${getPrediccion()}`)
  },
  {
    name: 'bromear',
    alias: ['insulto', 'troleo'],
    category: 'diversión',
    description: 'Un "insulto" cariñoso (limpio)',
    execute: async (ctx) => {
      const t = getTarget(ctx);
      const frases = [
        'Tu cerebro tiene más pestañas que ideas.',
        'Eres como el wifi de la esquina: llega pero no conecta.',
        'Tienes cara de que te explica el profe dos veces.',
        'Si la pereza fuera deporte, estarías en los olímpicos.',
        'Eres la prueba de que el algoritmo también se equivoca.',
        'Tú no llegas tarde, llegas cuando puedes.',
        'Tienes un carisma… difícil de describir y de encontrar.'
      ];
      const f = pick(frases);
      await ctx.reply(t ? `😏 @${t.number} ${f}` : f, t ? { mentions: [t.jid] } : {});
    }
  },
  {
    name: 'top5',
    alias: ['topcinco'],
    category: 'diversión',
    description: 'Top 5 aleatorio de cualquier tema',
    usage: 'top5 mejores animes',
    execute: async (ctx) => {
      const tema = ctx.text?.trim() || 'cosas de la vida';
      const pool = [
        'Pizza', 'Tacos', 'Sushi', 'Hamburguesa', 'Pasta', 'Helado', 'Chocolate',
        'Café', 'Té', 'Agua', 'Videojuegos', 'Anime', 'Series', 'Películas',
        'Musica', 'Dormir', 'Viajar', 'Leer', 'Gym', 'Fútbol', 'Basket'
      ];
      const elegidos = shuffle(pool).slice(0, 5);
      const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
      await ctx.reply(`🏆 *TOP 5 — ${tema.toUpperCase()}*\n\n${elegidos.map((e, i) => `${medals[i]} ${e}`).join('\n')}\n\n> Ranking aleatorio de ${bot.name} 😄`);
    }
  },
  {
    name: 'adivinanza',
    alias: ['riddle'],
    category: 'diversión',
    description: 'Adivinanza con respuesta secreta',
    usage: 'adivinanza  →  adivinanza <respuesta>',
    cooldown: 3,
    execute: async (ctx) => {
      const { adivinanzas } = await import('../lib/content2.js');
      const key = `adiv_${ctx.chat}`;
      const session = triviaSessions.get(key);
      if (ctx.args.length && session) {
        if (normalizeAnswer(ctx.args.join(' ')) === normalizeAnswer(session.t.a)) {
          triviaSessions.delete(key);
          const u = db.user(ctx.sender);
          u.coins += 15; db.touch();
          return ctx.reply(`✅ *¡CORRECTO!* Era *${session.t.a}*.\n🎁 +15 monedas`);
        }
        return ctx.reply('❌ No es esa. ¡Sigue intentando!');
      }
      const t = pick(adivinanzas);
      triviaSessions.set(key, { t, expires: Date.now() + 120_000 });
      await ctx.reply(`🕵️ *ADIVINANZA*\n\n${t.q}\n\n> Responde con *${ctx.prefix}adivinanza tu respuesta*\n> 🏆 Premio: 15 monedas`);
    }
  }
];

/**
 * ✍️ TEXTO — transformaciones, hash, contadores y diversión con letras
 */

import * as M from '../lib/messages.js';
import { freeText } from '../lib/target.js';
import { formatNumber, pick, shuffle, slugify, titleCase } from '../lib/utils.js';
import { bot } from '../config.js';

const err = t => `❌ ${t}`;
const H = '─';

/** Texto fuente: argumentos o mensaje citado. */
const src = ctx => (freeText(ctx) || ctx.quotedText || '').trim();

/* Mapas de acentos */
const MAPS = {
  a: 'aáàäâã', e: 'eéèëê', i: 'iíìïî', o: 'oóòöôõ', u: 'uúùüû', n: 'nñ', c: 'cç', y: 'yýÿ'
};

function stylize(text, style) {
  const accents = { a: 'áàäâã', e: 'éèëê', i: 'íìïî', o: 'óòöôõ', u: 'úùüû' };
  return text.split('').map(ch => {
    const lower = ch.toLowerCase();
    if (!accents[lower]) return ch;
    const options = accents[lower];
    return options[Math.floor(Math.random() * options.length)];
  }).join('');
}

export default [
  {
    name: 'reverse',
    alias: ['invertirtexto', 'reversa'],
    category: 'texto',
    description: 'Escribe un texto al revés',
    usage: 'reverse hola mundo',
    execute: async (ctx) => {
      const text = src(ctx);
      if (!text) return ctx.reply(err('Escribe el texto o responde a un mensaje.'));
      await ctx.reply(`🔄 *TEXTO AL REVÉS*\n\n${[...text].reverse().join('')}`);
    }
  },
  {
    name: 'mayus',
    alias: ['upper', 'mayusculas'],
    category: 'texto',
    description: 'Convierte el texto a MAYÚSCULAS',
    execute: async (ctx) => {
      const text = src(ctx);
      if (!text) return ctx.reply(err('Escribe el texto.'));
      await ctx.reply(text.toUpperCase());
    }
  },
  {
    name: 'minus',
    alias: ['lower', 'minusculas'],
    category: 'texto',
    description: 'Convierte el texto a minúsculas',
    execute: async (ctx) => {
      const text = src(ctx);
      if (!text) return ctx.reply(err('Escribe el texto.'));
      await ctx.reply(text.toLowerCase());
    }
  },
  {
    name: 'titulo',
    alias: ['title', 'capitalizar'],
    category: 'texto',
    description: 'Pone el texto en formato Título',
    execute: async (ctx) => {
      const text = src(ctx);
      if (!text) return ctx.reply(err('Escribe el texto.'));
      await ctx.reply(titleCase(text));
    }
  },
  {
    name: 'emojis',
    alias: ['emojificar'],
    category: 'texto',
    description: 'Convierte letras en emojis',
    usage: 'emojis hola',
    execute: async (ctx) => {
      const text = src(ctx).toLowerCase().slice(0, 60);
      if (!text) return ctx.reply(err('Escribe el texto.'));
      const map = { a: '🅰️', b: '🅱️', c: '🇨', d: '🇩', e: '🇪', f: '🇫', g: '🇬', h: '🇭', i: '🇮', j: '🇯', k: '🇰', l: '🇱', m: '🇲', n: '🇳', o: '🅾️', p: '🅿️', q: '🇶', r: '🇷', s: '🇸', t: '🇹', u: '🇺', v: '🇻', w: '🇼', x: '❌', y: '🇾', z: '🇿' };
      const out = text.split('').map(c => map[c] || c).join('');
      await ctx.reply(out);
    }
  },
  {
    name: 'contar',
    alias: ['contador', 'contarletras', 'count'],
    category: 'texto',
    description: 'Cuenta letras, palabras y líneas de un texto',
    execute: async (ctx) => {
      const text = src(ctx);
      if (!text) return ctx.reply(err('Responde a un mensaje o escribe el texto.'));
      const chars = [...text].length;
      const noSpaces = text.replace(/\s/g, '').length;
      const words = text.trim().split(/\s+/).filter(Boolean).length;
      const lines = text.split('\n').length;
      const sentences = (text.match(/[.!?]+/g) || []).length;
      const reading = Math.max(1, Math.round(words / 200));
      await ctx.reply(`📝 *ANÁLISIS DEL TEXTO*\n${H.repeat(24)}\n│ 🔤 Caracteres: *${formatNumber(chars)}*\n│ 🔡 Sin espacios: *${formatNumber(noSpaces)}*\n│ 📄 Palabras: *${formatNumber(words)}*\n│ 📑 Líneas: *${formatNumber(lines)}*\n│ 📌 Oraciones: *${formatNumber(sentences)}*\n│ ⏱️ Lectura: *~${reading} min*`);
    }
  },
  {
    name: 'fancy',
    alias: ['bonito', 'letras', 'stylish'],
    category: 'texto',
    description: 'Convierte tu texto en letras estilizadas',
    usage: 'fancy ZYKRON',
    execute: async (ctx) => {
      const text = src(ctx).slice(0, 60);
      if (!text) return ctx.reply(err('Escribe el texto.'));
      const out = [
        `✨ ${s1(text)}`,
        `🔥 ${s2(text)}`,
        `👑 ${s3(text)}`,
        `💜 ${s4(text)}`,
        `⚡ ${s5(text)}`,
        `🌟 ${s6(text)}`
      ];
      await ctx.reply(`🎨 *TEXTO ESTILIZADO*\n\n${out.join('\n\n')}`);
    }
  },
  {
    name: 'hash',
    alias: ['sha256', 'md5'],
    category: 'texto',
    description: 'Calcula el hash SHA-256 y MD5 de un texto',
    usage: 'hash hola mundo',
    execute: async (ctx) => {
      const text = src(ctx);
      if (!text) return ctx.reply(err('Escribe el texto.'));
      const crypto = await import('node:crypto');
      const sha = crypto.createHash('sha256').update(text).digest('hex');
      const md5 = crypto.createHash('md5').update(text).digest('hex');
      await ctx.reply(`🔐 *HASH DEL TEXTO*\n${H.repeat(24)}\n│ SHA-256:\n\`${sha}\`\n\n│ MD5:\n\`${md5}\``);
    }
  },
  {
    name: 'random',
    alias: ['aleatorio', 'azar'],
    category: 'texto',
    description: 'Elige una opción al azar entre las que escribas',
    usage: 'random pizza | tacos | sushi',
    examples: ['random sí | no | tal vez'],
    execute: async (ctx) => {
      const raw = freeText(ctx);
      if (!raw) return ctx.reply(err(`Separa las opciones con *|*\nEjemplo: *${ctx.prefix}random pizza | tacos | sushi*`));
      const options = raw.split('|').map(s => s.trim()).filter(Boolean);
      if (options.length < 2) return ctx.reply(err('Necesito al menos 2 opciones.'));
      await ctx.reply(`🎲 *ELECCIÓN ALEATORIA*\n\n│ Opciones: ${options.join(' · ')}\n│ 🎯 Resultado: *${pick(options)}*`);
    }
  },
  {
    name: 'mezclar',
    alias: ['shuffle', 'barajar'],
    category: 'texto',
    description: 'Mezcla las palabras de un texto',
    execute: async (ctx) => {
      const text = src(ctx);
      if (!text) return ctx.reply(err('Escribe el texto.'));
      await ctx.reply(`🔀 ${shuffle(text.split(/\s+/)).join(' ')}`);
    }
  },
  {
    name: 'ordenar',
    alias: ['sort', 'alfabetico'],
    category: 'texto',
    description: 'Ordena alfabéticamente las líneas o palabras',
    execute: async (ctx) => {
      const text = src(ctx);
      if (!text) return ctx.reply(err('Escribe el texto.'));
      const items = text.includes('\n') ? text.split('\n') : text.split(/\s*,\s*|\s*\|\s*/);
      const sorted = items.map(s => s.trim()).filter(Boolean).sort((a, b) => a.localeCompare(b, 'es'));
      await ctx.reply(`📋 *LISTA ORDENADA*\n\n${sorted.map((s, i) => `${i + 1}. ${s}`).join('\n')}`);
    }
  },
  {
    name: 'lorem',
    alias: ['textofalso'],
    category: 'texto',
    description: 'Genera texto de relleno (lorem ipsum)',
    usage: 'lorem 50',
    execute: async (ctx) => {
      const n = Math.min(200, Math.max(5, Number(ctx.args[0]) || 30));
      const words = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat'.split(' ');
      const out = Array.from({ length: n }, () => pick(words)).join(' ');
      await ctx.reply(`📄 *LOREM IPSUM (${n} palabras)*\n\n${out.charAt(0).toUpperCase() + out.slice(1)}.`);
    }
  },
  {
    name: 'slug',
    category: 'texto',
    description: 'Convierte un texto en slug para URLs',
    usage: 'slug Mi Blog de Anime 2026!',
    execute: async (ctx) => {
      const text = src(ctx);
      if (!text) return ctx.reply(err('Escribe el texto.'));
      await ctx.reply(`🔗 \`${slugify(text)}\``);
    }
  },
  {
    name: 'ascii',
    alias: ['figura'],
    category: 'texto',
    description: 'Arte ASCII para decorar tus chats',
    execute: async (ctx) => {
      const arts = [
        `  ███████╗██╗   ██╗\n  ╚══███╔╝╚██╗ ██╔╝\n    ███╔╝  ╚████╔╝ \n   ███╔╝    ╚██╔╝  \n  ███████╗   ██║   \n  ╚══════╝   ╚═╝   `,
        `   ╔═══════════════╗\n   ║   👑 ZYKRON   ║\n   ║  ★ ★ ★ ★ ★   ║\n   ╚═══════════════╝`,
        `  ░░░░░░░░░░░░░░░\n  ░ ⚡ Z Y K R O N ⚡ ░\n  ░░░░░░░░░░░░░░░`,
        `  ┌──────────────────┐\n  │  ♛  BOT  ♛       │\n  │  by Chikitin     │\n  └──────────────────┘`
      ];
      await ctx.reply(`🎨 *ARTE ASCII*\n\n${pick(arts)}`);
    }
  },
  {
    name: 'morse',
    alias: ['codigomorse'],
    category: 'texto',
    description: 'Convierte texto a código morse',
    usage: 'morse SOS',
    execute: async (ctx) => {
      const text = src(ctx).toUpperCase().slice(0, 200);
      if (!text) return ctx.reply(err('Escribe el texto.'));
      const map = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.', ' ': '/' };
      const out = text.split('').map(c => map[c] || '').filter(Boolean).join(' ');
      await ctx.reply(`📡 *CÓDIGO MORSE*\n\n\`${out}\``);
    }
  },
  {
    name: 'binario',
    alias: ['binary', 'tobinary'],
    category: 'texto',
    description: 'Convierte texto a binario y de vuelta',
    usage: 'binario ZY  |  binario 01011010 01011001',
    execute: async (ctx) => {
      const text = src(ctx);
      if (!text) return ctx.reply(err('Escribe el texto o binario.'));
      if (/^[01\s]+$/.test(text)) {
        const out = text.split(/\s+/).filter(Boolean).map(b => String.fromCharCode(parseInt(b, 2))).join('');
        return ctx.reply(`🔓 *BINARIO → TEXTO*\n\n\`${out}\``);
      }
      const out = [...text].map(c => c.charCodeAt(0).toString(2).padStart(8, '0')).join(' ');
      await ctx.reply(`🔒 *TEXTO → BINARIO*\n\n\`${out}\``);
    }
  },
  {
    name: 'vocales',
    alias: ['quitarvocales'],
    category: 'texto',
    description: 'Quita las vocales de un texto',
    execute: async (ctx) => {
      const text = src(ctx);
      if (!text) return ctx.reply(err('Escribe el texto.'));
      await ctx.reply(text.replace(/[aeiouáéíóúü]/gi, ''));
    }
  },
  {
    name: 'leet',
    alias: ['hacker', '1337'],
    category: 'texto',
    description: 'Convierte texto a estilo hacker (1337)',
    execute: async (ctx) => {
      const text = src(ctx).toLowerCase();
      if (!text) return ctx.reply(err('Escribe el texto.'));
      const map = { a: '4', e: '3', i: '1', o: '0', s: '5', t: '7', b: '8', g: '9', l: '1' };
      const out = text.split('').map(c => map[c] || c).join('');
      await ctx.reply(`💻 *${out}*\n\n> ${bot.name} · modo hacker activado`);
    }
  },
  {
    name: 'repetir',
    alias: ['repeat', 'multiplicar'],
    category: 'texto',
    description: 'Repite un texto varias veces',
    usage: 'repetir 3 hola',
    execute: async (ctx) => {
      const times = Math.min(20, Math.max(1, Number(ctx.args[0]) || 1));
      const text = ctx.args.slice(1).join(' ') || ctx.quotedText;
      if (!text) return ctx.reply(err('Escribe el texto. Ejemplo: *.repetir 3 hola*'));
      await ctx.reply(text.repeat(times).slice(0, 3000));
    }
  }
];

/* ─────────── Fuentes Unicode ─────────── */

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function mapTo(text, offset) {
  return String(text).replace(/[A-Za-z]/g, c => {
    const idx = ALPHA.indexOf(c.toUpperCase());
    return idx >= 0 ? String.fromCodePoint(offset + idx) : c;
  });
}

const s1 = t => mapTo(t, 0x1D5D4);                                                     // sans negrita
const s2 = t => mapTo(t, 0x1D63C);                                                     // sans negrita cursiva
const s3 = t => mapTo(t, 0x1D538);                                                     // doble trazo
const s4 = t => mapTo(t, 0x1D4D0);                                                     // manuscrita
const s5 = t => mapTo(t, 0x1D670).replace(/\d/g, d => String.fromCodePoint(0x1D7F6 + Number(d))); // monoespaciada
const s6 = t => mapTo(t, 0x1D56C);                                                     // negrita cursiva

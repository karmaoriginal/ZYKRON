/**
 * 🛠️ HERRAMIENTAS — utilidades prácticas del día a día
 */

import * as M from '../lib/messages.js';
import { db } from '../lib/database.js';
import { freeText, getTarget } from '../lib/target.js';
import { formatBytes, formatNumber, fechaLarga, timeFormat, dayName, delay } from '../lib/utils.js';
import { toSticker, decodeImage, encodeImage } from '../lib/media.js';
import { bot } from '../config.js';

const err = t => `❌ ${t}`;

/* ─────────────────── Calculadora segura ─────────────────── */

function safeEval(expr) {
  const clean = String(expr).replace(/\s+/g, '');
  if (!/^[0-9+\-*/%^().,]+$/.test(clean)) throw new Error('Solo números y operaciones ( + - * / % ^ )');
  let js = clean
    .replace(/\^/g, '**')
    .replace(/(\d),(\d)/g, '$1$2')
    .replace(/pi/gi, String(Math.PI));
  // validación extra: solo una expresión matemática
  if (/[a-zA-Z_$]/.test(js.replace(/Math\.\w+/g, ''))) throw new Error('Expresión no válida');
  // eslint-disable-next-line no-new-func
  const result = Function(`"use strict";return (${js})`)();
  if (typeof result !== 'number' || !Number.isFinite(result)) throw new Error('Resultado no válido');
  return result;
}

/* ─────────────────── Base64 ─────────────────── */

const b64encode = s => Buffer.from(String(s), 'utf8').toString('base64');
const b64decode = s => Buffer.from(String(s), 'base64').toString('utf8');

export default [
  {
    name: 'calc',
    alias: ['calculadora', 'math', 'calcular'],
    category: 'herramientas',
    description: 'Calculadora rápida (+, -, *, /, %, ^)',
    usage: 'calc 12*(5+3)/2',
    examples: ['calc 15% de 240', 'calc 2^10'],
    execute: async (ctx) => {
      let expr = freeText(ctx);
      if (!expr) return ctx.reply(err(`Escribe la operación.\nEjemplo: *${ctx.prefix}calc (12+8)*3/2*`));
      // "15% de 240" → 240*15/100
      const pct = expr.match(/^(\d+(?:\.\d+)?)\s*%\s*(?:de|del)\s*(\d+(?:\.\d+)?)$/i);
      if (pct) expr = `${pct[2]}*${pct[1]}/100`;
      try {
        const result = safeEval(expr);
        const pretty = Number.isInteger(result) ? formatNumber(result) : result.toLocaleString('es-MX', { maximumFractionDigits: 8 });
        await ctx.reply(`🧮 *CALCULADORA*\n\n│ 🧾 Operación: \`${expr}\`\n│ 📊 Resultado: *${pretty}*`);
      } catch (e) {
        await ctx.reply(err(`No pude calcular eso.\n> ${e.message}`));
      }
    }
  },
  {
    name: 'clima',
    alias: ['tiempo', 'weather', 'temperatura'],
    category: 'herramientas',
    description: 'Consulta el clima de una ciudad',
    usage: 'clima Ciudad Obregón',
    examples: ['clima Monterrey'],
    execute: async (ctx) => {
      const city = freeText(ctx) || db.user(ctx.sender).city || 'Ciudad Obregon';
      const status = await ctx.reply('🌤️ Consultando el clima…');
      try {
        const { weather } = await import('../lib/search.js');
        const w = await weather(city);
        if (!w) throw new Error('No encontré esa ciudad');
        const emoji = /sol|despejado|clear/i.test(w.desc) ? '☀️' : /lluvia|rain|chubasco/i.test(w.desc) ? '🌧️' : /nublado|cloud/i.test(w.desc) ? '⛅' : /tormenta|thunder/i.test(w.desc) ? '⛈️' : '🌡️';
        const text = `${emoji} *CLIMA EN ${w.city.toUpperCase()}*\n│ 🌎 ${w.country}\n${'─'.repeat(24)}\n│ 🌡️ Temperatura : *${w.temp}°C* (sensación ${w.feels}°C)\n│ ☁️ Estado      : *${w.desc}*\n│ 💧 Humedad    : *${w.humidity}%*\n│ 💨 Viento     : *${w.wind} km/h*\n│ 📊 Máx/Mín    : *${w.max}° / ${w.min}°*\n${'─'.repeat(24)}\n*PRONÓSTICO*\n${w.forecast.map(f => `│ ${dayName(f.date)}: ${f.min}° - ${f.max}° ${f.desc}`).join('\n')}\n\n> ${bot.emoji} ${bot.name}`;
        await ctx.edit(status.key, text);
        db.user(ctx.sender).city = city;
        db.touch();
      } catch (e) {
        await ctx.edit(status.key, err(`No pude obtener el clima.\n> ${e.message.slice(0, 100)}`));
      }
    }
  },
  {
    name: 'horoscopo',
    alias: ['signo', 'zodiaco'],
    category: 'herramientas',
    description: 'Tu horóscopo del día',
    usage: 'horoscopo leo',
    examples: ['horoscopo acuario'],
    execute: async (ctx) => {
      const { signos, getPrediccion, numerosSuerte } = await import('../lib/content.js');
      const input = (ctx.args[0] || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const signo = Object.keys(signos).find(s => s === input || s.startsWith(input)) || null;
      if (!signo) {
        const list = Object.entries(signos).map(([k, v]) => `${v.emoji} ${k}`).join('\n');
        return ctx.reply(`♈ *HORÓSCOPO*\nEscribe tu signo:\n*${ctx.prefix}horoscopo leo*\n\n${list}`);
      }
      const s = signos[signo];
      const nums = numerosSuerte();
      await ctx.reply(`${s.emoji} *${signo.toUpperCase()}*\n│ 📅 ${s.rango}\n│ 📅 ${fechaLarga()}\n${'─'.repeat(22)}\n🔮 *Predicción:*\n${getPrediccion()}\n\n🍀 *Números de suerte:*\n${nums.join(' · ')}\n\n> ${bot.name} · by ${bot.creator}`);
    }
  },
  {
    name: 'codigoqr',
    alias: ['qr', 'qrcode'],
    category: 'herramientas',
    description: 'Genera un código QR de cualquier texto o enlace',
    usage: 'qr https://google.com',
    examples: ['qr hola mundo'],
    execute: async (ctx) => {
      const text = freeText(ctx) || ctx.quotedText;
      if (!text) return ctx.reply(err(`Escribe el texto o enlace.\nEjemplo: *${ctx.prefix}qr https://wa.me*`));
      const { qrBuffer } = await import('../lib/search.js');
      const png = await qrBuffer(text);
      await M.sendImage(ctx.sock, ctx.chat, png, `🔳 *CÓDIGO QR*\n\n\`${text.slice(0, 200)}\`\n\n> ${bot.emoji} ${bot.name}`, { quoted: ctx.waMessage });
    }
  },
  {
    name: 'barcode',
    alias: ['codigobarras', 'ean'],
    category: 'herramientas',
    description: 'Genera un código de barras',
    usage: 'barcode 123456789012',
    execute: async (ctx) => {
      const text = freeText(ctx).replace(/\s/g, '');
      if (!text) return ctx.reply(err('Escribe el número o código.'));
      const { barcode } = await import('../lib/search.js');
      const png = await barcode(text, { bcid: /^\d{13}$/.test(text) ? 'ean13' : 'code128' });
      await M.sendImage(ctx.sock, ctx.chat, png, `📊 Código de barras: \`${text}\``, { quoted: ctx.waMessage });
    }
  },
  {
    name: 'encuesta',
    alias: ['vote'],
    category: 'herramientas',
    description: 'Crea una encuesta rápida',
    usage: 'encuesta Pregunta | op1 | op2',
    hidden: true,
    execute: async (ctx) => {
      const raw = ctx.text || '';
      if (!raw.includes('|')) return ctx.reply(err('Formato: Pregunta | opción1 | opción2'));
      const [q, ...opts] = raw.split('|').map(s => s.trim());
      if (opts.length < 2) return ctx.reply(err('Necesito al menos 2 opciones.'));
      await M.sendPoll(ctx.sock, ctx.chat, q, opts, 1);
    }
  },
  {
    name: 'peso',
    alias: ['imc', 'masa'],
    category: 'herramientas',
    description: 'Calcula tu IMC (peso y estatura)',
    usage: 'imc 70 1.75',
    examples: ['imc 80 1.80'],
    execute: async (ctx) => {
      const nums = (ctx.args.join(' ').match(/\d+(?:[.,]\d+)?/g) || []).map(n => Number(n.replace(',', '.')));
      if (nums.length < 2) return ctx.reply(err(`Uso: *${ctx.prefix}imc <peso kg> <estatura m>*\nEjemplo: *${ctx.prefix}imc 70 1.75*`));
      const [peso, est] = nums;
      const altura = est > 3 ? est / 100 : est;
      const imc = peso / (altura * altura);
      const cat = imc < 18.5 ? '⬇️ Bajo peso' : imc < 25 ? '✅ Peso normal' : imc < 30 ? '⬆️ Sobrepeso' : '🚨 Obesidad';
      const ideal = `${(18.5 * altura * altura).toFixed(1)} – ${(24.9 * altura * altura).toFixed(1)} kg`;
      await ctx.reply(`⚖️ *ÍNDICE DE MASA CORPORAL*\n│ ⚖️ Peso      : *${peso} kg*\n│ 📏 Estatura  : *${altura.toFixed(2)} m*\n│ 📊 IMC       : *${imc.toFixed(1)}*\n│ 🏷️ Categoría : *${cat}*\n│ 🎯 Peso ideal: *${ideal}*\n\n> ${bot.name} · la salud siempre con un profesional`);
    }
  },
  {
    name: 'moneda',
    alias: ['cambio', 'divisas', 'usd'],
    category: 'herramientas',
    description: 'Tipo de cambio de monedas',
    usage: 'moneda USD MXN 100',
    examples: ['moneda USD MXN', 'moneda 50 USD MXN'],
    execute: async (ctx) => {
      const args = ctx.args.map(a => a.toUpperCase());
      const amount = Number((ctx.args.find(a => /^\d+(\.\d+)?$/.test(a)) || 1));
      const codes = args.filter(a => /^[A-Z]{3}$/.test(a));
      const [from = 'USD', to = 'MXN'] = codes;
      const status = await ctx.reply('💱 Consultando tipo de cambio…');
      try {
        const { exchange } = await import('../lib/search.js');
        const data = await exchange(from, [to].concat(['MXN', 'EUR'].filter(c => c !== from && c !== to)));
        if (!data) throw new Error('servicio no disponible');
        const rate = data.rates[to];
        const lines = Object.entries(data.rates).map(([k, v]) => `│ 1 ${from} = *${v.toFixed(4)} ${k}*`);
        await ctx.edit(status.key, `💱 *TIPO DE CAMBIO*\n│ 📅 ${data.date}\n${'─'.repeat(24)}\n${lines.join('\n')}${rate ? `\n\n💰 *${formatNumber(amount)} ${from} = ${formatNumber((amount * rate).toFixed(2))} ${to}*` : ''}\n\n> ${bot.name}`);
      } catch (e) {
        await ctx.edit(status.key, err('No pude obtener el tipo de cambio ahora.'));
      }
    }
  },
  {
    name: 'crypto',
    alias: ['bitcoin', 'btc', 'cripto'],
    category: 'herramientas',
    description: 'Precio de criptomonedas',
    execute: async (ctx) => {
      const status = await ctx.reply('📈 Consultando precios…');
      try {
        const { cryptoPrice } = await import('../lib/search.js');
        const list = await cryptoPrice();
        if (!list) throw new Error('sin datos');
        const lines = list.map(c => {
          const chg = Number(c.change || 0);
          const arrow = chg >= 0 ? '📈' : '📉';
          return `│ ${arrow} *${c.name}*: $${formatNumber(Number(c.usd).toFixed(2))} (${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%)`;
        });
        await ctx.edit(status.key, `💎 *CRIPTOMONEDAS* (USD)\n${'─'.repeat(26)}\n${lines.join('\n')}\n\n> Actualizado: ${timeFormat()}`);
      } catch {
        await ctx.edit(status.key, err('No pude consultar los precios ahora.'));
      }
    }
  },
  {
    name: 'qrtexto',
    alias: ['leector'],
    hidden: true,
    category: 'herramientas',
    description: 'Lee un código QR de una imagen (necesita servicio externo)',
    execute: async (ctx) => {
      await ctx.reply('🔍 Para leer QR necesitas una API externa.\n> Usa la cámara de tu teléfono mientras tanto.');
    }
  },
  {
    name: 'contraseña',
    alias: ['password', 'pass', 'clave'],
    category: 'herramientas',
    description: 'Genera una contraseña segura',
    usage: 'password 20',
    examples: ['password', 'password 24'],
    execute: async (ctx) => {
      const len = Math.min(64, Math.max(8, Number(ctx.args[0]) || 16));
      const sets = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%&*?+-'];
      if (ctx.args.includes('simple')) sets.pop();
      let pass = sets.map(s => s[Math.floor(Math.random() * s.length)]).join('');
      const all = sets.join('');
      while (pass.length < len) pass += all[Math.floor(Math.random() * all.length)];
      pass = pass.split('').sort(() => Math.random() - 0.5).join('');
      await ctx.reply(`🔐 *CONTRASEÑA GENERADA*\n\n\`${pass}\`\n\n│ 📏 Longitud: *${len}*\n│ 🛡️ Fuerza: *${len >= 20 ? 'Muy alta 💪' : len >= 14 ? 'Alta ✅' : 'Media ⚠️'}*\n\n> Guárdala en un lugar seguro, no la compartas.`);
    }
  },
  {
    name: 'uuid',
    alias: ['randomid', 'guid'],
    category: 'herramientas',
    description: 'Genera un identificador único (UUID)',
    execute: async (ctx) => {
      const { randomUUID } = await import('node:crypto');
      await ctx.reply(`🆔 *UUID*\n\n\`${randomUUID()}\``);
    }
  },
  {
    name: 'base64',
    alias: ['b64'],
    category: 'herramientas',
    description: 'Codifica o decodifica texto en base64',
    usage: 'base64 encode hola  |  base64 decode aG9sYQ==',
    execute: async (ctx) => {
      const mode = (ctx.args[0] || 'encode').toLowerCase();
      const text = ctx.args.slice(1).join(' ') || ctx.quotedText;
      if (!text) return ctx.reply(err('Escribe el texto. Uso: *.base64 encode hola*'));
      try {
        if (['encode', 'codificar', 'e'].includes(mode)) {
          await ctx.reply(`🔒 *BASE64 (codificado)*\n\n\`${b64encode(text)}\``);
        } else if (['decode', 'decodificar', 'd'].includes(mode)) {
          await ctx.reply(`🔓 *BASE64 (decodificado)*\n\n${b64decode(text)}`);
        } else {
          await ctx.reply(err('Modo inválido: usa *encode* o *decode*.'));
        }
      } catch {
        await ctx.reply(err('El texto no es base64 válido.'));
      }
    }
  },
  {
    name: 'ip',
    alias: ['ipinfo', 'miiip'],
    category: 'herramientas',
    description: 'Información de una dirección IP',
    usage: 'ip 8.8.8.8',
    execute: async (ctx) => {
      const ip = ctx.args.find(a => /^\d{1,3}(\.\d{1,3}){3}$/.test(a)) || '';
      const status = await ctx.reply('🌐 Consultando IP…');
      try {
        const { ipInfo } = await import('../lib/search.js');
        const info = await ipInfo(ip);
        if (!info) throw new Error('sin datos');
        await ctx.edit(status.key, `🌐 *INFO DE IP*\n│ 🔢 IP      : \`${info.query}\`\n│ 🌎 País    : *${info.country}*\n│ 🏙️ Región  : *${info.regionName}*\n│ 📍 Ciudad  : *${info.city}*\n│ 📡 ISP     : *${info.isp}*\n│ 🕐 Zona    : *${info.timezone}*\n│ 📌 Coord.  : ${info.lat}, ${info.lon}\n\n> ${bot.name}`);
      } catch {
        await ctx.edit(status.key, err('No pude consultar esa IP.'));
      }
    }
  },
  {
    name: 'pais',
    alias: ['country', 'paisinfo'],
    category: 'herramientas',
    description: 'Información de un país',
    usage: 'pais México',
    execute: async (ctx) => {
      const name = freeText(ctx);
      if (!name) return ctx.reply(err('Escribe el país. Ejemplo: *.pais Japón*'));
      const status = await ctx.reply('🌍 Buscando…');
      try {
        const { countryInfo } = await import('../lib/search.js');
        const c = await countryInfo(name);
        if (!c) throw new Error('no encontrado');
        const text = `🌍 *${c.name.toUpperCase()}*\n│ 🏛️ Oficial  : *${c.official}*\n│ 🏙️ Capital  : *${c.capital}*\n│ 👥 Población: *${formatNumber(c.population)}*\n│ 🗺️ Región   : *${c.region}*\n│ 📐 Área     : *${formatNumber(c.area)} km²*\n│ 💰 Moneda   : *${c.currency}*\n│ 🗣️ Idiomas  : *${c.languages}*\n│ 🕐 Zona     : *${c.timezone}*`;
        if (c.flag) {
          const { fetchBuffer } = await import('../lib/utils.js');
          const { buffer } = await fetchBuffer(c.flag).catch(() => ({ buffer: null }));
          if (buffer) return M.sendImage(ctx.sock, ctx.chat, buffer, text, { quoted: ctx.waMessage });
        }
        await ctx.edit(status.key, text);
      } catch {
        await ctx.edit(status.key, err('No encontré ese país.'));
      }
    }
  },
  {
    name: 'acortar',
    alias: ['short', 'tinyurl'],
    category: 'herramientas',
    description: 'Acorta un enlace largo',
    usage: 'acortar https://ejemplo.com/enlace-muy-largo',
    execute: async (ctx) => {
      const url = (ctx.text || '').match(/https?:\/\/\S+/)?.[0];
      if (!url) return ctx.reply(err('Pásame el enlace a acortar.'));
      try {
        const { shorten } = await import('../lib/search.js');
        const short = await shorten(url);
        await ctx.reply(`🔗 *ENLACE ACORTADO*\n\n${short}\n\n> Original: ${url.slice(0, 80)}${url.length > 80 ? '…' : ''}`);
      } catch {
        await ctx.reply(err('No pude acortar el enlace.'));
      }
    }
  },
  {
    name: 'recordatorio',
    alias: ['remind', 'recordar', 'alarma'],
    category: 'herramientas',
    description: 'Te recuerda algo en X minutos',
    usage: 'recordatorio 10 min Tomar agua',
    examples: ['recordatorio 30 Beber agua', 'recordatorio 5 llamar a mamá'],
    execute: async (ctx) => {
      const raw = freeText(ctx);
      const m = raw.match(/^(\d+)\s*(s|seg|segundos|m|min|minutos|h|horas?)?\s+(.+)$/i);
      if (!m) return ctx.reply(err(`Uso: *${ctx.prefix}recordatorio 10 min Tomar agua*\n\nTambién: *${ctx.prefix}rec 1h Reunión*`));
      const amount = Number(m[1]);
      const unit = (m[2] || 'm').toLowerCase();
      const ms = unit.startsWith('s') ? amount * 1000 : unit.startsWith('h') ? amount * 3600_000 : amount * 60_000;
      if (ms > 24 * 3600_000) return ctx.reply(err('Máximo 24 horas.'));
      const what = m[3].slice(0, 300);
      const id = Math.random().toString(36).slice(2, 8).toUpperCase();
      setTimeout(() => {
        M.sendText(ctx.sock, ctx.chat, `⏰ *RECORDATORIO* (#${id})\n\n@${ctx.sender.split('@')[0]}, te recuerdo:\n\n📌 ${what}`, { mentions: [ctx.sender] }).catch(() => { });
      }, ms).unref?.();
      db.push('reminders', { id, chat: ctx.chat, sender: ctx.sender, what, at: Date.now() + ms });
      await ctx.reply(`⏰ *RECORDATORIO PROGRAMADO*\n│ 🆔 ID: *#${id}*\n│ ⏳ En: *${amount} ${unit.startsWith('h') ? 'hora(s)' : unit.startsWith('s') ? 'segundo(s)' : 'minuto(s)'}*\n│ 📌 Tema: *${what}*\n\n> Te avisaré aquí mismo.`);
    }
  },
  {
    name: 'edad',
    alias: ['cumpleaños', 'birthday'],
    category: 'herramientas',
    description: 'Calcula tu edad a partir de tu fecha de nacimiento',
    usage: 'edad 15 08 1995',
    examples: ['edad 2000-05-20'],
    execute: async (ctx) => {
      const raw = freeText(ctx);
      const digits = raw.match(/(\d{1,4})[\/\-. ](\d{1,2})[\/\-. ](\d{1,4})/);
      if (!digits) return ctx.reply(err(`Escribe tu fecha: *${ctx.prefix}edad 1995-08-15*`));
      let [, a, b, c] = digits.map(Number);
      let year, month, day;
      if (a > 31) { year = a; month = b; day = c; } else { day = a; month = b; year = c; }
      if (year < 100) year += year > 30 ? 1900 : 2000;
      const birth = new Date(year, month - 1, day);
      if (Number.isNaN(birth.getTime())) return ctx.reply(err('Fecha inválida.'));
      const now = new Date();
      let age = now.getFullYear() - birth.getFullYear();
      const hadBirthday = now.getMonth() > birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() >= birth.getDate());
      if (!hadBirthday) age--;
      const days = Math.floor((now - birth) / 86_400_000);
      const next = new Date(now.getFullYear(), birth.getMonth(), birth.getDate());
      if (next < now) next.setFullYear(next.getFullYear() + 1);
      const toNext = Math.ceil((next - now) / 86_400_000);
      await ctx.reply(`🎂 *TU EDAD*\n│ 📅 Nacimiento : *${birth.toLocaleDateString('es-MX')}*\n│ 🎈 Edad       : *${age} años*\n│ 🗓️ Días vividos: *${formatNumber(days)}*\n│ ⏳ Próximo cumple: *en ${toNext} días*\n\n> ${bot.name}`);
    }
  },
  {
    name: 'sorteo',
    alias: ['raffle', 'rifa'],
    category: 'herramientas',
    description: 'Elige un ganador al azar entre los mencionados',
    usage: 'sorteo @a @b @c',
    admin: true,
    group: true,
    execute: async (ctx) => {
      const pool = ctx.mentions.length ? ctx.mentions : (await ctx.wa.groupMetadata(ctx.chat)).participants.map(p => p.id);
      if (!pool.length) return ctx.reply(err('Menciona a los participantes o asegúrate de estar en un grupo.'));
      await ctx.reply('🎰 Girando la ruleta…');
      await delay(1200);
      const winner = pool[Math.floor(Math.random() * pool.length)];
      await ctx.reply(`🏆 *GANADOR DEL SORTEO* 🏆\n\n🎉 @${winner.split('@')[0]}\n\n│ 👥 Participantes: *${pool.length}*\n│ 🎲 Premio: *¡el reconocimiento del grupo!*\n\n> ${bot.emoji} ${bot.name}`, { mentions: [winner] });
    }
  },
  {
    name: 'texto',
    alias: ['textart', 'ascci'],
    category: 'herramientas',
    description: 'Convierte texto en arte ASCII con la fuente del bot',
    usage: 'texto ZYKRON',
    execute: async (ctx) => {
      const text = (freeText(ctx) || 'ZYKRON').slice(0, 10).toUpperCase();
      const { Canvas, drawText } = await import('../lib/canvas.js');
      const c = new Canvas(700, 120, [10, 6, 20, 255]);
      drawText(c, text, 350, 20, { scale: 9, color: [168, 85, 247], align: 'center' });
      const png = await encodeImage(c.toImageData(), 'png');
      await M.sendImage(ctx.sock, ctx.chat, png, `✨ ${text}`, { quoted: ctx.waMessage });
    }
  },
  {
    name: 'sfw',
    alias: ['seguro'],
    hidden: true,
    category: 'herramientas',
    description: 'Consejo de seguridad digital',
    execute: async (ctx) => {
      const tips = [
        '🔐 Usa contraseñas distintas en cada servicio.',
        '📱 Activa la verificación en dos pasos en WhatsApp.',
        '🕵️ Nunca compartas códigos de verificación.',
        '🔗 Desconfía de enlaces que llegan de números desconocidos.',
        '☁️ Haz copia de seguridad de tus chats.',
        '👀 Revisa los dispositivos vinculados a tu WhatsApp.'
      ];
      await ctx.reply(`🛡️ *CONSEJO DE SEGURIDAD*\n\n${tips[Math.floor(Math.random() * tips.length)]}`);
    }
  }
];

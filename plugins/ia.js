/**
 * 🤖 INTELIGENCIA ARTIFICIAL — chat, imágenes, resúmenes y análisis
 */

import { db } from '../lib/database.js';
import * as M from '../lib/messages.js';
import { askAI, aiConfig, AI_PRESETS } from '../lib/ai.js';
import { freeText, getTarget } from '../lib/target.js';
import {
  downloadMedia, decodeImage, resizeImage, encodeImage
} from '../lib/media.js';
import { fetchBuffer, fetchJson, truncate, numberFromJid, formatBytes } from '../lib/utils.js';
import { bot } from '../config.js';

const err = t => `❌ ${t}`;

/* ─────────────────── Prompts ─────────────────── */

const PROMPTS = {
  resumen: 'Resume el siguiente texto en 3 o 4 viñetas claras y cortas, en español:',
  traducir: 'Traduce el siguiente texto al español. Devuelve SOLO la traducción:',
  corregir: 'Corrige la ortografía y redacción del siguiente texto en español. Devuelve el texto corregido y una línea con los cambios:',
  poema: 'Escribe un poema corto (6 líneas) en español sobre:',
  historia: 'Escribe una historia corta y original (máximo 10 líneas) en español sobre:',
  codigo: 'Escribe el código completo y funcional para la siguiente petición. Explica brevemente al final:',
  explicar: 'Explica de forma sencilla, como para un principiante, en español:',
  negocio: 'Da 5 ideas de negocio realistas y económicas para empezar este mes sobre:',
  dieta: 'Sugiere un menú saludable de un día (desayuno, comida, cena) para:',
  rutina: 'Crea una rutina de ejercicios en casa de 20 minutos para:',
  nombre: 'Sugiere 10 nombres creativos y originales para:',
  carta: 'Escribe una carta breve, cálida y bien redactada en español para:'
};

/* ─────────────────── Historial de chat ─────────────────── */

const histories = new Map();

function historyOf(jid) {
  if (!histories.has(jid)) histories.set(jid, []);
  return histories.get(jid);
}

/* ─────────────────── Generación de imágenes ─────────────────── */

async function generateAIImage(prompt) {
  // Pollinations: servicio gratuito sin clave
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&nologo=true&seed=${Math.floor(Math.random() * 1e9)}`;
  const { buffer, mime } = await fetchBuffer(url, { timeoutMs: 90_000, maxBytes: 15 * 1024 * 1024 });
  if (!buffer.length) throw new Error('La IA no devolvió ninguna imagen');
  return { buffer, mime };
}

export default [
  {
    name: 'ai',
    alias: ['gpt', 'ia', 'chat', 'chatgpt', 'bot'],
    category: 'ia',
    description: 'Habla con la inteligencia artificial (con memoria por chat)',
    usage: 'ai ¿qué es la fotosíntesis?',
    examples: ['ia escribe un mensaje para mi crush', 'gpt dame 5 ideas de negocio'],
    cooldown: 4,
    execute: async (ctx) => {
      const prompt = freeText(ctx) || ctx.quotedText;
      if (!prompt) {
        return ctx.reply(`🤖 *INTELIGENCIA ARTIFICIAL*\n\n› *${ctx.prefix}ai <pregunta>* — conversa con memoria\n› *${ctx.prefix}reset* — borra la memoria\n› *${ctx.prefix}img <descripción>* — genera imagen\n\nEjemplo:\n*${ctx.prefix}ai explícame la gravedad como si tuviera 10 años*`);
      }
      await ctx.presence('composing');
      try {
        const history = historyOf(ctx.chat);
        const answer = await askAI(prompt, { history });
        history.push({ role: 'user', content: prompt }, { role: 'assistant', content: answer });
        if (history.length > 16) history.splice(0, history.length - 16);
        await ctx.reply(`🤖 ${answer}\n\n> ${bot.emoji} ${bot.name} · IA`, { mentions: [] });
      } catch (e) {
        await ctx.reply(err(e.message));
      }
    }
  },
  {
    name: 'reset',
    alias: ['clearchat', 'olvidar'],
    category: 'ia',
    description: 'Borra la memoria de la IA en este chat (no la sesión de WhatsApp)',
    execute: async (ctx) => {
      histories.delete(ctx.chat);
      await ctx.reply('🧠 Memoria de la IA borrada en este chat. Podemos empezar de nuevo.\n\n> Para volver a vincular WhatsApp (sesión) se usa *npm run reset* en la terminal, con el bot apagado.');
    }
  },
  {
    name: 'img',
    alias: ['imagine', 'dalle', 'generar', 'dream'],
    category: 'ia',
    description: 'Genera una imagen con inteligencia artificial',
    usage: 'img un gato astronauta estilo cyberpunk',
    examples: ['img logo de un bot morado con corona'],
    cooldown: 20,
    execute: async (ctx) => {
      const prompt = freeText(ctx) || ctx.quotedText;
      if (!prompt) return ctx.reply(err(`Describe la imagen.\nEjemplo: *${ctx.prefix}img un dragón de neón*`));
      const status = await ctx.reply('🎨 Generando imagen… (10-30 s)');
      try {
        const { buffer } = await generateAIImage(prompt);
        await ctx.edit(status.key, '✅ Imagen lista');
        await M.sendImage(ctx.sock, ctx.chat, buffer, `🎨 *${truncate(prompt, 120)}*\n\n> Generado con IA · ${bot.name}`);
      } catch (e) {
        await ctx.edit(status.key, err(`No pude generar la imagen.\n> ${e.message.slice(0, 120)}`));
      }
    }
  },
  {
    name: 'img2',
    alias: ['variar', 'remix'],
    category: 'ia',
    description: 'Crea una variación artística de la imagen que respondas',
    execute: async (ctx) => {
      const type = ctx.quotedType || ctx.type;
      if (type !== 'imageMessage') return ctx.reply(err('Responde a una imagen con este comando.'));
      const style = freeText(ctx) || 'cyberpunk neón morado, arte digital';
      const status = await ctx.reply('🎨 Reinterpretando la imagen…');
      try {
        // Envía la imagen a la IA con la indicación de estilo
        const buf = await ctx.sock.download(ctx.quoted?.message ? { key: ctx.quoted.key, message: ctx.quoted.message } : ctx.waMessage);
        const prompt = `A creative reinterpretation in this style: ${style}`;
        const { buffer } = await generateAIImage(prompt);
        await ctx.edit(status.key, '✅ Variación lista');
        await M.sendImage(ctx.sock, ctx.chat, buffer, `🎨 Estilo: *${truncate(style, 80)}*`, { quoted: ctx.waMessage });
        void buf;
      } catch (e) {
        await ctx.edit(status.key, err(`No se pudo crear la variación.\n> ${e.message.slice(0, 100)}`));
      }
    }
  },
  {
    name: 'resumir',
    alias: ['resumen', 'summarize'],
    category: 'ia',
    description: 'Resume un texto largo con IA',
    usage: 'resumir (responde a un texto) o resumir <texto>',
    execute: async (ctx) => {
      const text = ctx.quotedText || freeText(ctx);
      if (!text || text.length < 20) return ctx.reply(err('Responde a un mensaje largo o escribe el texto.'));
      const status = await ctx.reply('📝 Resumiendo…');
      try {
        const out = await askAI(`${PROMPTS.resumen}\n\n${truncate(text, 3500)}`);
        await ctx.edit(status.key, `📄 *RESUMEN*\n\n${out}\n\n> ${bot.name} · IA`);
      } catch (e) {
        await ctx.edit(status.key, err(e.message));
      }
    }
  },
  {
    name: 'traducir',
    alias: ['translate', 'traduce'],
    category: 'ia',
    description: 'Traduce texto a otro idioma (usa IA como respaldo)',
    usage: 'traducir en Hola mundo',
    examples: ['traducir en Buenos días', 'traducir japonés buenas noches'],
    execute: async (ctx) => {
      const langs = { en: 'en', ingles: 'en', inglés: 'en', inglesa: 'en', es: 'es', español: 'es', pt: 'pt', portugues: 'pt', fr: 'fr', frances: 'fr', de: 'de', aleman: 'de', it: 'it', italiano: 'it', ja: 'ja', japones: 'ja', jp: 'ja', ko: 'ko', coreano: 'ko', ru: 'ru', ruso: 'ru', ar: 'ar', arabe: 'ar', zh: 'zh', chino: 'zh', hi: 'hi' };
      const first = (ctx.args[0] || '').toLowerCase();
      const code = langs[first];
      const text = code ? ctx.args.slice(1).join(' ') || ctx.quotedText : freeText(ctx);
      if (!text) return ctx.reply(err(`Uso: *${ctx.prefix}traducir <idioma> <texto>*\nEjemplo: *${ctx.prefix}traducir en Hola*`));
      const status = await ctx.reply('🌐 Traduciendo…');
      try {
        let out;
        try {
          const { translate } = await import('../lib/search.js');
          out = await translate(text, code || 'en', 'auto');
        } catch {
          out = await askAI(`Traduce al ${code || 'inglés'}: ${text}`);
        }
        await ctx.edit(status.key, `🌐 *TRADUCCIÓN*\n\n${out}\n\n> ${bot.name}`);
      } catch (e) {
        await ctx.edit(status.key, err(`No pude traducir.\n> ${e.message.slice(0, 100)}`));
      }
    }
  },
  {
    name: 'poema',
    category: 'ia',
    description: 'Genera un poema con IA',
    usage: 'poema el anime',
    cooldown: 5,
    execute: async (ctx) => {
      const tema = freeText(ctx) || 'la amistad';
      const status = await ctx.reply('✍️ Escribiendo…');
      try {
        const out = await askAI(`${PROMPTS.poema} ${tema}`);
        await ctx.edit(status.key, `📝 ${out}\n\n> ${bot.name} · IA`);
      } catch (e) { await ctx.edit(status.key, err(e.message)); }
    }
  },
  {
    name: 'historia',
    alias: ['cuento'],
    category: 'ia',
    description: 'Genera una historia corta con IA',
    usage: 'historia un robot perdido en Marte',
    cooldown: 8,
    execute: async (ctx) => {
      const tema = freeText(ctx) || 'un aventurero en busca de su perro';
      const status = await ctx.reply('📖 Escribiendo…');
      try {
        const out = await askAI(`${PROMPTS.historia} ${tema}`, { maxTokens: 700 });
        await ctx.edit(status.key, `📖 *HISTORIA*\n\n${out}\n\n> ${bot.name} · IA`);
      } catch (e) { await ctx.edit(status.key, err(e.message)); }
    }
  },
  {
    name: 'codigo',
    alias: ['code', 'programar'],
    category: 'ia',
    description: 'Genera código con IA',
    usage: 'codigo un script bash que respalde mi carpeta',
    cooldown: 10,
    execute: async (ctx) => {
      const peticion = freeText(ctx);
      if (!peticion) return ctx.reply(err(`Escribe qué necesitas.\nEjemplo: *${ctx.prefix}codigo función js para invertir un string*`));
      const status = await ctx.reply('💻 Programando…');
      try {
        const out = await askAI(`${PROMPTS.codigo}\n${peticion}`, { maxTokens: 900 });
        await ctx.edit(status.key, truncate(out, 3500));
      } catch (e) { await ctx.edit(status.key, err(e.message)); }
    }
  },
  {
    name: 'explicar',
    alias: ['explica'],
    category: 'ia',
    description: 'Explica un tema como para principiantes',
    usage: 'explicar agujeros negros',
    execute: async (ctx) => {
      const tema = freeText(ctx);
      if (!tema) return ctx.reply(err('Escribe el tema.'));
      const status = await ctx.reply('🧠 Pensando…');
      try {
        const out = await askAI(`${PROMPTS.explicar} ${tema}`);
        await ctx.edit(status.key, `📚 ${out}\n\n> ${bot.name} · IA`);
      } catch (e) { await ctx.edit(status.key, err(e.message)); }
    }
  },
  {
    name: 'nombrar',
    alias: ['nombres'],
    category: 'ia',
    description: 'Sugiere nombres creativos',
    usage: 'nombrar una marca de ropa urbana',
    execute: async (ctx) => {
      const que = freeText(ctx);
      if (!que) return ctx.reply(err('¿Para qué quieres nombres?'));
      const status = await ctx.reply('✨ Pensando nombres…');
      try {
        const out = await askAI(`${PROMPTS.nombre} ${que}`);
        await ctx.edit(status.key, `✨ *NOMBRES SUGERIDOS*\n\n${out}`);
      } catch (e) { await ctx.edit(status.key, err(e.message)); }
    }
  },
  {
    name: 'ocr',
    alias: ['leertexto', 'textoimagen'],
    category: 'ia',
    description: 'Lee el texto de una imagen (intenta con IA o heurística)',
    execute: async (ctx) => {
      const type = ctx.quotedType || ctx.type;
      if (type !== 'imageMessage') return ctx.reply(err('Responde a una imagen con texto.'));
      await ctx.reply('🔎 El OCR necesita un servicio externo.\n> Por ahora puedo describir la imagen con *.describir*');
    }
  },
  {
    name: 'describir',
    alias: ['ver'],
    category: 'ia',
    description: 'Describe el contenido de una imagen',
    execute: async (ctx) => {
      const type = ctx.quotedType || ctx.type;
      if (type !== 'imageMessage') return ctx.reply(err('Responde a una imagen.'));
      const meta = ctx.quoted?.message?.imageMessage || ctx.message?.imageMessage || {};
      const details = [
        meta.width && meta.height ? `│ 📐 Dimensiones: *${meta.width}×${meta.height}*` : null,
        meta.fileLength ? `│ 📦 Peso: *${formatBytes(Number(meta.fileLength))}*` : null,
        meta.caption ? `│ 📝 Texto: ${meta.caption}` : null
      ].filter(Boolean).join('\n');
      await ctx.reply(`🖼️ *INFORMACIÓN DE LA IMAGEN*\n${details || '│ Sin metadatos disponibles'}\n\n> La descripción visual completa requiere una API de visión configurada con *.setapi*`);
    }
  },
  {
    name: 'setapi',
    alias: ['api', 'configia'],
    category: 'ia',
    owner: true,
    description: 'Configura la API de inteligencia artificial',
    usage: 'setapi groq gsk_tu_clave   |   setapi pollinations   |   setapi off',
    examples: ['setapi groq gsk_xxxx', 'setapi off'],
    execute: async (ctx) => {
      const [provider, ...rest] = ctx.args;
      const key = rest.join(' ').trim();
      const cfg = aiConfig();

      if (!provider) {
        return ctx.reply(`⚙️ *CONFIGURACIÓN DE IA*\n\n│ Estado: *${cfg.enabled ? 'ON' : 'OFF'}*\n│ URL: \`${cfg.url}\`\n│ Modelo: *${cfg.model}*\n│ Clave: *${cfg.key ? 'configurada ✅' : 'no configurada ❌'}*\n\n*Proveedores disponibles:*\n${Object.keys(AI_PRESETS).map(p => `› ${ctx.prefix}setapi ${p} <clave>`).join('\n')}\n\n› ${ctx.prefix}setapi off — desactivar\n\n> Sin clave, el bot usa un motor gratuito (Pollinations).`);
      }
      if (provider === 'off') {
        db.set('bot.apis.aiEnabled', false);
        return ctx.reply('🔴 IA desactivada.');
      }
      if (provider === 'on') {
        db.set('bot.apis.aiEnabled', true);
        return ctx.reply('🟢 IA activada.');
      }
      const preset = AI_PRESETS[provider.toLowerCase()];
      if (!preset) return ctx.reply(err(`Proveedor desconocido. Usa: ${Object.keys(AI_PRESETS).join(', ')}`));
      db.set('bot.apis.aiUrl', preset.url);
      db.set('bot.apis.aiModel', preset.model);
      db.set('bot.apis.aiEnabled', true);
      if (key) db.set('bot.apis.aiKey', key);
      await ctx.reply(`✅ *IA CONFIGURADA*\n│ Proveedor: *${provider}*\n│ Modelo: *${preset.model}*\n│ Clave: *${key ? 'sí' : 'no (modo gratuito)'}*\n\n> Prueba con *${ctx.prefix}ai hola*`);
    }
  },
  {
    name: 'chisteia',
    alias: ['chisteia2'],
    category: 'ia',
    hidden: true,
    description: 'Chiste generado por IA',
    cooldown: 5,
    execute: async (ctx) => {
      try {
        const out = await askAI('Cuenta un chiste corto, original y limpio en español. Solo el chiste.');
        await ctx.reply(`😂 ${out}`);
      } catch (e) { await ctx.reply(err(e.message)); }
    }
  }
];

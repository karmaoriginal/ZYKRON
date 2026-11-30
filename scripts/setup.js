#!/usr/bin/env node
/**
 * Asistente de primera configuración (sin conexión a WhatsApp).
 *
 *   npm run setup
 *   node index.js --setup
 */

import readline from 'node:readline/promises';
import fs from 'node:fs';
import { stdin as input, stdout as output } from 'node:process';
import { ROOT, bot, paths, prefixes } from '../config.js';
import { db } from '../lib/database.js';
import { registry } from '../lib/plugins.js';

const C = { g: '\x1b[32m', y: '\x1b[33m', c: '\x1b[36m', m: '\x1b[35m', d: '\x1b[90m', x: '\x1b[0m', b: '\x1b[1m' };

export async function runSetup() {
  const rl = readline.createInterface({ input, output });

  console.log(`\n${C.m}${C.b}👑 Asistente de configuración de ${bot.name}${C.x}\n`);
  console.log(`${C.d}Pulsa Enter para aceptar el valor entre [corchetes].${C.x}\n`);

  // Lector de líneas tolerante a fin de entrada (EOF): usa el valor por defecto.
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (q, def = '') => {
    process.stdout.write(`${C.c}${q}${C.x}${def ? ` ${C.d}[${def}]${C.x}` : ''}: `);
    const { value, done } = await lines.next();
    if (done) { process.stdout.write('\n'); return def; }
    return String(value ?? '').trim() || def;
  };
  const safeAsk = ask;

  /* Nombre del bot */
  const name = await safeAsk('Nombre del bot', db.bot.name || bot.name);
  db.set('bot.name', name.slice(0, 24));

  /* Prefijo */
  const prefix = await safeAsk(`Prefijo de comandos`, db.bot.prefix || prefixes[0]);
  if (prefix) db.set('bot.prefix', prefix.slice(0, 2).slice(0, 3));

  /* Modo */
  const mode = await safeAsk('¿Modo público? (s/n)', db.bot.public ? 's' : 'n');
  db.set('bot.public', /^s/i.test(mode));

  /* Dueños extra */
  const ownersInput = await safeAsk('Números con permisos de dueño (separados por coma, sin +)', (db.get('bot.owners', []) || []).join(','));
  const ownerList = ownersInput.split(/[,\s]+/).map(n => n.replace(/\D/g, '')).filter(n => n.length >= 7);
  db.set('bot.owners', ownerList);

  /* IA */
  console.log(`\n${C.d}La IA funciona sin clave con un motor gratuito.${C.x}`);
  const aiKey = await safeAsk('¿API key de IA compatible con OpenAI? (opcional)', '');
  if (aiKey) {
    const provider = await safeAsk('Proveedor (groq/google/openrouter/together/ollama)', 'groq');
    const { AI_PRESETS } = await import('../lib/ai.js');
    const preset = AI_PRESETS[provider] || AI_PRESETS.groq;
    db.set('bot.apis.aiUrl', preset.url);
    db.set('bot.apis.aiModel', preset.model);
    db.set('bot.apis.aiKey', aiKey);
    db.set('bot.apis.aiEnabled', true);
    console.log(`${C.g}✔ IA configurada con ${provider}${C.x}`);
  }

  /* Bienvenidas */
  const welcome = await safeAsk('¿Activar tarjetas de bienvenida en grupos? (s/n)', db.bot.welcomeCards !== false ? 's' : 'n');
  db.set('bot.welcomeCards', /^s/i.test(welcome));

  db.forceSave();
  await registry.loadAll();

  console.log(`\n${'═'.repeat(44)}`);
  console.log(`${C.g}${C.b}✅ CONFIGURACIÓN GUARDADA${C.x}`);
  console.log(`${'═'.repeat(44)}`);
  console.log(`  ${C.c}Bot${C.x}      : ${db.bot.name}`);
  console.log(`  ${C.c}Prefijo${C.x}  : ${db.bot.prefix || prefixes[0]}  ${C.d}(también ${prefixes.join(' ')})${C.x}`);
  console.log(`  ${C.c}Modo${C.x}     : ${db.bot.public ? 'público 🌐' : 'privado 🔒'}`);
  console.log(`  ${C.c}Owners${C.x}   : ${ownerList.length || 'solo el creador'}`);
  console.log(`  ${C.c}Comandos${C.x} : ${registry.all().length}`);
  console.log(`  ${C.c}Base${C.x}     : ${paths.database}`);
  console.log(`\n  ${C.y}▶ Inicia el bot con: npm start${C.x}\n`);
  console.log(`  ${C.d}Guía completa en README.md${C.x}\n`);

  rl.close();
}

export default runSetup;

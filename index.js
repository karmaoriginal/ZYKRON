#!/usr/bin/env node
/**
 * ┌──────────────────────────────────────────────────────────────┐
 * │  ZYKRON BOT · punto de entrada                               │
 * │  Uso:  npm start  |  npm start -- --phone 5216671234567       │
 * │        (vinculación SOLO con código de 8 dígitos)             │
 * └──────────────────────────────────────────────────────────────┘
 * Creador: Chikitin
 */

// Debe ir ANTES de cargar Baileys: libsignal escribe sus trazas con console.*
// y aquí se resumen (si no, la terminal de Termux se llena de "Bad MAC").
import { silenceSignalLogs } from './lib/silence.js';
silenceSignalLogs();

import fs from 'node:fs';
import path from 'node:path';
import { bot, paths, prefixes, connection } from './config.js';
import { logger, banner } from './lib/logger.js';
import { db } from './lib/database.js';
import { registry } from './lib/plugins.js';
import { ZyKronClient } from './lib/client.js';
import { cleanTmp } from './lib/media.js';
import { quietNotice, shieldConfigCurrent } from './lib/shield.js';

/* ─────────────────── Argumentos ─────────────────── */

const argv = process.argv.slice(2);
const has = f => argv.includes(f);
const valueOf = f => {
  const i = argv.indexOf(f);
  return i >= 0 ? argv[i + 1] : undefined;
};

if (has('--debug')) process.env.ZYKRON_DEBUG = '1';

/* 🔑 Vinculación SOLO con código de 8 dígitos (el QR está desactivado).
   --qr queda como escape oculto (ZYKRON_QR=1) y ni se menciona en la ayuda. */
if (has('--qr') || process.env.ZYKRON_QR === '1') connection.legacyQr = true;
connection.method = 'code';

const phoneArg = valueOf('--phone') || valueOf('--numero');
if (phoneArg) {
  const clean = String(phoneArg).replace(/\D/g, '');
  if (clean.length < 10) {
    console.error(`\n✖ El número "${phoneArg}" no parece válido.\n  Formato: código de país + número, sin + ni espacios. Ej: 5216671234567\n`);
    process.exit(1);
  }
  connection.phoneNumber = clean;
}

/* ─────────────────── Comprobaciones del entorno ─────────────────── */

function checkNode() {
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) {
    console.error(`\n✖ Necesitas Node.js 18 o superior (tienes ${process.version}).\n  Termux:  pkg install nodejs-lts\n  PC:      https://nodejs.org\n`);
    process.exit(1);
  }
}

function ensureDirs() {
  for (const dir of [path.dirname(paths.database), paths.tmp, paths.auth]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function checkLogo() {
  if (!fs.existsSync(paths.logo)) {
    logger.warn('No se encontró el logo del menú (assets/zykron.png). El menú se enviará como texto.');
  }
}

function applyDbConfig() {
  // Los valores guardados en la base sobrescriben los valores por defecto
  if (db.bot.prefix) {
    const p = String(db.bot.prefix);
    if (!prefixes.includes(p)) prefixes.unshift(p);
  }
}

/* ─────────────────── Arranque ─────────────────── */

async function main() {
  checkNode();
  ensureDirs();
  banner({ name: db.bot.name || bot.name, creator: bot.creator, version: bot.version });
  checkLogo();
  logger.info(`Node ${process.versions.node} · ${process.platform}/${process.arch}`);
  logger.info(`Prefijos activos: ${prefixes.join(' ')} · Modo: ${db.bot.public ? 'público' : 'privado'}`);

  /* Si la base guardada quedó en modo público (de configuraciones anteriores)
     se recuerda cómo volver a privado: es la protección nº1 contra
     restricciones de WhatsApp. No se cambia solo: el usuario manda. */
  if (db.bot.public) {
    logger.warn('Modo público: responderé a cualquier número. Con cuentas nuevas o restringidas usa: .modo privado');
  }
  logger.info(connection.phoneNumber
    ? `Vinculación: código de 8 dígitos para el +${connection.phoneNumber}`
    : 'Vinculación: código de 8 dígitos (te pediré el número ahora)');

  if (has('--setup')) {
    const { runSetup } = await import('./scripts/setup.js');
    await runSetup();
    return;
  }

  // Carga de plugins
  logger.info('Cargando comandos…');
  await registry.loadAll();
  logger.info(`Categorías: ${[...registry.byCategory().keys()].join(', ')}`);

  cleanTmp();
  setInterval(cleanTmp, 30 * 60 * 1000).unref();
  setInterval(() => db.forceSave(), 60 * 1000).unref();

  applyDbConfig();

  const client = new ZyKronClient();
  globalThis.__ZYKRON__ = client; // acceso desde scripts y comandos

  client.on('ready', async () => {
    const jid = client.wa?.user?.id;
    const me = jid ? jid.split(':')[0].split('@')[0] : '?';
    logger.raw(`\n${'═'.repeat(54)}
  ✅  ${bot.name} está en línea
  👑  Creador: ${bot.creator}
  📱  Número: +${me}
  🧩  Comandos disponibles: ${registry.all().length}
  🔣  Prefijos: ${prefixes.join(' ')}
${'═'.repeat(54)}\n`);
    try {
      if (!db.bot.onlineNoticeAt || Date.now() - db.bot.onlineNoticeAt > 6 * 60 * 60 * 1000) {
        await client.wa.sendMessage(jid, {
          text: `👑 *${bot.name}* está en línea\n\n✅ ${registry.all().length} comandos listos\n🔣 Prefijos: ${prefixes.join(' ')}\n\nEscribe *${prefixes[0]}menu* para empezar.`
        });
        db.set('bot.onlineNoticeAt', Date.now());
      }
    } catch { /* opcional */ }
    try { await client.wa.sendPresenceUpdate('available'); } catch { /* */ }
  });

  /* 😴 Horario de silencio: un aviso al arrancar (y de nuevo cuando cambie),
     para que sepas por qué el bot no contesta de madrugada. */
  const announceQuiet = () => {
    try {
      const aviso = quietNotice();
      if (aviso) logger.raw(`\n${aviso}\n`);
    } catch { /* opcional */ }
  };
  announceQuiet();
  setInterval(announceQuiet, 10 * 60_000).unref();

  client.on('commandError', ({ plugin, error }) => {
    logger.debug(`fallo en ${plugin}: ${error.message}`);
  });

  // apagado limpio
  const shutdown = async sig => {
    logger.warn(`${sig} → cerrando ${bot.name}…`);
    db.forceSave();
    try { await client.stop(); } catch { /* */ }
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  /* Baileys usa rechazos sueltos para errores de descifrado (Bad MAC) y de
     red: son normales, no deben asustar ni cerrar el bot. */
  const isNoise = e => /Bad MAC|decrypt|No matching sessions|SessionError|UntrustedIdentity|prekey|Key used already|MessageCounterError|connection closed|Timed Out|ECONNRESET|EPIPE|ENOTFOUND|ETIMEDOUT|socket hang up/i.test(String(e?.message || e || ''));

  process.on('uncaughtException', e => {
    if (isNoise(e)) return logger.debug(`aviso ignorado: ${e?.message || e}`);
    logger.error(`excepción no capturada: ${e.stack || e.message}`);
  });
  process.on('unhandledRejection', e => {
    if (isNoise(e)) return logger.debug(`aviso ignorado: ${e?.message || e}`);
    logger.error(`promesa rechazada: ${e?.stack || e}`);
  });

  await client.start();
}

main().catch(e => {
  logger.error(`inicio fallido: ${e.stack || e.message}`);
  process.exit(1);
});

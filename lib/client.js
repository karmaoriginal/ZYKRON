/**
 * Cliente principal: conexión con WhatsApp, eventos y ejecución de comandos.
 */

import {
  makeWASocket, useMultiFileAuthState, makeCacheableSignalKeyStore,
  fetchLatestBaileysVersion, DisconnectReason, jidNormalizedUser,
  getContentType, normalizeMessageContent, isJidGroup, Browsers
} from 'baileys';
import pino from 'pino';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { EventEmitter } from 'node:events';

import { bot, paths, prefixes, noPrefix, defaults, owners, connection, limits, logoBuffer } from '../config.js';
import { db } from './database.js';
import { logger } from './logger.js';
import { registry } from './plugins.js';
import * as M from './messages.js';
import { toSticker } from './media.js';
import { card, logoBanner } from './canvas.js';
import {
  isKnownChat, shieldConfigCurrent, shieldConfig, inQuietHours, silenceApplies,
  canDoAction, isTrusted, shield as shieldState
} from './shield.js';
import { markConnected } from './silence.js';
import { encodeImage } from './media.js';
import {
  delay, unix, formatUptime, isGroupJid, isUrl, extractUrls,
  numberFromJid, toJid, formatNumber, randomInt, pick, fechaLarga, timeFormat
} from './utils.js';

/* ─────────────────── Almacén de mensajes recientes (anti-delete) ─────────────────── */

class MessageStore {
  constructor(max = 400) { this.max = max; this.map = new Map(); }
  add(m) {
    if (!m?.key?.id) return;
    this.map.set(m.key.id, m);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
  }
  get(key) { return this.map.get(key?.id); }
  getAll() { return [...this.map.values()]; }
}

/* ─────────────────── Normalización de mensajes ─────────────────── */

const unwrapTypes = [
  'ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension',
  'documentWithCaptionMessage', 'editedMessage', 'associatedChildMessage'
];

export function unwrapMessage(message) {
  let m = message;
  if (!m) return m;
  let guard = 0;
  while (guard++ < 6) {
    const type = getContentType(m);
    if (!type || !unwrapTypes.includes(type)) break;
    const inner = m[type]?.message;
    if (!inner) break;
    m = inner;
  }
  return m;
}

/** Extrae texto de cualquier tipo de mensaje (incluye botones y listas). */
export function extractText(m, message) {
  if (!m) return '';
  switch (m) {
    case 'conversation': return message.conversation || '';
    case 'extendedTextMessage': return message.extendedTextMessage?.text || '';
    case 'imageMessage':
    case 'videoMessage':
    case 'documentMessage':
    case 'audioMessage':
      return message[m]?.caption || '';
    case 'buttonsResponseMessage': return message.buttonsResponseMessage?.selectedDisplayText || message.buttonsResponseMessage?.selectedButtonId || '';
    case 'listResponseMessage': return message.listResponseMessage?.singleSelectReply?.selectedRowId || message.listResponseMessage?.title || '';
    case 'templateButtonReplyMessage': return message.templateButtonReplyMessage?.selectedDisplayText || '';
    case 'interactiveResponseMessage': {
      try {
        const p = JSON.parse(message.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson || '{}');
        return p.id || p.display_text || p.selected_id || p.title || '';
      } catch { return ''; }
    }
    case 'pollCreationMessage': return message.pollCreationMessage?.name || '';
    case 'reactionMessage': return message.reactionMessage?.text || '';
    default: return '';
  }
}

/* ─────────────────── Cliente ─────────────────── */

export class ZyKronClient extends EventEmitter {
  constructor() {
    super();
    this.wa = null;
    this.store = new MessageStore();
    this.retries = 0;
    this.connected = false;
    this.startTime = Date.now();
    this.qrShown = false;
    this.pairingRequested = false;
    this.commandsRun = 0;
    this.stopping = false;
    /** ¿ya estuvimos en línea en esta ejecución? (sesión válida) */
    this.everConnected = false;
    /** errores 401 seguidos sin haber conectado (para no borrar la sesión de más) */
    this.loggedOutStreak = 0;
    /** generación de socket: ignora eventos de conexiones antiguas */
    this.socketGen = 0;
    /** código de vinculación: para reintentarlo si WhatsApp lo rechaza */
    this.pairingCodeShown = false;
    this.pairingAttempts = 0;
    this.lastPairingAt = 0;
    /** cierres seguidos nada más vincular (firma de cuenta restringida) */
    this.freshCloseStreak = 0;
    /** espera larga mientras la cuenta está restringida */
    this.restrictedUntil = Number(db.get('bot.restrictedUntil') || 0);
    this.restrictedRounds = Number(db.get('bot.restrictedRounds') || 1);
    /** cooldowns por usuario+comando */
    this.cooldowns = new Map();
    /** antispam: últimos mensajes por usuario */
    this.spam = new Map();
    this.lidCache = new Map();
  }

  /* ─────────── Conexión ─────────── */

  async start({ force = false } = {}) {
    fs.mkdirSync(paths.auth, { recursive: true });

    /* Si la cuenta está en la espera larga por restricción, no insistir:
       cada intento reinicia el contador de WhatsApp. */
    if (this.shouldWait(force)) {
      clearTimeout(this.restrictedTimer);
      this.clearReconnect();
      const left = Math.ceil((this.restrictedUntil - Date.now()) / 60_000);
      logger.raw(`\n⏸️  WhatsApp restringió esta cuenta (quedan ~${left} min).\n` +
        `   No reintento la conexión: cada intento solo alarga el bloqueo.\n` +
        `   ${db.bot.public ? '⚠ Estás en modo público. Pásate a privado con: .modo privado' : '✅ Modo privado'}\n` +
        `   💡 Espera a que la app muestre *Cuenta habilitada*.\n` +
        `   💡 El bot se conecta solo; para ver el tiempo: npm run estado\n` +
        `   💡 Si la app ya te habilitó la cuenta: ZYKRON_FORCE=1 npm start\n`);
      this.restrictedTimer = setTimeout(() => {
        this.start({ force: true }).catch(e => logger.error(`reconexión: ${e.message}`));
      }, Math.max(1000, this.restrictedUntil - Date.now()));
      this.restrictedTimer.unref?.();
      return this;
    }

    /* Si había un socket anterior (reconexión), ciérralo: dos conexiones con
       la misma sesión provocan el 401 "Stream Errored (conflict)" del servidor. */
    if (this.wa) {
      const old = this.wa;
      this.wa = null;
      try { old.ev.removeAllListeners(); } catch { /* */ }
      try { await old.end(undefined); } catch { /* */ }
    }

    const gen = ++this.socketGen;
    const { state, saveCreds } = await useMultiFileAuthState(paths.auth);

    let version = [2, 3000, 1023223821];
    try {
      const latest = await Promise.race([
        fetchLatestBaileysVersion(),
        delay(6000).then(() => null)
      ]);
      if (latest?.version) version = latest.version;
    } catch { logger.debug('usando versión de WhatsApp por defecto'); }

    const silentLogger = pino({ level: process.env.ZYKRON_DEBUG === '1' ? 'debug' : 'silent' });

    this.wa = makeWASocket({
      version,
      logger: silentLogger,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, silentLogger)
      },
      browser: Browsers.ubuntu('Chrome'),
      printQRInTerminal: false,
      markOnlineOnConnect: true,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
      getMessage: async key => this.store.get(key)?.message || undefined,
      shouldIgnoreJid: jid => jid?.endsWith('@broadcast') && !jid?.startsWith('status'),
      cachedGroupMetadata: async jid => {
        try { return db.data.groups[jid]?.metadata; } catch { return undefined; }
      }
    });

    /* 🔑 Vinculación SOLO por código de 8 dígitos.
       Si no hay número configurado, se pregunta una vez. */
    if (!state.creds.registered) {
      await this.resolvePhone();
      if (connection.phoneNumber) {
        await this.requestPairingCode(connection.phoneNumber);
      } else {
        logger.error('No tengo tu número para vincular.');
        logger.raw(`  Reinicia así:  ${'npm start -- --phone 5216671234567'}`);
        logger.raw(`  (código de país + número, sin + ni espacios)`);
      }
    }

    this.wa.ev.on('creds.update', saveCreds);
    this.wa.ev.on('connection.update', u => {
      if (gen !== this.socketGen) return; // evento de una conexión vieja
      this.onConnectionUpdate(u);
    });
    this.wa.ev.on('messages.upsert', u => this.onMessagesUpsert(u).catch(e => logger.error(`upsert: ${e.stack || e.message}`)));
    this.wa.ev.on('messages.update', u => this.onMessagesUpdate(u).catch(() => { }));
    this.wa.ev.on('group-participants.update', u => this.onGroupParticipants(u).catch(e => logger.debug(`participants: ${e.message}`)));
    this.wa.ev.on('groups.update', u => this.onGroupsUpdate(u).catch(() => { }));
    this.wa.ev.on('groups.upsert', u => this.onGroupsUpdate(u).catch(() => { }));
    this.wa.ev.on('call', u => this.onCall(u).catch(() => { }));
    this.wa.ev.on('messages.reaction', u => this.emit('reaction', u));

    return this;
  }

  /**
   * Obtiene el número para vincular, en este orden:
   *   1. --phone / ZYKRON_PHONE
   *   2. el guardado en la base (database/db.json → bot.phoneNumber)
   *   3. se lo pregunta al usuario (funciona también con entrada por pipe)
   */
  async resolvePhone() {
    if (connection.phoneNumber) {
      db.set('bot.phoneNumber', connection.phoneNumber);
      return connection.phoneNumber;
    }
    const saved = String(db.get('bot.phoneNumber') || '').replace(/\D/g, '');
    if (saved.length >= 10) {
      connection.phoneNumber = saved;
      return saved;
    }
    if (!connection.pairingPrompt) return '';

    const answer = await this.askPhoneNumber();
    const number = String(answer).replace(/\D/g, '');
    if (number.length >= 10) {
      connection.phoneNumber = number;
      db.set('bot.phoneNumber', number); // no volver a preguntar
      db.forceSave?.();
      logger.success(`Número guardado: +${number}`);
      return number;
    }
    return '';
  }

  /** Pregunta el número de teléfono (TTY o entrada redirigida). */
  async askPhoneNumber() {
    logger.raw(`
\u001b[35m┌─ VINCULAR WHATSAPP ─────────────────────────┐\u001b[0m
  Escribe tu número con código de país.
  Ejemplo: \u001b[1m5216671234567\u001b[0m  (sin + ni espacios)
\u001b[35m└─────────────────────────────────────────────┘\u001b[0m
`);
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    process.stdout.write('📱 Número: ');
    const read = async () => {
      for await (const line of rl) { rl.close(); return String(line || ''); }
      rl.close();
      return '';
    };
    // Si nadie escribe (p. ej. entrada cerrada), no colgar el arranque
    const answer = await Promise.race([read(), delay(60_000).then(() => '')]);
    return String(answer || '').trim();
  }

  /**
   * Pide el código de vinculación de 8 dígitos y lo muestra en pantalla.
   * WhatsApp invalida el código si pasan ~60 s, así que si el socket se
   * reinicia (515/401 al vincular) se pide otro automáticamente.
   */
  async requestPairingCode(phone, { retry = false } = {}) {
    const number = String(phone || '').replace(/\D/g, '');
    if (!number) return false;
    if (this.pairingRequested && !retry) return false;
    if (this.lastPairingAt && Date.now() - this.lastPairingAt < 2000) return false;

    this.pairingRequested = true;
    this.lastPairingAt = Date.now();
    this.pairingAttempts++;

    try {
      // El socket necesita un momento antes de aceptar la petición
      await delay(retry ? 2500 : 1500);
      const code = await this.wa.requestPairingCode(number);

      this.pairingCodeShown = true;
      const clean = String(code || '').replace(/[^A-Z0-9]/gi, '');
      const pretty = clean.match(/.{1,4}/g)?.join('-') || clean;

      logger.raw(`
\u001b[35m╔══════════════════════════════════════╗
║        🔑  CÓDIGO DE VINCULACIÓN     ║
╚══════════════════════════════════════╝\u001b[0m

        \u001b[1;33m${pretty}\u001b[0m
        ${'(' + clean + ')'}

  \u001b[36mCómo vincular:\u001b[0m
   1. Abre WhatsApp en tu teléfono
   2. Ajustes → Dispositivos vinculados
   3. \u001b[1mVincular un dispositivo → Vincular con número de teléfono\u001b[0m
   4. Escribe el código de arriba (sin guiones)

  \u001b[90mEl código caduca en ~60 s. Si falla, reinicio y pido otro solo.\u001b[0m
`);

      // Si el código caduca sin usarse, se pide uno nuevo automáticamente
      clearTimeout(this.pairingTimer);
      this.pairingTimer = setTimeout(() => this.refreshPairingCode(), 65_000);
      this.pairingTimer.unref?.();
      return true;
    } catch (e) {
      const network = /connection|closed|timed? ?out|socket|ECONN|ENOTFOUND|network/i.test(e.message || '');
      if (network) {
        logger.warn('WhatsApp no respondió, reintentando el código en 10 s…');
        clearTimeout(this.pairingTimer);
        this.pairingTimer = setTimeout(() => this.refreshPairingCode(), 10_000);
        this.pairingTimer.unref?.();
      } else {
        logger.error(`No pude generar el código: ${e.message}`);
        logger.raw('  💡 Revisa que el número sea correcto y tenga el código de país (ej. 52 para México).');
      }
      this.pairingRequested = false; // permite reintentar
      return false;
    }
  }

  /** ¿La sesión ya está vinculada? */
  isRegistered() {
    try { return Boolean(this.wa?.authState?.creds?.registered); } catch { return false; }
  }

  /** Pide un código nuevo si la sesión sigue sin vincular. */
  refreshPairingCode() {
    if (this.stopping || this.connected || this.isRegistered()) return false;
    if (!connection.phoneNumber) return false;
    if (this.pairingAttempts >= 12) {
      logger.error('Demasiados códigos sin usar. Revisa el número y reinicia con: npm start -- --phone TU_NUMERO');
      return false;
    }
    logger.info('El código caducó o no se usó: generando uno nuevo…');
    return this.requestPairingCode(connection.phoneNumber, { retry: true });
  }

  async onConnectionUpdate(update) {
    const { connection: conn, lastDisconnect, qr } = update;

    /* Solo código: si llega un QR (porque no se pidió el código todavía),
       se pide automáticamente el de 8 dígitos. */
    if (qr) {
      if (connection.legacyQr) {
        if (!this.qrShown) {
          this.qrShown = true;
          import('qrcode-terminal').then(m => {
            logger.raw('\n📲 Escanea este código QR desde WhatsApp → Dispositivos vinculados:\n');
            m.default.generate(qr, { small: true }, code => console.log(code));
          }).catch(() => logger.warn('QR no disponible'));
        }
      } else if (connection.phoneNumber && !this.pairingCodeShown) {
        // Primera vez: pide el código en cuanto el socket está listo
        this.requestPairingCode(connection.phoneNumber).catch(() => { });
      } else if (connection.phoneNumber && this.pairingCodeShown) {
        logger.debug('esperando a que ingreses el código de vinculación…');
      }
    }

    if (conn === 'connecting') logger.info('Conectando con WhatsApp…');

    if (conn === 'open') {
      this.connected = true;
      this.everConnected = true;
      this.retries = 0;
      this.loggedOutStreak = 0;
      this.freshCloseStreak = 0;
      this.restrictedRounds = 1;
      this.restrictedUntil = 0;
      try {
        db.set('bot.restrictedUntil', 0);
        db.set('bot.restrictedRounds', 1);
      } catch { /* */ }
      clearTimeout(this.restrictedTimer);
      this.clearReconnect();
      this.qrShown = false;
      this.pairingCodeShown = false;
      clearTimeout(this.pairingTimer);
      db.set('stats.startedAt', Date.now());
      logger.success(`Conectado como ${this.wa.user?.name || bot.name} (${numberFromJid(this.wa.user?.id)})`);
      if (shieldConfigCurrent().enPausa) {
        logger.warn('🛡️ Pausa anti-restricción activa: no enviaré mensajes hasta que uses .seguridad auto on');
      }
      // Un único aviso tranquilo si hubo mensajes sin descifrar al sincronizar
      markConnected();
      this.emit('ready', this.wa);
      if (db.bot.autoTyping) {
        try { await this.wa.sendPresenceUpdate('available'); } catch { /* */ }
      }
    }

    if (conn === 'close') {
      this.connected = false;
      const code = lastDisconnect?.error?.output?.statusCode;
      const reason = lastDisconnect?.error?.message || 'desconocido';
      // ¿ya habíamos estado en línea en esta ejecución? (sesión válida)
      const wasConnected = this.everConnected === true;

      if (this.stopping) return;

      /* 515: WhatsApp pide reiniciar el socket justo DESPUÉS de vincular
         (normal). Se reconecta al instante y no cuenta como fallo. */
      if (code === DisconnectReason.restartRequired) {
        logger.info('WhatsApp pide reiniciar la conexión (normal al vincular)…');
        this.retries = 0;
        this.pairingRequested = false; // permite pedir el código otra vez
        this.pairingCodeShown = false;
        this.scheduleReconnect(800, '515');
        return;
      }

      /* 440: otra instancia (el bot abierto dos veces) tomó el número. */
      if (code === DisconnectReason.connectionReplaced) {
        logger.error('❌ Otra sesión está usando este número.');
        logger.raw(`${' '.repeat(3)}Cierra la otra instancia (el bot abierto en otra terminal u otra PC).`);
        if (!this.everConnected) { this.pairingRequested = false; this.pairingCodeShown = false; }
        this.retries++;
        if (this.retries > 5) {
          logger.error('Demasiados conflictos: salgo para no pelearme con la otra sesión.');
          process.exit(1);
        }
        const wait = Math.min(connection.retry.max, connection.retry.min * 7.5 * this.retries);
        logger.info(`Reintentando en ${Math.round(wait / 1000)} s…`);
        this.scheduleReconnect(wait, '440');
        return;
      }

      /* 401: Baileys usa 401 para tres cosas distintas:
           (a) cerraste la sesión desde el teléfono  → hay que volver a vincular
           (b) conflicto pasajero del servidor       → reintentar sirve
           (c) la cuenta está RESTRINGIDA            → reintentar NO sirve y
               además molesta a WhatsApp                              ← tu caso
         Las tres dicen "Connection Failure" / "conflict", así que se
         distinguen por el momento: si la sesión es recién creada y se cae
         varias veces seguidas sin llegar a conectar, es (c). */
      if (code === DisconnectReason.loggedOut) {
        logger.warn(`Conexión cerrada (401): ${reason}`);
        this.loggedOutStreak++;

        const fresh = this.credsAgeMs() < 30 * 60_000; // sesión de hace < 30 min
        if (!wasConnected && fresh) this.freshCloseStreak++;

        /* (a) sesión vieja y 401 repetido: cerraste sesión de verdad */
        if (!wasConnected && !fresh && this.loggedOutStreak >= 3) {
          logger.error('La sesión fue cerrada desde el teléfono (o caducó).');
          logger.raw('  Se borra database/session y se pedirá un código nuevo…');
          try { fs.rmSync(paths.auth, { recursive: true, force: true }); } catch { /* */ }
          this.loggedOutStreak = 0;
          this.freshCloseStreak = 0;
          this.pairingRequested = false;
          this.qrShown = false;
          this.scheduleReconnect(2000, 'logout real');
          return;
        }

        /* (c) sesión recién vinculada que no aguanta: cuenta restringida */
        if (this.freshCloseStreak >= 2) {
          this.goRestricted(reason);
          return;
        }

        this.loggedOutStreak++;
        if (!wasConnected) { this.pairingRequested = false; this.pairingCodeShown = false; }
        logger.warn('Puede ser un conflicto pasajero de WhatsApp. Reintentando SIN borrar la sesión…');
        if (fresh) {
          logger.raw(`${' '.repeat(3)}💡 Si acabas de vincular, espera unos segundos: WhatsApp a veces cierra la primera conexión.`);
        } else {
          logger.raw(`${' '.repeat(3)}💡 Si el problema sigue: ${'npm run reset'}  (borra la sesión y pide código nuevo)`);
        }
        const wait = Math.min(connection.retry.max, connection.retry.min * 2.5 * this.loggedOutStreak);
        this.scheduleReconnect(wait, '401');
        return;
      }

      /* 403: la cuenta está restringida o bloqueada por WhatsApp. Insistir
         empeora las cosas: se avisa y se entra en pausa de envíos. */
      if (code === DisconnectReason.forbidden) {
        shieldConfig({ enPausa: true });
        logger.error('⛔ WhatsApp restringió esta cuenta (403).');
        logger.raw(`${' '.repeat(3)}El bot NO enviará mensajes mientras la restricción siga activa.`);
        logger.raw(`${' '.repeat(3)}Revisa en el teléfono: WhatsApp → Ajustes → Cuenta → Centro de cuentas.`);
        logger.raw(`${' '.repeat(3)}Cuando se levante: escribe *${'.'}seguridad auto on* o reinicia el bot.`);
        this.retries++;
        const pause = Math.min(connection.retry.max, 60_000 * this.retries);
        logger.info(`Reintentando en ${Math.round(pause / 1000)} s… (sin enviar mensajes)`);
        this.scheduleReconnect(pause, '403');
        return;
      }

      logger.warn(`Conexión cerrada (${code || '?'}): ${reason}`);
      this.retries++;
      const wait = Math.min(connection.retry.max, connection.retry.min * 1.7 ** (this.retries - 1));
      logger.info(`Reintentando conexión en ${Math.round(wait / 1000)} s (intento ${this.retries})…`);
      this.scheduleReconnect(wait, `intento ${this.retries}`);
    }
  }

  /**
   * La cuenta está restringida: dejar de insistir y esperar de verdad.
   * Reintentar cada pocos segundos empeora la situación y no aporta nada.
   */
  goRestricted(reason = '') {
    const waitMs = Math.min(60 * 60_000, 15 * 60_000 * Math.max(1, this.restrictedRounds || 1));
    this.restrictedRounds = (this.restrictedRounds || 1) + 1;
    try { db.set('bot.restrictedRounds', this.restrictedRounds); } catch { /* */ }
    this.restrictedUntil = Date.now() + waitMs;
    try { db.set('bot.restrictedUntil', this.restrictedUntil); } catch { /* */ }
    this.freshCloseStreak = 0;
    this.loggedOutStreak = 0;
    this.retries = 0;

    logger.error('⛔ WhatsApp está rechazando la conexión de esta cuenta.');
    logger.raw(`  Motivo probable: la cuenta está RESTRINGIDA (${reason || '401 repetido'}).`);
    logger.raw('  No es un fallo del bot: WhatsApp invalida los dispositivos');
    logger.raw('  vinculados de las cuentas restringidas.');
    logger.raw('');
    logger.raw('  Qué hacer mientras:');
    logger.raw('   1. Abre WhatsApp en el teléfono y usa la cuenta con normalidad');
    logger.raw('      un rato (chats y llamadas). Así se acelera que quite el aviso.');
    logger.raw('   2. NO crees otra cuenta ni otro dispositivo vinculado.');
    logger.raw('   3. Cuando el aviso desaparezca del teléfono, aquí no hay que');
    logger.raw(`      hacer nada: el bot lo intentará solo.`);
    logger.raw('');
    logger.raw(`  Próximo intento automático en ${Math.round(waitMs / 60_000)} min.`);
    logger.raw(`  ⚠ No cambies la sesión (npm run reset) mientras dure el aviso:`);
    logger.raw(`    volver a vincular gasta un cupo de dispositivo y no lo acelera.`);
    logger.raw(`  Revisar el tiempo restante: npm run estado`);

    if (this.stopping) return;

    /* Corta cualquier reconexión que ya estuviera programada: si no, seguiría
       intentando cada pocos segundos y eso empeora la restricción. */
    clearTimeout(this.restrictedTimer);
    this.clearReconnect();
    this.restrictedTimer = setTimeout(() => {
      logger.info('Reintentando conectar tras la pausa larga…');
      this.start({ force: true }).catch(e => logger.error(`reconexión: ${e.message}`));
    }, waitMs);
    this.restrictedTimer.unref?.();
  }

  /** ¿Seguimos en la espera larga por restricción? */
  isRestricted() {
    return this.restrictedUntil > Date.now();
  }

  /**
   * ¿Hay que abstenerse de conectar? Sí mientras dure la restricción, salvo que
   * se pida explícitamente (`force`) o con ZYKRON_FORCE=1 cuando WhatsApp ya
   * habilitó la cuenta en el teléfono.
   */
  shouldWait(force = false) {
    return !force && !process.env.ZYKRON_FORCE && this.isRestricted();
  }

  /**
   * Programa una reconexión cancelable. Si más tarde se detecta que la cuenta
   * está restringida, goRestricted() cancela todo con clearReconnect().
   */
  scheduleReconnect(waitMs, label = '') {
    if (this.stopping) return;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.isRestricted()) return; // la restricción manda
      this.start({ force: true }).catch(e => logger.error(`reconexión: ${e.message}`));
    }, Math.max(50, waitMs));
    this.reconnectTimer.unref?.();
    if (label) logger.debug(`reconexión programada en ${Math.round(waitMs / 1000)} s (${label})`);
  }

  /** Cancela cualquier reconexión pendiente. */
  clearReconnect() {
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
  }

  /** Antigüedad de la sesión guardada (ms) o Infinity si no existe. */
  credsAgeMs() {
    try {
      const f = path.join(paths.auth, 'creds.json');
      return Date.now() - fs.statSync(f).mtimeMs;
    } catch { return Infinity; }
  }

  /* ─────────── Mensajes ─────────── */

  async onMessagesUpsert({ messages, type }) {
    if (!['notify', 'append'].includes(type)) return;
    for (const msg of messages) {
      try {
        await this.handleMessage(msg);
      } catch (e) {
        logger.error(`handleMessage: ${e.stack || e.message}`);
      }
    }
  }

  async handleMessage(msg) {
    if (!msg?.message || !msg.key) return;
    if (msg.key.remoteJid === 'status@broadcast') return;
    if (msg.key.id?.startsWith('BAE5') && !msg.message) return;

    const message = unwrapMessage(msg.message);
    if (!message) return;

    this.store.add({ ...msg, message });
    db.data.stats.messages = (db.data.stats.messages || 0) + 1;
    db.touch();

    const type = getContentType(message);
    if (type === 'protocolMessage' || type === 'senderKeyDistributionMessage') return;

    // En grupos, asegura tener la lista de participantes (admins) antes de responder
    if (isJidGroup(msg.key.remoteJid)) {
      await this.ensureGroupMeta(msg.key.remoteJid);
    }

    const ctx = this.buildContext(msg, message);
    if (!ctx) return;

    // Mensajes previos al comando: los listeners necesitan el texto y el tipo
    ctx.earlyText = ctx.text;
    ctx.earlyType = ctx.type;

    /* Mensajes propios del bot: no ejecutar comandos, pero sí guardar audios/imágenes */
    if (ctx.fromMe) {
      await this.dispatchListeners('message', ctx, { fromMe: true });
      return;
    }

    if (db.user(ctx.sender).banned) return;
    if ((db.get('bot.ignored', []) || []).includes(ctx.chat) || (db.get('bot.ignored', []) || []).includes(ctx.sender)) return;

    /* 🛡️ Modo «solo conocidos»: escribirle a desconocidos es la causa número 1
       de restricciones de WhatsApp. Si está activo, el bot solo responde a
       quien ya le escribió, a los grupos y a los dueños. */
    if (db.bot.public && shieldConfigCurrent().soloConocidos && !isKnownChat(ctx.chat) && !ctx.isOwner) {
      logger.debug(`ignorado (chat desconocido): ${ctx.chat}`);
      return;
    }

    const sc = shieldConfigCurrent();

    /* 👥 MODO GRUPO: si el bot está pensado para un grupo, los privados de
       desconocidos se ignoran. Contestar privados es lo que más restricciones
       genera (la persona no ha aceptado hablar con un bot). */
    if (sc.ignorarPrivadosDeDesconocidos && !ctx.isGroup && !ctx.isOwner && !isKnownChat(ctx.chat)) {
      logger.debug(`privado de desconocido ignorado: ${ctx.chat}`);
      return;
    }

    /* 😴 Horario de silencio: de madrugada no contesto salvo a los dueños.
       En un grupo se mantiene el silencio de madrugada si el dueño lo pide,
       pero por defecto sí se responde en grupos (ahí no pareces un bot
       insistiendo: alguien te habló). */
    if (silenceApplies(ctx.chat) && sc.silencioSalvoDuenos !== false && !ctx.isOwner && !isTrusted(ctx.chat)) {
      logger.debug(`silencio nocturno: no respondo a ${ctx.chat}`);
      return;
    }

    this.registerActivity(ctx);
    // 🛡️ Conocemos este chat: ya nos escribió (modo «solo conocidos»)
    try { db.chat(ctx.chat).firstSeen = db.chat(ctx.chat).firstSeen || Date.now(); } catch { /* */ }

    // Auto-lectura
    if (db.bot.autoRead) await M.markRead(this, msg);

    // Eventos de plugins (antilink, filtros, respuestas automáticas…)
    const stopped = await this.dispatchListeners('message', ctx);
    if (stopped) return;

    // AFK del usuario que habla
    const u = db.user(ctx.sender);
    if (u.afk) {
      const since = Math.floor((Date.now() - u.afk.since) / 1000);
      u.afk = null; db.touch();
      await M.sendText(this, ctx.chat, `👋 Bienvenido de vuelta *${ctx.pushName}*, estuviste ausente ${formatUptime(since * 1000)}.`, { quoted: msg });
    }

    // Respuestas a usuarios AFK (menciones)
    for (const jid of ctx.mentions) {
      const target = db.user(jid);
      if (target.afk) {
        const since = Math.floor((Date.now() - target.afk.since) / 1000);
        await M.reply(this, ctx, `💤 *${numberFromJid(jid)}* está AFK (${formatUptime(since * 1000)})\n📝 Motivo: ${target.afk.reason || 'sin motivo'}`);
        break;
      }
    }

    // Anti-enlace
    if (ctx.isGroup && this.groupOption(ctx.chat, 'antiLink')) {
      const links = extractUrls(ctx.earlyText || ctx.text).filter(l => !l.includes('whatsapp.com/channel'));
      if (links.length && !ctx.isAdmin && !ctx.isOwner) {
        await M.reply(this, ctx, `🚫 *ANTI-ENLACE*\n> No se permiten enlaces en este grupo.\n> Usuario: @${numberFromJid(ctx.sender)}`, { mentions: [ctx.sender] });
        try { await this.wa.sendMessage(ctx.chat, { delete: msg.key }); } catch { /* */ }
        return;
      }
    }

    // Auto-sticker
    if (db.bot.autoSticker && (['imageMessage', 'videoMessage'].includes(type))) {
      try {
        const buf = await this.download(ctx);
        const sticker = await toSticker(buf, { pack: db.bot.name || bot.name, author: bot.creator });
        await M.sendSticker(this, ctx.chat, sticker);
      } catch { /* silencioso */ }
      return;
    }

    // Comandos
    const rawText = ctx.text;
    const parsed = this.parseCommand(ctx);
    if (!parsed) return;
    ctx.command = parsed.command;
    ctx.args = parsed.args;
    ctx.text = parsed.args.join(' ');
    ctx.fullText = parsed.fullText;

    await this.runCommand(ctx, parsed, rawText);
  }

  /* ─────────── Construcción del contexto ─────────── */

  buildContext(msg, message) {
    const key = msg.key;
    const chat = key.remoteJid;
    if (!chat) return null;

    const fromMe = !!key.fromMe;
    const rawSender = key.participant || key.participantPn || (fromMe ? this.wa?.user?.id : chat);
    const senderLid = key.participantLid || key.senderLid;
    let sender = jidNormalizedUser(rawSender || chat);
    if (senderLid) this.lidCache.set(senderLid, sender);

    // Si el JID viene como @lid, intenta recuperar el número real
    if (sender.endsWith('@lid')) {
      const real = this.lidCache.get(sender) || key.senderPn || key.participantPn;
      if (real) sender = jidNormalizedUser(real);
    }

    const isGroup = isJidGroup(chat);
    const type = getContentType(message);
    const text = extractText(type, message);
    const pushName = msg.pushName || '';

    const ctx = {
      client: this,
      sock: this,
      wa: this.wa,
      msg,
      waMessage: msg,
      message,
      key,
      chat,
      sender,
      senderLid: senderLid || null,
      isGroup,
      isPrivate: !isGroup,
      fromMe,
      type,
      pushName,
      text,
      mentions: [],
      quoted: null,
      quotedJid: null,
      isOwner: false,
      isCreator: false,
      isAdmin: false,
      isBotAdmin: false,
      isPremium: false,
      isBanned: false,
      group: null,
      user: null,
      prefix: prefixes[0],
      timestamp: Number(msg.messageTimestamp || unix()),
      reply: (t, opts = {}) => M.reply(this, { key, waMessage: msg }, t, opts),
      send: (content, opts = {}) => M.send(this, chat, content, { quoted: msg, ...opts }),
      react: emoji => M.react(this, { key }, emoji),
      presence: (t = 'composing') => M.presence(this, chat, t),
      download: (opts) => this.download(msg, opts),
      edit: (newText, targetKey = key) => M.editMessage(this, chat, targetKey, newText),
      delete: (targetKey = key) => M.deleteMessage(this, chat, targetKey),
      db,
      registry,
      bot,
      config: { prefixes, noPrefix, defaults, owners, limits },
      info: msg
    };

    // Menciones: del texto (mecanismo de WhatsApp) + del contextInfo
    const mentioned = message[type]?.contextInfo?.mentionedJid || [];
    ctx.mentions = [...new Set(mentioned.map(j => jidNormalizedUser(j)))];

    // Mensaje citado
    const quotedMsg = message[type]?.contextInfo?.quotedMessage;
    if (quotedMsg) {
      ctx.quoted = { message: unwrapMessage(quotedMsg), key: { ...key, id: message[type].contextInfo.stanzaId } };
      ctx.quotedJid = message[type].contextInfo.participant || null;
      ctx.quotedType = getContentType(ctx.quoted.message);
      const q = ctx.quoted.message;
      ctx.quotedText = q ? extractText(ctx.quotedType, q) : '';
    }

    // Datos de usuario/grupo
    ctx.user = db.user(sender);
    ctx.isPremium = !!ctx.user.premium;
    ctx.isBanned = !!ctx.user.banned;

    if (isGroup) {
      ctx.group = db.group(chat);
      ctx.isAdmin = this.isAdminMod(chat, sender);
      ctx.isBotAdmin = this.isBotAdmin(chat);
    }

    ctx.isCreator = this.isOwnerNumber(sender);
    ctx.isOwner = ctx.isCreator || (ctx.user.role === 'owner');
    // Los admins del grupo también pueden usar comandos de admin
    ctx.canAdmin = ctx.isAdmin || ctx.isOwner;

    return ctx;
  }

  /* ─────────── Comandos ─────────── */

  parseCommand(ctx) {
    const raw = String(ctx.text || '').trim();
    if (!raw) return null;

    const allPrefixes = [db.bot.prefix, ...prefixes].filter(Boolean);
    let usedPrefix = null;
    let body = null;
    for (const p of allPrefixes) {
      if (raw.startsWith(p)) { usedPrefix = p; body = raw.slice(p.length).trim(); break; }
    }

    if (!usedPrefix) {
      // Sin prefijo: solo frases exactas permitidas
      const lower = raw.toLowerCase().replace(/[¿?!¡.]/g, '').trim();
      if (!noPrefix.has(lower) && !noPrefix.has(raw.toLowerCase().trim())) return null;
      const [word, ...rest] = raw.split(/\s+/);
      return { command: word.toLowerCase().replace(/[¿?!¡.,]/g, ''), args: rest, fullText: raw, noPrefix: true };
    }

    const parts = body.split(/\s+/);
    const command = (parts.shift() || '').toLowerCase();
    if (!command) return null;
    ctx.prefix = usedPrefix;
    return { command, args: parts, fullText: body, noPrefix: false };
  }

  async runCommand(ctx, parsed, rawText = '') {
    let plugin = registry.get(parsed.command);

    // Comando desconocido → sugerencia
    if (!plugin) {
      const suggestion = this.suggest(parsed.command);
      // Solo avisa en privado para no llenar los grupos de mensajes
      if (ctx.isPrivate || ctx.isOwner) {
        let text = `❓ No conozco el comando *${parsed.command}*.`;
        if (suggestion) text += `\n\n¿Quisiste decir *${ctx.prefix}${suggestion.name}*?`;
        text += `\n\nEscribe *${ctx.prefix}menu* para ver los ${registry.all().length} comandos.`;
        await M.reply(this, ctx, text).catch(() => { });
      }
      await this.dispatchListeners('unknown', ctx, parsed);
      return;
    }

    if (plugin.enabled === false) {
      return M.reply(this, ctx, `🔧 El comando *${plugin.name}* está desactivado.`);
    }

    // Modo privado
    if (!db.bot.public && !ctx.isOwner && !ctx.isAdmin) {
      return;
    }

    // Permisos
    if (plugin.owner && !ctx.isOwner) {
      return M.reply(this, ctx, '👑 Este comando es exclusivo del *dueño* del bot.');
    }
    if (plugin.creator && !ctx.isCreator) {
      return M.reply(this, ctx, '👑 Este comando es exclusivo de mi creador.');
    }
    if (plugin.admin && !ctx.canAdmin) {
      return M.reply(this, ctx, '🛡️ Necesitas ser *administrador* del grupo para usar este comando.');
    }
    if (plugin.group && !ctx.isGroup) {
      return M.reply(this, ctx, '👥 Este comando solo funciona en *grupos*.');
    }
    if (plugin.private && ctx.isGroup) {
      return M.reply(this, ctx, '💬 Este comando solo funciona en *privado*.');
    }
    if (plugin.premium && !ctx.isPremium && !ctx.isOwner) {
      return M.reply(this, ctx, '💎 Este comando es exclusivo para usuarios *premium*.');
    }

    // Cooldown global del bot + cooldown del comando
    const cooldownSec = Number(db.bot.cooldown || 0);
    if (cooldownSec > 0 && !ctx.isOwner) {
      const last = db.chat(ctx.chat).lastCmdAt || 0;
      const diff = Date.now() - last;
      if (diff < cooldownSec * 1000) {
        return; // silencioso para no spamear
      }
    }
    const pluginCooldown = Number(plugin.cooldown || 0);
    if (pluginCooldown > 0 && !ctx.isOwner) {
      const k = `${ctx.sender}:${plugin.name}`;
      const until = this.cooldowns.get(k) || 0;
      if (Date.now() < until) {
        return M.reply(this, ctx, `⏳ Espera ${Math.ceil((until - Date.now()) / 1000)} s para volver a usar *${plugin.name}*.`);
      }
      this.cooldowns.set(k, Date.now() + pluginCooldown * 1000);
    }

    // Anti-spam: máximo 6 comandos por 10 s
    if (db.bot.antiSpam && !ctx.isOwner && (!ctx.isGroup || this.groupOption(ctx.chat, 'antiSpam'))) {
      const now = Date.now();
      const arr = (this.spam.get(ctx.sender) || []).filter(t => now - t < 10_000);
      if (arr.length >= 6) {
        return M.reply(this, ctx, '🚦 ¡Tranquilo! Estás enviando comandos demasiado rápido.');
      }
      arr.push(now);
      this.spam.set(ctx.sender, arr);
      if (this.spam.size > 2000) {
        for (const [k, v] of this.spam) if (!v.some(t => now - t < 30_000)) this.spam.delete(k);
      }
    }

    // Estadísticas
    this.commandsRun++;
    db.data.stats.commandsTotal = (db.data.stats.commandsTotal || 0) + 1;
    db.data.stats.commands[plugin.name] = (db.data.stats.commands[plugin.name] || 0) + 1;
    db.chat(ctx.chat).lastCmdAt = Date.now();
    ctx.user.commands = (ctx.user.commands || 0) + 1;
    db.touch();

    ctx.plugin = plugin;
    logger.cmd(ctx.pushName || numberFromJid(ctx.sender), plugin.name, ctx.isGroup ? 'grupo' : 'privado');

    try {
      if (db.bot.autoTyping && plugin.typing !== false) {
        try { await this.wa.sendPresenceUpdate('composing', ctx.chat); } catch { /* */ }
      }
      await plugin.execute(ctx);
    } catch (e) {
      /* 🛡️ Un envío bloqueado por el escudo no es un fallo del comando: se
         explica una sola vez y sin ruido en consola. */
      if (e?.shield) {
        logger.debug(`[${plugin.name}] bloqueado por el escudo: ${e.message}`);
        const p = db.bot.prefix || prefixes[0];
        /* El aviso se salta el escudo (si no, también quedaría bloqueado) y
           como máximo se envía uno cada 10 min por chat. */
        await M.sendNotice(this, ctx.chat,
          `🛡️ *No envié nada por seguridad*\n\n${e.message}\n\n> Ajusta con *${p}seguridad*`);
        return;
      }
      logger.error(`[${plugin.name}] ${e.stack || e.message}`);
      const short = String(e.message || e).slice(0, 200);
      await M.reply(this, ctx, `💥 Ocurrió un error al ejecutar *${plugin.name}*:\n> ${short}`).catch(() => { });
      this.emit('commandError', { plugin: plugin.name, error: e });
    } finally {
      if (db.bot.autoTyping) {
        setTimeout(() => { this.wa?.sendPresenceUpdate('paused', ctx.chat).catch(() => { }); }, 500);
      }
    }
  }

  suggest(word) {
    const all = registry.all().map(p => p.name);
    let best = null, bestScore = Infinity;
    for (const name of all) {
      const d = levenshtein(word, name);
      if (d < bestScore) { bestScore = d; best = name; }
    }
    if (best && bestScore <= Math.max(2, Math.floor(word.length / 3))) return registry.get(best);
    return null;
  }

  /* ─────────── Actividad, niveles y XP ─────────── */

  registerActivity(ctx) {
    const u = ctx.user;
    u.lastSeen = Date.now();
    if (!u.name && ctx.pushName) u.name = ctx.pushName;
    const now = Date.now();
    if (!u.lastXp || now - u.lastXp > 25_000) {
      u.lastXp = now;
      const gain = randomInt(3, 9);
      u.xp = (u.xp || 0) + gain;
      const newLevel = levelFromXp(u.xp);
      if (newLevel > (u.level || 1)) {
        u.level = newLevel;
        u.coins = (u.coins || 0) + newLevel * 20;
        M.sendText(this, ctx.chat, `🎉 *¡Subiste de nivel!*\n👤 @${numberFromJid(ctx.sender)} → Nivel *${newLevel}*\n💰 Recompensa: *+${newLevel * 20}* monedas`, { mentions: [ctx.sender] })
          .catch(() => { });
      }
    }
    db.touch();
  }

  /* ─────────── Listeners de plugins ─────────── */

  async dispatchListeners(event, ctx, extra = {}) {
    let stop = false;
    for (const l of registry.listeners) {
      if (l.event && l.event !== event) continue;
      try {
        const r = await l.run({ ...ctx, ...extra }, event);
        if (r === true) stop = true;
      } catch (e) { logger.debug(`listener: ${e.message}`); }
    }
    return stop;
  }

  /** Asegura los metadatos del grupo (se refrescan cada 10 minutos). */
  async ensureGroupMeta(jid) {
    const g = db.group(jid);
    const fresh = g._metaAt && Date.now() - g._metaAt < 10 * 60_000;
    if (fresh && g.metadata?.participants?.length) return g.metadata;
    g._metaAt = Date.now();
    await this.cacheGroupMetadata(jid).catch(() => { });
    return db.data.groups[jid]?.metadata || null;
  }

  /* ─────────── Opciones por grupo ─────────── */

  groupOption(jid, key) {
    const g = db.data.groups[jid];
    const value = g?.[key];
    if (value === null || value === undefined) return !!defaults[key];
    return !!value;
  }

  isOwnerNumber(jid) {
    const num = numberFromJid(jid);
    const list = [...owners, ...(db.bot.owners || [])];
    return list.some(n => n === num || n + '@s.whatsapp.net' === jid);
  }

  isAdminMod(chat, jid) {
    try {
      const g = db.data.groups[chat];
      const participants = g?.metadata?.participants || [];
      const target = numberFromJid(jid);
      return participants.some(p => numberFromJid(p.id) === target && (p.admin === 'admin' || p.admin === 'superadmin'));
    } catch { return false; }
  }

  isBotAdmin(chat) {
    const me = numberFromJid(this.wa?.user?.id);
    return this.isAdminMod(chat, `${me}@s.whatsapp.net`);
  }

  /** Guarda metadatos del grupo (para admins, antilink y bienvenidas). */
  async cacheGroupMetadata(jid) {
    try {
      const meta = await this.wa.groupMetadata(jid);
      const g = db.group(jid);
      g.name = meta.subject;
      g.members = meta.participants?.length || 0;
      g.metadata = {
        subject: meta.subject,
        participants: meta.participants?.map(p => ({ id: p.id, admin: p.admin || null })) || []
      };
      db.touch();
      return meta;
    } catch { return null; }
  }

  /* ─────────── Media ─────────── */

  async download(msg, opts = {}) {
    const { downloadMedia } = await import('./media.js');
    return downloadMedia(this.wa, msg, opts);
  }

  /* ─────────── Eventos de grupo ─────────── */

  async onGroupParticipants(update) {
    const { id, participants, action } = update;
    const g = db.group(id);
    g.members = (await this.cacheGroupMetadata(id))?.participants?.length || g.members;

    if (!['add', 'remove', 'promote', 'demote', 'leave'].includes(action)) return;

    /* 🛡️ Límite de bienvenidas: si alguien añade 40 miembros de golpe, el bot
       NO puede mandar 40 mensajes seguidos (es difusión masiva y es lo que
       hace que WhatsApp restrinja la cuenta). */
    const maxAvisos = Math.max(1, Number(shieldConfigCurrent().maxAvisosHora) || 8);
    const puedeAvisar = () => {
      const ahora = Date.now();
      this.welcomeStamps = (this.welcomeStamps || []).filter(t => ahora - t < 3_600_000);
      if (this.welcomeStamps.length >= maxAvisos) return false;
      this.welcomeStamps.push(ahora);
      return true;
    };

    if (action === 'add' && this.groupOption(id, 'welcome') && shieldConfigCurrent().avisosEnGrupos !== false) {
      for (const p of participants) {
        if (!puedeAvisar()) {
          logger.debug(`bienvenidas limitadas en ${id}: ${maxAvisos}/hora`);
          break;
        }
        await this.sendWelcome(id, p, 'welcome');
      }
    }
    if ((action === 'remove' || action === 'leave') && this.groupOption(id, 'goodbye') && shieldConfigCurrent().avisosEnGrupos !== false) {
      for (const p of participants) {
        if (!puedeAvisar()) break;
        await this.sendWelcome(id, p, 'goodbye');
      }
    }
    if (action === 'promote' || action === 'demote') {
      for (const p of participants) {
        const txt = action === 'promote'
          ? `🛡️ @${numberFromJid(p)} ahora es *administrador* del grupo.`
          : `📉 @${numberFromJid(p)} ya no es administrador.`;
        if (this.groupOption(id, 'adminNotices')) {
          await M.sendText(this, id, txt, { mentions: [p] }).catch(() => { });
        }
      }
    }
    this.emit('participants', update);
  }

  async sendWelcome(groupJid, participantJid, kind) {
    try {
      /* 🛡️ No gastar envíos en números sin WhatsApp (y no escribirles nunca). */
      const { ensureExists } = await import('./shield.js');
      if (!(await ensureExists(this.wa, participantJid))) {
        logger.debug(`bienvenida omitida: ${participantJid} no tiene WhatsApp`);
        return;
      }
      const meta = await this.wa.groupMetadata(groupJid).catch(() => null);
      const gJid = db.data.groups[groupJid] || {};
      const custom = kind === 'welcome' ? gJid.welcomeText : gJid.goodbyeText;
      const name = participantJid.split('@')[0];
      const groupName = meta?.subject || db.data.groups[groupJid]?.name || 'el grupo';
      const count = meta?.participants?.length || 0;
      const isWelcome = kind === 'welcome';
      const text = (typeof custom === 'string' && custom)
        ? custom.replace(/\{user\}/g, `@${name}`).replace(/\{group\}/g, groupName).replace(/\{count\}/g, String(count))
        : isWelcome
          ? `👑 *¡BIENVENIDO/A!* 👑\n\n@${name} acaba de unirse a *${groupName}*.\n\n📊 Miembros: *${count}*\n🎉 Disfruta tu estancia.\n\n> ${bot.name} · by ${bot.creator}`
          : `👋 *HASTA PRONTO*\n\n@${name} salió de *${groupName}*.\n\n📊 Miembros: *${count}*\n💫 Le deseamos lo mejor.\n\n> ${bot.name} · by ${bot.creator}`;

      // Tarjeta con diseño y foto de perfil (si se puede descargar)
      if (db.bot.welcomeCards !== false) {
        try {
          const avatarUrl = await this.wa.profilePictureUrl(participantJid, 'image').catch(() => null);
          let avatar = null;
          if (avatarUrl) {
            const { fetchBuffer } = await import('./utils.js');
            const { buffer } = await fetchBuffer(avatarUrl, { timeoutMs: 8000 });
            const { decodeImage, resizeImage } = await import('./media.js');
            avatar = await resizeImage(await decodeImage(buffer), 132, 132, { fit: 'cover' });
          }
          const c = card({
            title: isWelcome ? 'BIENVENIDO' : 'HASTA PRONTO',
            subtitle: `@${name}`.slice(0, 24),
            lines: [`GRUPO: ${groupName}`.slice(0, 30), `MIEMBROS: ${count}`],
            badge: isWelcome ? 'NUEVO' : 'SALIDA',
            avatar, accent: isWelcome ? '#a855f7' : '#ec4899',
            footer: `${bot.name} BY ${bot.creator}`
          });
          const img = await encodeImage(c.toImageData(), 'jpeg', { quality: 85 });
          await M.sendImage(this, groupJid, img, text, { mentions: [participantJid] });
          return;
        } catch { /* cae al texto */ }
      }
      await M.sendText(this, groupJid, text, { mentions: [participantJid] });
    } catch (e) { logger.debug(`welcome: ${e.message}`); }
  }

  async onGroupsUpdate(updates) {
    for (const u of updates) {
      if (!u.id) continue;
      const g = db.group(u.id);
      if (u.subject) g.name = u.subject;
      db.touch();
      this.emit('groups', u);
    }
  }

  /* ─────────── Anti-borrado de mensajes ─────────── */

  async onMessagesUpdate(updates) {
    if (!db.bot.antiDelete) return;
    for (const { key, update } of updates) {
      if (!update?.messageStubType) continue;
      // REVOKE = 1 → mensaje borrado
      if (update.messageStubType !== 1 && update.messageStubType !== 'REVOKE') continue;
      const original = this.store.get(key);
      if (!original) continue;
      const chat = key.remoteJid;
      if (!isGroupJid(chat)) continue;
      const sender = key.participant || key.remoteJid;
      try {
        await M.sendText(this, chat,
          `🕵️ *ANTI-BORRADO*\n> @${numberFromJid(sender)} borró un mensaje:\n\n${String(extractText(getContentType(unwrapMessage(original.message)), unwrapMessage(original.message)) || '[multimedia]').slice(0, 600)}`,
          { mentions: [sender] });
        if (original.message) {
          await M.send(this, chat, { forward: original, force: true }).catch(() => { });
        }
      } catch { /* */ }
    }
  }

  /* ─────────── Llamadas ─────────── */

  async onCall(calls) {
    for (const c of calls) {
      if (c.status !== 'offer') continue;
      logger.info(`📞 Llamada de ${numberFromJid(c.from)}`);
      if (db.bot.rejectCalls !== false) {
        try {
          await this.wa.rejectCall(c.id, c.from);
          /* 🛡️ Contestar la llamada con un mensaje automático a un número que
             nunca nos escribió es una señal de bot. Solo se responde a quien
             ya conocemos y si está activado. */
          if (shieldConfigCurrent().respuestaALlamadas === true && isKnownChat(c.from)) {
            await M.sendText(this, c.from, '📵 No puedo atender llamadas. Escríbeme un mensaje 😊');
          }
        } catch { /* */ }
      }
      this.emit('call', c);
    }
  }

  /* ─────────── Utilidades públicas ─────────── */

  uptime() { return Date.now() - this.startTime; }

  async sendMenu(jid, { quoted = null, prefix = '.', pushName = '', isOwner = false, registryList = null } = {}) {
    const { buildMenu, menuImage } = await import('./menu.js');
    const text = buildMenu({
      registry: registryList || registry.all(),
      prefix,
      pushName,
      isOwner,
      uptime: this.uptime(),
      totalCmds: db.data.stats.commandsTotal || 0
    });
    const img = await menuImage();
    if (img) {
      return M.sendImage(this, jid, img, text, { quoted });
    }
    return M.sendText(this, jid, text, { quoted });
  }

  async stop() {
    this.stopping = true;
    clearTimeout(this.pairingTimer);
    clearTimeout(this.restrictedTimer);
    this.clearReconnect();
    try { await this.wa?.logout(); } catch { /* */ }
    try { await this.wa?.end(undefined); } catch { /* */ }
    this.connected = false;
  }
}

/* ─────────────────── Helpers de nivel ─────────────────── */

export function levelFromXp(xp) {
  return Math.max(1, Math.floor(Math.sqrt((Number(xp) || 0) / 50)) + 1);
}
export function xpForLevel(level) {
  return Math.pow(level - 1, 2) * 50;
}
export function xpToNext(xp) {
  const lvl = levelFromXp(xp);
  return xpForLevel(lvl + 1);
}

/* ─────────────────── Levenshtein (sugerencias) ─────────────────── */

function levenshtein(a, b) {
  a = String(a); b = String(b);
  const m = [];
  for (let i = 0; i <= b.length; i++) m[i] = [i];
  for (let j = 0; j <= a.length; j++) m[0][j] = j;
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      m[i][j] = b[i - 1] === a[j - 1]
        ? m[i - 1][j - 1]
        : Math.min(m[i - 1][j - 1] + 1, m[i][j - 1] + 1, m[i - 1][j] + 1);
    }
  }
  return m[b.length][a.length];
}

export { logoBuffer, logoBanner, fechaLarga, timeFormat, formatNumber, pick, isUrl, toJid };
export default ZyKronClient;

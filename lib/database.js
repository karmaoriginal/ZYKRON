/**
 * Base de datos ligera en JSON (sin dependencias externas).
 * Pensada para Termux: un solo archivo, escritura diferida y copias de seguridad.
 */

import fs from 'node:fs';
import path from 'node:path';
import { paths } from '../config.js';

const DEFAULTS = {
  bot: {
    public: false,   // 🔒 privado al empezar (menos riesgo de restricción)
    prefixRequired: true,
    antiLink: false,
    antiSpam: true,
    antiDelete: false,
    autoSticker: false,
    autoRead: false,
    autoTyping: true,
    welcome: true,
    goodbye: true,
    cooldown: 0,
    menuStyle: 'v2',
    owners: [],       // números adicionales con permisos
    plugins: {},      // overrides de plugins (nombre → enabled)
    apis: {},         // claves de APIs editables con .setapi
    name: null,       // nombre personalizado del bot
    prefix: null,     // prefijo personalizado
    /* 🛡️ Escudo anti-restricción. Los valores completos están en lib/shield.js;
       aquí solo lo que debe nacer activo en una instalación nueva. */
    seguridad: {
      nivel: 'estricto',
      soloConocidos: true,
      permitirDifusion: false,
      permitirEstados: false,
      permitirCrearGrupos: false,
      permitirInvitaciones: false,
      respuestaALlamadas: false,
      verificarExistencia: true,
      horarioSilencio: { desde: 1, hasta: 7 }
    }
  },
  users: {},
  groups: {},
  chats: {},
  notes: {},
  filters: {},
  autoresponders: {},
  stats: { commands: {}, messages: 0, commandsTotal: 0, startedAt: Date.now() }
};

const clone = obj => JSON.parse(JSON.stringify(obj));

export function deepMerge(base, extra) {
  if (Array.isArray(base) || Array.isArray(extra)) return extra ?? base;
  if (typeof base !== 'object' || base === null) return extra ?? base;
  if (typeof extra !== 'object' || extra === null) return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(extra)) {
    out[k] = k in base ? deepMerge(base[k], v) : v;
  }
  return out;
}

class Database {
  constructor(file = paths.database) {
    this.file = file;
    this.data = clone(DEFAULTS);
    this.dirty = false;
    this.timer = null;
    this.load();
    process.on('exit', () => this.forceSave());
    process.on('SIGINT', () => { this.forceSave(); process.exit(0); });
    process.on('SIGTERM', () => { this.forceSave(); process.exit(0); });
  }

  load() {
    try {
      if (!fs.existsSync(this.file)) throw new Error('nuevo');
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = deepMerge(clone(DEFAULTS), raw);
    } catch {
      // Si el archivo está corrupto lo respaldamos y arrancamos limpio.
      try {
        if (fs.existsSync(this.file)) {
          fs.copyFileSync(this.file, `${this.file}.corrupt-${Date.now()}`);
        }
      } catch { /* nada */ }
      this.data = clone(DEFAULTS);
    }
    return this.data;
  }

  /** Lee con notación de puntos: db.get('users.123.coins', 0) */
  get(key, fallback = undefined) {
    const parts = String(key).split('.');
    let cur = this.data;
    for (const p of parts) {
      if (cur == null || typeof cur !== 'object' || !(p in cur)) return fallback;
      cur = cur[p];
    }
    return cur ?? fallback;
  }

  /** Escribe con notación de puntos (crea objetos intermedios). */
  set(key, value) {
    const parts = String(key).split('.');
    let cur = this.data;
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      if (typeof cur[p] !== 'object' || cur[p] === null) cur[p] = {};
      cur = cur[p];
    }
    cur[parts.at(-1)] = value;
    this.touch();
    return value;
  }

  has(key) { return this.get(key, undefined) !== undefined; }

  del(key) {
    const parts = String(key).split('.');
    let cur = this.data;
    for (let i = 0; i < parts.length - 1; i++) {
      if (typeof cur[parts[i]] !== 'object' || cur[parts[i]] === null) return false;
      cur = cur[parts[i]];
    }
    if (parts.at(-1) in cur) {
      delete cur[parts.at(-1)];
      this.touch();
      return true;
    }
    return false;
  }

  /** Incrementa y devuelve el nuevo valor. */
  add(key, n = 1) {
    const val = Number(this.get(key, 0) || 0) + Number(n);
    this.set(key, val);
    return val;
  }

  push(key, value) {
    const arr = this.get(key, []);
    if (!Array.isArray(arr)) this.set(key, [value]);
    else { arr.push(value); this.touch(); }
    return value;
  }

  /** Devuelve (creando si hace falta) el registro de un usuario. */
  user(jid) {
    const id = String(jid);
    let u = this.data.users[id];
    if (!u) {
      u = {
        name: '', xp: 0, level: 1, coins: 0, bank: 0, warns: 0,
        premium: false, banned: false, lastDaily: 0, lastWork: 0,
        lastSeen: 0, commands: 0, afk: null, marry: null, bg: null
      };
      this.data.users[id] = u;
      this.touch();
    }
    return u;
  }

  /** Devuelve (creando si hace falta) el registro de un grupo. */
  group(jid) {
    const id = String(jid);
    let g = this.data.groups[id];
    if (!g) {
      g = {
        name: '', welcome: null, goodbye: null, antiLink: null,
        antiSpam: null, nsfw: false, muted: false, rules: '',
        warns: {}, exp: 0, members: 0, primary: false, createdAt: Date.now()
      };
      this.data.groups[id] = g;
      this.touch();
    }
    return g;
  }

  chat(jid) {
    const id = String(jid);
    let c = this.data.chats[id];
    if (!c) {
      c = { stickers: {}, lastCmd: '', lastCmdAt: 0, muted: false, firstSeen: Date.now() };
      this.data.chats[id] = c;
      this.touch();
    }
    return c;
  }

  /** ¿Hemos hablado antes en este chat? (para el modo «solo conocidos») */
  known(jid) {
    return Boolean(this.data.chats[String(jid)]?.firstSeen);
  }

  /** Configuración global del bot (lectura/escritura corta). */
  get bot() { return this.data.bot; }

  /** Marca cambios pendientes y programa el guardado. */
  touch() {
    this.dirty = true;
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.save();
    }, 1200);
    this.timer.unref?.();
  }

  save() {
    if (!this.dirty) return false;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
      fs.renameSync(tmp, this.file);
      this.dirty = false;
      return true;
    } catch (e) {
      console.error('[db] no se pudo guardar:', e.message);
      return false;
    }
  }

  forceSave() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    return this.save();
  }

  /** Copia de seguridad manual (comando .backup) */
  backup() {
    this.forceSave();
    const dir = path.join(path.dirname(this.file), 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, `db-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    fs.copyFileSync(this.file, dest);
    // conserva solo las últimas 10
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort();
    while (files.length > 10) fs.unlinkSync(path.join(dir, files.shift()));
    return dest;
  }

  stats() {
    const d = this.data;
    return {
      users: Object.keys(d.users).length,
      groups: Object.keys(d.groups).length,
      chats: Object.keys(d.chats).length,
      messages: d.stats?.messages || 0,
      commandsTotal: d.stats?.commandsTotal || 0,
      startedAt: d.stats?.startedAt || Date.now()
    };
  }
}

export const db = new Database();

// Configuración por defecto accesible desde cualquier parte (incl. simulador de pruebas)
try {
  const { defaults } = await import('../config.js');
  globalThis.__ZYKRON_DEFAULTS__ = { defaults };
} catch { /* opcional */ }
export default db;

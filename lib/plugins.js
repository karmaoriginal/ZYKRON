/**
 * Registro y carga automática de plugins.
 *
 * Cada archivo en /plugins exporta por defecto uno o varios comandos:
 *
 *   export default {
 *     name: 'ping',
 *     alias: ['p'],                 // opcional
 *     category: 'info',             // categoría del menú
 *     description: 'Mide la latencia',
 *     usage: 'ping',                // opcional
 *     examples: ['ping'],           // opcional
 *     owner: false,                 // solo dueño
 *     admin: false,                 // solo admins de grupo
 *     group: false,                 // solo en grupos
 *     private: false,               // solo en privado
 *     hidden: false,                // no aparece en el menú
 *     noPrefix: false,              // se ejecuta sin prefijo
 *     cooldown: 0,                  // segundos
 *     execute: async (ctx) => { ... }
 *   }
 *
 * También sirve exportar un array con varios comandos.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../config.js';
import { logger } from './logger.js';

const PLUGINS_DIR = path.join(ROOT, 'plugins');

export class PluginRegistry {
  constructor() {
    /** @type {Map<string, object>} nombre/comando → plugin */
    this.byName = new Map();
    /** @type {object[]} */
    this.list = [];
    /** @type {object[]} */
    this.errors = [];
    /** @type {object[]} hooks listener */
    this.listeners = [];
  }

  /**
   * Registra un comando. Valida lo mínimo para que un plugin roto no
   * tumbe el bot.
   */
  add(plugin, file = '') {
    if (!plugin || typeof plugin !== 'object') return null;
    const name = String(plugin.name || '').toLowerCase().trim();
    if (!name) { this.errors.push({ file, error: 'sin nombre' }); return null; }
    if (typeof plugin.execute !== 'function') {
      this.errors.push({ file, error: `"${name}" no tiene función execute` });
      return null;
    }
    const p = {
      category: 'general',
      description: '',
      alias: [],
      examples: [],
      usage: name,
      emoji: '',
      cooldown: 0,
      owner: false,
      admin: false,
      group: false,
      private: false,
      enabled: true,
      hidden: false,
      file,
      ...plugin,
      name
    };
    p.alias = (Array.isArray(p.alias) ? p.alias : String(p.alias || '').split(/[,\s]+/))
      .map(a => String(a).toLowerCase().trim()).filter(Boolean);

    if (this.byName.has(name)) {
      logger.debug(`plugin duplicado: ${name} (${file})`);
    }
    this.byName.set(name, p);
    for (const a of p.alias) {
      if (!this.byName.has(a)) this.byName.set(a, p);
      else logger.debug(`alias duplicado: ${a}`);
    }
    if (!this.list.includes(p)) this.list.push(p);
    return p;
  }

  /** Registra un listener de eventos (plugins con `events`). */
  addListener(l) {
    if (l && typeof l.run === 'function') this.listeners.push(l);
  }

  get(name) { return this.byName.get(String(name || '').toLowerCase()); }

  has(name) { return this.byName.has(String(name || '').toLowerCase()); }

  /** Todos los comandos únicos (sin alias). */
  all() { return this.list; }

  byCategory() {
    const map = new Map();
    for (const p of this.list) {
      if (!map.has(p.category)) map.set(p.category, []);
      map.get(p.category).push(p);
    }
    return map;
  }

  /** Carga todos los archivos .js de /plugins. */
  async loadAll() {
    this.list.length = 0;
    this.byName.clear();
    this.errors.length = 0;
    this.listeners.length = 0;

    if (!fs.existsSync(PLUGINS_DIR)) {
      logger.warn('No existe la carpeta /plugins');
      return this;
    }
    const files = fs.readdirSync(PLUGINS_DIR).filter(f => f.endsWith('.js')).sort();
    let count = 0;
    const started = Date.now();

    for (const file of files) {
      const full = path.join(PLUGINS_DIR, file);
      try {
        const mod = await import(`${pathToFileURL(full).href}?v=${Date.now()}`);
        const exp = mod.default ?? mod.command ?? mod.plugin;
        const entries = Array.isArray(exp) ? exp : [exp];
        let added = 0;
        for (const e of entries) {
          if (!e) continue;
          if (typeof e.run === 'function' && !e.execute && e.event) {
            this.addListener({ ...e, file });
            added++;
            continue;
          }
          const plugin = this.add(e, file);
          if (plugin) added++;
        }
        if (!added) this.errors.push({ file, error: 'no exporta comandos válidos' });
        count += added;
        // Hooks opcionales del módulo (se ejecutan al cargar)
        if (typeof mod.init === 'function') {
          try { await mod.init(this); } catch (e) { this.errors.push({ file, error: `init: ${e.message}` }); }
        }
      } catch (err) {
        this.errors.push({ file, error: err.message });
        logger.error(`plugin ${file}: ${err.message}`);
      }
    }
    const ms = Date.now() - started;
    logger.success(`${count} comandos cargados de ${files.length} archivos en ${ms} ms`);
    if (this.errors.length) logger.warn(`${this.errors.length} archivo(s) con problemas: ${this.errors.map(e => e.file).join(', ')}`);
    return this;
  }

  /** Recarga en caliente (comando .reload) */
  async reload() {
    return this.loadAll();
  }
}

export const registry = new PluginRegistry();

export default registry;

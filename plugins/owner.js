/**
 * 👑 OWNER — comandos de administración del bot
 */

import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { bot, paths, prefixes, ROOT } from '../config.js';
import { db } from '../lib/database.js';
import { registry } from '../lib/plugins.js';
import * as M from '../lib/messages.js';
import { logger } from '../lib/logger.js';
import { getTarget, freeText } from '../lib/target.js';
import { formatBytes, formatNumber, formatUptime, numberFromJid, delay, toJid } from '../lib/utils.js';
import { cleanTmp } from '../lib/media.js';
import { signalStats } from '../lib/silence.js';
import {
  shieldReport, shieldConfig, shieldConfigCurrent, canSend, markSent, isKnownChat,
  canDoAction, setShieldLevel, quietMinutesLeft, setGroupMode
} from '../lib/shield.js';

const err = t => `❌ ${t}`;
const ok = t => `✅ ${t}`;
/** nota pequeña al pie */
const foot = t => `_${t}_`;

export default [
  {
    name: 'reload',
    alias: ['recargar', 'restart-cmd'],
    category: 'owner',
    owner: true,
    description: 'Recarga todos los comandos sin reiniciar el bot',
    execute: async (ctx) => {
      const before = registry.all().length;
      await registry.reload();
      const after = registry.all().length;
      await ctx.reply(ok(`Comandos recargados.\n│ Antes: *${before}*\n│ Ahora: *${after}*${registry.errors.length ? `\n│ ⚠️ Errores: ${registry.errors.map(e => e.file).join(', ')}` : ''}`));
    }
  },
  {
    name: 'plugins',
    alias: ['comandosinfo', 'listaplugins'],
    category: 'owner',
    owner: true,
    description: 'Lista el estado de los archivos de comandos',
    execute: async (ctx) => {
      const files = fs.readdirSync(path.join(ROOT, 'plugins')).filter(f => f.endsWith('.js'));
      const groups = registry.byCategory();
      const lines = files.map(f => {
        const count = registry.all().filter(p => p.file === f).length;
        const error = registry.errors.find(e => e.file === f);
        return `│ ${error ? '❌' : '✅'} ${f} — *${count}*`;
      });
      await ctx.reply(`🧩 *PLUGINS CARGADOS*\n╭${'─'.repeat(28)}╮\n${lines.join('\n')}\n╰${'─'.repeat(28)}╯\n│ 📦 Categorías: *${groups.size}*\n│ 🧮 Total: *${registry.all().length}*`);
    }
  },
  {
    name: 'disable',
    alias: ['desactivar'],
    category: 'owner',
    owner: true,
    description: 'Desactiva un comando del bot',
    usage: 'disable sticker',
    execute: async (ctx) => {
      const name = (ctx.args[0] || '').toLowerCase();
      const plugin = registry.get(name);
      if (!plugin) return ctx.reply(err(`Ese comando no existe.`));
      plugin.enabled = false;
      db.set(`bot.plugins.${plugin.name}`, false);
      await ctx.reply(ok(`Comando *${plugin.name}* desactivado.`));
    }
  },
  {
    name: 'enable',
    alias: ['activar'],
    category: 'owner',
    owner: true,
    description: 'Reactiva un comando desactivado',
    usage: 'enable sticker',
    execute: async (ctx) => {
      const name = (ctx.args[0] || '').toLowerCase();
      const plugin = registry.get(name);
      if (!plugin) return ctx.reply(err('Ese comando no existe.'));
      plugin.enabled = true;
      db.set(`bot.plugins.${plugin.name}`, true);
      await ctx.reply(ok(`Comando *${plugin.name}* activado.`));
    }
  },
  {
    name: 'addowner',
    alias: ['nuevoowner', 'adddono'],
    category: 'owner',
    owner: true,
    description: 'Da permisos de dueño a un número',
    usage: 'addowner @usuario',
    execute: async (ctx) => {
      const target = getTarget(ctx);
      if (!target) return ctx.reply(err('Menciona a quien será owner.'));
      const list = db.get('bot.owners', []);
      if (list.includes(target.number)) return ctx.reply('ℹ️ Ya es owner.');
      list.push(target.number);
      db.set('bot.owners', list);
      await ctx.reply(ok(`@${target.number} ahora es *owner* del bot. 👑`), { mentions: [target.jid] });
    }
  },
  {
    name: 'delowner',
    alias: ['quitarowner', 'deldono'],
    category: 'owner',
    owner: true,
    description: 'Quita los permisos de dueño a un número',
    execute: async (ctx) => {
      const target = getTarget(ctx);
      if (!target) return ctx.reply(err('Menciona a quién quitar.'));
      const list = db.get('bot.owners', []).filter(n => n !== target.number);
      db.set('bot.owners', list);
      await ctx.reply(ok(`@${target.number} ya no es owner.`), { mentions: [target.jid] });
    }
  },
  {
    name: 'owners',
    alias: ['listowners', 'donos'],
    category: 'owner',
    description: 'Lista los dueños del bot',
    execute: async (ctx) => {
      const list = db.get('bot.owners', []);
      const creator = numberFromJid(ctx.sock.wa?.user?.id || '');
      await ctx.reply(`👑 *DUEÑOS DE ${bot.name}*\n│ 1. *${bot.creator}* (creador)\n${list.map((n, i) => `│ ${i + 2}. +${n}`).join('\n')}\n\n> Bot: +${creator}`);
    }
  },
  {
    name: 'setprefix',
    alias: ['prefijo'],
    category: 'owner',
    owner: true,
    description: 'Cambia el prefijo de los comandos',
    usage: 'setprefix !',
    execute: async (ctx) => {
      const p = (ctx.args[0] || '').trim();
      if (!p || p.length > 3) return ctx.reply(err(`Prefijo actual: *${prefixes.join(' ')}*\n\nUso: *${ctx.prefix}setprefix !*`));
      db.set('bot.prefix', p);
      if (!prefixes.includes(p)) prefixes.unshift(p);
      await ctx.reply(ok(`Prefijo cambiado a *${p}*.\n> Los demás prefijos siguen funcionando: ${prefixes.join(' ')}`));
    }
  },
  {
    name: 'setcooldown',
    alias: ['cooldown'],
    category: 'owner',
    owner: true,
    description: 'Segundos mínimos entre comandos por chat',
    usage: 'setcooldown 3',
    execute: async (ctx) => {
      const n = Math.min(60, Math.max(0, Number(ctx.args[0]) || 0));
      db.set('bot.cooldown', n);
      await ctx.reply(ok(`Cooldown global: *${n} s*${n ? '' : ' (desactivado)'}`));
    }
  },
  {
    name: 'backup',
    alias: ['respaldar', 'copiaseguridad'],
    category: 'owner',
    owner: true,
    description: 'Crea una copia de seguridad de la base de datos',
    execute: async (ctx) => {
      const file = db.backup();
      const data = fs.readFileSync(file);
      await M.sendDocument(ctx.sock, ctx.chat, data, 'application/json', path.basename(file), '💾 Copia de seguridad de la base de datos', { quoted: ctx.waMessage });
    }
  },
  {
    name: 'resetdb',
    alias: ['limpiar', 'borrardb'],
    category: 'owner',
    owner: true,
    description: 'Borra estadísticas antiguas (mantiene usuarios)',
    usage: 'resetdb confirmar',
    execute: async (ctx) => {
      if (ctx.args[0] !== 'confirmar') return ctx.reply(`⚠️ Esto borra estadísticas de uso y el ranking de comandos.\nEscribe *${ctx.prefix}resetdb confirmar*`);
      db.set('stats.commands', {});
      db.set('stats.commandsTotal', 0);
      db.forceSave();
      await ctx.reply(ok('Estadísticas reiniciadas.'));
    }
  },
  {
    name: 'dinero',
    alias: ['coins-dar', 'setcoins'],
    category: 'owner',
    owner: true,
    hidden: true,
    description: 'Asigna monedas a un usuario',
    usage: 'dinero @usuario 1000',
    execute: async (ctx) => {
      const target = getTarget(ctx);
      const n = Number((ctx.args.find(a => /^\d+$/.test(a)) || 0));
      if (!target || !n) return ctx.reply(err('Uso: *.dinero @usuario 1000*'));
      const u = db.user(target.jid);
      u.coins = (u.coins || 0) + n;
      db.touch();
      await ctx.reply(ok(`Se añadieron *${formatNumber(n)}* monedas a @${target.number}.`), { mentions: [target.jid] });
    }
  },
  {
    name: 'setbio',
    alias: ['biobot'],
    category: 'owner',
    owner: true,
    description: 'Cambia el estado de WhatsApp del bot',
    usage: 'setbio Disponible 24/7 👑',
    execute: async (ctx) => {
      const text = ctx.text?.trim();
      if (!text) return ctx.reply(err('Escribe el estado.'));
      await ctx.wa.updateProfileStatus(text.slice(0, 139));
      await ctx.reply(ok('Estado actualizado.'));
    }
  },
  {
    name: 'join',
    alias: ['unirme'],
    category: 'owner',
    owner: true,
    description: 'Hace que el bot entre a un grupo por enlace',
    usage: 'join https://chat.whatsapp.com/XXXX',
    execute: async (ctx) => {
      const link = (ctx.text || '').match(/chat\.whatsapp\.com\/([A-Za-z0-9]+)/)?.[1];
      if (!link) return ctx.reply(err('Pásame un enlace de invitación de grupo.'));
      const veto = canDoAction('invitacion');
      if (!veto.ok) return ctx.reply(err(veto.reason));
      const jid = await ctx.wa.groupAcceptInvite(link);
      await ctx.reply(jid ? ok(`Entré al grupo.\n│ 🆔 ${jid}`) : err('No pude unirme (enlace inválido o expirado).'));
    }
  },
  {
    name: 'broadcast',
    alias: ['difundir', 'anunciar'],
    category: 'owner',
    owner: true,
    description: 'Envía un mensaje a todos los chats del bot (con pausas anti-baneo)',
    usage: 'broadcast Mensaje',
    execute: async (ctx) => {
      const text = ctx.text?.trim();
      if (!text) return ctx.reply(err('Escribe el mensaje a difundir.'));

      /* 🛡️ Difundir es la acción que MÁS restricciones genera: viene bloqueada.
         Se activa conscientemente con .seguridad difusion on. */
      const veto = canDoAction('difusion');
      if (!veto.ok) return ctx.reply(err(veto.reason));

      /* Reglas:
         • solo a quien ya nos escribió (nunca a desconocidos)
         • máximo 20 chats por hora (configurable con .seguridad)
         • pausa aleatoria de 3-7 s entre chats
         • se detiene sola si WhatsApp empieza a rechazar */
      const cfg = shieldConfigCurrent();
      const chats = [...new Set([...Object.keys(db.data.users), ...Object.keys(db.data.groups)])]
        .filter(c => isKnownChat(c));
      if (!chats.length) return ctx.reply(err('Todavía no tengo chats conocidos. Espera a que la gente me escriba.'));

      const limite = Math.min(cfg.maxChatsPorHora, chats.length);
      const lista = chats.slice(0, limite);
      await ctx.reply(`📢 Enviando a *${lista.length}* chats con pausas de 3-7 s…\n${foot('si WhatsApp rechaza, me detengo solo')}`);

      let sent = 0;
      let blocked = 0;
      let failures = 0;
      for (const c of lista) {
        const verdict = canSend(c, text);
        if (!verdict.ok) { blocked++; continue; }
        try {
          await ctx.wa.sendMessage(c, { text: `📢 *AVISO DE ${bot.name}*\n\n${text}\n\n> ${bot.emoji} by ${bot.creator}` });
          markSent(c, text);
          sent++;
        } catch (e) {
          failures++;
          if (/403|forbidden|restrict/i.test(e.message)) {
            shieldConfig({ enPausa: true });
            return ctx.reply(err(`WhatsApp rechazó el envío (posible restricción).\nDifusión detenida en *${sent}/${lista.length}*.\nRevisa con *${ctx.prefix}seguridad*`));
          }
        }
        await delay(3000 + Math.floor(Math.random() * 4000));
      }
      const extra = blocked ? `\n│ 🛡️ Omitidos por el escudo: *${blocked}*` : '';
      const fail = failures ? `\n│ ⚠️ Fallos de envío: *${failures}*` : '';
      await ctx.reply(ok(`Difusión terminada.\n│ ✅ Enviados: *${sent}*\n│ 📋 Total: *${lista.length}*${extra}${fail}`));
    }
  },
  {
    name: 'eval',
    alias: ['ejecutar'],
    category: 'owner',
    owner: true,
    hidden: true,
    description: 'Ejecuta JavaScript (solo creador)',
    usage: 'eval 1+1',
    execute: async (ctx) => {
      if (!ctx.isCreator) return ctx.reply(err('Solo el creador puede usar esto.'));
      const code = ctx.text?.trim();
      if (!code) return ctx.reply(err('Escribe el código.'));
      try {
        // eslint-disable-next-line no-new-func
        const result = await Function(`"use strict";return (async()=>{${code.includes('return') ? code : `return (${code})`}})()`)();
        const out = typeof result === 'object' ? JSON.stringify(result, null, 2) : String(result);
        await ctx.reply(`💻 *EVAL*\n\n\`\`\`${out.slice(0, 3000)}\`\`\``);
      } catch (e) {
        await ctx.reply(err(`Error: ${e.message}`));
      }
    }
  },
  {
    name: 'shell',
    alias: ['termux', 'exec'],
    category: 'owner',
    owner: true,
    hidden: true,
    description: 'Ejecuta un comando del sistema (solo creador)',
    usage: 'shell ls',
    execute: async (ctx) => {
      if (!ctx.isCreator) return ctx.reply(err('Solo el creador puede usar esto.'));
      const cmd = ctx.text?.trim();
      if (!cmd) return ctx.reply(err('Escribe el comando.'));
      exec(cmd, { timeout: 20_000, maxBuffer: 1024 * 1024 }, async (error, stdout, stderr) => {
        const out = (stdout || '') + (stderr || '') || (error ? error.message : 'sin salida');
        await ctx.reply(`🖥️ *SHELL*\n\`$ ${cmd}\`\n\n\`\`\`${out.slice(0, 2800)}\`\`\``);
      });
    }
  },
  {
    name: 'logs',
    alias: ['registro'],
    category: 'owner',
    owner: true,
    description: 'Muestra los últimos eventos del bot',
    execute: async (ctx) => {
      const logs = logger.recent(25).map(l => `${new Date(l.t).toLocaleTimeString('es-MX')} ${l.msg}`).join('\n');
      await ctx.reply(`📜 *ÚLTIMOS EVENTOS*\n\n\`\`\`${logs || 'sin registros'}\`\`\``);
    }
  },
  {
    name: 'stats',
    alias: ['estadisticas', 'metrics'],
    category: 'owner',
    owner: true,
    description: 'Estadísticas de uso del bot',
    execute: async (ctx) => {
      const s = db.stats();
      const top = Object.entries(db.data.stats.commands || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
      const mem = process.memoryUsage();
      await ctx.reply(`📊 *ESTADÍSTICAS DE ${bot.name}*\n╭${'─'.repeat(26)}╮\n│ 👥 Usuarios: *${s.users}*\n│ 👨‍👩‍👧 Grupos: *${s.groups}*\n│ 💬 Chats: *${s.chats}*\n│ ✉️ Mensajes: *${formatNumber(s.messages)}*\n│ ⌨️ Comandos: *${formatNumber(s.commandsTotal)}*\n│ ⏱️ Uptime: *${formatUptime(ctx.sock.uptime())}*\n│ 🧠 RAM: *${(mem.rss / 1024 / 1024).toFixed(1)} MB*\n╰${'─'.repeat(26)}╯\n⭐ *TOP COMANDOS*\n${top.map(([n, c], i) => `│ ${i + 1}. ${n} — *${formatNumber(c)}*`).join('\n') || '│ sin datos'}`);
    }
  },
  {
    name: 'clean',
    alias: ['limpiartmp', 'limpieza'],
    category: 'owner',
    owner: true,
    description: 'Limpia archivos temporales',
    execute: async (ctx) => {
      cleanTmp();
      let size = 0;
      try {
        for (const f of fs.readdirSync(paths.tmp)) {
          try { size += fs.statSync(path.join(paths.tmp, f)).size; } catch { /* */ }
        }
      } catch { /* */ }
      await ctx.reply(ok(`Temporales limpiados.\n│ 📁 Restante: *${formatBytes(size)}*`));
    }
  },
  {
    name: 'restart',
    alias: ['reiniciar'],
    category: 'owner',
    owner: true,
    description: 'Reinicia el proceso del bot',
    usage: 'restart confirmar',
    execute: async (ctx) => {
      if (ctx.args[0] !== 'confirmar') return ctx.reply(`⚠️ Esto reinicia el bot.\nEscribe *${ctx.prefix}restart confirmar*`);
      await ctx.reply('🔄 Reiniciando…');
      db.forceSave();
      await delay(800);
      process.exit(0); // el gestor (nodemon/pm2/termux) lo vuelve a levantar
    }
  },
  {
    name: 'reconectar',
    alias: ['reconnect', 'reconexion'],
    category: 'owner',
    owner: true,
    description: 'Reconecta el socket de WhatsApp sin cerrar Termux',
    execute: async (ctx) => {
      const client = globalThis.__ZYKRON__;
      if (!client) return ctx.reply(err('No encuentro el cliente. En la terminal usa: npm run reset'));
      await ctx.reply(`🔄 Reconectando (sin borrar la sesión)…\n${foot('si todo va bien, vuelvo a responder en unos segundos')}`);
      await delay(600);
      try {
        client.retries = 0;
        client.loggedOutStreak = 0;
        await client.start();
        await delay(2500);
        if (client.connected) {
          await ctx.reply(ok(`Conectado otra vez como *${numberFromJid(client.wa?.user?.id)}*`));
        }
      } catch (e) {
        await ctx.reply(err(`No pude reconectar: ${e.message}\nUsa *${ctx.prefix}sesion* para ver el estado.`));
      }
    }
  },
  {
    name: 'seguridad',
    alias: ['shield', 'antiban', 'limites', 'antirestriccion'],
    category: 'owner',
    owner: true,
    description: 'Escudo anti-restricción: nivel, límites, difusiones, silencio, confianza',
    usage: 'seguridad | seguridad estricto|normal|relajado | seguridad difusion on | seguridad silencio 23 7',
    examples: ['seguridad', 'seguridad estricto', 'seguridad difusion on', 'seguridad confianza 5216671234567'],
    execute: async (ctx) => {
      const r = shieldReport();
      const [k, v] = [String(ctx.args[0] || '').toLowerCase(), ctx.args[1]];
      const onOff = t => /^(on|si|sí|1|true|activar|activado)$/i.test(t || '');
      const line = (a, b) => `│ ${a}: *${b}*`;

      /* ── 🎯 Modo grupo (el caso más común) ── */
      if (k === 'grupo' || k === 'grupos-modo' || k === 'modogrupo') {
        const off = /^(off|no|0|false|desactivar)$/i.test(v || '');
        if (!v) {
          const enGrupo = (r.modo || 'libre') === 'grupo';
          return ctx.reply(`🎯 *MODO GRUPO*\n\n│ Estado: *${enGrupo ? 'activado ✅' : 'desactivado'}*\n\nCuándo usarlo: el bot vive en *uno o varios grupos* y no debe atender privados.\n\nQué aplica:\n│ 🔒 Nivel estricto (20/min, 15 chats/h)\n│ 👥 Ignora privados de desconocidos\n│ 🙊 No habla primero en un grupo hasta llevar 2 días\n│ 🚫 Difusiones, estados, crear grupos e invitaciones: bloqueados\n│ 📣 Máx 50 menciones por mensaje\n│ 😴 Silencio sólo en privados (en el grupo sí responde)\n\nActivar: *${ctx.prefix}seguridad grupo on*\nDesactivar: *${ctx.prefix}seguridad grupo off*`);
        }
        const nuevo = setGroupMode(!off);
        return ctx.reply(ok(off
          ? `Modo grupo *desactivado*. El bot vuelve a atender privados (más riesgo).`
          : `🎯 *Modo grupo activado*\n│ Limitador: *${nuevo.maxPorMinuto}/min*\n│ Privados de desconocidos: *ignorados*\n│ Grupos nuevos: *no habla primero 2 días*\n│ Difusiones/estados/grupos/invitaciones: *bloqueados*`));
      }

      /* ── Nivel global ── */
      if (k === 'nivel' || k === 'estricto' || k === 'normal' || k === 'relajado') {
        const pedido = k === 'nivel' ? String(ctx.args[1] || '').toLowerCase() : k;
        if (!pedido) return ctx.reply(err(`Niveles: *estricto* (recomendado), *normal*, *relajado*.\nUso: *${ctx.prefix}seguridad nivel estricto*`));
        const nuevo = setShieldLevel(pedido);
        if (!nuevo) return ctx.reply(err(`Nivel desconocido. Usa *estricto*, *normal* o *relajado*.`));
        return ctx.reply(ok(`Nivel *${nuevo.nivel}* aplicado.\n│ Límite: *${nuevo.maxPorMinuto}/min*\n│ Pausa: *${nuevo.pausaMs} ms*\n│ Chats/hora: *${nuevo.maxChatsPorHora}*\n│ Calentamiento: *${nuevo.calentamientoHoras} h*`));
      }

      /* ── Acciones de alto riesgo ── */
      const acciones = {
        difusion: 'permitirDifusion', broadcast: 'permitirDifusion',
        estados: 'permitirEstados', estado: 'permitirEstados',
        grupos: 'permitirCrearGrupos', creargrupos: 'permitirCrearGrupos',
        invitaciones: 'permitirInvitaciones', invitacion: 'permitirInvitaciones'
      };
      if (acciones[k]) {
        const on = onOff(v);
        shieldConfig({ [acciones[k]]: on });
        const nombre = { permitirDifusion: 'difusiones', permitirEstados: 'estados', permitirCrearGrupos: 'crear grupos', permitirInvitaciones: 'aceptar invitaciones' }[acciones[k]];
        return ctx.reply(ok(on
          ? `${nombre}: *activado*. Úsalo con cabeza: es de las cosas que más restricciones generan.`
          : `${nombre}: *bloqueado*. Esta es la opción segura.`));
      }

      if (k === 'auto') {
        const on = onOff(v);
        shieldConfig({ enPausa: !on });
        return ctx.reply(ok(on
          ? 'Reanudando envíos. Mantén el modo *solo conocidos* hasta que la cuenta esté estable.'
          : 'Envíos en pausa: el bot no mandará nada hasta que uses *.seguridad auto on*.'));
      }
      if (k === 'max') {
        const n = Math.max(5, Math.min(120, Number(v) || 0));
        if (!Number(v)) return ctx.reply(err(`Uso: *${ctx.prefix}seguridad max 30*`));
        shieldConfig({ maxPorMinuto: n });
        return ctx.reply(ok(`Límite: *${n}* mensajes por minuto (${Math.round(n * 0.6)} durante el calentamiento).`));
      }
      if (k === 'pausa') {
        const ms = Math.max(0, Math.min(10_000, Number(v) || 0));
        shieldConfig({ pausaMs: ms });
        return ctx.reply(ok(`Pausa entre mensajes: *${ms} ms*.`));
      }
      if (k === 'conocidos') {
        const on = onOff(v);
        shieldConfig({ soloConocidos: on });
        return ctx.reply(ok(on
          ? 'Modo *solo conocidos* activo: solo respondo a quien ya me escribió (y a grupos).'
          : 'Modo *abierto*: respondo a cualquiera (riesgo de restricción más alto).'));
      }
      if (k === 'silencio') {
        if (onOff(v)) {
          shieldConfig({ horarioSilencio: { desde: null, hasta: null } });
          return ctx.reply(ok('Horario de silencio *desactivado*. No recomendado: escribir de madrugada es señal de spam.'));
        }
        if (/^(off|no|0|false|desactivar)$/i.test(v || '')) {
          shieldConfig({ horarioSilencio: { desde: null, hasta: null } });
          return ctx.reply(ok('Horario de silencio *desactivado*.'));
        }
        const desde = Number(ctx.args[1]);
        const hasta = Number(ctx.args[2]);
        if (!Number.isInteger(desde) || !Number.isInteger(hasta) || desde < 0 || desde > 23 || hasta < 0 || hasta > 23) {
          const q = quietMinutesLeft();
          return ctx.reply(err(`Uso: *${ctx.prefix}seguridad silencio 23 7* (desde las 23:00 hasta las 7:00)\nDesactivar: *${ctx.prefix}seguridad silencio off*${q ? `\n\nAhora mismo faltan ~${q} min de silencio.` : ''}`));
        }
        shieldConfig({ horarioSilencio: { desde, hasta } });
        return ctx.reply(ok(`Horario de silencio: de *${desde}:00* a *${hasta}:00*. En ese rango no envío nada salvo a los dueños.`));
      }
      if (k === 'kick' || k === 'kickall') {
        const n = Math.max(1, Math.min(50, Number(v) || 0));
        if (!Number(v)) return ctx.reply(err(`Uso: *${ctx.prefix}seguridad kick 5*`));
        shieldConfig({ maxKickPorComando: n });
        return ctx.reply(ok(`Máximo de expulsiones por comando: *${n}*.`));
      }
      if (k === 'menciones' || k === 'tag') {
        const n = Math.max(5, Math.min(1000, Number(v) || 0));
        if (!Number(v)) return ctx.reply(err(`Uso: *${ctx.prefix}seguridad menciones 50*`));
        shieldConfig({ maxMenciones: n });
        return ctx.reply(ok(`Máximo de personas mencionadas de golpe: *${n}*.`));
      }
      if (k === 'nuevos') {
        const n = Math.max(0, Math.min(100, Number(v) || 0));
        if (!Number(v)) return ctx.reply(err(`Uso: *${ctx.prefix}seguridad nuevos 5* (0 = sin límite)`));
        shieldConfig({ maxNuevosPorDia: n });
        return ctx.reply(ok(n ? `Máximo de números *nuevos* por día: *${n}*.` : 'Sin límite de números nuevos por día ⚠️'));
      }
      if (k === 'verificar') {
        const on = onOff(v);
        shieldConfig({ verificarExistencia: on });
        return ctx.reply(ok(on
          ? 'Verificación de números *activada*: no escribo a números que no tienen WhatsApp.'
          : 'Verificación *desactivada* ⚠️ (puedes escribir a números inexistentes: riesgo de restricción).'));
      }
      if (k === 'llamadas') {
        const on = onOff(v);
        shieldConfig({ respuestaALlamadas: on });
        return ctx.reply(ok(on
          ? 'Responderé a las llamadas con un mensaje (solo a chats que ya me escribieron).'
          : 'Las llamadas se rechazan en silencio (más seguro).'));
      }

      /* ── Listas de bloqueo / confianza ── */
      if (k === 'bloquear' || k === 'desbloquear' || k === 'confianza' || k === 'desconfianza') {
        /* Acepta número escrito o responde/menciona a alguien */
        const escrito = [ctx.args[1], ctx.args[2]].map(a => String(a || '').replace(/\D/g, '')).find(n => n.length >= 7);
        const objetivo = escrito || getTarget(ctx)?.number || '';
        const num = numberFromJid(String(objetivo || ''));
        if (!num || num.length < 7) return ctx.reply(err(`Uso: *${ctx.prefix}seguridad bloquear 5216671234567*\n( o responde a un mensaje con el comando )`));
        const cur = (arr) => [...new Set((db.data.bot?.seguridad?.[arr] || []).map(String))];
        if (k === 'bloquear') {
          shieldConfig({ bloqueados: [...cur('bloqueados'), num] });
          return ctx.reply(ok(`🚫 *${num}* nunca recibirá mensajes del bot.`));
        }
        if (k === 'desbloquear') {
          shieldConfig({ bloqueados: cur('bloqueados').filter(n => n !== num) });
          return ctx.reply(ok(`✅ *${num}* quitado de la lista de bloqueo.`));
        }
        if (k === 'confianza') {
          shieldConfig({ confianza: [...cur('confianza'), num] });
          return ctx.reply(ok(`⭐ *${num}* es de confianza: no le aplico los límites de volumen ni el silencio.`));
        }
        shieldConfig({ confianza: cur('confianza').filter(n => n !== num) });
        return ctx.reply(ok(`*${num}* ya no está en la lista de confianza.`));
      }

      /* ── Reporte ── */
      const motivos = Object.entries(r.motivos).slice(0, 4).map(([m, n]) => `│ • ${n}× ${m}`);
      const flag = (v2, txt) => (v2 === true ? `✅ ${txt}` : `🔒 ${txt}`);
      await ctx.reply(`🛡️ *ESCUDO ANTI-RESTRICCIÓN*

╭${'─'.repeat(30)}╮
${line('Nivel', r.nivel)}
${line('Estado', r.enPausa ? 'EN PAUSA ⏸️' : 'protegiendo ✅')}
${line('Solo conocidos', r.soloConocidos ? 'sí (recomendado)' : 'no ⚠️')}
${line('Límite', `${r.limiteEfectivo}/min${r.enfriando ? ' (enfriamiento)' : r.calentando ? ' (calentamiento)' : ''}`)}
${line('Por hora', `${r.enviadosUltimaHora}/${r.maxPorHora}`)}
${line('Pausa entre envíos', `${r.pausaMs} ms + variación`)}
${line('Chats por hora', r.maxChatsPorHora)}
${line('Mismo texto', `máx ${r.maxRepetidos}/hora`)}
${line('Números nuevos/día', `${r.nuevosHoy}/${r.maxNuevosPorDia || '∞'}`)}
${line('Silencio', r.enSilencio ? '😴 ahora' : `${r.horarioSilencio?.desde ?? '—'}–${r.horarioSilencio?.hasta ?? '—'} h`)}
╰${'─'.repeat(30)}╯
🔐 *ACCIONES DE RIESGO*
│ ${flag(r.permitirDifusion, 'Difusiones')}
│ ${flag(r.permitirEstados, 'Estados/historias')}
│ ${flag(r.permitirCrearGrupos, 'Crear grupos')}
│ ${flag(r.permitirInvitaciones, 'Aceptar invitaciones')}
│ ${flag(r.verificarExistencia, 'Verificar que el número existe')}
│ ${flag(r.respuestaALlamadas, 'Responder llamadas con mensaje')}
│ 🚫 Bloqueados: *${(r.bloqueados || []).length}*  ⭐ Confianza: *${(r.confianza || []).length}*
📊 *AHORA*
${line('Enviados (últ. min)', `${r.enviadosUltimoMinuto}/${r.limiteEfectivo}`)}
${line('Chats (últ. hora)', r.chatsUltimaHora)}
${line('Bloqueados por el escudo', r.bloqueados)}
${motivos.length ? `\n${motivos.join('\n')}` : ''}

${foot(`Nivel: *${ctx.prefix}seguridad estricto* · Difusiones: *${ctx.prefix}seguridad difusion on* · Bloquear: *${ctx.prefix}seguridad bloquear 5216671234567*`)}`);
    }
  },
  {
    name: 'sesion',
    alias: ['session', 'estadoconexion'],
    category: 'owner',
    owner: true,
    description: 'Estado de la sesión de WhatsApp y mensajes perdidos (Bad MAC)',
    execute: async (ctx) => {
      const client = globalThis.__ZYKRON__;
      const st = signalStats();
      const age = client?.credsAgeMs?.() ?? Infinity;

      const fmtAge = ms => {
        if (!Number.isFinite(ms)) return 'desconocida';
        const s = Math.max(0, Math.floor(ms / 1000));
        if (s < 60) return `hace ${s} s`;
        if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
        if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
        return `hace ${Math.floor(s / 86400)} días`;
      };

      let files = 0;
      let hasCreds = false;
      try {
        files = fs.readdirSync(paths.auth).length;
        hasCreds = fs.existsSync(path.join(paths.auth, 'creds.json'));
      } catch { /* sin carpeta */ }

      const line = (k, v) => `│ ${k}: *${v}*`;
      const plural = n => `${n} archivo${n === 1 ? '' : 's'}`;
      const top = '╭' + '─'.repeat(28) + '╮';
      const bottom = '╰' + '─'.repeat(28) + '╯';

      await ctx.reply(`🔐 *ESTADO DE LA SESIÓN*
${top}
${line('Conexión', client?.connected ? 'en línea ✅' : 'desconectada ❌')}
${line('Número', numberFromJid(client?.wa?.user?.id) || '—')}
${line('Sesión', hasCreds ? `guardada ${fmtAge(age)}` : 'sin vincular (pide QR)')}
${line('Archivos', plural(files))}
${line('Reintentos', client?.retries || 0)}
${bottom}
📩 *MENSAJES DESCIFRADOS*
${line('Perdidos (Bad MAC)', st.undecryptable)}
${line('Sesiones renovadas', st.rekeys)}
${line('Otros avisos', st.other)}
${foot(st.undecryptable > 0 ? 'son normales: WhatsApp reenvía esos mensajes solo' : 'todo limpio')}

${foot(`Si algo anda mal: *${ctx.prefix}reconectar* · o en Termux: npm run reset`)}`);
    }
  },
  {
    name: 'listagrupos',
    alias: ['mischats'],
    category: 'owner',
    owner: true,
    hidden: true,
    description: 'Lista los chats conocidos',
    execute: async (ctx) => {
      const groups = Object.keys(db.data.groups);
      const users = Object.keys(db.data.users).slice(0, 20);
      await ctx.reply(`📋 *CHATS CONOCIDOS*\n\n*Grupos (${groups.length}):*\n${groups.slice(0, 15).map(g => `│ ${g}`).join('\n') || 'ninguno'}\n\n*Usuarios (mostrando 20 de ${Object.keys(db.data.users).length}):*\n${users.map(u => `│ ${u.split('@')[0]}`).join('\n')}`);
    }
  }
];

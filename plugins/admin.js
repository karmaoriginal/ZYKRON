/**
 * 🛡️ ADMIN / GRUPO — control total del grupo
 */

import { bot } from '../config.js';
import { db } from '../lib/database.js';
import * as M from '../lib/messages.js';
import { getTarget, getTargets } from '../lib/target.js';
import { numberFromJid, chunk, delay, formatUptime } from '../lib/utils.js';
import { card } from '../lib/canvas.js';
import { encodeImage } from '../lib/media.js';
import { canDoAction, canMention, shieldConfigCurrent } from '../lib/shield.js';

const err = text => `❌ ${text}`;
const ok = text => `✅ ${text}`;

/** Comprueba que el bot sea admin para operaciones que lo requieren. */
async function requireBotAdmin(ctx) {
  if (!ctx.isBotAdmin) {
    await ctx.reply(err('Necesito ser *administrador* del grupo para hacer esto.\n> Pídeme que te ascienda primero.'));
    return false;
  }
  return true;
}

async function requireTarget(ctx, extra = '') {
  const target = getTarget(ctx);
  if (!target) {
    await ctx.reply(err(`Menciona a alguien, responde a su mensaje o escribe su número.${extra ? `\n${extra}` : ''}`));
    return null;
  }
  return target;
}

export default [
  /* ─────────── Métodos de grupo ─────────── */
  {
    name: 'kick',
    alias: ['expulsar', 'sacar', 'banear', 'remove'],
    category: 'admin',
    admin: true,
    description: 'Expulsa a un miembro del grupo',
    usage: 'kick @usuario',
    examples: ['kick @Juan', 'expulsar 5216671234567'],
    execute: async (ctx) => {
      const target = await requireTarget(ctx);
      if (!target) return;
      if (!await requireBotAdmin(ctx)) return;
      if (ctx.isAdmin && !ctx.isOwner) {
        // no permitir expulsar admins
        const meta = await ctx.sock.cacheGroupMetadata(ctx.chat);
        const p = meta?.participants?.find(x => numberFromJid(x.id) === target.number);
        if ((p?.admin === 'admin' || p?.admin === 'superadmin') && !ctx.isCreator) {
          return ctx.reply(err('No puedo expulsar a otro administrador.'));
        }
      }
      const res = await ctx.wa.groupParticipantsUpdate(ctx.chat, [target.jid], 'remove');
      const okRemove = res?.[0]?.status === '200' || res?.[0]?.status === 200;
      await ctx.reply(okRemove
        ? ok(`*@${target.number}* fue expulsado del grupo.\n> Por: ${ctx.pushName || 'admin'}`)
        : err(`No se pudo expulsar a *@${target.number}*.`), { mentions: [target.jid] });
    }
  },
  {
    name: 'add',
    alias: ['agregar', 'añadir'],
    category: 'admin',
    admin: true,
    description: 'Agrega un número al grupo',
    usage: 'add 5216671234567',
    examples: ['add 5216671234567'],
    execute: async (ctx) => {
      const num = (ctx.args[0] || '').replace(/\D/g, '');
      if (num.length < 7) return ctx.reply(err(`Escribe el número con código de país.\nEjemplo: *${ctx.prefix}add 5216671234567*`));
      if (!await requireBotAdmin(ctx)) return;
      const jid = `${num}@s.whatsapp.net`;
      const exists = await ctx.wa.onWhatsApp(jid).catch(() => []);
      if (!exists?.[0]?.exists) return ctx.reply(err(`El número *${num}* no tiene WhatsApp.`));
      const res = await ctx.wa.groupParticipantsUpdate(ctx.chat, [jid], 'add');
      const status = String(res?.[0]?.status || '');
      if (status === '200') {
        await ctx.reply(ok(`*${num}* fue agregado al grupo.\n> Invitado por ${ctx.pushName || 'admin'}`));
      } else if (status === '403') {
        await ctx.reply(`⚠️ No pude agregar a *${num}* porque tiene la privacidad activada.\n> Pídele que te escriba o comparte el enlace del grupo.`);
      } else if (status === '409') {
        await ctx.reply(`⚠️ *${num}* ya está en el grupo.`);
      } else {
        await ctx.reply(`⚠️ No se pudo agregar (${status || 'desconocido'}).`);
      }
    }
  },
  {
    name: 'promote',
    alias: ['promover', 'ascender', 'op'],
    category: 'admin',
    admin: true,
    description: 'Hace administrador a un miembro',
    usage: 'promote @usuario',
    execute: async (ctx) => {
      const target = await requireTarget(ctx);
      if (!target || !await requireBotAdmin(ctx)) return;
      await ctx.wa.groupParticipantsUpdate(ctx.chat, [target.jid], 'promote');
      await ctx.reply(ok(`*@${target.number}* ahora es administrador. 🛡️`), { mentions: [target.jid] });
    }
  },
  {
    name: 'demote',
    alias: ['degradar', 'quitaradmin', 'deop'],
    category: 'admin',
    admin: true,
    description: 'Quita el rol de administrador',
    usage: 'demote @usuario',
    execute: async (ctx) => {
      const target = await requireTarget(ctx);
      if (!target || !await requireBotAdmin(ctx)) return;
      await ctx.wa.groupParticipantsUpdate(ctx.chat, [target.jid], 'demote');
      await ctx.reply(ok(`*@${target.number}* ya no es administrador.`), { mentions: [target.jid] });
    }
  },
  {
    name: 'kickall',
    alias: ['todosfuera'],
    category: 'admin',
    owner: true,
    group: true,
    description: 'Expulsa a todos los que no son admins (solo owner)',
    usage: 'kickall confirmar',
    execute: async (ctx) => {
      if (ctx.args[0] !== 'confirmar') return ctx.reply(err(`Esto expulsará a todos los no-admin.\nEscribe *${ctx.prefix}kickall confirmar* para continuar.`));
      const veto = canDoAction('kickall');
      if (!veto.ok) return ctx.reply(err(veto.reason));
      if (!await requireBotAdmin(ctx)) return;
      const meta = await ctx.wa.groupMetadata(ctx.chat);
      const victims = meta.participants.filter(p => !p.admin && numberFromJid(p.id) !== numberFromJid(ctx.wa.user?.id));
      /* 🛡️ Expulsar en masa también dispara restricciones: máximo N por vez
         (configurable con .seguridad kick 5) y con pausa entre tandas. */
      const tope = Math.max(1, Math.min(50, Number(shieldConfigCurrent().maxKickPorComando) || 10));
      if (victims.length > tope) {
        return ctx.reply(err(`Por seguridad (anti-restricción) solo expulso *${tope}* miembros por comando.\nAhora hay *${victims.length}*. Repite cuando termine.`));
      }
      await ctx.reply(`🔥 Expulsando a *${victims.length}* miembros…`);
      for (const c of chunk(victims.map(v => v.id), 3)) {
        await ctx.wa.groupParticipantsUpdate(ctx.chat, c, 'remove').catch(() => { });
        await delay(2500);
      }
      await ctx.reply(ok('Todos los no-admin fueron expulsados.'));
    }
  },
  {
    name: 'grupo',
    alias: ['grupinfo', 'groupinfo'],
    category: 'admin',
    group: true,
    description: 'Información completa del grupo',
    execute: async (ctx) => {
      const meta = await ctx.wa.groupMetadata(ctx.chat);
      const admins = meta.participants.filter(p => p.admin).map(p => `@${numberFromJid(p.id)}`);
      const created = new Date(meta.creation * 1000);
      const g = db.group(ctx.chat);
      const text = `╭──「 🛡️ INFO DEL GRUPO 」────╮
│ 📛 Nombre    : *${meta.subject}*
│ 🆔 ID        : \`${ctx.chat}\`
│ 👥 Miembros  : *${meta.participants.length}*
│ 👑 Admins    : *${admins.length}*
│ 📅 Creado    : *${created.toLocaleDateString('es-MX')}*
│ 🔗 Enlace    : ${meta.inviteCode ? 'disponible con .link' : 'solo admins'}
╰${'─'.repeat(26)}╯
╭──「 ⚙️ AJUSTES DEL BOT 」────╮
│ 👋 Bienvenida : *${ctx.sock.groupOption(ctx.chat, 'welcome') ? 'ON' : 'OFF'}*
│ 🚪 Despedida  : *${ctx.sock.groupOption(ctx.chat, 'goodbye') ? 'ON' : 'OFF'}*
│ 🚫 Antilink   : *${ctx.sock.groupOption(ctx.chat, 'antiLink') ? 'ON' : 'OFF'}*
│ 🛡️ Antispam   : *${ctx.sock.groupOption(ctx.chat, 'antiSpam') ? 'ON' : 'OFF'}*
│ 🕵️ Antidel    : *${ctx.sock.groupOption(ctx.chat, 'antiDelete') ? 'ON' : 'OFF'}*
╰${'─'.repeat(26)}╯
${meta.desc ? `\n📝 *Descripción:*\n${meta.desc.slice(0, 500)}` : ''}
${meta.subjectOwner || meta.owner ? `\n👤 Creador del grupo: @${numberFromJid(meta.owner || '')}` : ''}
${g.rules ? `\n📜 *Reglas:*\n${g.rules.slice(0, 400)}` : ''}`;
      await ctx.reply(text, { mentions: admins.concat(meta.owner ? [meta.owner] : []) });
    }
  },
  {
    name: 'link',
    alias: ['enlace', 'invite', 'linkgrupo'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Obtiene el enlace de invitación del grupo',
    execute: async (ctx) => {
      if (!await requireBotAdmin(ctx)) return;
      const code = await ctx.wa.groupInviteCode(ctx.chat);
      if (!code) return ctx.reply(err('No se pudo obtener el enlace.'));
      await ctx.reply(`🔗 *ENLACE DEL GRUPO*\n\nhttps://chat.whatsapp.com/${code}\n\n> Compártelo solo con personas de confianza.`);
    }
  },
  {
    name: 'revoke',
    alias: ['resetearlink', 'nuevolink'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Restablece el enlace de invitación',
    execute: async (ctx) => {
      if (!await requireBotAdmin(ctx)) return;
      const code = await ctx.wa.groupRevokeInvite(ctx.chat);
      await ctx.reply(code
        ? ok(`Enlace restablecido:\nhttps://chat.whatsapp.com/${code}`)
        : err('No se pudo restablecer el enlace.'));
    }
  },
  {
    name: 'setname',
    alias: ['nombregrupo', 'renombrar'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Cambia el nombre del grupo',
    usage: 'setname Nuevo nombre',
    execute: async (ctx) => {
      const name = ctx.text?.trim();
      if (!name) return ctx.reply(err(`Escribe el nuevo nombre.\nEjemplo: *${ctx.prefix}setname Los Zykron*`));
      if (!await requireBotAdmin(ctx)) return;
      await ctx.wa.groupUpdateSubject(ctx.chat, name.slice(0, 100));
      await ctx.reply(ok(`Nombre del grupo actualizado a *${name.slice(0, 100)}*.`));
    }
  },
  {
    name: 'setdesc',
    alias: ['descripcion', 'setdescription'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Cambia la descripción del grupo',
    usage: 'setdesc Texto de la descripción',
    execute: async (ctx) => {
      const desc = ctx.text?.trim();
      if (!desc) return ctx.reply(err(`Escribe la nueva descripción.\nEjemplo: *${ctx.prefix}setdesc Grupo oficial de ZYKRON*`));
      if (!await requireBotAdmin(ctx)) return;
      await ctx.wa.groupUpdateDescription(ctx.chat, desc.slice(0, 500));
      await ctx.reply(ok('Descripción del grupo actualizada.'));
    }
  },
  {
    name: 'setrules',
    alias: ['reglaset'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Guarda las reglas del grupo',
    usage: 'setrules 1. Respeto 2. No spam',
    execute: async (ctx) => {
      const rules = ctx.text?.trim();
      if (!rules) return ctx.reply(err(`Escribe las reglas.\nEjemplo: *${ctx.prefix}setrules 1. Respeto 2. No spam*`));
      db.group(ctx.chat).rules = rules;
      db.touch();
      await ctx.reply(ok('Reglas guardadas. Los miembros pueden verlas con *.reglas*'));
    }
  },
  {
    name: 'mute',
    alias: ['cerrar', 'silenciar'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Cierra el grupo (solo admins escriben)',
    execute: async (ctx) => {
      if (!await requireBotAdmin(ctx)) return;
      await ctx.wa.groupSettingUpdate(ctx.chat, 'announcement');
      await ctx.reply(ok('🔇 El grupo está cerrado. Solo admins pueden escribir.'));
    }
  },
  {
    name: 'unmute',
    alias: ['abrir', 'desilenciar'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Abre el grupo para que todos escriban',
    execute: async (ctx) => {
      if (!await requireBotAdmin(ctx)) return;
      await ctx.wa.groupSettingUpdate(ctx.chat, 'not_announcement');
      await ctx.reply(ok('🔊 El grupo está abierto. Todos pueden escribir.'));
    }
  },
  {
    name: 'lock',
    alias: ['soloedit', 'solo-admins'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Bloquea la edición de info del grupo',
    execute: async (ctx) => {
      if (!await requireBotAdmin(ctx)) return;
      await ctx.wa.groupSettingUpdate(ctx.chat, 'locked');
      await ctx.reply(ok('🔒 Solo admins pueden editar la información del grupo.'));
    }
  },
  {
    name: 'unlock',
    alias: ['desbloquear'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Permite a todos editar la info del grupo',
    execute: async (ctx) => {
      if (!await requireBotAdmin(ctx)) return;
      await ctx.wa.groupSettingUpdate(ctx.chat, 'unlocked');
      await ctx.reply(ok('🔓 Todos pueden editar la información del grupo.'));
    }
  },
  {
    name: 'tagall',
    alias: ['todos', 'mención', 'mencionar'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Menciona a todos los miembros',
    usage: 'tagall [mensaje]',
    execute: async (ctx) => {
      const meta = await ctx.wa.groupMetadata(ctx.chat);
      const members = meta.participants;
      const veto = canMention(members.length);
      if (!veto.ok) return ctx.reply(err(veto.reason));
      const msg = ctx.text?.trim() || '¡Atención a todos!';
      const lines = members.map((p, i) => `${i + 1}. @${numberFromJid(p.id)}${p.admin ? ' 👑' : ''}`);
      const text = `📢 *${msg.toUpperCase()}* 📢\n\n${lines.join('\n')}\n\n> ${bot.emoji} ${bot.name}`;
      await ctx.reply(text, { mentions: members.map(p => p.id) });
    }
  },
  {
    name: 'hidetag',
    alias: ['taghiden', 'mtodos'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Menciona a todos sin que se vea la lista',
    usage: 'hidetag [mensaje]',
    execute: async (ctx) => {
      const meta = await ctx.wa.groupMetadata(ctx.chat);
      const mentions = meta.participants.map(p => p.id);
      const veto = canMention(mentions.length);
      if (!veto.ok) return ctx.reply(err(veto.reason));
      const text = ctx.text?.trim() || '📢 Mensaje para todos';
      await ctx.send({ text, mentions });
    }
  },
  {
    name: 'poll',
    alias: ['votar', 'votacion'],
    category: 'admin',
    group: true,
    description: 'Crea una encuesta con opciones',
    usage: 'poll ¿Pizza o tacos? | pizza | tacos',
    examples: ['poll ¿Qué hacemos el sábado? | Cine | Comer | Videojuegos'],
    execute: async (ctx) => {
      const raw = ctx.text?.trim();
      if (!raw || !raw.includes('|')) {
        return ctx.reply(`📊 *CÓMO CREAR UNA ENCUESTA*\n\n${ctx.prefix}poll Pregunta | opción1 | opción2 | opción3\n\nEjemplo:\n${ctx.prefix}poll ¿Qué comemos? | Pizza | Tacos | Sushi`);
      }
      const [question, ...options] = raw.split('|').map(s => s.trim()).filter(Boolean);
      if (options.length < 2) return ctx.reply(err('Necesitas al menos 2 opciones.'));
      if (options.length > 12) return ctx.reply(err('Máximo 12 opciones.'));
      await M.sendPoll(ctx.sock, ctx.chat, question, options, 1);
    }
  },
  {
    name: 'warn',
    alias: ['strike', 'advertencia'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Advierte a un miembro (3 warns = expulsión)',
    usage: 'warn @usuario [motivo]',
    execute: async (ctx) => {
      const target = await requireTarget(ctx);
      if (!target) return;
      const g = db.group(ctx.chat);
      g.warns = g.warns || {};
      g.warns[target.number] = (g.warns[target.number] || 0) + 1;
      const count = g.warns[target.number];
      db.touch();
      const motivo = ctx.args.slice(1).join(' ') || 'sin motivo especificado';
      if (count >= 3) {
        if (await requireBotAdmin(ctx)) {
          await ctx.wa.groupParticipantsUpdate(ctx.chat, [target.jid], 'remove').catch(() => { });
          delete g.warns[target.number];
          db.touch();
        }
        return ctx.reply(`🚨 *@${target.number}* alcanzó 3 advertencias y fue expulsado.\n> Motivo: ${motivo}`, { mentions: [target.jid] });
      }
      await ctx.reply(`⚠️ *ADVERTENCIA ${count}/3*\n│ 👤 Usuario: @${target.number}\n│ 📝 Motivo : ${motivo}\n│ 🛡️ Por    : ${ctx.pushName || 'admin'}\n\n> A la tercera advertencia será expulsado.`, { mentions: [target.jid] });
    }
  },
  {
    name: 'unwarn',
    alias: ['quitarwarn', 'perdonar'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Quita una advertencia a un miembro',
    usage: 'unwarn @usuario',
    execute: async (ctx) => {
      const target = await requireTarget(ctx);
      if (!target) return;
      const g = db.group(ctx.chat);
      g.warns = g.warns || {};
      if (!g.warns[target.number]) return ctx.reply(`ℹ️ *@${target.number}* no tiene advertencias.`, { mentions: [target.jid] });
      g.warns[target.number] = Math.max(0, g.warns[target.number] - 1);
      if (!g.warns[target.number]) delete g.warns[target.number];
      db.touch();
      await ctx.reply(ok(`Advertencia removida a *@${target.number}*. Ahora tiene *${g.warns[target.number] || 0}/3*.`), { mentions: [target.jid] });
    }
  },
  {
    name: 'warns',
    alias: ['advertencias'],
    category: 'admin',
    group: true,
    description: 'Muestra las advertencias del grupo',
    execute: async (ctx) => {
      const warns = db.group(ctx.chat).warns || {};
      const entries = Object.entries(warns).filter(([, n]) => n > 0);
      if (!entries.length) return ctx.reply('✨ No hay advertencias en este grupo.');
      const lines = entries.map(([n, c]) => `│ @${n} → *${c}/3* ⚠️`);
      await ctx.reply(`⚠️ *ADVERTENCIAS DEL GRUPO*\n╭${'─'.repeat(24)}╮\n${lines.join('\n')}\n╰${'─'.repeat(24)}╯`, { mentions: entries.map(([n]) => `${n}@s.whatsapp.net`) });
    }
  },
  {
    name: 'welcome',
    alias: ['bienvenida'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Activa/desactiva o personaliza la bienvenida',
    usage: 'welcome on|off|texto con {user} {group} {count}',
    examples: ['welcome off', 'welcome ¡Hola {user}! Bienvenido a {group}'],
    execute: async (ctx) => {
      const arg = ctx.args[0]?.toLowerCase();
      const g = db.group(ctx.chat);
      if (arg === 'on' || arg === 'off') {
        g.welcome = arg === 'on';
        db.touch();
        return ctx.reply(ok(`Bienvenida ${arg === 'on' ? 'activada ✅' : 'desactivada ❌'}.`));
      }
      const custom = ctx.text?.trim();
      if (custom) {
        g.welcome = true;
        g.welcomeText = custom;
        db.touch();
        return ctx.reply(ok('Mensaje de bienvenida personalizado guardado.') + `\n\n> Variables: {user} {group} {count}`);
      }
      ctx.reply(`👋 *BIENVENIDA*\n│ Estado: *${ctx.sock.groupOption(ctx.chat, 'welcome') ? 'ON' : 'OFF'}*\n\nUso:\n› ${ctx.prefix}welcome on\n› ${ctx.prefix}welcome off\n› ${ctx.prefix}welcome ¡Hola {user}! Bienvenido a {group}`);
    }
  },
  {
    name: 'goodbye',
    alias: ['despedida', 'salida'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Activa/desactiva o personaliza la despedida',
    usage: 'goodbye on|off|texto',
    execute: async (ctx) => {
      const arg = ctx.args[0]?.toLowerCase();
      const g = db.group(ctx.chat);
      if (arg === 'on' || arg === 'off') {
        g.goodbye = arg === 'on';
        db.touch();
        return ctx.reply(ok(`Despedida ${arg === 'on' ? 'activada ✅' : 'desactivada ❌'}.`));
      }
      const custom = ctx.text?.trim();
      if (custom) {
        g.goodbye = true;
        g.goodbyeText = custom;
        db.touch();
        return ctx.reply(ok('Mensaje de despedida personalizado guardado.'));
      }
      ctx.reply(`👋 Estado actual: *${ctx.sock.groupOption(ctx.chat, 'goodbye') ? 'ON' : 'OFF'}*`);
    }
  },
  {
    name: 'antilink',
    alias: ['noenlaces', 'antienlace'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Activa/desactiva el anti-enlaces del grupo',
    usage: 'antilink on|off',
    execute: async (ctx) => {
      const arg = ctx.args[0]?.toLowerCase();
      const g = db.group(ctx.chat);
      if (!['on', 'off'].includes(arg)) {
        return ctx.reply(`🚫 Anti-enlace: *${ctx.sock.groupOption(ctx.chat, 'antiLink') ? 'ON' : 'OFF'}*\n\nUso: *${ctx.prefix}antilink on* o *${ctx.prefix}antilink off*`);
      }
      g.antiLink = arg === 'on';
      db.touch();
      await ctx.reply(ok(`Anti-enlace ${arg === 'on' ? 'activado 🚫' : 'desactivado'}.`) + (arg === 'on' ? '\n\n> Necesito ser admin para borrar los enlaces.' : ''));
    }
  },
  {
    name: 'antispam',
    category: 'admin',
    admin: true,
    group: true,
    description: 'Activa/desactiva el control de spam',
    usage: 'antispam on|off',
    execute: async (ctx) => {
      const arg = ctx.args[0]?.toLowerCase();
      if (!['on', 'off'].includes(arg)) return ctx.reply(`🛡️ Anti-spam: *${ctx.sock.groupOption(ctx.chat, 'antiSpam') ? 'ON' : 'OFF'}*`);
      db.group(ctx.chat).antiSpam = arg === 'on';
      db.touch();
      await ctx.reply(ok(`Anti-spam ${arg === 'on' ? 'activado' : 'desactivado'}.`));
    }
  },
  {
    name: 'advertir',
    alias: ['notice'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Envía un aviso destacado al grupo',
    usage: 'advertir texto',
    execute: async (ctx) => {
      const text = ctx.text?.trim();
      if (!text) return ctx.reply(err('Escribe el aviso.'));
      await ctx.send({ text: `📢 *AVISO IMPORTANTE*\n${'─'.repeat(20)}\n\n${text}\n\n${'─'.repeat(20)}\n> ${bot.emoji} ${bot.name} · ${ctx.pushName || 'Admin'}` });
    }
  },
  {
    name: 'top',
    alias: ['topmiembros', 'activos'],
    category: 'admin',
    group: true,
    description: 'Top de miembros más activos del grupo',
    execute: async (ctx) => {
      const meta = await ctx.wa.groupMetadata(ctx.chat);
      const users = meta.participants.map(p => {
        const u = db.data.users[p.id] || db.data.users[numberFromJid(p.id) + '@s.whatsapp.net'];
        return { jid: p.id, xp: u?.xp || 0, level: u?.level || 1, admin: !!p.admin };
      }).sort((a, b) => b.xp - a.xp).slice(0, 10);
      const medals = ['🥇', '🥈', '🥉'];
      const lines = users.map((u, i) => `${medals[i] || `${i + 1}.`} @${numberFromJid(u.jid)} — *${u.xp} XP* (Nv. ${u.level})${u.admin ? ' 👑' : ''}`);
      await ctx.reply(`🏆 *TOP MIEMBROS ACTIVOS*\n\n${lines.join('\n')}\n\n> ${bot.emoji} ${bot.name}`, { mentions: users.map(u => u.jid) });
    }
  },
  {
    name: 'grupos',
    alias: ['grupoestado'],
    category: 'admin',
    owner: true,
    description: 'Lista los grupos donde está el bot',
    execute: async (ctx) => {
      const groups = await ctx.wa.groupFetchAllParticipating().catch(() => ({}));
      const list = Object.values(groups);
      if (!list.length) return ctx.reply('📭 No estoy en ningún grupo.');
      const lines = list.slice(0, 30).map((g, i) => `│ ${i + 1}. *${g.subject.slice(0, 28)}* — ${g.participants.length}👥`);
      await ctx.reply(`📋 *GRUPOS (${list.length})*\n╭${'─'.repeat(26)}╮\n${lines.join('\n')}\n╰${'─'.repeat(26)}╯`);
    }
  },
  {
    name: 'creategroup',
    alias: ['creargrupo', 'newgroup'],
    category: 'admin',
    owner: true,
    description: 'Crea un grupo nuevo',
    usage: 'creategroup Nombre | 5216671234567, 5216677654321',
    execute: async (ctx) => {
      const raw = ctx.text?.trim();
      if (!raw) return ctx.reply(err(`Uso: *${ctx.prefix}creategroup Nombre del grupo | 521667..., 521667...*`));
      const veto = canDoAction('crear-grupo');
      if (!veto.ok) return ctx.reply(err(veto.reason));
      const [name, nums = ''] = raw.split('|').map(s => s.trim());
      const participants = nums.split(/[,\s]+/).map(n => n.replace(/\D/g, '')).filter(n => n.length >= 7).map(n => `${n}@s.whatsapp.net`);
      participants.push(ctx.wa.user.id);
      const group = await ctx.wa.groupCreate(name || 'Grupo ZYKRON', participants);
      await ctx.reply(ok(`Grupo *${group.subject}* creado.\n> ${participants.length} participantes invitados.`));
    }
  },
  {
    name: 'leave',
    alias: ['salir', 'salirgrupo'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'El bot sale del grupo',
    usage: 'leave confirmar',
    execute: async (ctx) => {
      if (!ctx.isOwner && !ctx.isCreator) return ctx.reply(err('Solo mi creador puede hacerme salir de un grupo.'));
      if (ctx.args[0] !== 'confirmar') return ctx.reply(`👋 ¿Seguro que quieres que salga?\nEscribe *${ctx.prefix}leave confirmar*`);
      await ctx.reply('👋 ¡Hasta luego! Gracias por todo.');
      await delay(1500);
      await ctx.wa.groupLeave(ctx.chat);
    }
  },
  {
    name: 'setppgroup',
    alias: ['fotogrupo', 'ppgrupo'],
    category: 'admin',
    admin: true,
    group: true,
    description: 'Cambia la foto del grupo (responde a una imagen)',
    execute: async (ctx) => {
      if (!await requireBotAdmin(ctx)) return;
      const msg = ctx.quoted?.message ? ctx.quoted : ctx.msg;
      const type = ctx.quoted?.message ? ctx.quotedType : ctx.type;
      if (!['imageMessage'].includes(type)) return ctx.reply(err('Responde a una *imagen* con este comando.'));
      const buf = await ctx.sock.download(msg);
      await ctx.wa.updateProfilePicture(ctx.chat, buf);
      await ctx.reply(ok('Foto del grupo actualizada. 🖼️'));
    }
  },
  {
    name: 'pruebabienvenida',
    alias: ['demo-welcome'],
    category: 'admin',
    admin: true,
    group: true,
    hidden: true,
    description: 'Prueba la tarjeta de bienvenida del grupo',
    execute: async (ctx) => {
      const meta = await ctx.wa.groupMetadata(ctx.chat);
      const c = card({
        title: 'BIENVENIDO',
        subtitle: `@${ctx.pushName || 'NUEVO'}`.slice(0, 24),
        lines: [`GRUPO: ${meta.subject}`.slice(0, 30), `MIEMBROS: ${meta.participants.length}`],
        badge: 'DEMO',
        accent: '#a855f7',
        footer: `${bot.name} BY ${bot.creator}`
      });
      await M.sendImage(ctx.sock, ctx.chat, await encodeImage(c.toImageData(), 'jpeg', { quality: 85 }), `👋 Así se ven las bienvenidas en *${meta.subject}*`, { quoted: ctx.waMessage });
    }
  },
  {
    name: 'apodos',
    alias: ['listapodos'],
    category: 'admin',
    group: true,
    description: 'Muestra los apodos configurados en el grupo',
    execute: async (ctx) => {
      const apodos = db.group(ctx.chat).apodos || {};
      const entries = Object.entries(apodos);
      if (!entries.length) return ctx.reply('📇 No hay apodos configurados.');
      await ctx.reply(`📇 *APODOS DEL GRUPO*\n\n${entries.map(([n, a]) => `│ @${n} → *${a}*`).join('\n')}`, { mentions: entries.map(([n]) => `${n}@s.whatsapp.net`) });
    }
  },
  {
    name: 'notas',
    alias: ['notes'],
    category: 'admin',
    group: true,
    description: 'Lista las notas guardadas del grupo',
    execute: async (ctx) => {
      const notes = db.get(`notes.${ctx.chat}`, {});
      const keys = Object.keys(notes);
      if (!keys.length) return ctx.reply(`📝 No hay notas guardadas.\n> Un admin puede crear una con *${ctx.prefix}save <nombre> <texto>*`);
      await ctx.reply(`📒 *NOTAS DEL GRUPO*\n\n${keys.map(k => `│ • *${k}*`).join('\n')}\n\n> Lee una con *${ctx.prefix}get <nombre>*`);
    }
  },
  {
    name: 'warnlist',
    hidden: true,
    category: 'admin',
    admin: true,
    group: true,
    description: 'Alias de .warns',
    execute: async (ctx) => {
      const warns = db.group(ctx.chat).warns || {};
      const entries = Object.entries(warns).filter(([, n]) => n > 0);
      await ctx.reply(entries.length ? entries.map(([n, c]) => `@${n}: ${c}/3`).join('\n') : '✨ Sin advertencias.');
    }
  }
];

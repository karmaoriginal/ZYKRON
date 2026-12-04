/**
 * Simulador de WhatsApp para probar los comandos sin conectarse.
 * Crea un "sock" falso que captura todo lo que el bot envía.
 */

import { registry } from '../lib/plugins.js';
import { db } from '../lib/database.js';
import { getContentType } from 'baileys';
import * as M from '../lib/messages.js';

export class MockSock {
  constructor({ jid = '5216671234567@s.whatsapp.net', name = 'Tester' } = {}) {
    this.jid = jid;
    this.name = name;
    this.sent = [];
    this.user = { id: `${jid.split('@')[0]}:1@s.whatsapp.net`, name: 'ZYKRON Test' };
    this.startTime = Date.now();
    this.presences = [];
    this.deleted = [];
  }

  async sendMessage(jid, content, opts = {}) {
    const type = content?.react ? 'reaction'
      : content?.delete ? 'delete'
      : content?.sticker ? 'sticker'
      : content?.image ? 'image'
      : content?.video ? 'video'
      : content?.audio ? 'audio'
      : content?.document ? 'document'
      : content?.poll ? 'poll'
      : content?.contacts ? 'contacts'
      : content?.location ? 'location'
      : 'text';

    if (type === 'delete') this.deleted.push(content.delete);
    const record = {
      jid, type, content, opts,
      text: content?.text || content?.caption || '',
      key: { id: `MSG${this.sent.length + 1}`, remoteJid: jid, fromMe: true },
      at: Date.now()
    };
    this.sent.push(record);
    return record;
  }

  async relayMessage(jid, message, opts = {}) {
    const record = { jid, type: 'relay', message, opts, text: message?.interactiveMessage?.body?.text || '', key: { id: `RELAY${this.sent.length + 1}`, remoteJid: jid, fromMe: true } };
    this.sent.push(record);
    return record;
  }

  async sendPresenceUpdate(p, jid) { this.presences.push({ p, jid }); }
  async readMessages() { }
  async profilePictureUrl() { return null; }
  async groupMetadata(jid) {
    return {
      id: jid, subject: 'Grupo de Prueba', creation: 1600000000,
      owner: this.jid, desc: 'Grupo para pruebas del bot',
      participants: [
        { id: this.jid, admin: 'superadmin' },
        { id: '5216670000001@s.whatsapp.net', admin: null },
        { id: '5216670000002@s.whatsapp.net', admin: 'admin' }
      ]
    };
  }
  async groupParticipantsUpdate() { return [{ status: '200' }]; }
  async groupSettingUpdate() { }
  async groupUpdateSubject() { }
  async groupUpdateDescription() { }
  async groupInviteCode() { return 'INVITECODE123'; }
  async groupRevokeInvite() { return 'NEWCODE456'; }
  async groupLeave() { }
  async groupCreate(subject, participants) { return { subject, participants }; }
  async groupAcceptInvite(code) { return `${code}@g.us`; }
  async groupFetchAllParticipating() { return {}; }
  async onWhatsApp(jid) { return [{ jid, exists: true }]; }
  async updateProfilePicture() { }
  async updateProfileStatus() { }
  async rejectCall() { }
  async logout() { }
  async end() { }

  uptime() { return Date.now() - this.startTime; }
  groupOption(jid, key) {
    const g = db.data.groups[jid];
    const v = g?.[key];
    if (v === null || v === undefined) {
      const { defaults } = globalThis.__ZYKRON_DEFAULTS__ || {};
      return !!defaults?.[key];
    }
    return !!v;
  }

  get last() { return this.sent[this.sent.length - 1]; }
  get texts() { return this.sent.filter(s => s.type === 'text').map(s => s.text); }
  get lastText() { return this.last?.text || this.last?.message?.interactiveMessage?.body?.text || ''; }
  clear() { this.sent = []; }
}

/** Crea el contexto falso con el que se ejecuta un comando. */
export function mockContext(sock, { text = '', sender = sock.jid, chat = null, pushName = 'Tester', isGroup = false } = {}) {
  const remoteJid = chat || (isGroup ? '120363000000000000@g.us' : sender);
  const message = { conversation: text };
  const key = { id: `IN${Date.now()}`, remoteJid, fromMe: false, participant: isGroup ? sender : undefined };
  const waMessage = { key, message, messageTimestamp: Math.floor(Date.now() / 1000), pushName };

  const dbUser = db.user(sender);
  const ctx = {
    client: sock, sock, wa: sock, msg: waMessage, waMessage, message, key,
    chat: remoteJid, sender, isGroup, isPrivate: !isGroup, fromMe: false,
    type: getContentType(message), pushName, text, mentions: [], quoted: null,
    quotedJid: null, quotedText: '', quotedType: null,
    isOwner: true, isCreator: true, isAdmin: isGroup, isBotAdmin: isGroup, canAdmin: true,
    isPremium: false, isBanned: false,
    group: isGroup ? db.group(remoteJid) : null, user: dbUser,
    prefix: '.', timestamp: Math.floor(Date.now() / 1000),
    /* Igual que en producción: los envíos pasan por lib/messages.js, que es
       donde vive el escudo anti-restricción. */
    reply: (t, opts = {}) => M.reply(sock, { key, waMessage }, String(t), opts),
    send: (content, opts = {}) => M.send(sock, chat || remoteJid, content, opts),
    react: async () => { },
    presence: async () => { },
    download: async () => { throw new Error('sin medio en el simulador'); },
    edit: (key2, newText) => sock.sendMessage(remoteJid, { text: newText }),
    delete: async () => { },
    db, registry
  };
  return ctx;
}

/** Ejecuta un comando por nombre como si el usuario lo hubiera escrito. */
export async function runCommand(sock, name, args = '', opts = {}) {
  const plugin = registry.get(name);
  if (!plugin) throw new Error(`comando no encontrado: ${name}`);
  const text = `${name}${args ? ' ' + args : ''}`;
  const ctx = mockContext(sock, { ...opts, text });
  ctx.command = name;
  ctx.args = args ? String(args).split(/\s+/) : [];
  ctx.fullText = text;
  await plugin.execute(ctx);
  return { ctx, plugin, output: sock.sent.slice() };
}

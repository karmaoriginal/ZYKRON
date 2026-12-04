#!/usr/bin/env node
/**
 * Pruebas automáticas de ZYKRON.
 *
 * Ejecuta TODOS los comandos con argumentos variados en un WhatsApp simulado
 * y falla si alguno lanza una excepción no controlada.
 *
 *   npm test
 *   ZYKRON_DEBUG=1 npm test     (muestra más detalle)
 */

import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../config.js';
import { registry } from '../lib/plugins.js';
import { db } from '../lib/database.js';
import { MockSock, runCommand } from './mock.js';
import { connectionTests } from './connection.js';

// Base de datos limpia para que las pruebas sean repetibles
process.env.ZYKRON_TEST_DB = '1';

const C = { g: '\x1b[32m', r: '\x1b[31m', y: '\x1b[33m', b: '\x1b[36m', d: '\x1b[90m', x: '\x1b[0m', bold: '\x1b[1m' };

/* ─────────────── Argumentos de prueba por comando ─────────────── */

const ARGS = {
  menu: '', help: 'sticker', calc: '12*(5+3)/2', '8ball': '¿me irá bien?', reto: '', verdad: '',
  trivia: '', adivinanza: '', ppt: 'piedra', dado: '2', slots: '10', ruleta: '10', apostar: '10',
  'porcentaje': 'de ser millonario', ship: '@5216670000001 @5216670000002',
  'random': 'pizza | tacos | sushi', fancy: 'ZYKRON', morse: 'SOS', binario: 'ZY',
  repetir: '2 hola', contar: 'hola mundo', hash: 'hola', codigoqr: 'hola', barcode: '123456789012',
  password: '20', 'base64': 'encode hola mundo', 'edad': '1995-08-15', 'imc': '70 1.75',
  'moneda': 'USD MXN 100', 'setprefix': '.', 'setcooldown': '0', 'modo': 'publico',
  'welcome': 'on', goodbye: 'on', antilink: 'off', antispam: 'on', warn: '@5216670000001 prueba',
  unwarn: '@5216670000001', poll: '¿Pizza? | sí | no', setname: 'Prueba', setdesc: 'desc',
  setrules: '1. Respeto', 'tagall': 'hola', hidetag: 'hola', apostar: '10', pagar: '@5216670000001 5',
  'marry': '@5216670000001', 'divorce': '', pareja: '', depositar: '10', retirar: '10',
  apodo: '@5216670000001 Zorro', 'addfiltro': 'spam', delfiltro: 'spam', filtros: '',
  autoresponder: 'hola = Hola amigo', delautoresponder: 'hola', 'env': '', 'disable': 'ping', enable: 'ping',
  'addowner': '@5216670000002', delowner: '@5216670000002', 'setapi': 'pollinations',
  'traducir': 'en hola', 'texto': 'ZYKRON', 'logo': 'ZYKRON', 'attp': 'hola', 'brat': 'hola',
  'attp2': 'hola', 'iapfp': 'Chikitin', 'top5': 'animes', 'sorteo': '', 'recordatorio': '1 s prueba',
  'subirimg': '', 'toimg': '', 'take': 'Pack | Autor', 'sticker': '', 'stkinfo': '',
  'premium': '@5216670000001 on', 'premio': '@5216670000001 100', 'dinero': '@5216670000001 100',
  'resetdb': '', 'restart': '', 'leave': '', 'kickall': '', 'join': '', 'broadcast': '',
  'eval': '1+1', 'shell': 'echo zykron', 'resumir': 'texto', 'poema': 'la luna',
  'historia': 'un gato', 'codigo': 'hola mundo en js', 'explicar': 'gravedad',
  'nombrar': 'una marca', 'chisteia': '', 'img': '', 'ai': '', 'wiki': '', 'google': '',
  'diccionario': '', 'receta': '', 'github': 'karmaoriginal', 'clima': '', 'horoscopo': 'leo',
  'pais': 'mexico', 'ip': '8.8.8.8', 'acortar': 'https://google.com', 'uuid': '', 'speed': '',
  'nivel': '', 'creategroup': 'Prueba | 5216670000001', 'stickerlogo': '',
  'afk': 'estudiando', 'soporte': '', 'save': 'wifi 1234', 'get': 'wifi', 'delnote': 'wifi', 'pin': '', 'unpin': '',
  'vcard': '5216671234567 Chikitin', 'ubicacion': '19.4326 -99.1332 CDMX', 'reaccionar': '🔥',
  'postestado': 'Hola mundo', 'autoreact': 'on', 'avisos': 'on', 'recordatorios': '', 'miid': '',
  'qc': 'hola', 'emojimix': '😎🔥', 'grupos': '', 'nivel2': '',
  'sesion': '', 'reconectar': '', 'seguridad': ''
};

/** Comandos que dependen de internet: se validan sin red (deben avisar con error controlado). */
const NETWORK = new Set([
  'wiki', 'google', 'diccionario', 'receta', 'github', 'clima', 'crypto', 'pais', 'ip',
  'acortar', 'play', 'ytmp4', 'tiktok', 'instagram', 'facebook', 'twitter', 'spotify',
  'img', 'img2', 'gimg', 'emojimix', 'ai', 'chisteia', 'traducir', 'resumir', 'poema',
  'historia', 'codigo', 'explicar', 'nombrar', 'subirimg', 'recordatorio'
]);

/* ─────────────── Ejecución ─────────────── */

async function main() {
  console.log(`\n${C.b}${C.bold}🧪 PRUEBAS DE ZYKRON${C.x}\n`);
  // Estado limpio: sin usuarios ni grupos de ejecuciones anteriores
  db.data.users = {};
  db.data.groups = {};
  db.data.chats = {};
  db.data.notes = {};
  db.data.filters = {};
  db.data.autoresponders = {};
  db.data.reminders = [];
  db.data.stats = { commands: {}, messages: 0, commandsTotal: 0, startedAt: Date.now() };
  db.data.bot.owners = [];
  db.forceSave();
  await registry.loadAll();
  const plugins = registry.all();
  console.log(`📦 ${plugins.length} comandos cargados\n`);

  const sock = new MockSock();
  const results = { ok: [], fail: [], skip: [], network: [] };

  for (const plugin of plugins) {
    // Evita comandos destructivos / que apagan el proceso
    if (['restart', 'eval', 'shell', 'resetdb'].includes(plugin.name)) {
      results.skip.push([plugin.name, 'comando peligroso']);
      continue;
    }
    if (plugin.name === 'restart') continue;

    const args = ARGS[plugin.name] ?? '';
    sock.clear();
    try {
      await Promise.race([
        runCommand(sock, plugin.name, args, { isGroup: true }),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout 60s')), 60_000))
      ]);
      if (NETWORK.has(plugin.name)) results.network.push(plugin.name);
      else results.ok.push(plugin.name);
    } catch (e) {
      const msg = String(e.message || e);
      // Los comandos de red fallan sin internet: eso es correcto
      if (NETWORK.has(plugin.name) && /fetch|network|HTTP|ENOTFOUND|ECONN|abort|socket|timeout|No pude|No encontré|No se pudo|IA/i.test(msg)) {
        results.network.push(plugin.name);
      } else {
        results.fail.push([plugin.name, msg]);
      }
    }
  }

  /* Pruebas unitarias básicas */
  const unit = await unitTests();
  results.fail.push(...unit.fail);
  results.ok.push(...unit.ok.map(n => `unit:${n}`));

  /* Pruebas de conexión (401/440/515, sin sesión real) */
  const conn = await connectionTests();
  results.fail.push(...conn.fail);
  results.ok.push(...conn.ok.map(n => `unit:${n}`));

  /* Reporte */
  console.log(`${C.g}✅ OK (${results.ok.length})${C.x} ${C.d}${results.ok.join(', ')}${C.x}\n`);
  if (results.network.length) {
    console.log(`${C.y}🌐 REQUIEREN RED (${results.network.length})${C.x} ${C.d}${results.network.join(', ')}${C.x}\n`);
  }
  if (results.skip.length) {
    console.log(`${C.y}⏭️  OMITIDOS (${results.skip.length})${C.x} ${C.d}${results.skip.map(s => s[0]).join(', ')}${C.x}\n`);
  }
  if (results.fail.length) {
    console.log(`${C.r}❌ FALLOS (${results.fail.length})${C.x}`);
    for (const [name, msg] of results.fail) console.log(`   ${C.r}${name}${C.x}: ${msg}`);
    console.log();
    process.exitCode = 1;
  } else {
    console.log(`${C.g}${C.bold}🎉 TODAS LAS PRUEBAS PASARON${C.x}\n`);
  }

  db.forceSave();
  // limpieza de la base de pruebas
  try { fs.rmSync(path.join(ROOT, 'database', 'db.json'), { force: true }); } catch { }
  process.exit(process.exitCode || 0);
}

async function unitTests() {
  const ok = [], fail = [];
  const check = (name, fn) => {
    try { fn(); ok.push(name); } catch (e) { fail.push([`unit:${name}`, e.message]); }
  };
  const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

  const { safeEvalTest } = await import('./unit.js');
  const U = safeEvalTest();

  check('calc', () => assert(Math.abs(U.calc('12*(5+3)/2') - 48) < 1e-9, 'resultado incorrecto'));
  check('calc-injection', () => { let threw = false; try { U.calc('process.exit(1)'); } catch { threw = true; } assert(threw, 'no bloqueó código malicioso'); });
  check('nivel', () => assert(U.levelFromXp(0) === 1 && U.levelFromXp(50) === 2, 'fórmula de nivel'));
  check('nivel2', () => assert(U.levelFromXp(1150) === 5, `nivel incorrecto: ${U.levelFromXp(1150)}`));
  check('trivia', () => assert(U.checkTrivia({ a: 'japon', alias: [] }, 'Japón') === true, 'normalización de respuestas'));
  check('slug', () => assert(U.slugify('Mi Blog Ñandú 2026!') === 'mi-blog-nandu-2026', U.slugify('Mi Blog Ñandú 2026!')));
  check('bytes', () => assert(U.formatBytes(1536) === '1.5 KB', U.formatBytes(1536)));
  check('pid', () => assert(U.videoIdOf('https://youtu.be/dQw4w9WgXcQ') === 'dQw4w9WgXcQ', 'parseo de id de YouTube'));
  check('jid', () => assert(U.numberFromJid('5216671234567:12@s.whatsapp.net') === '5216671234567', 'número de JID'));
  check('texto-reves', () => assert([...'hola'].reverse().join('') === 'aloh', 'reverse'));

  /* ── Silenciador de libsignal (logs de "Bad MAC") ──
     Se prueba en un proceso aparte para capturar lo que libsignal escribe
     realmente en stderr. */
  const { spawnSync } = await import('node:child_process');
  const probe = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { silenceSignalLogs, signalStats, markConnected } from './lib/silence.js';
    silenceSignalLogs();
    console.error('Failed to decrypt message with any known session...');
    console.error('Session error:' + new Error('Bad MAC Error: Bad MAC'), new Error('x').stack);
    console.info('Closing session:', { no: 'debe filtrarse' });
    console.error('mensaje real del bot');
    for (let i = 0; i < 6; i++) console.error('Failed to decrypt message with any known session...');
    markConnected(); // resumen único al conectar
    process.stdout.write('STATS=' + JSON.stringify(signalStats()));
  `], { cwd: ROOT, encoding: 'utf8' });

  check('silence-noise', () => assert(
    !/Failed to decrypt|Session error|Closing session/.test(probe.stderr || ''),
    `el ruido de libsignal se sigue imprimiendo: ${(probe.stderr || '').slice(0, 120)}`
  ));
  check('silence-real', () => assert(
    (probe.stderr || '').includes('mensaje real del bot'),
    'el filtro bloqueó un mensaje legítimo'
  ));
  check('silence-count', () => {
    const m = /STATS=(\{.*\})/.exec(probe.stdout || '');
    assert(m, 'no devolvió estadísticas');
    const st = JSON.parse(m[1]);
    assert(st.undecryptable === 7, `conteo de perdidos incorrecto: ${m[1]}`);
    assert(st.rekeys === 1, `conteo de sesiones renovadas incorrecto: ${m[1]}`);
  });

  check('silence-una-vez', () => {
    // Una ráfaga de avisos debe producir UN solo bloque (3 líneas), no uno por mensaje
    const avisos = (probe.stderr || '').split('\n').filter(l => /\[WhatsApp\]/.test(l));
    assert(avisos.length === 1, `mostró ${avisos.length} avisos en vez de 1`);
  });

  /* ── Escudo anti-restricción ── */
  const S = await import('../lib/shield.js');
  const { db: DB } = await import('../lib/database.js');
  S.shield.enforceInTest = true; // aquí sí queremos validar los límites
  S.shieldConfig({ horarioSilencio: { desde: null, hasta: null }, maxNuevosPorDia: 0, enfriamientoMin: 0 });

  check('shield-limite', () => {
    S.shieldConfig({ maxPorMinuto: 3, pausaMs: 0, calentamientoHoras: 0 });
    S.shield.sent = [];
    for (let i = 0; i < 3; i++) {
      assert(S.canSend('1@s.whatsapp.net', `texto distinto ${i} ${Date.now()}`).ok, `bloqueó antes del límite (${i})`);
      S.markSent('1@s.whatsapp.net', `texto distinto ${i} ${Date.now()}`);
    }
    const v = S.canSend('1@s.whatsapp.net', 'otro mensaje distinto');
    S.shield.sent = [];
    assert(!v.ok && /Límite/i.test(v.reason || ''), `no bloqueó al pasar el límite: ${JSON.stringify(v)}`);
  });

  check('shield-repetido', () => {
    S.shieldConfig({ maxPorMinuto: 100, maxRepetidos: 2, pausaMs: 0 });
    S.shield.fingerprints.clear();
    S.shield.chatsHora = [];
    const texto = 'mensaje identico para todos';
    S.markSent('a@s.whatsapp.net', texto);
    S.markSent('b@s.whatsapp.net', texto);
    const v = S.canSend('c@s.whatsapp.net', texto);
    S.shield.fingerprints.clear();
    assert(!v.ok && /texto/i.test(v.reason || ''), `no detectó el texto repetido: ${JSON.stringify(v)}`);
  });

  check('shield-pausa', () => {
    S.shieldConfig({ enPausa: true });
    const v = S.canSend('a@s.whatsapp.net', 'hola');
    S.shieldConfig({ enPausa: false });
    assert(!v.ok && /pausa/i.test(v.reason || ''), 'la pausa no bloquea envíos');
  });

  check('shield-desconocidos', () => {
    const jid = '19999999999@s.whatsapp.net';
    assert(!S.isKnownChat(jid), 'un JID nuevo no debería ser conocido');
    DB.data.chats[jid] = { firstSeen: Date.now() };
    assert(S.isKnownChat(jid), 'tras escribir, el chat debe ser conocido');
    delete DB.data.chats[jid];
    assert(S.isKnownChat('123@g.us'), 'los grupos deben considerarse conocidos');
  });

  check('shield-reporte', () => {
    const r = S.shieldReport();
    assert(typeof r.limiteEfectivo === 'number' && r.limiteEfectivo > 0, 'reporte sin límite');
    assert(typeof r.bloqueados === 'number', 'reporte sin contador');
  });

  /* ── Capas nuevas del escudo v2 ── */

  check('shield-niveles', () => {
    const estricto = S.setShieldLevel('estricto');
    const relajado = S.setShieldLevel('relajado');
    S.setShieldLevel('estricto');
    assert(estricto && relajado, 'los niveles no existen');
    assert(estricto.maxPorMinuto < relajado.maxPorMinuto, 'relajado debe permitir más');
    assert(S.setShieldLevel('inventado') === null, 'aceptó un nivel inventado');
    assert(S.shieldConfigCurrent().nivel === 'estricto', `quedó en ${S.shieldConfigCurrent().nivel}`);
  });

  check('shield-silencio', () => {
    S.shieldConfig({ horarioSilencio: { desde: 1, hasta: 7 } });
    const night = new Date('2026-01-15T03:30:00-07:00'); // 04:30 en México
    const noon = new Date('2026-01-15T13:00:00-07:00');
    assert(S.inQuietHours(night) === true, 'no detectó el silencio de madrugada');
    assert(S.inQuietHours(noon) === false, 'bloqueó a mediodía');
    const left = S.quietMinutesLeft(night);
    assert(left > 60 && left <= 180, `minutos restantes raros: ${left}`);
    /* canSend() usa la hora real: se fuerza un rango de 24 h para comprobar el
       bloqueo sin depender de la hora a la que se ejecuten las pruebas. */
    S.shieldConfig({ horarioSilencio: { desde: 0, hasta: 23 } });
    const v = S.canSend('1@s.whatsapp.net', 'buenas noches');
    S.shieldConfig({ horarioSilencio: { desde: null, hasta: null } });
    assert(!v.ok && v.code === 'silencio', `no bloqueó en silencio: ${JSON.stringify(v)}`);
  });

  check('shield-horario-cruza-medianoche', () => {
    S.shieldConfig({ horarioSilencio: { desde: 22, hasta: 6 } });
    const at = h => new Date(`2026-01-15T${String(h).padStart(2, '0')}:00:00-07:00`);
    const r = { 23: S.inQuietHours(at(23)), 2: S.inQuietHours(at(2)), 12: S.inQuietHours(at(12)) };
    S.shieldConfig({ horarioSilencio: { desde: null, hasta: null } });
    assert(r[23] && r[2] && !r[12], `ventana mal calculada: ${JSON.stringify(r)}`);
  });

  check('shield-acciones-riesgo', () => {
    S.shieldConfig({ permitirDifusion: false, permitirEstados: false, permitirCrearGrupos: false, permitirInvitaciones: false });
    const dif = S.canDoAction('difusion');
    const est = S.canDoAction('estado');
    const gru = S.canDoAction('crear-grupo');
    const inv = S.canDoAction('invitacion');
    assert(!dif.ok && !est.ok && !gru.ok && !inv.ok, 'alguna acción de riesgo no está bloqueada');
    S.shieldConfig({ permitirDifusion: true, permitirEstados: true, permitirCrearGrupos: true, permitirInvitaciones: true });
    const ok = S.canDoAction('difusion').ok && S.canDoAction('estado').ok && S.canDoAction('crear-grupo').ok && S.canDoAction('invitacion').ok;
    S.shieldConfig({ permitirDifusion: false, permitirEstados: false, permitirCrearGrupos: false, permitirInvitaciones: false });
    assert(ok, 'no se pudieron activar las acciones con .seguridad … on');
  });

  check('shield-estados-bloqueado', () => {
    S.shieldConfig({ permitirEstados: false, horarioSilencio: { desde: null, hasta: null } });
    const v = S.canSend('status@broadcast', 'hola estado');
    S.shieldConfig({ permitirEstados: false });
    assert(!v.ok && v.code === 'estado', `permitió publicar un estado: ${JSON.stringify(v)}`);
  });

  check('shield-bloqueo-numero', () => {
    S.shieldConfig({ bloqueados: ['5216670000009'], horarioSilencio: { desde: null, hasta: null } });
    const v = S.canSend('5216670000009@s.whatsapp.net', 'hola');
    S.shieldConfig({ bloqueados: [] });
    assert(!v.ok && v.code === 'bloqueado', 'escribió a un número bloqueado');
  });

  check('shield-confianza', () => {
    S.shieldConfig({ confianza: ['5216670000010'], maxPorMinuto: 5, enfriamientoMin: 0, horarioSilencio: { desde: null, hasta: null } });
    S.shield.sent = Array.from({ length: 40 }, () => Date.now());
    const amigo = S.canSend('5216670000010@s.whatsapp.net', 'hola');
    const otro = S.canSend('5216670000011@s.whatsapp.net', 'hola');
    S.shield.sent = [];
    S.shieldConfig({ confianza: [] });
    assert(amigo.ok && amigo.trusted === true, 'la confianza no saltó el límite');
    assert(!otro.ok, 'el límite no se aplicó a un número normal');
  });

  check('shield-nuevos-por-dia', () => {
    S.shieldConfig({ maxNuevosPorDia: 2, maxPorMinuto: 100, maxPorHora: 1000, maxChatsPorHora: 100, enfriamientoMin: 0, horarioSilencio: { desde: null, hasta: null } });
    S.shield.nuevosHoy = { dia: '', jids: [] };
    S.shield.sent = []; S.shield.chatsHora = []; S.shield.fingerprints.clear();
    const a = '5216670000101@s.whatsapp.net';
    const b = '5216670000102@s.whatsapp.net';
    const c = '5216670000103@s.whatsapp.net';
    assert(S.canSend(a, 'uno distinto').ok, 'bloqueó el primero');
    S.markSent(a, 'uno distinto');
    assert(S.canSend(b, 'dos distinto').ok, 'bloqueó el segundo');
    S.markSent(b, 'dos distinto');
    const v = S.canSend(c, 'tres distinto');
    S.shield.nuevosHoy = { dia: '', jids: [] };
    S.shield.sent = []; S.shield.chatsHora = []; S.shield.fingerprints.clear();
    assert(!v.ok && v.code === 'nuevos', `no limitó los números nuevos: ${JSON.stringify(v)}`);
  });

  check('shield-verificar-existencia', () => {
    assert(S.existsFromResult([{ jid: 'x@s.whatsapp.net', exists: true }]) === true, 'no reconoció un número válido');
    assert(S.existsFromResult([{ jid: 'x@s.whatsapp.net', exists: false }]) === false, 'no detectó un número inexistente');
    assert(S.existsFromResult(undefined) === true, 'bloqueó el envío cuando no hubo respuesta de red');
    assert(S.existsFromResult([]) === true, 'bloqueó el envío con respuesta vacía');
  });

  check('shield-menciones', () => {
    S.shieldConfig({ maxMenciones: 50, horarioSilencio: { desde: null, hasta: null } });
    const pocas = S.canMention(12);
    const muchas = S.canMention(500);
    assert(pocas.ok, 'bloqueó un tagall normal');
    assert(!muchas.ok && /spam/i.test(muchas.reason || ''), 'no limitó las menciones masivas');
  });

  check('shield-aviso-unico', async () => {
    const M2 = await import('../lib/messages.js');
    const { MockSock: MS } = await import('./mock.js');
    const fake = new MS();
    const a = await M2.sendNotice(fake, fake.jid, 'aviso A');
    const b = await M2.sendNotice(fake, fake.jid, 'aviso B');
    const c = await M2.sendNotice(fake, fake.jid, 'aviso C', { everyMs: 0 });
    assert(Boolean(a) && b === null && Boolean(c), 'el aviso de seguridad no se limita a una vez');
  });

  /* ── 🎯 Modo grupo ── */

  check('shield-modo-grupo', () => {
    const m = S.setGroupMode(true);
    const esperado = [
      ['modo', 'grupo'],
      ['ignorarPrivadosDeDesconocidos', true],
      ['soloGruposConocidos', true],
      ['permitirDifusion', false],
      ['permitirEstados', false],
      ['permitirCrearGrupos', false],
      ['permitirInvitaciones', false],
      ['verificarExistencia', true],
      ['maxMenciones', 50],
      ['silencioEnGrupos', false]
    ];
    const mal = esperado.filter(([k, v]) => m[k] !== v).map(([k]) => k);
    assert(mal.length === 0, `el modo grupo no aplicó: ${mal.join(', ')}`);
    S.setGroupMode(false);
    assert(S.shieldConfigCurrent().modo === 'libre', 'no se pudo salir del modo grupo');
  });

  check('shield-grupo-nuevo-no-habla-primero', () => {
    const grupo = '120363000000099999@g.us';
    S.shieldConfig({ soloGruposConocidos: true, minDiasEnGrupo: 2, horarioSilencio: { desde: null, hasta: null }, enfriamientoMin: 0, maxNuevosPorDia: 0, calentamientoHoras: 0 });
    DB.data.chats[grupo] = { firstSeen: Date.now() };
    const primero = S.canSend(grupo, 'hola grupo', { proactivo: true });
    const respuesta = S.canSend(grupo, 'respondiendo', { proactivo: false });
    delete DB.data.chats[grupo];
    assert(!primero.ok && primero.code === 'grupo-nuevo', `habló primero en un grupo recién añadido: ${JSON.stringify(primero)}`);
    assert(respuesta.ok, `no puede responder en un grupo nuevo: ${JSON.stringify(respuesta)}`);
  });

  check('shield-grupo-sin-silencio', () => {
    S.shieldConfig({ silencioEnGrupos: false, horarioSilencio: { desde: 0, hasta: 23 }, minDiasEnGrupo: 0, maxNuevosPorDia: 0, calentamientoHoras: 0, enfriamientoMin: 0 });
    const enGrupo = S.canSend('120363000000088888@g.us', 'buenas');
    const enPrivado = S.canSend('5216670000777@s.whatsapp.net', 'buenas');
    S.shieldConfig({ silencioEnGrupos: true });
    const grupoEstricto = S.canSend('120363000000077777@g.us', 'buenas');
    S.shieldConfig({ horarioSilencio: { desde: null, hasta: null }, silencioEnGrupos: false });
    assert(enGrupo.ok, `el grupo quedó bloqueado por el silencio: ${JSON.stringify(enGrupo)}`);
    assert(!enPrivado.ok && enPrivado.code === 'silencio', 'el privado no respeta el silencio');
    assert(!grupoEstricto.ok && grupoEstricto.code === 'silencio', 'silencioEnGrupos no se aplica en el grupo');
  });

  check('shield-dueno-siempre-pasa', () => {
    DB.set('bot.phoneNumber', '5216671234000');
    S.shieldConfig({ horarioSilencio: { desde: 0, hasta: 23 }, maxPorMinuto: 5, enPausa: false });
    S.shield.sent = Array.from({ length: 50 }, () => Date.now());
    const v = S.canSend('5216671234000@s.whatsapp.net', 'menu');
    S.shield.sent = [];
    S.shieldConfig({ horarioSilencio: { desde: null, hasta: null } });
    assert(v.ok && v.trusted === true, `el dueño quedó bloqueado: ${JSON.stringify(v)}`);
  });

  check('shield-ritmo-humano', () => {
    S.shieldConfig({ pausaMs: 0, jitterMs: 0, enfriamientoMin: 0, calentamientoHoras: 0, maxPorMinuto: 30 });
    const r = S.shieldReport();
    assert(r.enfriando === false && r.calentando === false, 'calentamiento/enfriamiento mal calculados');
    assert(S.effectiveLimit() === 30, `sin calentamiento el límite debe ser 30, es ${S.effectiveLimit()}`);
    S.shieldConfig({ calentamientoHoras: 48 });
    const caliente = S.effectiveLimit();
    assert(S.isWarmingUp() === true && caliente < 30, `el calentamiento no baja el límite (${caliente})`);
    /* el descenso se comprueba con la función pura: el enfriamiento depende de
       la fecha del archivo de sesión, que en la suite no existe */
    const frio = S.limitFor(30, 'frio');
    assert(frio < caliente, `el enfriamiento (${frio}) debe ser más estricto que el calentamiento (${caliente})`);
    assert(S.limitFor(5, 'caliente') <= 5 && S.limitFor(5, 'frio') <= 5, 'el suelo subió el límite configurado');
    assert(S.limitFor(80, 'normal') === 80, 'el modo normal no respeta la configuración');
    S.shieldConfig({ calentamientoHoras: 0, enfriamientoMin: 0, maxPorMinuto: 20 });
  });

  /* ── Vinculación SOLO por código de 8 dígitos ── */
  const { ZyKronClient } = await import('../lib/client.js');
  const { connection: conn } = await import('../config.js');
  const savedPhone = conn.phoneNumber;
  const savedLog = process.env.ZYKRON_LOG;

  try {
    process.env.ZYKRON_LOG = 'off';
    conn.phoneNumber = '5216671234567';
    const c = new ZyKronClient();
    let calls = 0;
    c.wa = {
      requestPairingCode: async () => { calls++; return 'WXYZ9876'; },
      authState: { creds: { registered: false } },
      sendPresenceUpdate: async () => { }
    };
    const ok1 = await c.requestPairingCode(conn.phoneNumber);
    assert(ok1 === true && calls === 1, 'no pidió el código');
    assert(c.pairingCodeShown === true, 'no marcó el código como mostrado');

    // no duplica la petición
    await c.requestPairingCode(conn.phoneNumber);
    assert(calls === 1, `pidió el código dos veces (${calls})`);

    // refresco tras caducar
    c.lastPairingAt = 0;
    await c.refreshPairingCode();
    assert(calls === 2, `no refrescó el código (${calls})`);

    // con sesión registrada ya no pide nada
    c.wa.authState.creds.registered = true;
    const again = await c.refreshPairingCode();
    assert(again === false, 'pidió código con la sesión ya vinculada');

    // el QR ya no se imprime; en su lugar se pide el código
    c.wa.authState.creds.registered = false;
    c.pairingCodeShown = false;
    c.pairingRequested = false;
    c.lastPairingAt = 0;
    const printed = [];
    const realLog = console.log;
    console.log = (...a) => printed.push(a.join(' '));
    c.onConnectionUpdate({ connection: 'connecting', qr: '2@ABC,XYZ' });
    await new Promise(r => setTimeout(r, 1700));
    console.log = realLog;
    clearTimeout(c.pairingTimer);
    assert(calls === 3, `el QR no disparó la petición de código (${calls})`);
    assert(!printed.some(l => /█|▄|▀/.test(l)), 'se imprimió un QR en la terminal');
    conn.phoneNumber = savedPhone;
    process.env.ZYKRON_LOG = savedLog;
    ok.push('pair-codigo');
  } catch (e) {
    fail.push(['unit:pair-codigo', e.message]);
  }

  return { ok, fail };
}

main().catch(e => {
  console.error(`${C.r}Falló el arranque de pruebas:${C.x}`, e);
  process.exit(1);
});

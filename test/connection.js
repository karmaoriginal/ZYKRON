/**
 * Pruebas del manejo de desconexiones de WhatsApp.
 *
 * Simula los códigos que manda WhatsApp (401 conflict, 440 otra instancia,
 * 515 restart) y comprueba que el bot:
 *   • NO borre la sesión por un conflicto pasajero,
 *   • SÍ la borre cuando la sesión murió de verdad,
 *   • reconecte en cada caso.
 *
 * Usa una carpeta de sesión temporal: jamás toca database/session real.
 */

import fs from 'node:fs';
import path from 'node:path';
import { paths, connection } from '../config.js';
import { db } from '../lib/database.js';

/** Valor guardado de la pausa por restricción */
const DB_restricted = () => Number(db.get('bot.restrictedUntil') || 0);

const wait = ms => new Promise(r => setTimeout(r, ms));

export async function connectionTests() {
  const ok = [];
  const fail = [];
  const check = (name, cond, extra = '') => (cond ? ok.push(name) : fail.push([`conn:${name}`, extra || 'falló']));

  // Aísla la sesión y acelera los reintentos
  const realAuth = paths.auth;
  const realMin = connection.retry.min;
  const realMax = connection.retry.max;
  const tmpAuth = path.join(paths.tmp, 'test-session');
  paths.auth = tmpAuth;
  connection.retry.min = 20;
  connection.retry.max = 60;

  const { ZyKronClient } = await import('../lib/client.js');

  /** Cliente sin conexión real: solo cuenta los reintentos */
  const fake = () => {
    const c = new ZyKronClient();
    c.start = async () => { c.started = (c.started || 0) + 1; return c; };
    c.wa = { sendPresenceUpdate: async () => { } };
    return c;
  };
  const close = (code, msg = '') => ({
    connection: 'close',
    lastDisconnect: { error: { output: { statusCode: code }, message: msg } }
  });
  const makeSession = () => {
    fs.rmSync(tmpAuth, { recursive: true, force: true });
    fs.mkdirSync(tmpAuth, { recursive: true });
    fs.writeFileSync(path.join(tmpAuth, 'creds.json'), '{}');
  };
  const hasSession = () => fs.existsSync(path.join(tmpAuth, 'creds.json'));

  try {
    /* 401 con sesión que ya había conectado → conflicto pasajero: no se borra */
    makeSession();
    let c = fake();
    c.onConnectionUpdate({ connection: 'open' });
    c.onConnectionUpdate(close(401, 'Stream Errored (conflict)'));
    check('401-conflicto-conserva-sesion', hasSession());
    await wait(150);
    check('401-conflicto-reconecta', (c.started || 0) > 0, `reintentos=${c.started}`);

    /* 401 la primera vez sin haber conectado → aún no se borra */
    makeSession();
    c = fake();
    c.onConnectionUpdate(close(401, 'Stream Errored (conflict)'));
    check('401-primero-conserva-sesion', hasSession());

    /* 401 repetido con sesión vieja → logout real: sí se borra */
    makeSession();
    const oldCreds = new Date(Date.now() - 3 * 3_600_000);
    fs.utimesSync(path.join(tmpAuth, 'creds.json'), oldCreds, oldCreds);
    c = fake();
    c.loggedOutStreak = 2;
    c.onConnectionUpdate(close(401, 'Connection Failure'));
    check('401-repetido-borra-sesion', !hasSession());
    clearTimeout(c.reconnectTimer);

    /* 440 otra instancia → conserva y reintenta */
    makeSession();
    c = fake();
    c.onConnectionUpdate(close(440, 'Stream Errored (conflict)'));
    check('440-conserva-sesion', hasSession());
    check('440-reintenta', Boolean(c.reconnectTimer), 'no programó la reconexión');
    clearTimeout(c.reconnectTimer);

    /* 515 restart required (normal al vincular) → reconecta al instante */
    c = fake();
    c.onConnectionUpdate(close(515, 'restart required'));
    check('515-reconecta', Boolean(c.reconnectTimer), 'no programó la reconexión');
    clearTimeout(c.reconnectTimer);

    /* Antigüedad de la sesión */
    check('credsAgeMs', c.credsAgeMs() >= 0 && c.credsAgeMs() < 60_000, `valor=${c.credsAgeMs()}`);

    /* Sesión recién vinculada que no aguanta → cuenta restringida:
       deja de insistir, conserva la sesión y espera en grande. */
    makeSession();
    c = fake();
    c.onConnectionUpdate(close(401, 'Stream Errored (conflict)'));
    check('restriccion-primer-cierre-reintenta', Boolean(c.reconnectTimer));
    c.onConnectionUpdate(close(401, 'Connection Failure'));
    check('restriccion-detecta', c.isRestricted(), 'no detectó la restricción');
    check('restriccion-cancela-reintentos', !c.reconnectTimer, 'siguió reintentando cada pocos segundos');
    check('restriccion-conserva-sesion', hasSession(), 'borró la sesión sin motivo');
    check('restriccion-espera-larga', (c.restrictedUntil - Date.now()) >= 10 * 60_000, `espera=${Math.round((c.restrictedUntil - Date.now()) / 60000)} min`);
    check('restriccion-persiste', Number(DB_restricted()) > Date.now(), 'no se guardó para el próximo arranque');

    /* Arrancar mientras está restringido: no debe abrir socket alguno */
    const blocked = new ZyKronClient();
    blocked.restrictedUntil = Date.now() + 600_000;
    const genBefore = blocked.socketGen;
    await blocked.start();
    check('restriccion-no-insiste', blocked.socketGen === genBefore && !blocked.wa, 'abrió una conexión estando en espera');
    check('restriccion-reprograma', Boolean(blocked.restrictedTimer), 'no dejó nada programado');
    clearTimeout(blocked.restrictedTimer);

    /* la espera se alarga en cada ronda y queda guardada para el próximo arranque */
    check('restriccion-espera-progresiva', Number(db.get('bot.restrictedRounds')) >= 2 && Number(DB_restricted()) > Date.now(), `rondas=${db.get('bot.restrictedRounds')}`);

    /* ZYKRON_FORCE=1 salta la espera cuando ya habilitaron la cuenta */
    const forced = new ZyKronClient();
    forced.restrictedUntil = Date.now() + 600_000;
    check('restriccion-espera-por-defecto', forced.shouldWait() === true && forced.shouldWait(false) === true);
    process.env.ZYKRON_FORCE = '1';
    const skip = forced.shouldWait();
    delete process.env.ZYKRON_FORCE;
    check('restriccion-force-salta-espera', skip === false && forced.shouldWait() === true, 'ZYKRON_FORCE no saltó la espera');
    forced.restrictedUntil = 0;
    check('restriccion-termina-espera', forced.shouldWait() === false, 'sigue bloqueado con la espera vencida');

    /* Sesión vieja + 401 repetido → sí es un logout real: se borra */
    makeSession();
    const old = new Date(Date.now() - 3 * 3_600_000);
    fs.utimesSync(path.join(tmpAuth, 'creds.json'), old, old);
    c = fake();
    for (let i = 0; i < 3; i++) c.onConnectionUpdate(close(401, 'Connection Failure'));
    check('logout-real-borra', !hasSession(), 'no borró una sesión caducada');
    clearTimeout(c.reconnectTimer);
    clearTimeout(c.restrictedTimer);
  } finally {
    paths.auth = realAuth;
    connection.retry.min = realMin;
    connection.retry.max = realMax;
    try { fs.rmSync(tmpAuth, { recursive: true, force: true }); } catch { /* */ }
  }

  return { ok, fail };
}

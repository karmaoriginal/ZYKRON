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

    /* 401 repetido sin conectar nunca → sesión muerta: sí se borra */
    c.loggedOutStreak = 2;
    c.onConnectionUpdate(close(401, 'Stream Errored (conflict)'));
    check('401-repetido-borra-sesion', !hasSession());

    /* 440 otra instancia → conserva y reintenta */
    makeSession();
    c = fake();
    c.onConnectionUpdate(close(440, 'Stream Errored (conflict)'));
    check('440-conserva-sesion', hasSession());
    await wait(200);
    check('440-reintenta', (c.started || 0) > 0);

    /* 515 restart required (normal al vincular) → reconecta al instante */
    c = fake();
    c.onConnectionUpdate(close(515, 'restart required'));
    await wait(900);
    check('515-reconecta', (c.started || 0) > 0);

    /* Antigüedad de la sesión */
    check('credsAgeMs', c.credsAgeMs() >= 0 && c.credsAgeMs() < 60_000, `valor=${c.credsAgeMs()}`);
  } finally {
    paths.auth = realAuth;
    connection.retry.min = realMin;
    connection.retry.max = realMax;
    try { fs.rmSync(tmpAuth, { recursive: true, force: true }); } catch { /* */ }
  }

  return { ok, fail };
}

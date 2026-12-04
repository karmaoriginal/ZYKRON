#!/usr/bin/env node
/**
 * 🩺 Estado rápido de la cuenta y la sesión.
 *
 *   npm run estado
 *
 * Responde a la única pregunta que importa cuando WhatsApp falla:
 *   «¿puedo conectar ya, o tengo que esperar?»
 */

import fs from 'node:fs';
import path from 'node:path';
import { paths, bot } from '../config.js';
import { shieldReport, quietMinutesLeft } from '../lib/shield.js';
import { db } from '../lib/database.js';

const C = { g: '\x1b[32m', r: '\x1b[31m', y: '\x1b[33m', c: '\x1b[36m', d: '\x1b[90m', b: '\x1b[1m', x: '\x1b[0m' };
const line = (k, v) => `  ${C.c}${k.padEnd(18)}${C.x} ${v}`;

function ago(ms) {
  if (!Number.isFinite(ms)) return 'sin sesión guardada';
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `hace ${s} s`;
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${(s / 3600).toFixed(1)} h`;
  return `hace ${Math.round(s / 86400)} días`;
}

const credsFile = path.join(paths.auth, 'creds.json');
let credsAge = Infinity;
try { credsAge = Date.now() - fs.statSync(credsFile).mtimeMs; } catch { /* sin sesión */ }

const restrictedUntil = Number(db.get('bot.restrictedUntil') || 0);
const restricted = restrictedUntil > Date.now();
const rounds = Number(db.get('bot.restrictedRounds') || 1);
const minsLeft = Math.ceil((restrictedUntil - Date.now()) / 60_000);
const leftTxt = minsLeft >= 60 ? `${Math.floor(minsLeft / 60)} h ${minsLeft % 60} min` : `${minsLeft} min`;
const seguridad = db.get('bot.seguridad') || {};
const phone = db.get('bot.phoneNumber') || '';

console.log(`\n${C.b}🩺 ESTADO DE ${bot.name}${C.x}\n`);
console.log(line('Número', phone ? `+${phone}` : `${C.y}no guardado${C.x}`));
console.log(line('Sesión', credsAge === Infinity ? `${C.y}no vinculada${C.x}` : `vinculada ${ago(credsAge)}`));
console.log(line('Modo', db.bot.public ? `${C.y}público${C.x}  ${C.d}(.modo privado si la cuenta está restringida)${C.x}` : 'privado ✅'));
const esc = shieldReport();
const riesgos = [
  esc.permitirDifusion && 'difusiones',
  esc.permitirEstados && 'estados',
  esc.permitirCrearGrupos && 'crear grupos',
  esc.permitirInvitaciones && 'invitaciones'
].filter(Boolean);
console.log(line('Modo escudo', esc.modo === 'grupo' ? `🎯 grupo · ${esc.limiteEfectivo}/min` : `libre · ${esc.limiteEfectivo}/min`));
console.log(line('Escudo', esc.enPausa
  ? `${C.y}envíos en pausa${C.x}  ${C.d}(.seguridad auto on)${C.x}`
  : `${esc.nivel} · ${esc.limiteEfectivo}/min${esc.enfriando ? ' (enfriamiento)' : esc.calentando ? ' (calentamiento)' : ''}`));
if (riesgos.length) console.log(line('', `${C.y}⚠ acciones de riesgo activas: ${riesgos.join(', ')}${C.x}`));
if (esc.enSilencio) {
  const q = quietMinutesLeft();
  console.log(line('Silencio', `${C.y}😴 activo${C.x} · quedan ~${Math.floor(q / 60)} h ${q % 60} min`));
}

console.log('');
if (restricted) {
  console.log(`${C.r}${C.b}⏸️  Cuenta restringida por WhatsApp: quedan ~${leftTxt}.${C.x}`);
  console.log(`   No insistas: cada intento de conexión cuenta en contra.`);
  console.log(`   El bot reintenta solo cuando pase la espera${rounds > 1 ? ` (espera #${rounds}, se alarga si vuelve a fallar)` : ''}.`);
  console.log(`   ${C.y}⚠ No uses "npm run reset" ahora${C.x}: volver a vincular gasta un`);
  console.log(`   cupo de dispositivo y no levanta la restricción.`);
  console.log(`   ${C.d}Si la app ya muestra la cuenta habilitada, fuerza un intento:${C.x}`);
  console.log(`   ${C.c}ZYKRON_FORCE=1 npm start${C.x}\n`);
} else if (credsAge === Infinity) {
  console.log(`${C.y}ℹ${C.x} Sin sesión: arranca con ${C.c}npm start${C.x} y vincúlala con el código de 8 dígitos.\n`);
} else if (credsAge < 30 * 60_000) {
  console.log(`${C.y}ℹ${C.x} Sesión recién creada: si WhatsApp la rechaza (401 repetido), casi seguro\n   la cuenta está restringida. Espera a que quiten el aviso del teléfono.\n`);
} else {
  console.log(`${C.g}✔${C.x} Todo listo: arranca con ${C.c}npm start${C.x}\n`);
}

if (!restricted) console.log(`${C.d}Si necesitas volver a vincular: npm run reset${C.x}\n`);

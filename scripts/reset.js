#!/usr/bin/env node
/**
 * Borra la sesión de WhatsApp y deja el bot listo para vincular con un
 * código nuevo de 8 dígitos.
 *
 *   npm run reset          (pide confirmación)
 *   npm run reset -- --yes (sin preguntar)
 *
 * Úsalo cuando:
 *   • cerraste la sesión desde el teléfono (Dispositivos vinculados → cerrar)
 *   • el log dice "Stream Errored (conflict)" y ya cerraste las otras instancias
 *   • el bot deja de responder y `npm run doctor` no encuentra nada
 *
 * NO borra usuarios, monedas, grupos ni configuración: solo database/session.
 */

import fs from 'node:fs';
import readline from 'node:readline';
import { paths } from '../config.js';

const C = { g: '\x1b[32m', r: '\x1b[31m', y: '\x1b[33m', c: '\x1b[36m', d: '\x1b[90m', x: '\x1b[0m' };

async function confirm(question) {
  // Lector por iterador: funciona también con entrada redirigida (pipes)
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  process.stdout.write(question);
  for await (const line of rl) {
    rl.close();
    return line.trim();
  }
  rl.close();
  return '';
}

async function main() {
  const auth = paths.auth;
  const forced = process.argv.includes('--yes') || process.argv.includes('-y');

  if (!fs.existsSync(auth)) {
    console.log(`${C.y}ℹ${C.x} No hay sesión guardada en ${C.d}${auth}${C.x}`);
    console.log(`   Inicia el bot con ${C.c}npm start${C.x} y vincúlalo con el código de 8 dígitos.`);
    return;
  }

  const files = fs.readdirSync(auth);
  const size = files.reduce((n, f) => {
    try { return n + fs.statSync(`${auth}/${f}`).size; } catch { return n; }
  }, 0);

  /* 🛡️ Si la cuenta está restringida, borrar la sesión NO arregla nada y
     gasta un cupo de dispositivos vinculados (WhatsApp permite 4). */
  try {
    const { db } = await import('../lib/database.js');
    const until = Number(db.get('bot.restrictedUntil') || 0);
    if (until > Date.now()) {
      const min = Math.ceil((until - Date.now()) / 60_000);
      console.log(`\n${C.r}⏸️  La cuenta está en espera por restricción (~${min} min).${C.x}`);
      console.log(`   Borrar la sesión ${C.y}NO${C.x} levanta la restricción: el bloqueo es de la`);
      console.log(`   cuenta, no del archivo. Además gastarías un cupo de dispositivos.`);
      console.log(`   Espera a que WhatsApp muestre la cuenta habilitada.\n`);
      console.log(`   Si de todas formas quieres hacerlo: ${C.c}npm run reset -- --yes${C.x}\n`);
      if (!forced) return;
    }
  } catch { /* sin base de datos todavía */ }

  console.log(`\n${C.c}🗑️  Reiniciar la sesión de WhatsApp${C.x}`);
  console.log(`   Carpeta : ${auth}`);
  console.log(`   Archivos: ${files.length} (${(size / 1024).toFixed(0)} KB)`);
  console.log(`   ${C.d}Se conservan usuarios, monedas, grupos y configuración.${C.x}\n`);

  if (!forced) {
    const a = await confirm('¿Borrar la sesión y pedir un código nuevo? (s/n) ');
    if (!/^s|y/i.test(a)) {
      console.log(`${C.y}Cancelado.${C.x} No se tocó nada.\n`);
      return;
    }
  }

  fs.rmSync(auth, { recursive: true, force: true });
  fs.mkdirSync(auth, { recursive: true });

  console.log(`${C.g}✔ Sesión borrada.${C.x}`);
  console.log(`\n   ${C.c}Ahora ejecuta:${C.x}  ${C.y}npm start${C.x}`);
  console.log(`   ${C.d}Te pedirá el número y dará un código de 8 dígitos.${C.x}\n`);
}

main().catch(e => {
  console.error(`${C.r}✖ ${e.message}${C.x}`);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * 🔄 Actualiza ZYKRON a la última versión sin perder nada.
 *
 *   npm run update          → actualiza (pide confirmación si hay cambios locales)
 *   npm run update -- --yes → sin preguntar
 *   npm run update -- --check → solo dice si hay novedades
 *
 * Qué hace:
 *   1. Guarda una copia de seguridad de database/db.json y de database/session
 *   2. Trae los cambios de GitHub (rama configurada)
 *   3. Instala dependencias nuevas (con --allow-git=all, el arreglo de npm 12)
 *   4. Regenera la portada del menú si hace falta
 *   5. Verifica los comandos y te avisa de la versión instalada
 *
 * NUNCA borra: usuarios, monedas, grupos, notas ni la sesión de WhatsApp.
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import { ROOT, paths } from '../config.js';

const C = { g: '\x1b[32m', r: '\x1b[31m', y: '\x1b[33m', c: '\x1b[36m', d: '\x1b[90m', b: '\x1b[1m', x: '\x1b[0m' };
const say = (icon, msg) => console.log(`${icon} ${msg}`);
const die = msg => { console.error(`\n${C.r}✖ ${msg}${C.x}\n`); process.exit(1); };

/** Ejecuta un comando mostrando su salida solo si falla */
function run(cmd, args, { silent = true } = {}) {
  try {
    return execFileSync(cmd, args, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: silent ? ['ignore', 'pipe', 'pipe'] : 'inherit',
      timeout: 15 * 60 * 1000
    }).trim();
  } catch (e) {
    return { error: e, stdout: e.stdout?.toString?.() || '', stderr: e.stderr?.toString?.() || '' };
  }
}

async function confirm(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  process.stdout.write(question);
  for await (const line of rl) { rl.close(); return line.trim(); }
  rl.close();
  return '';
}

function stamp() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

async function main() {
  const argv = process.argv.slice(2);
  const yes = argv.includes('--yes') || argv.includes('-y');
  const onlyCheck = argv.includes('--check') || argv.includes('--dry-run');

  /* ¿Estamos en un repo git? Si descargaste el ZIP, no habrá .git */
  const isGit = fs.existsSync(path.join(ROOT, '.git'));
  if (!isGit) {
    console.log(`\n${C.y}ℹ${C.x} Esta copia no viene de git (¿descargaste el ZIP?).`);
    console.log(`   Lo más fácil: descarga de nuevo el ZIP y copia encima tu carpeta ${C.d}database/${C.x}`);
    console.log(`   O clona con: ${C.c}git clone https://github.com/karmaoriginal/ZYKRON${C.x}\n`);
    return;
  }

  console.log(`\n${C.c}${C.b}🔄 Actualizando ZYKRON${C.x}\n`);

  const branch = (run('git', ['rev-parse', '--abbrev-ref', 'HEAD']) || 'main').toString().trim();
  const before = run('git', ['rev-parse', '--short', 'HEAD']);
  console.log(`   Rama      : ${C.c}${branch}${C.x}`);
  console.log(`   Versión   : ${C.c}${before}${C.x}`);

  /* 1. Novedades */
  say('📡', 'Buscando actualizaciones en GitHub…');
  const fetch = run('git', ['fetch', '--all', '--prune']);
  if (fetch.error) {
    die(`No pude conectar con GitHub.\n   ${(fetch.stderr || fetch.error.message || '').split('\n')[0]}`);
  }

  const remote = run('git', ['rev-parse', '--short', `origin/${branch}`]);
  if (remote.error) die(`La rama origin/${branch} no existe.`);
  const behind = run('git', ['rev-list', '--count', `HEAD..origin/${branch}`]);
  const commits = Number(behind) || 0;

  if (commits === 0) {
    console.log(`\n${C.g}✔ Ya estás en la última versión (${before}).${C.x}\n`);
    return;
  }
  console.log(`   Nuevos    : ${C.g}${commits} commit(s)${C.x} → ${C.g}${remote}${C.x}\n`);

  const log = run('git', ['log', '--oneline', '--no-decorate', `HEAD..origin/${branch}`]);
  if (log && !log.error) {
    console.log(`${C.d}${String(log).split('\n').slice(0, 8).map(l => '   · ' + l).join('\n')}${C.x}\n`);
  }

  if (onlyCheck) {
    console.log(`${C.y}ℹ${C.x} Modo comprobación: no cambié nada. Ejecuta ${C.c}npm run update${C.x} para aplicarlo.\n`);
    return;
  }

  /* 2. ¿Hay cambios locales que se perderían? */
  const dirty = run('git', ['status', '--porcelain']);
  const localChanges = String(dirty || '').split('\n').filter(l => l.trim() && !l.includes('database/') && !l.includes('tmp/'));
  if (localChanges.length && !yes) {
    console.log(`${C.y}⚠ Tienes archivos modificados:${C.x}`);
    for (const l of localChanges.slice(0, 10)) console.log(`   ${l}`);
    console.log(`\n${C.d}Se guardarán en un stash antes de actualizar (recuperables con: git stash list)${C.x}\n`);
    const a = await confirm('¿Continuar? (s/n) ');
    if (!/^s|y/i.test(a)) { console.log(`${C.y}Cancelado.${C.x} No cambié nada.\n`); return; }
  }

  /* 3. Copia de seguridad de los datos */
  const backupDir = path.join(ROOT, 'database', 'backups', `update-${stamp()}`);
  try {
    fs.mkdirSync(backupDir, { recursive: true });
    for (const f of ['db.json', 'store.json']) {
      const src = path.join(paths.database.replace(/db\.json$/, ''), f);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(backupDir, f));
    }
    if (fs.existsSync(paths.auth)) {
      fs.cpSync(paths.auth, path.join(backupDir, 'session'), { recursive: true });
    }
    say('💾', `Copia de seguridad: ${C.d}${path.relative(ROOT, backupDir)}${C.x}`);
  } catch (e) {
    say('⚠', `No pude hacer la copia de seguridad (${e.message}). Sigo igual.`);
  }

  /* 4. Traer los cambios */
  if (localChanges.length) {
    const stash = run('git', ['stash', 'push', '-u', '-m', `zykron-update-${stamp()}`]);
    if (stash.error) die(`No pude guardar tus cambios locales: ${stash.stderr || stash.error.message}`);
    say('📦', 'Tus cambios locales quedaron en un stash (git stash list)');
  }

  say('⬇️', `Descargando ${commits} commit(s)…`);
  const pull = run('git', ['merge', '--ff-only', `origin/${branch}`]);
  if (pull.error) {
    // Si el ff-only falla, intenta rebase y, si tampoco, aborta limpio
    const rebase = run('git', ['rebase', `origin/${branch}`]);
    if (rebase.error) {
      run('git', ['rebase', '--abort']);
      die(`No pude actualizar (conflicto de archivos).\n   ${(pull.stderr || pull.error.message || '').split('\n')[0]}\n   Prueba: git reset --hard origin/${branch}`);
    }
  }
  const after = run('git', ['rev-parse', '--short', 'HEAD']);
  say('✅', `Ahora estás en ${C.g}${after}${C.x}`);

  /* 5. Dependencias nuevas */
  say('📦', 'Instalando dependencias (con --allow-git=all)…');
  const depsChanged = run('git', ['diff', '--name-only', `${before}..HEAD`, '--', 'package.json', 'package-lock.json']);
  if (!depsChanged.error && String(depsChanged).trim()) {
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const install = run(npm, ['install', '--no-audit', '--no-fund', '--allow-git=all']);
    if (install.error) {
      const retry = run(npm, ['install', '--no-audit', '--no-fund', '--allow-git=all', '--strict-ssl=false']);
      if (retry.error) {
        say('⚠', 'No se pudieron instalar las dependencias. Ejecuta a mano:');
        console.log(`   ${C.c}npm install --allow-git=all${C.x}`);
      } else say('✅', 'Dependencias instaladas');
    } else say('✅', 'Dependencias instaladas');
  } else {
    say('✔', 'Sin dependencias nuevas');
  }

  /* 6. Portada del menú */
  if (!fs.existsSync(path.join(ROOT, 'assets', 'menu-banner.jpg'))) {
    run(process.execPath, [path.join(ROOT, 'scripts', 'make-banner.js')], { silent: false });
  }

  /* 7. Verificación final */
  try {
    const out = execFileSync(process.execPath, ['-e',
      `import('./lib/plugins.js').then(async m=>{await m.registry.loadAll();process.stdout.write('COUNT=' + m.registry.all().length)})`
    ], { cwd: ROOT, encoding: 'utf8', timeout: 120000, env: { ...process.env, ZYKRON_LOG: 'off' } });
    const count = /COUNT=(\d+)/.exec(out)?.[1] || '?';
    say('🧩', `${count} comandos cargados`);
  } catch {
    say('⚠', 'No pude verificar los comandos. Ejecuta: npm run doctor');
  }

  console.log(`\n${C.g}${C.b}🎉 Actualizado a ${after}${C.x}`);
  console.log(`   ${C.c}Arranca el bot con:${C.x} ${C.y}npm start${C.x}`);
  console.log(`   ${C.d}Si algo raro pasa: npm run doctor${C.x}\n`);
}

main().catch(e => die(e.message));

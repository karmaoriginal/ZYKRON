/**
 * Utilidades de git para los scripts de instalación/actualización.
 *
 * Se usa execFileSync (sin shell) para que funcione igual en Termux,
 * Linux, macOS y Windows.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from '../config.js';

/** Ejecuta git. Devuelve {ok, out, err} sin lanzar excepciones. */
export function git(args, { timeout = 120_000 } = {}) {
  try {
    const out = execFileSync('git', args, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout
    }).trim();
    return { ok: true, out, err: '' };
  } catch (e) {
    return {
      ok: false,
      out: (e.stdout?.toString?.() || '').trim(),
      err: (e.stderr?.toString?.() || e.message || '').trim()
    };
  }
}

export function isGitRepo() {
  return fs.existsSync(path.join(ROOT, '.git'));
}

export function currentBranch() {
  const r = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  return r.ok ? r.out : '';
}

export function shortHash(ref = 'HEAD') {
  const r = git(['rev-parse', '--short', ref]);
  return r.ok ? r.out : '';
}

/** Archivos con cambios locales (excluye datos del bot y temporales). */
export function localChanges() {
  const r = git(['status', '--porcelain']);
  if (!r.ok) return [];
  return r.out
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .filter(l => !/database\/|tmp\/|\.log$|node_modules/.test(l))
    .map(l => l.replace(/^\S+\s+/, ''));
}

/**
 * Deja el árbol listo para un `git merge`.
 *  • package-lock.json: se restaura la versión de git (lo regenera npm)
 *  • otros cambios: se guardan en un stash
 * @returns {{stashed: string[], reset: string[]}}
 */
export function prepareForUpdate() {
  const stashed = [];
  const reset = [];

  // El lock se regenera solo: npm 12 lo reescribe al instalar y deja el
  // árbol sucio, lo que bloquea el siguiente `git pull`. Se restaura siempre.
  if (git(['diff', '--quiet', '--', 'package-lock.json']).ok === false) {
    if (git(['checkout', '--', 'package-lock.json']).ok) reset.push('package-lock.json');
  }

  const rest = localChanges().filter(f => f !== 'package-lock.json' && !f.startsWith('database/') && !f.startsWith('tmp/'));
  if (rest.length) {
    const msg = `zykron-update-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '')}`;
    const s = git(['stash', 'push', '-u', '-m', msg]);
    if (s.ok) stashed.push(...rest);
  }

  return { stashed, reset };
}

/** Intenta actualizar a origin/<branch> y devuelve el resultado. */
export function pullTo(branch) {
  const target = `origin/${branch}`;
  const merge = git(['merge', '--ff-only', target]);
  if (merge.ok) return { ok: true, out: merge.out };

  // Si el fast-forward no es posible, intenta rebase (historial limpio)
  const rebase = git(['rebase', target]);
  if (rebase.ok) return { ok: true, out: rebase.out };

  git(['rebase', '--abort']);
  git(['merge', '--abort']);
  return { ok: false, err: merge.err || rebase.err };
}

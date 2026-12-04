/**
 * Funciones puras reutilizadas por los tests y por otros módulos.
 */

import { levelFromXp } from '../lib/client.js';
import { checkTrivia } from '../lib/content.js';
import { slugify, formatBytes, numberFromJid } from '../lib/utils.js';
import { videoIdOf } from '../lib/ytdl.js';

export function calc(expr) {
  const clean = String(expr).replace(/\s+/g, '');
  if (!/^[0-9+\-*/%^().,]+$/.test(clean)) throw new Error('Solo números y operaciones');
  const js = clean.replace(/\^/g, '**').replace(/(\d),(\d)/g, '$1$2');
  // eslint-disable-next-line no-new-func
  const result = Function(`"use strict";return (${js})`)();
  if (typeof result !== 'number' || !Number.isFinite(result)) throw new Error('Resultado no válido');
  return result;
}

export function safeEvalTest() {
  return { calc, levelFromXp, checkTrivia, slugify, formatBytes, numberFromJid, videoIdOf };
}

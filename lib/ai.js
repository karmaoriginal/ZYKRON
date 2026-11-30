/**
 * 🤖 Inteligencia artificial sin dependencias externas.
 *
 * Usa cualquier API compatible con OpenAI (Groq, Google AI Studio, OpenRouter,
 * Together, Ollama local…). El dueño la configura con .setapi.
 *
 * Si no hay clave configurada se usan "motores gratuitos" (Pollinations).
 * Si todo falla, el bot responde con respuestas locales para no quedarse mudo.
 */

import { apis } from '../config.js';
import { db } from './database.js';
import { fetchJson, fetchText } from './utils.js';
import { logger } from './logger.js';

const PERSONALITY = `Eres ZYKRON, un asistente de WhatsApp creado por Chikitin.
Responde SIEMPRE en español, de forma breve (máximo 5 líneas), clara y con buena onda.
Puedes usar emojis con moderación. No inventes datos: si no sabes algo, dilo.`;

/** Configuración efectiva: lo guardado en la base manda sobre config.js */
export function aiConfig() {
  const saved = db.bot.apis || {};
  return {
    url: saved.aiUrl || apis.ai.url,
    key: saved.aiKey || apis.ai.key || process.env.ZYKRON_AI_KEY || '',
    model: saved.aiModel || apis.ai.model || 'openai',
    enabled: saved.aiEnabled !== false
  };
}

/**
 * Pregunta a la IA.
 * @param {string} prompt
 * @param {object} opts { system, history, maxTokens, temperature }
 * @returns {Promise<string>}
 */
export async function askAI(prompt, { system = PERSONALITY, history = [], maxTokens = 500, temperature = 0.8 } = {}) {
  const cfg = aiConfig();
  if (!cfg.enabled) throw new Error('La IA está desactivada (usa .toggle ai)');

  const messages = [
    ...history.slice(-8),
    { role: 'user', content: String(prompt).slice(0, 4000) }
  ];

  /* 1) API compatible con OpenAI (si hay URL/clave propios) */
  if (cfg.key && cfg.url.includes('/chat/completions')) {
    try {
      const res = await fetchJson(cfg.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${cfg.key}`
        },
        body: JSON.stringify({
          model: cfg.model,
          messages: [{ role: 'system', content: system }, ...messages],
          max_tokens: maxTokens,
          temperature
        }),
        timeoutMs: 45_000
      });
      const text = res?.choices?.[0]?.message?.content
        || res?.candidates?.[0]?.content?.parts?.[0]?.text
        || res?.response;
      if (text) return String(text).trim();
    } catch (e) {
      logger.debug(`IA principal falló: ${e.message}`);
    }
  }

  /* 2) Motor gratuito (Pollinations) */
  const tries = [
    `https://text.pollinations.ai/${encodeURIComponent(String(prompt).slice(0, 1500))}?model=openai&seed=${Math.floor(Math.random() * 1e6)}`,
    `https://text.pollinations.ai/${encodeURIComponent(`${system}\n\nUsuario: ${prompt}`)}?model=openai`
  ];
  for (const url of tries) {
    try {
      const text = (await fetchText(url, { timeoutMs: 35_000 })).trim();
      if (text && text.length > 1 && !text.startsWith('<')) return text.slice(0, 4000);
    } catch (e) {
      logger.debug(`IA gratuita falló: ${e.message}`);
    }
  }

  throw new Error('No pude conectar con la inteligencia artificial en este momento. Intenta de nuevo en unos segundos.');
}

/** Payload listo para .setapi */
export const AI_PRESETS = {
  groq: { url: 'https://api.groq.com/openai/v1/chat/completions', model: 'llama-3.1-8b-instant' },
  google: { url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', model: 'gemini-1.5-flash' },
  openrouter: { url: 'https://openrouter.ai/api/v1/chat/completions', model: 'meta-llama/llama-3.1-8b-instruct:free' },
  together: { url: 'https://api.together.xyz/v1/chat/completions', model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo' },
  ollama: { url: 'http://localhost:11434/v1/chat/completions', model: 'llama3' },
  pollinations: { url: 'https://text.pollinations.ai', model: 'openai' }
};

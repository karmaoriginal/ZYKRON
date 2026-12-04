/**
 * Buscadores con cero dependencias: Wikipedia, diccionario, recetas, imágenes
 * y utilidades basadas en APIs públicas (DuckDuckGo, Google Books, etc.).
 */

import { fetchJson, fetchText, fetchBuffer, truncate } from './utils.js';

const UA = { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) ZYKRONBot/1.0' };

/* ─────────────────── Wikipedia ─────────────────── */

/**
 * Busca un artículo en Wikipedia (español) y devuelve resumen + imagen.
 */
export async function wiki(query) {
  const lang = 'es';
  const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=1&utf8=1`;
  const search = await fetchJson(searchUrl, { headers: UA });
  const hit = search?.query?.search?.[0];
  if (!hit) return null;

  const summaryUrl = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title)}`;
  const summary = await fetchJson(summaryUrl, { headers: UA }).catch(() => null);
  return {
    title: hit.title,
    extract: summary?.extract || stripHtml(hit.snippet || ''),
    thumbnail: summary?.thumbnail?.source || null,
    url: summary?.content_urls?.desktop?.page || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(hit.title)}`
  };
}

/** Busca varios resultados (para .wiki listas) */
export async function wikiSearch(query, limit = 5) {
  const url = `https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=${limit}&utf8=1`;
  const res = await fetchJson(url, { headers: UA });
  return (res?.query?.search || []).map(s => ({
    title: s.title,
    snippet: stripHtml(s.snippet),
    url: `https://es.wikipedia.org/wiki/${encodeURIComponent(s.title.replace(/ /g, '_'))}`
  }));
}

function stripHtml(html) {
  return String(html)
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

/* ─────────────────── Diccionario ─────────────────── */

export async function dictionary(word) {
  // 1) SpanishDict-like API pública (Free Dictionary)
  try {
    const res = await fetchJson(`https://api.dictionaryapi.dev/api/v2/entries/es/${encodeURIComponent(word)}`, { headers: UA, timeoutMs: 12000 });
    const entry = Array.isArray(res) ? res[0] : null;
    if (entry) {
      const meaning = entry.meanings?.[0];
      return {
        word: entry.word,
        phonetic: entry.phonetic || '',
        type: meaning?.partOfSpeech || '',
        definition: meaning?.definitions?.[0]?.definition || '',
        example: meaning?.definitions?.[0]?.example || '',
        synonyms: (meaning?.synonyms || []).slice(0, 6)
      };
    }
  } catch { /* siguiente */ }

  // 2) Respaldo: Wikipedia
  const w = await wiki(`${word} palabra significado`).catch(() => null);
  if (w) return { word, definition: w.extract, source: w.url };
  return null;
}

/* ─────────────────── Búsqueda web (DuckDuckGo) ─────────────────── */

export async function webSearch(query, limit = 6) {
  const html = await fetchText(
    `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kl=es-es`,
    { headers: UA, timeoutMs: 20_000 }
  );
  const results = [];
  const re = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:class="result__snippet"[^>]*>([\s\S]*?)<\/a>)?/g;
  let m;
  while ((m = re.exec(html)) && results.length < limit) {
    let url = m[1];
    const dec = url.match(/uddg=([^&]+)/);
    if (dec) url = decodeURIComponent(dec[1]);
    if (!/^https?:/.test(url)) continue;
    if (url.includes('duckduckgo.com')) continue;
    results.push({
      title: stripHtml(m[2] || '').slice(0, 120),
      url,
      snippet: stripHtml(m[3] || '').slice(0, 200)
    });
  }
  return results;
}

/* ─────────────────── Imágenes ─────────────────── */

export async function searchImages(query, limit = 3) {
  // DuckDuckGo tiene un endpoint JSON para imágenes con token vqd
  const html = await fetchText(
    `https://duckduckgo.com/?q=${encodeURIComponent(query)}&iax=images&ia=images`,
    { headers: UA, timeoutMs: 20_000 }
  );
  const vqd = html.match(/vqd=["']?([\d-]+)["']?/) || html.match(/vqd=([\d-]+)/);
  if (!vqd) {
    // Respaldo: Wikipedia
    const w = await wiki(query).catch(() => null);
    if (w?.thumbnail) return [{ url: w.thumbnail, title: w.title }];
    return [];
  }
  const data = await fetchJson(
    `https://duckduckgo.com/i.js?l=es-es&o=json&q=${encodeURIComponent(query)}&vqd=${vqd[1]}&f=,,,&p=1`,
    { headers: { ...UA, referer: 'https://duckduckgo.com/' }, timeoutMs: 20_000 }
  ).catch(() => null);
  return (data?.results || []).slice(0, limit).map(r => ({ title: r.title, url: r.image, thumb: r.thumbnail, source: r.url }));
}

/* ─────────────────── Clima (wttr.in) ─────────────────── */

export async function weather(city) {
  const url = `https://wttr.in/${encodeURIComponent(city)}?format=j1&lang=es`;
  const data = await fetchJson(url, { headers: UA, timeoutMs: 20_000 });
  const cur = data?.current_condition?.[0];
  if (!cur) return null;
  const today = data.weather?.[0];
  return {
    city: data.nearest_area?.[0]?.areaName?.[0]?.value || city,
    country: data.nearest_area?.[0]?.country?.[0]?.value || '',
    temp: cur.temp_C,
    feels: cur.FeelsLikeC,
    desc: cur.lang_es?.[0]?.value || cur.weatherDesc?.[0]?.value || '',
    humidity: cur.humidity,
    wind: cur.windspeedKmph,
    pressure: cur.pressure,
    min: today?.mintempC,
    max: today?.maxtempC,
    forecast: (data.weather || []).slice(0, 3).map(d => ({
      date: d.date,
      min: d.mintempC,
      max: d.maxtempC,
      desc: d.hourly?.[4]?.lang_es?.[0]?.value || d.hourly?.[4]?.weatherDesc?.[0]?.value || ''
    }))
  };
}

/* ─────────────────── Cripto ─────────────────── */

export async function cryptoPrice(ids = ['bitcoin', 'ethereum', 'dogecoin', 'solana', 'litecoin']) {
  const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids.join(',')}&vs_currencies=usd,mxn&include_24hr_change=true`;
  const data = await fetchJson(url, { timeoutMs: 20_000 }).catch(() => null);
  if (!data) return null;
  return ids.filter(id => data[id]).map(id => ({
    id,
    name: id.charAt(0).toUpperCase() + id.slice(1),
    usd: data[id].usd,
    mxn: data[id].mxn,
    change: data[id].usd_24h_change
  }));
}

/* ─────────────────── Tipo de cambio ─────────────────── */

export async function exchange(base = 'USD', targets = ['MXN', 'EUR', 'BRL', 'ARS', 'COP']) {
  const url = `https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}&to=${targets.join(',')}`;
  const data = await fetchJson(url, { timeoutMs: 15_000 }).catch(() => null);
  return data?.rates ? { base, date: data.date, rates: data.rates } : null;
}

/* ─────────────────── Recetas (TheMealDB) ─────────────────── */

export async function recipe(search) {
  let data = null;
  if (search) {
    data = await fetchJson(`https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(search)}`, { timeoutMs: 15_000 }).catch(() => null);
  }
  if (!data?.meals) {
    data = await fetchJson('https://www.themealdb.com/api/json/v1/1/random.php', { timeoutMs: 15_000 }).catch(() => null);
  }
  const meal = data?.meals?.[0];
  if (!meal) return null;
  const ingredients = [];
  for (let i = 1; i <= 20; i++) {
    const ing = meal[`strIngredient${i}`];
    const qty = meal[`strMeasure${i}`];
    if (ing && ing.trim()) ingredients.push(`${ing}${qty ? ` (${qty.trim()})` : ''}`);
  }
  return {
    name: meal.strMeal,
    category: meal.strCategory,
    area: meal.strArea,
    image: meal.strMealThumb,
    instructions: meal.strInstructions,
    ingredients,
    link: meal.strSource || `https://www.themealdb.com/meal/${meal.idMeal}`
  };
}

/* ─────────────────── QR ─────────────────── */

export async function qrBuffer(text, opts = {}) {
  const QR = (await import('qrcode')).default;
  return QR.toBuffer(text, {
    type: 'png',
    width: 640,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#2b0a4d', light: '#ffffff' },
    ...opts
  });
}

/* ─────────────────── Código de barras / EAN13 ─────────────────── */

export async function barcode(text, opts = {}) {
  const bwip = (await import('bwip-js')).default ?? await import('bwip-js');
  return bwip.toBuffer({
    bcid: opts.bcid || 'code128',
    text: String(text),
    scale: opts.scale || 4,
    height: opts.height || 12,
    includetext: true,
    textxalign: 'center',
    backgroundcolor: 'FFFFFF',
    barcolor: '1b0738'
  });
}

/* ─────────────────── Acortador ─────────────────── */

export async function shorten(url) {
  const res = await fetchText(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(url)}`, { timeoutMs: 15000 });
  const clean = res.trim();
  if (!/^https?:\/\//.test(clean)) throw new Error('No se pudo acortar el enlace');
  return clean;
}

/* ─────────────────── Traducción ─────────────────── */

export async function translate(text, to = 'en', from = 'auto') {
  // MyMemory es gratis y no necesita clave
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(String(text).slice(0, 480))}&langpair=${from}|${to}`;
  const data = await fetchJson(url, { timeoutMs: 20_000 });
  const out = data?.responseData?.translatedText;
  if (!out) throw new Error('No se pudo traducir');
  return out;
}

/* ─────────────────── GitHub ─────────────────── */

export async function githubUser(username) {
  const user = await fetchJson(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers: UA, timeoutMs: 15000 }).catch(() => null);
  if (!user || user.message) return null;
  return {
    login: user.login,
    name: user.name,
    bio: user.bio,
    repos: user.public_repos,
    followers: user.followers,
    following: user.following,
    created: user.created_at,
    avatar: user.avatar_url,
    url: user.html_url
  };
}

export async function githubRepo(repo) {
  const data = await fetchJson(`https://api.github.com/repos/${repo}`, { headers: UA, timeoutMs: 15000 }).catch(() => null);
  if (!data || data.message) return null;
  return {
    full_name: data.full_name,
    description: truncate(data.description || '', 150),
    stars: data.stargazers_count,
    forks: data.forks_count,
    language: data.language,
    open_issues: data.open_issues_count,
    url: data.html_url,
    owner: data.owner?.login
  };
}

/* ─────────────────── GitHub: código de ejemplo ─────────────────── */

export async function searchCode(query, language = '') {
  const q = language ? `${query} language:${language}` : query;
  const data = await fetchJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&per_page=5`, { headers: UA, timeoutMs: 15000 }).catch(() => null);
  return (data?.items || []).map(r => ({ name: r.full_name, stars: r.stargazers_count, url: r.html_url, description: truncate(r.description || '', 90) }));
}

/* ─────────────────── Definición de país ─────────────────── */

export async function countryInfo(name) {
  const data = await fetchJson(`https://restcountries.com/v3.1/name/${encodeURIComponent(name)}?fields=name,capital,population,region,flags,currencies,languages,area,timezones`, { timeoutMs: 15000 }).catch(() => null);
  const c = Array.isArray(data) ? data[0] : null;
  if (!c) return null;
  return {
    name: c.name?.common,
    official: c.name?.official,
    capital: c.capital?.[0],
    population: c.population,
    region: c.region,
    area: c.area,
    flag: c.flags?.png,
    currency: Object.values(c.currencies || {}).map(x => `${x.name} (${x.symbol || ''})`).join(', '),
    languages: Object.values(c.languages || {}).join(', '),
    timezone: c.timezones?.[0]
  };
}

/* ─────────────────── IP ─────────────────── */

export async function ipInfo(ip) {
  const data = await fetchJson(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,regionName,city,isp,org,timezone,query,lat,lon`, { timeoutMs: 15000 }).catch(() => null);
  if (!data || data.status !== 'success') return null;
  return data;
}

export { fetchBuffer };

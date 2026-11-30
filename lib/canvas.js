/**
 * Mini-canvas: dibujo sobre ImageData sin dependencias nativas.
 * Suficiente para generar imágenes de bienvenida, perfiles, logos, etc.
 */

/* ─────────────────── Colores ─────────────────── */

export function hexToRgb(hex) {
  const h = String(hex || '#000').replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, '0');
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0
  ];
}

export const rgbToHex = ([r, g, b]) =>
  '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

export function lerpColor(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * Math.max(0, Math.min(1, t))));
}

/* ─────────────────── Lienzo ─────────────────── */

export class Canvas {
  constructor(width, height, color = [0, 0, 0, 0]) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
    if (color) this.fillAll(color);
  }

  static fromImageData(img) {
    const c = new Canvas(img.width, img.height, null);
    c.data.set(img.data);
    return c;
  }

  toImageData() { return { width: this.width, height: this.height, data: this.data }; }

  index(x, y) { return (y * this.width + x) * 4; }

  inBounds(x, y) { return x >= 0 && y >= 0 && x < this.width && y < this.height; }

  /** Mezcla un píxel con alfa (0-255). */
  pixel(x, y, [r, g, b, a = 255]) {
    x |= 0; y |= 0;
    if (!this.inBounds(x, y) || a <= 0) return;
    const i = this.index(x, y);
    const alpha = a / 255;
    this.data[i] = this.data[i] * (1 - alpha) + r * alpha;
    this.data[i + 1] = this.data[i + 1] * (1 - alpha) + g * alpha;
    this.data[i + 2] = this.data[i + 2] * (1 - alpha) + b * alpha;
    this.data[i + 3] = Math.max(this.data[i + 3], a);
  }

  fillAll(color) {
    const [r, g, b, a = 255] = color;
    for (let i = 0; i < this.data.length; i += 4) {
      this.data[i] = r; this.data[i + 1] = g; this.data[i + 2] = b; this.data[i + 3] = a;
    }
    return this;
  }

  fillRect(x, y, w, h, color) {
    const [r, g, b, a = 255] = color;
    for (let yy = Math.max(0, y | 0); yy < Math.min(this.height, (y + h) | 0); yy++) {
      for (let xx = Math.max(0, x | 0); xx < Math.min(this.width, (x + w) | 0); xx++) {
        if (a === 255) {
          const i = this.index(xx, yy);
          this.data[i] = r; this.data[i + 1] = g; this.data[i + 2] = b; this.data[i + 3] = 255;
        } else this.pixel(xx, yy, color);
      }
    }
    return this;
  }

  /** Rectángulo con esquinas redondeadas. */
  fillRoundRect(x, y, w, h, radius, color) {
    const r = Math.min(radius, w / 2, h / 2);
    this.fillRect(x + r, y, w - 2 * r, h, color);
    this.fillRect(x, y + r, w, h - 2 * r, color);
    this.fillCircle(x + r, y + r, r, color);
    this.fillCircle(x + w - r, y + r, r, color);
    this.fillCircle(x + r, y + h - r, r, color);
    this.fillCircle(x + w - r, y + h - r, r, color);
    return this;
  }

  /** Rectángulo redondeado con borde (solo el contorno). */
  strokeRoundRect(x, y, w, h, radius, thickness, color) {
    const inside = (px, py, rx, ry, rw, rh, rr) => {
      if (px < rx || py < ry || px >= rx + rw || py >= ry + rh) return false;
      const r = Math.min(rr, rw / 2, rh / 2);
      if (r <= 0) return true;
      const cx = px < rx + r ? rx + r : px > rx + rw - r ? rx + rw - r : px;
      const cy = py < ry + r ? ry + r : py > ry + rh - r ? ry + rh - r : py;
      return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
    };
    for (let py = y; py < y + h; py++) {
      for (let px = x; px < x + w; px++) {
        if (inside(px, py, x, y, w, h, radius) &&
          !inside(px, py, x + thickness, y + thickness, w - 2 * thickness, h - 2 * thickness, Math.max(0, radius - thickness))) {
          this.pixel(px, py, color);
        }
      }
    }
    return this;
  }

  fillCircle(cx, cy, r, color) {
    const [rr, gg, bb, a = 255] = color;
    const r2 = r * r;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(this.height - 1, Math.ceil(cy + r)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(this.width - 1, Math.ceil(cx + r)); x++) {
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy <= r2) {
          if (a === 255) {
            const i = this.index(x, y);
            this.data[i] = rr; this.data[i + 1] = gg; this.data[i + 2] = bb; this.data[i + 3] = 255;
          } else this.pixel(x, y, color);
        }
      }
    }
    return this;
  }

  /** Anillo (borde de círculo). */
  strokeCircle(cx, cy, r, thickness, color) {
    const inner = (r - thickness) ** 2, outer = r * r;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(this.height - 1, Math.ceil(cy + r)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(this.width - 1, Math.ceil(cx + r)); x++) {
        const dx = x - cx, dy = y - cy;
        const d = dx * dx + dy * dy;
        if (d <= outer && d >= inner) this.pixel(x, y, color);
      }
    }
    return this;
  }

  /**
   * Dibuja una línea con grosor (algoritmo de Bresenham + disco).
   */
  line(x1, y1, x2, y2, color, thickness = 1) {
    x1 |= 0; y1 |= 0; x2 |= 0; y2 |= 0;
    const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
    const sx = x1 < x2 ? 1 : -1, sy = y1 < y2 ? 1 : -1;
    let err = dx - dy;
    for (;;) {
      if (thickness <= 1) this.pixel(x1, y1, color);
      else this.fillCircle(x1, y1, thickness / 2, color);
      if (x1 === x2 && y1 === y2) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x1 += sx; }
      if (e2 < dx) { err += dx; y1 += sy; }
    }
    return this;
  }

  /** Relleno por inundación (para siluetas y fondos). */
  floodFill(x, y, color, tolerance = 12) {
    const start = this.index(x | 0, y | 0);
    const target = [this.data[start], this.data[start + 1], this.data[start + 2], this.data[start + 3]];
    const targetRgb = [color[0], color[1], color[2], color[3] ?? 255];
    if (target.every((v, i) => Math.abs(v - targetRgb[i]) < 3)) return this;
    const stack = [[x | 0, y | 0]];
    const seen = new Uint8Array(this.width * this.height);
    while (stack.length) {
      const [cx, cy] = stack.pop();
      if (!this.inBounds(cx, cy)) continue;
      const p = cy * this.width + cx;
      if (seen[p]) continue;
      seen[p] = 1;
      const i = p * 4;
      const close = Math.abs(this.data[i] - target[0]) <= tolerance &&
        Math.abs(this.data[i + 1] - target[1]) <= tolerance &&
        Math.abs(this.data[i + 2] - target[2]) <= tolerance &&
        Math.abs(this.data[i + 3] - target[3]) <= tolerance;
      if (!close) continue;
      this.data[i] = targetRgb[0]; this.data[i + 1] = targetRgb[1];
      this.data[i + 2] = targetRgb[2]; this.data[i + 3] = targetRgb[3] ?? 255;
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
    return this;
  }

  /** Degradado lineal vertical u horizontal. */
  gradient(x, y, w, h, from, to, direction = 'diagonal') {
    const A = hexToRgb(from), B = hexToRgb(to);
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const t = direction === 'vertical' ? yy / (h - 1 || 1)
          : direction === 'horizontal' ? xx / (w - 1 || 1)
            : (xx / (w - 1 || 1) + yy / (h - 1 || 1)) / 2;
        this.pixel(x + xx, y + yy, [
          A[0] + (B[0] - A[0]) * t,
          A[1] + (B[1] - A[1]) * t,
          A[2] + (B[2] - A[2]) * t,
          255
        ]);
      }
    }
    return this;
  }

  /** Fondo con resplandor radial (estilo neón). */
  glow(cx, cy, radius, color = [123, 47, 247], strength = 180) {
    for (let y = Math.max(0, cy - radius); y < Math.min(this.height, cy + radius); y++) {
      for (let x = Math.max(0, cx - radius); x < Math.min(this.width, cx + radius); x++) {
        const d = Math.hypot(x - cx, y - cy) / radius;
        if (d >= 1) continue;
        const a = (1 - d) ** 2 * strength;
        this.pixel(x, y, [color[0], color[1], color[2], a]);
      }
    }
    return this;
  }

  /** Ruido suave para evitar bandas en degradados. */
  noise(amount = 8) {
    for (let i = 0; i < this.data.length; i += 4) {
      if (this.data[i + 3] === 0) continue;
      const n = (Math.random() - 0.5) * amount;
      this.data[i] += n; this.data[i + 1] += n; this.data[i + 2] += n;
    }
    return this;
  }

  /** Copia otra imagen (ImageData) escalada y con recorte circular. */
  drawImage(img, dx, dy, dw, dh, { circle = false, opacity = 1, radius = 0 } = {}) {
    for (let y = 0; y < dh; y++) {
      const sy = Math.floor((y / dh) * img.height);
      for (let x = 0; x < dw; x++) {
        const sx = Math.floor((x / dw) * img.width);
        const si = (sy * img.width + sx) * 4;
        const a = img.data[si + 3] * opacity;
        if (a <= 0) continue;
        const px = dx + x, py = dy + y;
        if (circle) {
          const cxp = dw / 2, cyp = dh / 2;
          if (Math.hypot(x - cxp + 0.5, y - cyp + 0.5) > dw / 2) continue;
        } else if (radius > 0) {
          const r = radius;
          const inCorner = (x < r && y < r && Math.hypot(r - x, r - y) > r) ||
            (x > dw - r && y < r && Math.hypot(x - (dw - r), r - y) > r) ||
            (x < r && y > dh - r && Math.hypot(r - x, y - (dh - r)) > r) ||
            (x > dw - r && y > dh - r && Math.hypot(x - (dw - r), y - (dh - r)) > r);
          if (inCorner) continue;
        }
        this.pixel(px, py, [img.data[si], img.data[si + 1], img.data[si + 2], a]);
      }
    }
    return this;
  }
}

/* ─────────────────── Fuente 5×7 ─────────────────── */

// Cada glifo son 7 filas; cada fila son 5 bits (1 = píxel encendido).
const FONT_SRC = {
  'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  'B': ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  'C': ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  'D': ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  'F': ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  'G': ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  'H': ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  'I': ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  'J': ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  'N': ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  'Q': ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  'U': ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  'V': ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  'W': ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  'X': ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  'Y': ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  'Z': ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '10101', '11001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '_': ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
  '@': ['01110', '10001', '10111', '10101', '10111', '10000', '01110'],
  '#': ['01010', '01010', '11111', '01010', '11111', '01010', '01010'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '*': ['00000', '10101', '01110', '11111', '01110', '10101', '00000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '\\': ['10000', '01000', '01000', '00100', '00010', '00010', '00001'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  "'": ['00100', '00100', '00000', '00000', '00000', '00000', '00000'],
  '"': ['01010', '01010', '00000', '00000', '00000', '00000', '00000'],
  '|': ['00100', '00100', '00100', '00100', '00100', '00100', '00100'],
  '~': ['00000', '00000', '01000', '10101', '00010', '00000', '00000'],
  '<': ['00010', '00100', '01000', '10000', '01000', '00100', '00010'],
  '>': ['01000', '00100', '00010', '00001', '00010', '00100', '01000'],
  '¡': ['00100', '00000', '00100', '00100', '00100', '00100', '00100'],
  '¿': ['00100', '00000', '00100', '01000', '10000', '10001', '01110'],
  'Ñ': ['01010', '00100', '10001', '11001', '10101', '10011', '10001'],
  'É': ['01010', '00100', '11111', '10000', '11110', '10000', '11111'],
  'Á': ['01010', '00100', '01110', '10001', '11111', '10001', '10001'],
  'Í': ['01010', '00100', '01110', '00100', '00100', '00100', '01110'],
  'Ó': ['01010', '00100', '01110', '10001', '10001', '10001', '01110'],
  'Ú': ['01010', '00100', '10001', '10001', '10001', '10001', '01110']
};

const FONT = Object.fromEntries(
  Object.entries(FONT_SRC).map(([k, rows]) => [k, rows.map(r => r.split('').map(Number))])
);

const GLYPH_W = 5, GLYPH_H = 7;

export function normalizeText(text) {
  return String(text)
    .normalize('NFD').replace(/[\u0300-\u0301\u0303\u0308]/g, m => ({ '\u0301': '', '\u0303': 'Ñ' }[m] ?? ''))
    .toUpperCase();
}

/** Mide el texto dibujado con la fuente 5×7. */
export function measureText(text, scale = 1, spacing = 1) {
  const t = String(text);
  return { width: Math.max(0, t.length * (GLYPH_W + spacing) - spacing) * scale, height: GLYPH_H * scale };
}

/**
 * Dibuja texto con la fuente 5×7 (soporta acentos básicos y símbolos).
 */
export function drawText(canvas, text, x, y, { scale = 1, color = [255, 255, 255], shadow = null, align = 'left', spacing = 1, letterSpacing = 1 } = {}) {
  const t = normalizeText(text);
  const total = measureText(t, scale, spacing).width;
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const gap = letterSpacing * scale;
  const offset = Math.max(1, Math.round(scale * 0.45));
  for (const ch of t) {
    const glyph = FONT[ch] || FONT[' '];
    if (shadow) drawGlyph(canvas, glyph, cx + offset, y + offset, scale, shadow);
    drawGlyph(canvas, glyph, cx, y, scale, color);
    cx += (GLYPH_W + spacing) * scale + gap;
  }
  return canvas;
}

function drawGlyph(canvas, glyph, x, y, scale, color) {
  for (let gy = 0; gy < GLYPH_H; gy++) {
    for (let gx = 0; gx < GLYPH_W; gx++) {
      if (!glyph[gy][gx]) continue;
      if (scale === 1) canvas.pixel(x + gx, y + gy, color);
      else canvas.fillRect(x + gx * scale, y + gy * scale, scale, scale, color);
    }
  }
}

/* ─────────────────── Plantillas de imagen ─────────────────── */

const THEME = {
  purple: [123, 47, 247],
  violet: [168, 85, 247],
  pink: [236, 72, 153],
  cyan: [34, 211, 238],
  white: [245, 243, 255],
  dark: [10, 6, 20]
};

/**
 * Tarjeta para bienvenida / despedida / perfil.
 * @param {object} p { title, subtitle, lines[], badge, avatar (ImageData), accent, width, height, logo (ImageData) }
 */
export function card({
  title = 'ZYKRON', subtitle = '', lines = [], badge = '',
  avatar = null, logo = null, accent = '#7b2ff7', width = 700, height = 400,
  footer = ''
} = {}) {
  const W = width, H = height;
  const c = new Canvas(W, H, [8, 4, 16, 255]);
  c.gradient(0, 0, W, H, '#150b2e', '#05030a', 'diagonal');
  c.glow(W * 0.78, H * 0.22, Math.round(W * 0.5), THEME.violet, 90);
  c.glow(W * 0.12, H * 0.9, Math.round(W * 0.45), THEME.pink, 55);

  // Marco con acento
  c.strokeRoundRect(3, 3, W - 6, H - 6, 26, 3, [...hexToRgb(accent), 160]);

  // Avatares
  let cursorX = 44;
  if (avatar) {
    const size = 132;
    c.fillCircle(cursorX + size / 2, H / 2 - 8, size / 2 + 5, [...hexToRgb(accent), 200]);
    c.drawImage(avatar, cursorX, H / 2 - 8 - size / 2, size, size, { circle: true });
    cursorX += size + 34;
  }

  // Título
  const titleScale = Math.max(3, Math.min(8, Math.floor((W - cursorX - 60) / Math.max(6, title.length * 6))));
  drawText(c, title, cursorX, 96, { scale: titleScale, color: THEME.white, shadow: [40, 10, 80] });
  let ty = 96 + GLYPH_H * titleScale + 22;

  if (subtitle) {
    drawText(c, subtitle, cursorX, ty, { scale: 2, color: [...hexToRgb(accent)] });
    ty += 34;
  }

  for (const line of lines.slice(0, 6)) {
    drawText(c, line, cursorX, ty, { scale: 2, color: [200, 190, 230] });
    ty += 28;
  }

  if (badge) {
    const bw = measureText(badge, 2).width + 32;
    c.fillRoundRect(W - bw - 34, 30, bw, 44, 14, [...hexToRgb(accent), 220]);
    drawText(c, badge, W - bw / 2 - 34, 44, { scale: 2, color: [255, 255, 255], align: 'center' });
  }

  if (logo) c.drawImage(logo, W - 128, H - 128, 104, 104, { circle: true, opacity: 0.9 });

  if (footer) {
    drawText(c, footer, W / 2, H - 42, { scale: 2, color: [150, 130, 190], align: 'center' });
  }
  c.noise(6);
  return c;
}

/**
 * Tarjeta de rango con barra de progreso.
 */
export function rankCard({ name, level = 1, xp = 0, nextXp = 100, rank = 1, coins = 0, avatar = null, accent = '#7b2ff7' } = {}) {
  const W = 820, H = 300;
  const c = new Canvas(W, H, [8, 4, 16, 255]);
  c.gradient(0, 0, W, H, '#1a0b36', '#06040d', 'horizontal');
  c.glow(W * 0.2, H / 2, 260, THEME.violet, 80);
  c.strokeRoundRect(3, 3, W - 6, H - 6, 24, 3, [...hexToRgb(accent), 170]);

  if (avatar) {
    c.fillCircle(140, H / 2, 100, [...hexToRgb(accent), 210]);
    c.drawImage(avatar, 55, H / 2 - 85, 170, 170, { circle: true });
  }

  drawText(c, name.slice(0, 22), 270, 56, { scale: 4, color: THEME.white, shadow: [40, 10, 80] });
  drawText(c, `NIVEL ${level}`, 272, 116, { scale: 2, color: THEME.cyan });
  drawText(c, `RANGO #${rank}`, 520, 116, { scale: 2, color: THEME.pink });

  // Barra
  const bx = 270, by = 168, bw = W - 330, bh = 26;
  c.fillRoundRect(bx, by, bw, bh, 10, [40, 26, 70, 255]);
  const pct = Math.max(0, Math.min(1, xp / (nextXp || 1)));
  if (pct > 0) c.fillRoundRect(bx, by, Math.max(12, Math.round(bw * pct)), bh, 10, [...hexToRgb(accent), 255]);
  drawText(c, `${xp} / ${nextXp} XP`, bx, by + 40, { scale: 2, color: [190, 180, 220] });
  drawText(c, `${coins} monedas`, W - 60, by + 40, { scale: 2, color: [255, 215, 120], align: 'right' });
  c.noise(5);
  return c;
}

/** Portada simple con logo y nombre (para .menu cuando se pide imagen). */
export function logoBanner({ text = 'ZYKRON', sub = 'BOT DE WHATSAPP', logo = null, accent = '#7b2ff7' } = {}) {
  const W = 800, H = 300;
  const c = new Canvas(W, H, [8, 4, 16, 255]);
  c.gradient(0, 0, W, H, '#20083f', '#05030b', 'diagonal');
  c.glow(200, 150, 240, THEME.violet, 110);
  c.glow(620, 120, 200, THEME.cyan, 60);
  if (logo) c.drawImage(logo, 34, 60, 180, 180, { circle: true });
  const s = Math.min(9, Math.floor((W - 280) / Math.max(6, text.length * 6)));
  drawText(c, text, 250, 74, { scale: Math.max(4, s), color: THEME.white, shadow: [30, 0, 60] });
  drawText(c, sub, 252, 74 + GLYPH_H * Math.max(4, s) + 14, { scale: 2, color: THEME.cyan });
  c.noise(5);
  return c;
}

/** ¿La fuente tiene este carácter? (para filtrar emojis) */
export function hasGlyph(ch) { return !!FONT[String(ch).toUpperCase()]; }

/** Deja solo caracteres dibujables: sin emojis ni símbolos raros. */
export function drawableText(text) {
  return [...String(text)].filter(ch => ch === ' ' || hasGlyph(ch)).join('');
}

export { THEME, GLYPH_W, GLYPH_H };

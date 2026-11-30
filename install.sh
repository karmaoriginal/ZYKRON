#!/usr/bin/env bash
# ════════════════════════════════════════════════════════════
#  ZYKRON BOT · Instalador automático
#  Funciona en Termux (Android), Linux y macOS.
#  Windows: usa "npm install" directamente (ver README).
# ════════════════════════════════════════════════════════════
set -e

G='\033[1;32m'; Y='\033[1;33m'; R='\033[1;31m'; C='\033[1;36m'; M='\033[1;35m'; N='\033[0m'

echo -e "${M}"
echo "   ███████╗██╗   ██╗██╗  ██╗██████╗  ██████╗ ███╗   ██╗"
echo "   ╚══███╔╝╚██╗ ██╔╝██║ ██╔╝██╔══██╗██╔═══██╗████╗  ██║"
echo "     ███╔╝  ╚████╔╝ █████╔╝ ██████╔╝██║   ██║██╔██╗ ██║"
echo "    ███╔╝    ╚██╔╝  ██╔═██╗ ██╔══██╗██║   ██║██║╚██╗██║"
echo "   ███████╗   ██║   ██║  ██╗██║  ██║╚██████╔╝██║ ╚████║"
echo "   ╚══════╝   ╚═╝   ╚═╝  ╚═╝╚═╝  ╚═╝ ╚═════╝ ╚═╝  ╚═══╝"
echo -e "${N}${C}   Instalador · by Chikitin${N}\n"

# ── Detecta el entorno ──────────────────────────────────────
IS_TERMUX=0
if [ -n "$TERMUX_VERSION" ] || [ -d "/data/data/com.termux" ]; then IS_TERMUX=1; fi

if [ "$IS_TERMUX" -eq 1 ]; then
  echo -e "${Y}📱 Termux detectado${N}"
  echo -e "${C}→ Actualizando paquetes (puede tardar)…${N}"
  pkg update -y >/dev/null 2>&1 || true
  echo -e "${C}→ Instalando Node.js, git y ffmpeg…${N}"
  pkg install -y nodejs-lts git ffmpeg >/dev/null 2>&1 || pkg install -y nodejs git ffmpeg
  # Evita que Android cierre el proceso
  command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock || true
else
  echo -e "${Y}💻 Sistema de escritorio detectado${N}"
  if ! command -v node >/dev/null 2>&1; then
    echo -e "${R}✖ Node.js no está instalado.${N}"
    echo "  • Windows/Mac: https://nodejs.org (LTS)"
    echo "  • Debian/Ubuntu: sudo apt install nodejs npm"
    echo "  • Arch: sudo pacman -S nodejs npm"
    exit 1
  fi
fi

NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo -e "${R}✖ Necesitas Node.js 18 o superior (tienes $(node -v)).${N}"
  echo "  Termux: pkg install nodejs-lts"
  exit 1
fi
echo -e "${G}✔ Node $(node -v) · npm $(npm -v)${N}"

# ── Dependencias ────────────────────────────────────────────
echo -e "\n${C}📦 Instalando dependencias…${N}"
if [ -f package-lock.json ]; then
  npm install --no-audit --no-fund || {
    echo -e "${Y}⚠️  Reintentando sin verificación estricta de SSL (redes con proxy)…${N}"
    npm install --no-audit --no-fund --strict-ssl=false
  }
else
  npm install --no-audit --no-fund --strict-ssl=false
fi

# ── Carpetas necesarias ─────────────────────────────────────
mkdir -p database/session database/backups tmp

# ── Banner del menú ─────────────────────────────────────────
echo -e "\n${C}🎨 Preparando la portada del menú…${N}"
if [ ! -f assets/menu-banner.jpg ]; then
  node scripts/make-banner.js || echo -e "${Y}⚠️  No se pudo generar el banner (el menú usará el logo original).${N}"
else
  echo -e "${G}✔ Banner ya existente${N}"
fi

# ── Verificación rápida ─────────────────────────────────────
echo -e "\n${C}🧪 Verificando la instalación…${N}"
node -e "import('./lib/plugins.js').then(async m => { await m.registry.loadAll(); const n = m.registry.all().length; console.log('\x1b[1;32m✔ ' + n + ' comandos listos\x1b[0m'); if (n < 50) process.exit(1); })"

echo -e "\n${G}════════════════════════════════════════════════${N}"
echo -e "${G}   ✅ INSTALACIÓN COMPLETA${N}"
echo -e "${G}════════════════════════════════════════════════${N}"
echo -e "   ${C}Inicia el bot con:${N}  ${Y}npm start${N}"
echo -e "   ${C}Con código de 8 dígitos:${N} ${Y}npm start -- --code --phone 521XXXXXXXXXX${N}"
echo -e "   ${C}En segundo plano (Termux):${N} ${Y}npm start > bot.log 2>&1 &${N}"
if [ "$IS_TERMUX" -eq 1 ]; then
  echo -e "\n   ${M}Tip:${N} desactiva la optimización de batería para Termux"
  echo -e "   para que WhatsApp no cierre la sesión."
fi
echo ""

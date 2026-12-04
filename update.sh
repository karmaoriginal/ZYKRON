#!/usr/bin/env bash
# ════════════════════════════════════════════════════════════
#  ZYKRON · Actualizador de emergencia
#
#  Sirve incluso cuando `git pull` falla por cambios locales
#  («Your local changes to package-lock.json would be overwritten»)
#  o cuando todavía no tienes `npm run update`.
#
#  Uso:
#     bash update.sh            → actualiza conservando tus datos
#     bash update.sh --force    → descarta cambios locales (reset duro)
# ════════════════════════════════════════════════════════════
set -u

G='\033[1;32m'; Y='\033[1;33m'; R='\033[1;31m'; C='\033[1;36m'; M='\033[1;35m'; N='\033[0m'

cd "$(dirname "$0")" || exit 1

echo -e "${M}╔══════════════════════════════════════════╗"
echo -e "║   🔄  ZYKRON · actualizando              ║"
echo -e "╚══════════════════════════════════════════╝${N}"

if [ ! -d .git ]; then
  echo -e "${R}✖ Esta carpeta no es un repositorio git.${N}"
  echo "  Descarga el proyecto con: git clone https://github.com/karmaoriginal/ZYKRON"
  exit 1
fi

BRANCH=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo main)
BEFORE=$(git rev-parse --short HEAD 2>/dev/null || echo '?')
echo -e "${C}→ Rama:${N} $BRANCH   ${C}versión actual:${N} $BEFORE"

# ── 1. Copia de seguridad de los datos ──────────────────────
STAMP=$(date +%Y%m%d-%H%M)
BK="database/backups/update-$STAMP"
mkdir -p "$BK" 2>/dev/null
[ -f database/db.json ] && cp database/db.json "$BK/" 2>/dev/null
[ -d database/session ] && cp -r database/session "$BK/session" 2>/dev/null
echo -e "${G}✔${N} Copia de seguridad: $BK"

# ── 2. Traer cambios ────────────────────────────────────────
echo -e "${C}→ Buscando actualizaciones…${N}"
if ! git fetch --all --prune 2>/dev/null; then
  echo -e "${R}✖ No pude conectar con GitHub. Revisa tu internet.${N}"
  exit 1
fi

if [ "${1:-}" = "--force" ]; then
  echo -e "${Y}⚠ Modo --force: se descartan los cambios locales.${N}"
  git reset --hard "origin/$BRANCH" || exit 1
else
  # package-lock.json lo reescribe npm al instalar y bloquea el pull:
  # se restaura la versión del repo (npm lo regenera solo).
  if ! git diff --quiet -- package-lock.json 2>/dev/null; then
    git checkout -- package-lock.json 2>/dev/null && \
      echo -e "${G}✔${N} package-lock.json restaurado (se regenera al instalar)"
  fi

  # Cualquier otro cambio del usuario se guarda en un stash
  # (se excluyen datos del bot, temporales y este mismo script)
  CHANGES=$(git status --porcelain 2>/dev/null | grep -v '^.. database/' | grep -v '^.. tmp/' | grep -v '^?? update.sh$')
  if [ -n "$CHANGES" ]; then
    echo -e "${Y}⚠ Guardando tus cambios locales en un stash…${N}"
    git stash push -u -m "zykron-update-$STAMP" >/dev/null 2>&1 && \
      echo -e "${G}✔${N} Recuperables con: git stash list"
  fi

  if ! git merge --ff-only "origin/$BRANCH" >/dev/null 2>&1; then
    if ! git rebase "origin/$BRANCH" >/dev/null 2>&1; then
      git rebase --abort >/dev/null 2>&1
      echo -e "${R}✖ Hubo un conflicto al actualizar.${N}"
      echo "  Opción segura:  bash update.sh --force   (conserva database/)"
      exit 1
    fi
  fi
fi

AFTER=$(git rev-parse --short HEAD)
echo -e "${G}✔${N} Ahora estás en la versión $AFTER"

# ── 3. Dependencias ─────────────────────────────────────────
echo -e "${C}→ Instalando dependencias…${N}"
if ! npm install --no-audit --no-fund --allow-git=all >/dev/null 2>&1; then
  if ! npm install --no-audit --no-fund --allow-git=all --strict-ssl=false >/dev/null 2>&1; then
    echo -e "${Y}⚠ No pude instalar dependencias. Prueba:${N} npm install --allow-git=all"
  else
    echo -e "${G}✔${N} Dependencias listas"
  fi
else
  echo -e "${G}✔${N} Dependencias listas"
fi

# ── 4. Verificación ─────────────────────────────────────────
COUNT=$(node -e "import('./lib/plugins.js').then(async m=>{await m.registry.loadAll();process.stdout.write(String(m.registry.all().length))}).catch(()=>process.stdout.write('0'))" 2>/dev/null | grep -oE '[0-9]+' | tail -1)
[ -n "${COUNT:-}" ] && echo -e "${G}✔${N} $COUNT comandos cargados"

echo -e "\n${G}🎉 Actualizado: $BEFORE → $AFTER${N}"
echo -e "   ${C}Arranca el bot con:${N} npm start"
echo -e "   ${C}Si algo raro pasa:${N} npm run doctor\n"

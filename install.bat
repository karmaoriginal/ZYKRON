@echo off
REM ═══════════════════════════════════════════════════════════
REM   ZYKRON BOT · Instalador para Windows
REM ═══════════════════════════════════════════════════════════
setlocal
title ZYKRON BOT - Instalador

echo.
echo    ███████╗██╗   ██╗██╗  ██╗██████╗  ██████╗ ███╗   ██╗
echo    ╚══███╔╝╚██╗ ██╔╝██║ ██╔╝██╔══██╗██╔═══██╗████╗  ██║
echo      ███╔╝  ╚████╔╝ █████╔╝ ██████╔╝██║   ██║██╔██╗ ██║
echo     ███╔╝    ╚██╔╝  ██╔═██╗ ██╔══██╗██║   ██║██║╚██╗██║
echo    ███████╗   ██║   ██║  ██╗██║  ██║╚██████╔╝██║ ╚████║
echo    ╚══════╝   ╚═╝   ╚═╝  ╚═╝╚═╝  ╚═╝ ╚═════╝ ╚═╝  ╚═══╝
echo     Instalador by Chikitin
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [X] Node.js no esta instalado.
  echo     Descargalo en https://nodejs.org  ^(version LTS^)
  echo     Luego vuelve a ejecutar este archivo.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -v') do set NODEVER=%%v
echo [OK] Node %NODEVER%

echo.
echo [1/3] Instalando dependencias...
REM --allow-git=all : npm 12+ bloquea las dependencias git (Baileys usa
REM libsignal desde git) y sin esto falla con EALLOWGIT.
call npm install --no-audit --no-fund --allow-git=all
if errorlevel 1 (
  echo [!] Reintentando con opciones de compatibilidad...
  call npm install --no-audit --no-fund --strict-ssl=false --allow-git=all
)
if errorlevel 1 (
  call npm install --no-audit --no-fund --strict-ssl=false --legacy-peer-deps --allow-git=all
)
if errorlevel 1 (
  echo [X] Fallo la instalacion. Revisa tu conexion a internet.
  pause
  exit /b 1
)

echo.
echo [2/3] Creando carpetas...
if not exist database\session mkdir database\session
if not exist database\backups mkdir database\backups
if not exist tmp mkdir tmp

echo.
echo [3/3] Generando portada del menu...
if not exist assets\menu-banner.jpg (
  node scripts\make-banner.js
)

echo.
echo ================================================
echo    INSTALACION COMPLETA
echo ================================================
echo    Inicia el bot con:  npm start
echo.
pause

@echo off
chcp 65001 >nul
title Root — Лесная война (Локальный Wi-Fi сервер)
cd /d "%~dp0"

if "%PORT%"=="" set PORT=18080

if not exist "dist\client\index.html" (
  echo [Root] Сборка клиентского интерфейса...
  call npm.cmd run build
  if errorlevel 1 (
    echo [Root] Ошибка сборки. Проверьте установку Node.js и npm install.
    pause
    exit /b 1
  )
)

powershell -NoProfile -Command "$c = Get-NetTCPConnection -LocalPort %PORT% -State Listen -ErrorAction SilentlyContinue; if ($c) { exit 0 } else { exit 1 }"
if %errorlevel%==0 (
  echo [Root] Сервер уже запущен на порту %PORT% — открываю браузер...
  start "" "http://localhost:%PORT%/"
  exit /b 0
)

echo [Root] Запуск игрового сервера в локальной Wi-Fi сети на порту %PORT%...
echo [Root] Не закрывайте это окно во время партии.
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:%PORT%/'"
call npm.cmd run start
pause

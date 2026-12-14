@echo off
title VideoLocal - mantenha esta janela aberta
cd /d "%~dp0"
set "PORT=8787"
set "VIDEONODE=node"
where node >nul 2>nul
if errorlevel 1 set "VIDEONODE=C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1213-1200-0_26.1213.1200.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe"
echo Abrindo VideoLocal em http://127.0.0.1:8787
echo Para encerrar, pressione Ctrl+C nesta janela.
start "" "http://127.0.0.1:8787"
"%VIDEONODE%" server.mjs
pause

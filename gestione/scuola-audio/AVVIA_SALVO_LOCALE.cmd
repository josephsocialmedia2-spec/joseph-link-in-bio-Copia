@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0avvia_salvo_locale.ps1" -Limit 53
if errorlevel 1 echo Controllare il messaggio di errore sopra.
pause

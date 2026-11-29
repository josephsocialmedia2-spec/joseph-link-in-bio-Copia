# Registra un'attivita locale ogni ora durante la sessione utente.
$ErrorActionPreference="Stop"
$script=Join-Path $PSScriptRoot "avvia_salvo_locale.ps1"
$log=Join-Path $env:LOCALAPPDATA "SalvoStudio"
New-Item -ItemType Directory -Force -Path $log | Out-Null
$runner=Join-Path $log "worker.ps1"
@"
if (-not (Test-NetConnection 127.0.0.1 -Port 8188 -InformationLevel Quiet -WarningAction SilentlyContinue)) { exit 0 }
& '$($script.Replace("'","''"))' -Limit 8 *>> '$($log.Replace("'","''"))\worker.log'
"@ | Set-Content -Encoding UTF8 $runner
$action=New-ScheduledTaskAction -Execute "powershell.exe" -Argument ('-NoProfile -ExecutionPolicy Bypass -File "'+$runner+'"')
$trigger=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Hours 1)
$settings=New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 12)
Register-ScheduledTask -TaskName "SALVO-STUDIO Immagini locali" -Action $action -Trigger $trigger -Settings $settings -User ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -RunLevel Limited -Force | Out-Null
Write-Host "Attivita registrata. ComfyUI deve essere avviato. Log: $log\worker.log"

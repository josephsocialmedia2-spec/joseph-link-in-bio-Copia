@echo off
setlocal
set "PAV_SELF=%~f0"
set "PAV_MODE=%~1"
powershell.exe -NoProfile -Command "$raw=[IO.File]::ReadAllText($env:PAV_SELF);$marker='# === PAV WORKER ===';$code=$raw.Substring($raw.LastIndexOf($marker)+$marker.Length);& ([scriptblock]::Create($code))"
set "PAV_EXIT=%ERRORLEVEL%"
if /I not "%PAV_MODE%"=="--run" pause
exit /b %PAV_EXIT%
# === PAV WORKER ===
$ErrorActionPreference='Stop'
$root=Join-Path $env:LOCALAPPDATA 'CASE247-PAV'
$installed=Join-Path $root 'CASE247-PAV.cmd'
$repo='josephsocialmedia2-spec/joseph-link-in-bio-Copia'
$model='qwen3:4b'
$api='http://127.0.0.1:11434'
$task='CASE247 - Preparazione post PAV'
[void](New-Item -ItemType Directory -Force -Path $root)
$log=Join-Path $root 'attivita.log'
function Log([string]$message){
  $line=(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')+' '+$message
  Write-Host $line
  Add-Content -LiteralPath $log -Value $line -Encoding UTF8
}
function Require-Command([string]$name){
  $cmd=Get-Command $name -ErrorAction SilentlyContinue
  if(-not $cmd){throw "Comando $name mancante. Installa Ollama e GitHub CLI dai siti ufficiali, poi rilancia questo file."}
  return $cmd.Source
}
function Ensure-Ollama {
  try{$tags=Invoke-RestMethod -Uri "$api/api/tags" -TimeoutSec 5}catch{
    $env:OLLAMA_HOST='127.0.0.1:11434'
    Start-Process -FilePath $script:ollama -ArgumentList 'serve' -WindowStyle Hidden
    $tags=$null
    for($i=0;$i -lt 25;$i++){Start-Sleep -Seconds 2;try{$tags=Invoke-RestMethod -Uri "$api/api/tags" -TimeoutSec 3;break}catch{}}
    if($null -eq $tags){throw 'Ollama non raggiungibile.'}
  }
  if(-not ($tags.models | Where-Object {$_.name -eq $model -or $_.model -eq $model})){
    Log "Scaricamento iniziale modello $model"
    & $script:ollama pull $model
    if($LASTEXITCODE -ne 0){throw 'ollama pull non riuscito.'}
  }
}
function Check-Svg([string]$raw){
  $i=$raw.IndexOf('<svg');$j=$raw.LastIndexOf('</svg>')
  if($i -lt 0 -or $j -lt $i){throw 'SVG incompleto'}
  $candidate=$raw.Substring($i,$j-$i+6)
  if($candidate.Length -gt 800000 -or $candidate -match '<!DOCTYPE|<!ENTITY'){throw 'SVG non ammesso'}
  $settings=New-Object System.Xml.XmlReaderSettings
  $settings.DtdProcessing='Prohibit';$settings.XmlResolver=$null
  $sr=New-Object System.IO.StringReader($candidate)
  $reader=[System.Xml.XmlReader]::Create($sr,$settings)
  $xml=New-Object System.Xml.XmlDocument;$xml.XmlResolver=$null
  try{$xml.Load($reader)}finally{$reader.Close();$sr.Close()}
  if($xml.DocumentElement.LocalName -ne 'svg' -or $xml.DocumentElement.NamespaceURI -ne 'http://www.w3.org/2000/svg'){throw 'Radice SVG non valida'}
  $allowed=@('svg','g','path','rect','circle','ellipse','line','polygon','polyline')
  $attrs=@('xmlns','viewBox','width','height','x','y','x1','y1','x2','y2','cx','cy','r','rx','ry','d','points','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','stroke-dasharray','opacity','fill-opacity','stroke-opacity','transform','fill-rule','clip-rule')
  $nodes=@($xml.SelectNodes('//*'))
  if($nodes.Count -lt 10 -or $nodes.Count -gt 1600){throw 'Numero di elementi SVG non valido'}
  foreach($node in $nodes){
    if($allowed -cnotcontains $node.LocalName -or $node.NamespaceURI -ne 'http://www.w3.org/2000/svg'){throw 'Elemento SVG non ammesso'}
    foreach($attr in $node.Attributes){
      if($attrs -cnotcontains $attr.Name -or ($attr.Name -ne 'xmlns' -and $attr.Value -match 'url\s*\(|javascript:|data:|https?:')){throw 'Attributo SVG non ammesso'}
    }
  }
  $xml.DocumentElement.SetAttribute('width','1080');$xml.DocumentElement.SetAttribute('height','1350')
  if(-not $xml.DocumentElement.HasAttribute('viewBox')){$xml.DocumentElement.SetAttribute('viewBox','0 0 1080 1350')}
  return $xml.DocumentElement.OuterXml
}
$topics=@(
  @{title='Il prezzo di partenza';scene='A huge price tag presses one pan of a balance; three different houses, a magnifying glass and an expressive little character compare location and condition on the other pan.'},
  @{title='Preparare la casa prima delle fotografie';scene='A camera with an enormous eye watches a caricatured person tidy a room and pull open curtains so sunlight floods the room.'},
  @{title='Documenti prima della vendita';scene='A giant open folder carries a floor plan, a deed and an energy document toward a small house, pushed by an expressive owner.'},
  @{title='Raggiungere acquirenti interessati';scene='A giant magnifying glass sorts a crowd of curious people into a small group of genuinely interested buyers looking at an illustrated house.'},
  @{title='Valorizzare senza nascondere difetti';scene='A tiny character shines a huge lamp on a house, showing both a beautiful window and a visible crack, with a second character checking honestly.'},
  @{title='Dalla promozione alla visita';scene='A caricatured person steps across three giant objects: property sheet, telephone and front door, in that order.'}
)
function Make-Prompt($topic){
  return "Create ONE complete SVG illustration, xmlns='http://www.w3.org/2000/svg', viewBox='0 0 1080 1350'. Topic: $($topic.title). Scene: $($topic.scene). White background, hand-drawn black ink irregular outlines, visible colored pencil hatching, expressive caricatures, exaggerated objects, PAV paradox action vividness. No text, no typography, no photo, no 3D, no corporate graphics. Use at least 25 recognizable shapes, expressive human faces, asymmetry and pencil hatching. Use only svg, g, path, rect, circle, ellipse, line, polygon, polyline, fill and stroke attributes. No CSS, filters, images, scripts, external references, defs or text. Return ONLY the complete SVG code."
}
function Generate-Date([datetime]$date){
  $weekday=[int]$date.DayOfWeek
  if($weekday -eq 0){return}
  $day=$date.ToString('yyyy-MM-dd')
  $remote="gestione/ztd/pav-images/$day.svg"
  $endpoint="repos/$repo/contents/$remote"
  $oldPreference=$ErrorActionPreference
  try{
    $ErrorActionPreference='Continue'
    $response=& $script:gh api --method GET $endpoint -f ref=main 2>&1
    $exit=$LASTEXITCODE
  }finally{$ErrorActionPreference=$oldPreference}
  if($exit -eq 0){Log "${day}: illustrazione gia presente su GitHub";return}
  if(($response | Out-String) -notmatch '404|Not Found'){throw "Verifica GitHub non riuscita: $response"}
  $file=Join-Path $root "$day.svg"
  $svg=$null
  if(Test-Path -LiteralPath $file){try{$svg=Check-Svg ([IO.File]::ReadAllText($file))}catch{}}
  if(-not $svg){
    Ensure-Ollama
    $prompt=Make-Prompt $topics[$weekday-1]
    for($attempt=1;$attempt -le 3;$attempt++){
      try{
        Log "Generazione $day, tentativo $attempt"
        $request=@{model=$model;prompt=$prompt;stream=$false;think=$false;options=@{temperature=0.55;num_predict=10000;num_ctx=16384}} | ConvertTo-Json -Depth 5 -Compress
        $answer=Invoke-RestMethod -Method Post -Uri "$api/api/generate" -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($request)) -TimeoutSec 1800
        $svg=Check-Svg ([string]$answer.response)
        break
      }catch{Log "Tentativo non valido: $($_.Exception.Message)"}
    }
    if(-not $svg){throw "Nessun SVG valido per $day"}
    [IO.File]::WriteAllText($file,$svg,(New-Object System.Text.UTF8Encoding($false)))
  }
  $payload=@{message="CASE247: illustrazione PAV Ollama $day";branch='main';content=[Convert]::ToBase64String([IO.File]::ReadAllBytes($file))} | ConvertTo-Json -Compress
  $json=Join-Path $root "$day.upload.json"
  [IO.File]::WriteAllText($json,$payload,(New-Object System.Text.UTF8Encoding($false)))
  try{
    & $script:gh api --method PUT $endpoint --input $json | Out-Null
    if($LASTEXITCODE -ne 0){throw "Pubblicazione GitHub fallita per $day"}
  }finally{Remove-Item -LiteralPath $json -ErrorAction SilentlyContinue}
  Log "PUBBLICATO $remote"
}
try{
  $script:gh=Require-Command 'gh.exe'
  $script:ollama=Require-Command 'ollama.exe'
  $oldPreference=$ErrorActionPreference
  try{$ErrorActionPreference='Continue';& $script:gh auth status --hostname github.com;$authExit=$LASTEXITCODE}finally{$ErrorActionPreference=$oldPreference}
  if($authExit -ne 0){
    if($env:PAV_MODE -eq '--run'){throw 'Autenticazione GitHub CLI scaduta: rilancia installazione.'}
    & $script:gh auth login --hostname github.com --web --git-protocol https
    if($LASTEXITCODE -ne 0){throw 'Autenticazione GitHub non riuscita.'}
  }
  if($env:PAV_MODE -ne '--run'){
    $access=& $script:gh api "repos/$repo" --jq '.permissions.push'
    if($LASTEXITCODE -ne 0 -or "$access".Trim() -ne 'true'){throw 'Account GitHub senza accesso in scrittura al repository.'}
    if([IO.Path]::GetFullPath($env:PAV_SELF) -ne [IO.Path]::GetFullPath($installed)){Copy-Item -LiteralPath $env:PAV_SELF -Destination $installed -Force}
    $action=New-ScheduledTaskAction -Execute 'cmd.exe' -Argument ('/d /c ""'+$installed+'" --run"')
    $triggers=@((New-ScheduledTaskTrigger -Daily -At '05:30'),(New-ScheduledTaskTrigger -AtLogOn -User ([Security.Principal.WindowsIdentity]::GetCurrent().Name)))
    $settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 4)
    $principal=New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $task -Action $action -Trigger $triggers -Settings $settings -Principal $principal -Force | Out-Null
    Log 'Attivita pianificata alle 05:30 e a ogni accesso Windows.'
  }
  $today=(Get-Date).Date
  $next=$today.AddDays(1);while($next.DayOfWeek -eq 'Sunday'){$next=$next.AddDays(1)}
  $failed=$false
  foreach($date in @($today,$next)){
    try{Generate-Date $date}catch{Log "ERRORE $($date.ToString('yyyy-MM-dd')): $($_.Exception.Message)";$failed=$true}
  }
  Log "Log: $log"
  if($failed){exit 1}
  exit 0
}catch{Log "ERRORE: $($_.Exception.Message)";exit 1}

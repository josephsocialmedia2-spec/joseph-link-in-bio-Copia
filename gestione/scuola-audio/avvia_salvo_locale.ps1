# SALVO-STUDIO - avvio locale (Windows, repository dedicato)
param([int]$Limit=8,[string]$OllamaModel="")
$ErrorActionPreference="Stop"
Set-Location $PSScriptRoot
$repo=(Resolve-Path "../..").Path
Set-Location $repo
function Git-Checked { & git @args; if($LASTEXITCODE -ne 0){throw "Git: operazione non riuscita"} }
if ((git status --porcelain)) { throw "Repository non pulito: conservare le modifiche locali prima di procedere." }
Git-Checked pull --ff-only origin main
Set-Location "$repo/gestione/scuola-audio"
& py -3 -m pip install --user Pillow
if($LASTEXITCODE -ne 0){throw "Installazione Pillow non riuscita"}
$arguments=@("genera_illustrazioni_locale.py","--limit","$Limit")
if($OllamaModel){$arguments+=@("--ollama-model",$OllamaModel)}
& py -3 @arguments
$renderExit=$LASTEXITCODE
Set-Location $repo
if(Test-Path "gestione/scuola-audio/illustrazioni"){Git-Checked add -- gestione/scuola-audio/illustrazioni}
Git-Checked add -- gestione/scuola-audio/salvo-studio.json
git diff --cached --quiet
if($LASTEXITCODE -eq 1){
 Git-Checked commit -m "SALVO-STUDIO: illustrazioni generate in locale"
 Git-Checked pull --rebase origin main
 Git-Checked push origin HEAD:main
} elseif($LASTEXITCODE -ne 0){throw "Verifica Git non riuscita"}
if($renderExit -ne 0){throw "Generazione locale interrotta; eventuali file prodotti sono stati salvati."}

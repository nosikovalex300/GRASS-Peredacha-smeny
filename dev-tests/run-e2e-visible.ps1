# Открывает отдельное окно PowerShell и e2e с видимым Chromium (можно смотреть с экрана).
# Примеры:
#   .\dev-tests\run-e2e-visible.ps1
#   .\dev-tests\run-e2e-visible.ps1 -Filter d01
#   .\dev-tests\run-e2e-visible.ps1 -Filter E -SlowMo 120
param(
    [string]$Filter = '',
    [int]$SlowMo = 80
)
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$py = "Set-Location '$root'; `$env:PLAYWRIGHT_BROWSERS_PATH = `"`$env:LOCALAPPDATA\ms-playwright`"; python -u dev-tests\e2e\tests_e2e.py . --headed --slowmo $SlowMo"
if ($Filter) { $py += " $Filter" }
Start-Process powershell -ArgumentList '-NoExit', '-Command', $py
# Настоящее окно Electron (не стенд) — для ручной проверки на экране.
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Start-Process powershell -ArgumentList '-NoExit', '-Command', "Set-Location '$root'; npm.cmd start"
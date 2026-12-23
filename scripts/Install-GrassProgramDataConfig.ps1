# Создаёт C:\ProgramData\GRASS-Peredacha-smeny\grass-config.json для терминала.
# Текущий пользователь Windows автоматически попадает в admins (восстановление БД, перепривязка технологов).
# Запуск от имени администратора Windows, если нет прав на запись в ProgramData.

param(
  [Parameter(Mandatory = $true)]
  [string]$DataDir,
  [string]$BackupMirrorDir = '',
  [string[]]$ExtraAdmins = @()
)

$ErrorActionPreference = 'Stop'
$configDir = 'C:\ProgramData\GRASS-Peredacha-smeny'
$configPath = Join-Path $configDir 'grass-config.json'
$me = $env:USERNAME
$admins = @($me) + $ExtraAdmins | Where-Object { $_ -and $_.Trim() } | ForEach-Object { $_.Trim() } | Select-Object -Unique

if (-not (Test-Path -LiteralPath $DataDir)) {
  New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
}

$cfg = [ordered]@{
  dataDir          = $DataDir
  admins           = $admins
}
if ($BackupMirrorDir.Trim()) {
  if (-not (Test-Path -LiteralPath $BackupMirrorDir)) {
    New-Item -ItemType Directory -Path $BackupMirrorDir -Force | Out-Null
  }
  $cfg.backupMirrorDir = $BackupMirrorDir.Trim()
}

if (-not (Test-Path -LiteralPath $configDir)) {
  New-Item -ItemType Directory -Path $configDir -Force | Out-Null
}

$json = ($cfg | ConvertTo-Json -Depth 4)
Set-Content -LiteralPath $configPath -Value $json -Encoding UTF8
Write-Host "Записано: $configPath"
Write-Host "Папка базы: $DataDir"
Write-Host "Администраторы программы (учётки Windows без домена): $($admins -join ', ')"
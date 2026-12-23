Set-Location 'D:\GRASS\GRASS-Peredacha-smeny'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $env:LOCALAPPDATA 'ms-playwright'
$env:PYTHONUNBUFFERED = '1'
npm.cmd run test:e2e
exit $LASTEXITCODE

Set-Location 'D:\GRASS\GRASS-Peredacha-smeny'
npm.cmd test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm.cmd run test:smoke
exit $LASTEXITCODE

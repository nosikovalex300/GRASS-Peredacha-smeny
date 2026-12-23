Add-Type -AssemblyName System.Drawing
$size = 128
$bmp = New-Object System.Drawing.Bitmap $size, $size
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::FromArgb(255, 12, 28, 22))
$green = [System.Drawing.Color]::FromArgb(255, 32, 212, 122)
$pen = New-Object System.Drawing.Pen $green, 7
$brush = New-Object System.Drawing.SolidBrush $green
$rect = New-Object System.Drawing.Rectangle 34, 20, 60, 86
$g.DrawRectangle($pen, $rect)
$g.FillEllipse($brush, 52, 98, 24, 7)
$g.DrawLine($pen, 44, 38, 84, 38)
$g.DrawLine($pen, 44, 52, 76, 52)
$out = Join-Path $PSScriptRoot '..\img\nav-tablets.png'
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()
Write-Host "Wrote $out"
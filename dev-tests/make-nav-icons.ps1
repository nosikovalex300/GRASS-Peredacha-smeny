# Иконки навигации: тот же стеклянный фон, что у остальных пунктов меню.
Add-Type -AssemblyName System.Drawing

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$srcPath = Join-Path $root 'img\nav-history.png'
$src = [System.Drawing.Bitmap]::FromFile($srcPath)
$w = $src.Width
$h = $src.Height

function Is-Glyph([System.Drawing.Color]$c) {
  $lum = 0.3 * $c.R + 0.59 * $c.G + 0.11 * $c.B
  return ($c.G -gt 70 -and $c.G -gt $c.R + 18 -and $lum -gt 55)
}

function Clone-Plate {
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  for ($y = 0; $y -lt $h; $y++) {
    for ($x = 0; $x -lt $w; $x++) {
      $bmp.SetPixel($x, $y, $src.GetPixel($x, $y))
    }
  }
  $cx0 = [int]($w * 0.22); $cx1 = [int]($w * 0.78)
  $cy0 = [int]($h * 0.18); $cy1 = [int]($h * 0.82)
  for ($pass = 0; $pass -lt 8; $pass++) {
    $copy = $bmp.Clone()
    for ($y = $cy0; $y -le $cy1; $y++) {
      for ($x = $cx0; $x -le $cx1; $x++) {
        $c = $copy.GetPixel($x, $y)
        if (-not (Is-Glyph $c)) { continue }
        $rs = 0; $gs = 0; $bs = 0; $n = 0
        for ($dy = -3; $dy -le 3; $dy++) {
          for ($dx = -3; $dx -le 3; $dx++) {
            $nx = $x + $dx; $ny = $y + $dy
            if ($nx -lt 0 -or $ny -lt 0 -or $nx -ge $w -or $ny -ge $h) { continue }
            $p = $copy.GetPixel($nx, $ny)
            if (Is-Glyph $p) { continue }
            $rs += $p.R; $gs += $p.G; $bs += $p.B; $n++
          }
        }
        if ($n -gt 0) {
          $bmp.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(255, [int]($rs / $n), [int]($gs / $n), [int]($bs / $n)))
        } else {
          $bmp.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(255, 8, 28, 22))
        }
      }
    }
    $copy.Dispose()
  }
  return $bmp
}

function Draw-GlowPen([System.Drawing.Graphics]$g, [System.Drawing.Point[]]$pts, [int]$width) {
  $glow = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(70, 40, 255, 140), ($width + 8))
  $glow.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $glow.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $glow.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $mid = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(140, 50, 255, 150), ($width + 3))
  $mid.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $mid.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $mid.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $core = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 90, 255, 170), $width)
  $core.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $core.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $core.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  if ($pts.Length -ge 2) {
    $g.DrawLines($glow, $pts)
    $g.DrawLines($mid, $pts)
    $g.DrawLines($core, $pts)
  }
  $glow.Dispose(); $mid.Dispose(); $core.Dispose()
}

function Draw-GlowRect([System.Drawing.Graphics]$g, [int]$x, [int]$y, [int]$rw, [int]$rh, [int]$width) {
  $glow = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(70, 40, 255, 140), ($width + 8))
  $mid = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(140, 50, 255, 150), ($width + 3))
  $core = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 90, 255, 170), $width)
  $g.DrawRectangle($glow, $x, $y, $rw, $rh)
  $g.DrawRectangle($mid, $x, $y, $rw, $rh)
  $g.DrawRectangle($core, $x, $y, $rw, $rh)
  $glow.Dispose(); $mid.Dispose(); $core.Dispose()
}

function Draw-GlowEllipse([System.Drawing.Graphics]$g, [int]$x, [int]$y, [int]$rw, [int]$rh, [int]$width) {
  $glow = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(70, 40, 255, 140), ($width + 8))
  $mid = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(140, 50, 255, 150), ($width + 3))
  $core = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 90, 255, 170), $width)
  $g.DrawEllipse($glow, $x, $y, $rw, $rh)
  $g.DrawEllipse($mid, $x, $y, $rw, $rh)
  $g.DrawEllipse($core, $x, $y, $rw, $rh)
  $glow.Dispose(); $mid.Dispose(); $core.Dispose()
}

function Save-Icon([System.Drawing.Bitmap]$bmp, [string]$name) {
  $out = Join-Path $root "img\$name"
  $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
  Write-Host "Wrote $out"
}

# --- планшет ---
$tab = Clone-Plate
$g = [System.Drawing.Graphics]::FromImage($tab)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
Draw-GlowRect $g 44 28 40 68 3
Draw-GlowPen $g @(
  (New-Object System.Drawing.Point 54, 40),
  (New-Object System.Drawing.Point 74, 40)
) 2
Draw-GlowPen $g @(
  (New-Object System.Drawing.Point 54, 50),
  (New-Object System.Drawing.Point 70, 50)
) 2
Draw-GlowEllipse $g 58 84 12 6 2
$g.Dispose()
Save-Icon $tab 'nav-tablets.png'
$tab.Dispose()

# --- здоровье: сердце + пульс ---
$hea = Clone-Plate
$g = [System.Drawing.Graphics]::FromImage($hea)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$path.AddBezier(64, 92, 38, 72, 34, 48, 50, 40)
$path.AddBezier(50, 40, 58, 36, 64, 44, 64, 50)
$path.AddBezier(64, 50, 64, 44, 70, 36, 78, 40)
$path.AddBezier(78, 40, 94, 48, 90, 72, 64, 92)
$glow = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(70, 40, 255, 140), 10)
$mid = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(140, 50, 255, 150), 6)
$core = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 90, 255, 170), 3)
$glow.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
$mid.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
$core.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
$g.DrawPath($glow, $path)
$g.DrawPath($mid, $path)
$g.DrawPath($core, $path)
$glow.Dispose(); $mid.Dispose(); $core.Dispose(); $path.Dispose()

Draw-GlowPen $g @(
  (New-Object System.Drawing.Point 40, 64),
  (New-Object System.Drawing.Point 50, 64),
  (New-Object System.Drawing.Point 56, 52),
  (New-Object System.Drawing.Point 64, 76),
  (New-Object System.Drawing.Point 70, 60),
  (New-Object System.Drawing.Point 76, 64),
  (New-Object System.Drawing.Point 88, 64)
) 2

$g.Dispose()
Save-Icon $hea 'nav-health.png'
$hea.Dispose()
$src.Dispose()

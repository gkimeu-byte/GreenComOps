param([string]$Logo = "C:\Users\Home\GreenComOps\public_html\assets\logo.png", [string]$Out = "C:\Users\Home\GreenComOps\public_html\assets")
Add-Type -AssemblyName System.Drawing
$src = New-Object System.Drawing.Bitmap $Logo
$mark = $src.Clone((New-Object System.Drawing.Rectangle 0, 0, 222, 223), $src.PixelFormat)

function New-Icon([int]$size, [double]$scale, [bool]$rounded, [string]$path, [bool]$transparent = $false) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'
  $g.Clear([System.Drawing.Color]::Transparent)
  if (-not $transparent) {
    $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
    if ($rounded) {
      $r = [int]($size * 0.22); $gp = New-Object System.Drawing.Drawing2D.GraphicsPath
      $gp.AddArc(0, 0, $r, $r, 180, 90); $gp.AddArc($size - $r - 1, 0, $r, $r, 270, 90); $gp.AddArc($size - $r - 1, $size - $r - 1, $r, $r, 0, 90); $gp.AddArc(0, $size - $r - 1, $r, $r, 90, 90); $gp.CloseFigure()
      $g.FillPath($brush, $gp)
    } else { $g.FillRectangle($brush, 0, 0, $size, $size) }
  }
  $w = [int]($size * $scale); $h = [int]($w * 223 / 222)
  $g.DrawImage($mark, [int](($size - $w) / 2), [int](($size - $h) / 2), $w, $h)
  $g.Dispose(); $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}
New-Icon 32 0.78 $true "$Out\icon-32.png"
New-Icon 180 0.66 $false "$Out\icon-180.png"
New-Icon 192 0.66 $true "$Out\icon-192.png"
New-Icon 512 0.66 $true "$Out\icon-512.png"
New-Icon 512 0.52 $false "$Out\icon-maskable-512.png"
New-Icon 256 1.0 $false "$Out\icon-mark.png" $true
$mark.Dispose(); $src.Dispose()
"icons written"

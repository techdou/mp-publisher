# 生成图标 PNG（16/48/128）—— 用 .NET System.Drawing 直接画
# 设计：圆角方块琥珀渐变底，白色"公众号气泡"图形
Add-Type -AssemblyName System.Drawing

function New-Icon([int]$size, [string]$path) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.Clear([System.Drawing.Color]::Transparent)

    # 圆角方块 + 琥珀渐变
    $radius = [int]($size * 0.22)
    $rect = New-Object System.Drawing.Rectangle 0, 0, $size, $size
    $path_ = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path_.AddArc($rect.X, $rect.Y, $radius * 2, $radius * 2, 180, 90)
    $path_.AddArc($rect.Right - $radius * 2, $rect.Y, $radius * 2, $radius * 2, 270, 90)
    $path_.AddArc($rect.Right - $radius * 2, $rect.Bottom - $radius * 2, $radius * 2, $radius * 2, 0, 90)
    $path_.AddArc($rect.X, $rect.Bottom - $radius * 2, $radius * 2, $radius * 2, 90, 90)
    $path_.CloseFigure()

    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.ColorTranslator]::FromHtml("#D97706")), ([System.Drawing.ColorTranslator]::FromHtml("#B45309")), 45
    $g.FillPath($brush, $path_)

    # 白色书本/气泡图标（简化为圆角矩形 + 折角）
    $margin = [int]($size * 0.28)
    $inner = New-Object System.Drawing.Rectangle $margin, $margin, ($size - $margin * 2), ($size - $margin * 2)
    $white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
    $innerPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $ir = [int]($size * 0.06)
    $innerPath.AddArc($inner.X, $inner.Y, $ir * 2, $ir * 2, 180, 90)
    $innerPath.AddArc($inner.Right - $ir * 2, $inner.Y, $ir * 2, $ir * 2, 270, 90)
    $innerPath.AddArc($inner.Right - $ir * 2, $inner.Bottom - $ir * 2, $ir * 2, $ir * 2, 0, 90)
    $innerPath.AddArc($inner.X, $inner.Bottom - $ir * 2, $ir * 2, $ir * 2, 90, 90)
    $innerPath.CloseFigure()
    $g.FillPath($white, $innerPath)

    # 中间画三条线表示文本
    $lineColor = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#B45309"))
    $lineY1 = [int]($size * 0.45)
    $lineY2 = [int]($size * 0.54)
    $lineY3 = [int]($size * 0.63)
    $lineXStart = [int]($size * 0.38)
    $lineXEnd = [int]($size * 0.62)
    $lineH = [System.Math]::Max(1, [int]($size * 0.04))
    $g.FillRectangle($lineColor, $lineXStart, $lineY1, ($lineXEnd - $lineXStart), $lineH)
    $g.FillRectangle($lineColor, $lineXStart, $lineY2, ($lineXEnd - $lineXStart), $lineH)
    $g.FillRectangle($lineColor, $lineXStart, $lineY3, ($lineXEnd - $lineXStart - [int]($size*0.08)), $lineH)

    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose()
}

$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
New-Icon 16  (Join-Path $dir "icon-16.png")
New-Icon 48  (Join-Path $dir "icon-48.png")
New-Icon 128 (Join-Path $dir "icon-128.png")
Write-Host "图标生成完成"

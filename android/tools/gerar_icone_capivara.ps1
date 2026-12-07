# Gera o ícone do MaisUfac a partir da capivara escolhida por Arthur (opção 4 da imagem de opções).
# Uso: powershell -File tools/gerar_icone_capivara.ps1 [imagem_de_opcoes.jpg]
# Sem argumento, usa assets/icon/capivara_fonte.png (o recorte já guardado).
param([string]$Opcoes = '')
Add-Type -AssemblyName System.Drawing
$pasta = Join-Path $PSScriptRoot '..\assets\icon'
$fonte = Join-Path $pasta 'capivara_fonte.png'

function E-Azul($c) { $c.B -gt 130 -and $c.R -lt 60 -and $c.G -lt 110 }

if ($Opcoes) {
  # Acha as bordas do quadrado azul da opção 4 (coluna 1, linha 2) e recorta.
  $img = New-Object System.Drawing.Bitmap $Opcoes
  $meioY = 936; $meioX = 294
  $x0 = 100; while (-not (E-Azul $img.GetPixel($x0, $meioY))) { $x0++ }
  $x1 = 500; while (-not (E-Azul $img.GetPixel($x1, $meioY))) { $x1-- }
  $y0 = 740; while (-not (E-Azul $img.GetPixel($meioX, $y0))) { $y0++ }
  $y1 = 1130; while (-not (E-Azul $img.GetPixel($meioX, $y1))) { $y1-- }
  $lado = [Math]::Min($x1 - $x0, $y1 - $y0) + 1
  $recorte = $img.Clone((New-Object System.Drawing.Rectangle $x0, $y0, $lado, $lado), $img.PixelFormat)
  $recorte.Save($fonte, [System.Drawing.Imaging.ImageFormat]::Png)
  "recorte: x $x0, y $y0, lado $lado"
  $recorte.Dispose(); $img.Dispose()
}

$src = New-Object System.Drawing.Bitmap $fonte
$n = $src.Width
# Azul médio da própria imagem (faixa lateral, longe da capivara), para os cantos e o fundo adaptável.
$soma = @(0, 0, 0); $qtd = 0
for ($y = [int]($n * 0.35); $y -lt [int]($n * 0.65); $y++) {
  for ($x = 3; $x -lt [int]($n * 0.08); $x++) { $c = $src.GetPixel($x, $y); $soma[0] += $c.R; $soma[1] += $c.G; $soma[2] += $c.B; $qtd++ }
}
$azul = [System.Drawing.Color]::FromArgb([int]($soma[0] / $qtd), [int]($soma[1] / $qtd), [int]($soma[2] / $qtd))
# Cantos arredondados (fundo branco da imagem) viram azul: tudo fora de um quadrado de cantos com raio r.
$r = $n * 0.2
for ($y = 0; $y -lt $n; $y++) {
  for ($x = 0; $x -lt $n; $x++) {
    $dx = [Math]::Max([Math]::Max($r - $x, $x - ($n - 1 - $r)), 0)
    $dy = [Math]::Max([Math]::Max($r - $y, $y - ($n - 1 - $r)), 0)
    if ([Math]::Sqrt($dx * $dx + $dy * $dy) -gt $r - 12) { $src.SetPixel($x, $y, $azul) }
  }
}

function Novo-Quadro($tamanho, $comFundo) {
  $bmp = New-Object System.Drawing.Bitmap $tamanho, $tamanho, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.SmoothingMode = 'AntiAlias'
  if ($comFundo) { $g.Clear($azul) } else { $g.Clear([System.Drawing.Color]::Transparent) }
  return @($bmp, $g)
}

# Ícone inteiro em 1024.
$bmp, $g = Novo-Quadro 1024 $true
$g.DrawImage($src, 0, 0, 1024, 1024)

# Cordão do capelo: na imagem ele dobra para baixo ainda em cima do tampo, longe da ponta.
# Apaga o cordão e a borla antigos e desenha de novo: do centro do tampo até perto da ponta
# direita (813, 270), caindo por cima da borda até a borla.
$branco = [System.Drawing.Color]::FromArgb(253, 251, 252)
$ouro = [System.Drawing.Color]::FromArgb(240, 164, 23)
$g.Flush()
# Só os pixels dourados (e a franja amarelada) do cordão antigo: branco dentro do tampo, azul fora.
# Bordas do tampo medidas na imagem: em cima y = 203 + 0,4(x - 660); embaixo y = 285 - 0,37(x - 790).
for ($y = 200; $y -lt 445; $y++) {
  for ($x = 495; $x -lt 790; $x++) {
    if ($y -gt 300 -and $x -lt 715) { continue }  # orelha e faixa ficam como estão
    $dentro = $y -ge 203 + 0.4 * ($x - 660) -and $y -le 285 - 0.37 * ($x - 790)
    # Abaixo do tampo, à direita da orelha, só há fundo: pinta tudo (some a franja da borla antiga).
    if ($x -ge 715 -and $y -gt 286 - 0.37 * ($x - 790)) { $bmp.SetPixel($x, $y, $azul); continue }
    # Faixa por onde passava o cordão antigo, de (510, 218) a (750, 265): tudo vira tampo branco.
    $t = [Math]::Max(0.0, [Math]::Min(1.0, (($x - 510) * 240 + ($y - 218) * 47) / (240 * 240 + 47 * 47)))
    $dx = $x - (510 + 240 * $t); $dy = $y - (218 + 47 * $t)
    $dist = [Math]::Sqrt($dx * $dx + $dy * $dy)
    if ($dist -lt 25) { $bmp.SetPixel($x, $y, $branco); continue }
    $c = $bmp.GetPixel($x, $y)
    # A ampliação espalhou um tom amarelado em volta do cordão: o branco quase puro vira branco.
    if ($dist -lt 50 -and $c.R -gt 200 -and $c.G -gt 200) { $bmp.SetPixel($x, $y, $branco); continue }
    if (-not ($c.R -gt 170 -and $c.B -lt 215 -and $c.R - $c.B -gt 35)) { continue }
    $bmp.SetPixel($x, $y, $(if ($dentro) { $branco } else { $azul }))
  }
}
# Sem cordão por cima do tampo (a perspectiva ficava errada): a borla só aparece pendurada,
# saindo de trás da ponta direita do tampo.
$cordao = New-Object System.Drawing.Pen $ouro, 22
$cordao.EndCap = 'Round'
$g.DrawLine($cordao, 794, 262, 794, 372)
$g.Flush()
for ($y = 250; $y -lt 295; $y++) {
  for ($x = 780; $x -lt 810; $x++) {
    if ($y -ge 203 + 0.4 * ($x - 660) -and $y -le 285 - 0.37 * ($x - 790)) { $bmp.SetPixel($x, $y, $branco) }
  }
}
$borla = New-Object System.Drawing.Drawing2D.GraphicsPath
$borla.AddArc(775, 362, 24, 24, 180, 90); $borla.AddArc(789, 362, 24, 24, 270, 90)
$borla.AddArc(789, 410, 24, 24, 0, 90); $borla.AddArc(775, 410, 24, 24, 90, 90); $borla.CloseFigure()
$g.FillPath((New-Object System.Drawing.SolidBrush $ouro), $borla)
$bmp.Save((Join-Path $pasta 'icone.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()

# Frente do ícone adaptável: o Android corta as bordas, então a imagem entra menor, sobre fundo da mesma cor.
$frente, $g2 = Novo-Quadro 1024 $false
$l = [int](1024 * 0.72); $o = [int]((1024 - $l) / 2)
$g2.DrawImage($bmp, $o, $o, $l, $l)
$frente.Save((Join-Path $pasta 'icone_frente.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$g2.Dispose(); $frente.Dispose(); $bmp.Dispose(); $src.Dispose()
'azul: #{0:X2}{1:X2}{2:X2}' -f $azul.R, $azul.G, $azul.B

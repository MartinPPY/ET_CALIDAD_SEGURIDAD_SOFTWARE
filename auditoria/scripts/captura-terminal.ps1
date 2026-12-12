# Abre una ventana real de Windows Terminal con una shell de atlas-kali que ejecuta un
# comando de evidencia, y la captura con PrintWindow (no depende del foco de ventana).
#   .\captura-terminal.ps1 -Nombre "01-nmap" -Comando "nmap -sV atlas-backend" -Espera 25
param(
  [Parameter(Mandatory)] [string]$Nombre,
  [Parameter(Mandatory)] [string]$Comando,
  [int]$Espera = 15
)
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public class Win {
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint f);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  public struct RECT { public int L, T, R, B; }
}
"@
$raiz = Split-Path $PSScriptRoot -Parent
$dirCmd = Join-Path $PSScriptRoot "captura\cmd"; New-Item -ItemType Directory -Force $dirCmd | Out-Null
$dirCap = Join-Path $raiz "evidencias\capturas"; New-Item -ItemType Directory -Force $dirCap | Out-Null

# El comando se guarda como script (LF, UTF-8 sin BOM) en la carpeta montada en el contenedor
[IO.File]::WriteAllText((Join-Path $dirCmd "$Nombre.sh"), ($Comando -replace "`r", "") + "`n", (New-Object Text.UTF8Encoding $false))

$titulo = "KALI-$Nombre"
Start-Process wt.exe -ArgumentList "--window new --maximized --title $titulo --suppressApplicationTitle docker exec -it atlas-kali bash /auditoria/scripts/captura/mostrar.sh /auditoria/scripts/captura/cmd/$Nombre.sh" | Out-Null
Start-Sleep -Seconds $Espera

$h = [IntPtr]::Zero
for ($i = 0; $i -lt 60 -and $h -eq [IntPtr]::Zero; $i++) { $h = [Win]::FindWindow("CASCADIA_HOSTING_WINDOW_CLASS", $titulo); if ($h -eq [IntPtr]::Zero) { Start-Sleep -Milliseconds 500 } }
if ($h -ne [IntPtr]::Zero) { Start-Sleep -Seconds 2 }   # deja terminar de dibujar la salida
if ($h -eq [IntPtr]::Zero) { throw "No se encontro la ventana '$titulo'" }
[Win]::ShowWindow($h, 3) | Out-Null; Start-Sleep -Milliseconds 600
$r = New-Object Win+RECT; [Win]::GetWindowRect($h, [ref]$r) | Out-Null
$w = $r.R - $r.L; $hh = $r.B - $r.T
$bmp = New-Object System.Drawing.Bitmap $w, $hh
$g = [System.Drawing.Graphics]::FromImage($bmp); $hdc = $g.GetHdc()
[Win]::PrintWindow($h, $hdc, 2) | Out-Null          # PW_RENDERFULLCONTENT
$g.ReleaseHdc($hdc); $g.Dispose()
$archivo = Join-Path $dirCap "$Nombre.png"
$bmp.Save($archivo, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()

# Cierra la ventana (WM_CLOSE) y la sesion docker exec que quedo en espera
[Win]::PostMessage($h, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
Start-Sleep -Milliseconds 800
Get-CimInstance Win32_Process -Filter "Name='docker.exe'" | Where-Object { $_.CommandLine -like "*mostrar.sh*$Nombre.sh*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
"captura: $archivo ($w x $hh)"

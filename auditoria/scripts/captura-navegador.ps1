# Abre una ventana real de Chrome (perfil temporal, sin sesion del usuario) en una URL
# y la captura con PrintWindow, incluyendo la barra de direcciones como evidencia.
#   .\captura-navegador.ps1 -Nombre "13-swagger" -Url "http://localhost:4450/docs/" -Espera 6
param([Parameter(Mandatory)][string]$Nombre, [Parameter(Mandatory)][string]$Url, [int]$Espera = 6)
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Text; using System.Runtime.InteropServices; using System.Collections.Generic;
public class WinB {
  public delegate bool P(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(P f, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint f);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  public struct RECT { public int L, T, R, B; }
  public static IntPtr Buscar(HashSet<uint> pids) {
    IntPtr res = IntPtr.Zero; long mayor = 0;
    EnumWindows((h, l) => { uint pid; GetWindowThreadProcessId(h, out pid); var c = new StringBuilder(64); GetClassName(h, c, 64);
      if (pids.Contains(pid) && IsWindowVisible(h) && c.ToString() == "Chrome_WidgetWin_1") {
        RECT r; GetWindowRect(h, out r); long area = (long)(r.R - r.L) * (r.B - r.T);
        if (area > mayor) { mayor = area; res = h; } } return true; }, IntPtr.Zero);
    return res; }
}
"@
$perfil = Join-Path $env:TEMP "auditoria-atlas-chrome"
$dirCap = Join-Path (Split-Path $PSScriptRoot -Parent) "evidencias\capturas"; New-Item -ItemType Directory -Force $dirCap | Out-Null
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
Start-Process $chrome -ArgumentList "--user-data-dir=`"$perfil`" --no-first-run --no-default-browser-check --lang=es --disable-features=Translate,TranslateUI --new-window --start-maximized `"$Url`""
Start-Sleep -Seconds $Espera
$pids = New-Object 'System.Collections.Generic.HashSet[uint32]'
Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like "*auditoria-atlas-chrome*" } | ForEach-Object { [void]$pids.Add([uint32]$_.ProcessId) }
$h = [WinB]::Buscar($pids)
if ($h -eq [IntPtr]::Zero) { throw "No se encontro la ventana de Chrome" }
[WinB]::ShowWindow($h, 3) | Out-Null; Start-Sleep -Milliseconds 800
$r = New-Object WinB+RECT; [WinB]::GetWindowRect($h, [ref]$r) | Out-Null
$bmp = New-Object System.Drawing.Bitmap ($r.R - $r.L), ($r.B - $r.T)
$g = [System.Drawing.Graphics]::FromImage($bmp); $hdc = $g.GetHdc(); [WinB]::PrintWindow($h, $hdc, 2) | Out-Null; $g.ReleaseHdc($hdc); $g.Dispose()
$archivo = Join-Path $dirCap "$Nombre.png"; $bmp.Save($archivo, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like "*auditoria-atlas-chrome*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
"captura: $archivo"

param(
  [switch]$Purge
)

$ErrorActionPreference = "Stop"

$InstallDir = Join-Path $env:LOCALAPPDATA "EuphoriaApp"
$BinDir = Join-Path $InstallDir "bin"
$StartMenuShortcut = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Euphoria.lnk"
$DesktopShortcut = Join-Path ([Environment]::GetFolderPath("Desktop")) "Euphoria.lnk"

if (Test-Path $StartMenuShortcut) { Remove-Item -Force $StartMenuShortcut }
if (Test-Path $DesktopShortcut) { Remove-Item -Force $DesktopShortcut }
if (Test-Path $InstallDir) { Remove-Item -Recurse -Force $InstallDir }

$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($userPath) {
  $filtered = ($userPath.Split(";") | Where-Object { $_ -ne "" -and $_ -ne $BinDir }) -join ";"
  [Environment]::SetEnvironmentVariable("Path", $filtered, "User")
}

if ($Purge) {
  $DataDir = Join-Path $env:LOCALAPPDATA "euphoria"
  $ConfigDir = Join-Path $env:APPDATA "euphoria"
  if (Test-Path $DataDir) { Remove-Item -Recurse -Force $DataDir }
  if (Test-Path $ConfigDir) { Remove-Item -Recurse -Force $ConfigDir }
  Write-Host "Uninstalled Euphoria and removed local database/config data." -ForegroundColor Yellow
} else {
  Write-Host "Uninstalled Euphoria (kept downloaded music and database data)." -ForegroundColor Green
}

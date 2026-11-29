param(
  [switch]$NoDesktopShortcut
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$AppSrc = (Resolve-Path (Join-Path $ScriptDir "..")).Path
$InstallDir = Join-Path $env:LOCALAPPDATA "EuphoriaApp"
$BinDir = Join-Path $InstallDir "bin"
$IconPath = Join-Path $InstallDir "electron\assets\icon.ico"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error "Node.js is required. Install it from https://nodejs.org or via 'winget install OpenJS.NodeJS.LTS'."
  exit 1
}

Write-Host "Installing backend dependencies..." -ForegroundColor Cyan
npm --prefix (Join-Path $AppSrc "backend") install --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# Ensure yt-dlp and ffmpeg binaries are downloaded if npm blocked install scripts
$ytDlpBin = Join-Path $AppSrc "backend\node_modules\yt-dlp-exec\bin\yt-dlp.exe"
if (-not (Test-Path $ytDlpBin)) {
  Write-Host "Fetching yt-dlp binary..." -ForegroundColor Cyan
  node (Join-Path $AppSrc "backend\node_modules\yt-dlp-exec\scripts\postinstall.js")
}
$ffmpegBin = Join-Path $AppSrc "backend\node_modules\ffmpeg-static\ffmpeg.exe"
if (-not (Test-Path $ffmpegBin)) {
  Write-Host "Fetching ffmpeg binary..." -ForegroundColor Cyan
  node (Join-Path $AppSrc "backend\node_modules\ffmpeg-static\install.js")
}

Write-Host "Installing frontend dependencies & building UI..." -ForegroundColor Cyan
npm --prefix (Join-Path $AppSrc "frontend") install --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm --prefix (Join-Path $AppSrc "frontend") run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$electronExe = Join-Path $AppSrc "node_modules\electron\dist\electron.exe"
if (-not (Test-Path $electronExe)) {
  Write-Host "Installing Electron runtime..." -ForegroundColor Cyan
  npm --prefix $AppSrc install --no-save --no-audit --no-fund electron
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host "Installing Euphoria to $InstallDir..." -ForegroundColor Cyan
if (Test-Path $InstallDir) {
  Remove-Item -Recurse -Force $InstallDir
}
New-Item -ItemType Directory -Force -Path $InstallDir, $BinDir, (Join-Path $InstallDir "frontend"), (Join-Path $InstallDir "backend") | Out-Null

Copy-Item (Join-Path $AppSrc "package.json") $InstallDir
Copy-Item (Join-Path $AppSrc "euphoria-app.bat") $InstallDir
Copy-Item -Recurse (Join-Path $AppSrc "electron") (Join-Path $InstallDir "electron")
Copy-Item -Recurse (Join-Path $AppSrc "frontend\dist") (Join-Path $InstallDir "frontend\dist")
Copy-Item -Recurse (Join-Path $AppSrc "node_modules") (Join-Path $InstallDir "node_modules")

Copy-Item (Join-Path $AppSrc "backend\package.json") (Join-Path $InstallDir "backend")
Copy-Item (Join-Path $AppSrc "backend\server.js") (Join-Path $InstallDir "backend")
Copy-Item -Recurse (Join-Path $AppSrc "backend\src") (Join-Path $InstallDir "backend\src")
Copy-Item -Recurse (Join-Path $AppSrc "backend\node_modules") (Join-Path $InstallDir "backend\node_modules")
if (Test-Path (Join-Path $AppSrc "backend\.env")) {
  Copy-Item (Join-Path $AppSrc "backend\.env") (Join-Path $InstallDir "backend\.env")
}

# Create CLI launcher (euphoria.cmd) and add to User PATH
$LauncherCmd = Join-Path $BinDir "euphoria.cmd"
"@echo off`r`nnode `"$InstallDir\electron\launcher.cjs`" %*`r`n" | Set-Content -Encoding ASCII $LauncherCmd

$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if (-not $userPath) { $userPath = "" }
$pathParts = $userPath.Split(";") | Where-Object { $_ -ne "" }
if ($pathParts -notcontains $BinDir) {
  [Environment]::SetEnvironmentVariable("Path", (($pathParts + $BinDir) -join ";"), "User")
  Write-Host "Added $BinDir to User PATH." -ForegroundColor Yellow
}

# Create Start Menu & Desktop shortcuts using Windows Script Host
$WshShell = New-Object -ComObject WScript.Shell

$StartMenuShortcut = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Euphoria.lnk"
$sc = $WshShell.CreateShortcut($StartMenuShortcut)
$sc.TargetPath = (Get-Command node).Source
$sc.Arguments = "`"$InstallDir\electron\launcher.cjs`""
$sc.WorkingDirectory = $InstallDir
$sc.IconLocation = $IconPath
$sc.WindowStyle = 7
$sc.Description = "Euphoria - Spotify Playlist to Offline Audio Library"
$sc.Save()

if (-not $NoDesktopShortcut) {
  $DesktopShortcut = Join-Path ([Environment]::GetFolderPath("Desktop")) "Euphoria.lnk"
  $dsc = $WshShell.CreateShortcut($DesktopShortcut)
  $dsc.TargetPath = (Get-Command node).Source
  $dsc.Arguments = "`"$InstallDir\electron\launcher.cjs`""
  $dsc.WorkingDirectory = $InstallDir
  $dsc.IconLocation = $IconPath
  $dsc.WindowStyle = 7
  $dsc.Description = "Euphoria - Spotify Playlist to Offline Audio Library"
  $dsc.Save()
}

Write-Host ""
Write-Host "Euphoria installed successfully!" -ForegroundColor Green
Write-Host "  App bundle : $InstallDir"
Write-Host "  Command    : $LauncherCmd"
Write-Host "  Start Menu : $StartMenuShortcut"

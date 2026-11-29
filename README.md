<div align="center">
  <h1>Euphoria</h1>
  <p><b>A brutalist desktop &amp; web music player and offline Spotify playlist downloader</b></p>
  <p>Inspired by Nothing OS &bull; Cross-platform (Windows &amp; Linux) &bull; Built with Electron, React, Express, MongoDB, and yt-dlp</p>
</div>

---

## Table of Contents
- [Overview](#overview)
- [Features](#features)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
  - [Windows (PowerShell Installer)](#windows-powershell-installer)
  - [Linux (User Desktop Install)](#linux-user-desktop-install)
  - [Arch Linux Package (`makepkg` / `pacman`)](#arch-linux-package-makepkg--pacman)
  - [Run Directly from Source (Windows & Linux)](#run-directly-from-source-windows--linux)
- [Uninstalling](#uninstalling)
- [Configuration & Storage](#configuration--storage)
- [Development Mode (Web)](#development-mode-web)
- [Project Structure](#project-structure)
- [Troubleshooting](#troubleshooting)
- [License](#license)

---

## Overview

**Euphoria** turns any public Spotify playlist URL into a local, offline-ready MP3 music library wrapped in a high-contrast Nothing OS–inspired desktop interface.

When launched as a desktop app, Euphoria automatically:
1. Reuses your running local MongoDB instance or starts an isolated local `mongod` database.
2. Starts the Express backend and serves the built React frontend locally on `127.0.0.1`.
3. Resolves tracks from Spotify's embed/partner endpoints (handling 100+ track playlists), matches audio via YouTube search, and converts downloads to MP3 using `yt-dlp` and `ffmpeg`.

---

## Features

- **Nothing OS Design**: Dot-matrix typography, monochrome + `#ff0b22` accent palette, 3D depth-of-field orbiting album tiles on the landing page, and a live extraction telemetry loader.
- **Large Playlist Support**: Multi-layer Spotify embed + Partner GraphQL pagination handles 100+ track playlists without requiring Spotify API keys.
- **Mosaic Tile Grid**: Edge-to-edge album art mosaic with click-to-expand track cards for syncing individual tracks or playing immediately.
- **Built-in Audio Player**: Mini and full-screen expanded player with range-request streaming, queue management, and synced lyrics (`LRCLIB`).
- **Archive & Native Export**: Static showcase for single playlists, 3D carousel for multiple playlists, and native folder export via Electron dialogs.
- **Cross-Platform Desktop Integration**: Custom `.ico` / multi-size `.png` / `.svg` app icons, Windows Start Menu & Desktop shortcuts (`install.ps1`), Linux `.desktop` launcher (`install.sh`), and Arch Linux `PKGBUILD`.

---

## Prerequisites

- **Node.js** (v20+ recommended) & **npm**
- **MongoDB Community Server** (`mongod` installed locally, or a remote/local `MONGO_URI` configured in `.env`)
- **FFmpeg** (downloaded automatically via `ffmpeg-static`, or system `ffmpeg` as fallback)
- **Electron**:
  - **Windows**: Installed automatically by `scripts\install.ps1` (or `npm install --no-save electron`)
  - **Linux**: Uses system `/usr/bin/electron43` / `/usr/bin/electron40` or npm `electron`

Quick prerequisites setup:

- **Windows (PowerShell):**
  ```powershell
  winget install OpenJS.NodeJS.LTS
  winget install MongoDB.Server
  ```
- **Arch Linux:**
  ```bash
  sudo pacman -S nodejs npm electron43 ffmpeg
  # Install MongoDB (e.g. mongodb-bin from AUR) if not already installed
  ```

---

## Installation

First, clone the repository:

```bash
git clone https://github.com/estatic-coder/Euphoria.git
cd Euphoria
```

### Windows (PowerShell Installer)

Run the Windows installer script (no Administrator privileges required):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install.ps1
```

Or via npm:
```powershell
npm run install:win
```

What this does automatically:
1. Installs backend & frontend dependencies (including `yt-dlp.exe` and `ffmpeg.exe`).
2. Builds the React frontend and installs the Electron runtime.
3. Installs the standalone app bundle to `%LOCALAPPDATA%\EuphoriaApp`.
4. Adds `euphoria` (`%LOCALAPPDATA%\EuphoriaApp\bin\euphoria.cmd`) to your User `PATH`.
5. Creates **Start Menu** and **Desktop** shortcuts using the custom Euphoria icon.

Launch **Euphoria** from the Start Menu, Desktop shortcut, or by running `euphoria` in PowerShell / Command Prompt.

---

### Linux (User Desktop Install)

Install dependencies and run the Linux installer (no `sudo` required):

```bash
npm run install:all
npm run install:pc
```

> **Note for npm 12+ users:** If npm blocks install scripts for `yt-dlp-exec` or `ffmpeg-static`, run:
> ```bash
> node backend/node_modules/yt-dlp-exec/scripts/postinstall.js
> node backend/node_modules/ffmpeg-static/install.js
> ```

What this installs:
- App bundle: `~/.local/share/euphoria-app/`
- CLI command: `~/.local/bin/euphoria` (make sure `~/.local/bin` is in your `$PATH`)
- Desktop entry: `~/.local/share/applications/euphoria.desktop`
- Icons: `~/.local/share/icons/hicolor/*/apps/euphoria.{png,svg}`

Launch **Euphoria** from your application launcher or run `euphoria` in a terminal.

---

### Arch Linux Package (`makepkg` / `pacman`)

Build a native `.pkg.tar.zst` package and install it system-wide:

```bash
npm run install:all
npm run package:arch
sudo pacman -U dist/euphoria-1.0.0-1-x86_64.pkg.tar.zst
```

---

### Run Directly from Source (Windows & Linux)

**Windows:**
```powershell
npm run install:all
npm install --no-save electron
npm run build
.\euphoria-app.bat
```

**Linux:**
```bash
npm run install:all
npm run build
./euphoria-app
```

---

## Uninstalling

- **Windows:**
  ```powershell
  npm run uninstall:win
  # Or pass -Purge to also remove local DB & config data:
  powershell -ExecutionPolicy Bypass -File scripts\uninstall.ps1 -Purge
  ```
- **Linux (User Install):**
  ```bash
  npm run uninstall:pc
  # Or pass --purge to also remove local DB & config data:
  bash scripts/uninstall.sh --purge
  ```
- **Arch Linux (`pacman`):**
  ```bash
  sudo pacman -R euphoria
  ```

---

## Configuration & Storage

No `.env` file is required for local standalone use. Default paths:

| Purpose | Windows | Linux |
|---|---|---|
| Downloaded MP3s | `%USERPROFILE%\Music\Euphoria\` | `~/Music/Euphoria/` |
| Managed MongoDB data | `%LOCALAPPDATA%\euphoria\mongodb\` | `~/.local/share/euphoria/mongodb/` |
| Electron user data | `%APPDATA%\euphoria\` | `~/.config/euphoria/` |
| Optional config file | `backend\.env` or `%APPDATA%\euphoria\.env` | `backend/.env` or `~/.config/euphoria/.env` |

Supported environment variables (see [`backend/.env.example`](backend/.env.example)):

- `PORT` — Backend port (automatically selects an open local port in desktop mode; defaults to `5001` standalone)
- `MONGO_URI` — Custom MongoDB connection string (optional; auto-connects or spawns local `mongod` if omitted)
- `DOWNLOADS_DIR` — Override where downloaded MP3s are saved
- `MONGOD_PATH` — Optional explicit path to `mongod` / `mongod.exe` if installed in a non-standard directory
- `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` — Optional Spotify Developer API credentials
- `FFMPEG_PATH` / `YTDLP_PATH` — Optional custom binary paths

---

## Development Mode (Web)

To run the backend and Vite frontend separately with hot reload:

```bash
# Terminal 1 — Backend (runs on http://localhost:5001)
cd backend
cp .env.example .env   # optional: configure MONGO_URI / PORT
npm run dev

# Terminal 2 — Frontend (runs on http://localhost:5173)
cd frontend
npm run dev
```

---

## Project Structure

```text
Euphoria/
├── backend/                  # Express API, Spotify scraper, YouTube matcher, yt-dlp downloader
│   ├── server.js
│   └── src/
│       ├── config/
│       ├── controllers/
│       ├── models/
│       ├── queue/
│       ├── routes/
│       └── services/
├── frontend/                 # React + Vite + Framer Motion Nothing OS UI
│   └── src/
│       ├── api/
│       ├── components/
│       ├── context/
│       └── pages/
├── electron/                 # Desktop wrapper (main process, preload IPC, splash, icons)
│   ├── assets/               # icon.svg, icon.png, icon.ico, and multi-size icons/
│   ├── launcher.cjs
│   ├── main.cjs
│   ├── preload.cjs
│   └── splash.html
├── packaging/
│   └── PKGBUILD              # Arch Linux package definition
├── scripts/
│   ├── install.ps1           # Windows PowerShell installer
│   ├── uninstall.ps1         # Windows PowerShell uninstaller
│   ├── install.sh            # Linux user-level PC installer
│   ├── uninstall.sh          # Linux user-level uninstaller
│   ├── build-arch-pkg.sh     # Arch Linux package builder
│   └── install-desktop.sh    # Linux desktop entry helper
├── euphoria-app              # Linux direct desktop launcher
├── euphoria-app.bat          # Windows direct desktop launcher
└── package.json              # Root scripts (start, build, install:win, install:pc, package:arch)
```

---

## Troubleshooting

- **Playlist parsing or downloads time out on IPv6-broken networks:** The backend forces IPv4-first DNS resolution and passes `--force-ipv4` to `yt-dlp`.
- **MongoDB not found on Windows:** Ensure MongoDB Community Server is installed (`C:\Program Files\MongoDB\Server\<version>\bin\mongod.exe`), `mongod.exe` is in `PATH`, or set `MONGOD_PATH` / `MONGO_URI` in `.env`.
- **`yt-dlp` or `ffmpeg` binary missing after `npm install`:** Run the postinstall scripts listed in the [Installation](#installation) section, or ensure `ffmpeg` is installed on your system.
- **No playlists appear in Archive:** Only playlists with at least one downloaded MP3 file present in the Euphoria Music folder appear in the Archive view.

---

## License

This project is licensed under the MIT License.

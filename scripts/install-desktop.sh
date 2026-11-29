#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
APPS_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
ICONS_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor/512x512/apps"

mkdir -p "$APPS_DIR" "$ICONS_DIR"

if [[ -f "$APP_DIR/electron/assets/icon.png" ]]; then
  cp "$APP_DIR/electron/assets/icon.png" "$ICONS_DIR/euphoria.png"
fi

cat > "$APPS_DIR/euphoria.desktop" <<EOF
[Desktop Entry]
Name=Euphoria
Comment=Spotify Playlist to Offline Audio Library
Exec=$APP_DIR/euphoria-app %U
Icon=$APP_DIR/electron/assets/icon.png
Terminal=false
Type=Application
Categories=AudioVideo;Audio;Music;Player;
StartupWMClass=Euphoria
EOF

chmod +x "$APP_DIR/euphoria-app"
chmod +x "$APPS_DIR/euphoria.desktop"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPS_DIR" >/dev/null 2>&1 || true
fi

echo "Installed desktop entry: $APPS_DIR/euphoria.desktop"

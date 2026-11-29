#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_SRC="$(cd "$SCRIPT_DIR/.." && pwd)"

DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
INSTALL_DIR="$DATA_HOME/euphoria-app"
BIN_DIR="$HOME/.local/bin"
APPS_DIR="$DATA_HOME/applications"
ICONS_BASE="$DATA_HOME/icons/hicolor"

echo "Building Euphoria frontend..."
npm --prefix "$APP_SRC/frontend" run build

if [[ ! -d "$APP_SRC/backend/node_modules" ]]; then
  echo "Installing backend dependencies..."
  npm --prefix "$APP_SRC/backend" install --no-audit --no-fund
fi

echo "Installing Euphoria application bundle to $INSTALL_DIR..."
rm -rf "$INSTALL_DIR"
mkdir -p "$INSTALL_DIR/frontend" "$BIN_DIR" "$APPS_DIR"

cp "$APP_SRC/package.json" "$INSTALL_DIR/package.json"
cp "$APP_SRC/euphoria-app" "$INSTALL_DIR/euphoria-app"
cp -a "$APP_SRC/electron" "$INSTALL_DIR/electron"
cp -a "$APP_SRC/frontend/dist" "$INSTALL_DIR/frontend/dist"

mkdir -p "$INSTALL_DIR/backend"
cp "$APP_SRC/backend/package.json" "$INSTALL_DIR/backend/package.json"
cp "$APP_SRC/backend/server.js" "$INSTALL_DIR/backend/server.js"
cp -a "$APP_SRC/backend/src" "$INSTALL_DIR/backend/src"
cp -a "$APP_SRC/backend/node_modules" "$INSTALL_DIR/backend/node_modules"
if [[ -f "$APP_SRC/backend/.env" ]]; then
  cp "$APP_SRC/backend/.env" "$INSTALL_DIR/backend/.env"
fi

chmod +x "$INSTALL_DIR/euphoria-app"

# Install CLI launcher into ~/.local/bin/euphoria
cat > "$BIN_DIR/euphoria" <<EOF
#!/usr/bin/env bash
exec "$INSTALL_DIR/euphoria-app" "\$@"
EOF
chmod +x "$BIN_DIR/euphoria"

# Install hicolor icons (all PNG sizes + scalable SVG)
for size in 16 32 48 64 128 256 512; do
  src_icon="$INSTALL_DIR/electron/assets/icons/${size}x${size}.png"
  if [[ -f "$src_icon" ]]; then
    mkdir -p "$ICONS_BASE/${size}x${size}/apps"
    cp "$src_icon" "$ICONS_BASE/${size}x${size}/apps/euphoria.png"
  fi
done
mkdir -p "$ICONS_BASE/scalable/apps"
cp "$INSTALL_DIR/electron/assets/icon.svg" "$ICONS_BASE/scalable/apps/euphoria.svg"

# Install desktop launcher entry
cat > "$APPS_DIR/euphoria.desktop" <<EOF
[Desktop Entry]
Name=Euphoria
GenericName=Music Player & Playlist Downloader
Comment=Spotify Playlist to Offline Audio Library
Exec=$BIN_DIR/euphoria %U
Icon=euphoria
Terminal=false
Type=Application
Categories=AudioVideo;Audio;Music;Player;
Keywords=music;spotify;playlist;mp3;audio;player;
StartupWMClass=Euphoria
StartupNotify=true
EOF
chmod +x "$APPS_DIR/euphoria.desktop"

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "$ICONS_BASE" >/dev/null 2>&1 || true
fi
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPS_DIR" >/dev/null 2>&1 || true
fi

echo ""
echo "Euphoria installed successfully!"
echo "  App bundle : $INSTALL_DIR"
echo "  Command    : $BIN_DIR/euphoria"
echo "  Launcher   : $APPS_DIR/euphoria.desktop"

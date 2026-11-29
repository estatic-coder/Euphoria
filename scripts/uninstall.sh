#!/usr/bin/env bash
set -euo pipefail

DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
INSTALL_DIR="$DATA_HOME/euphoria-app"
BIN_FILE="$HOME/.local/bin/euphoria"
DESKTOP_FILE="$DATA_HOME/applications/euphoria.desktop"
ICONS_BASE="$DATA_HOME/icons/hicolor"

rm -rf "$INSTALL_DIR"
rm -f "$BIN_FILE" "$DESKTOP_FILE"
for size in 16 32 48 64 128 256 512; do
  rm -f "$ICONS_BASE/${size}x${size}/apps/euphoria.png"
done
rm -f "$ICONS_BASE/scalable/apps/euphoria.svg"

if [[ "${1:-}" == "--purge" ]]; then
  rm -rf "$DATA_HOME/euphoria" "${XDG_CONFIG_HOME:-$HOME/.config}/euphoria"
  echo "Removed Euphoria app and local configuration/database data."
else
  echo "Uninstalled Euphoria app (kept downloaded music and database data)."
fi

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "$ICONS_BASE" >/dev/null 2>&1 || true
fi
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$DATA_HOME/applications" >/dev/null 2>&1 || true
fi

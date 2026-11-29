#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_SRC="$(cd "$SCRIPT_DIR/.." && pwd)"
PKG_DIR="$APP_SRC/packaging"
OUT_DIR="$APP_SRC/dist"

echo "Building Euphoria frontend..."
npm --prefix "$APP_SRC/frontend" run build

mkdir -p "$OUT_DIR"
rm -rf "$PKG_DIR/pkg" "$PKG_DIR/src" "$PKG_DIR"/*.pkg.tar.*

echo "Building Arch Linux package (.pkg.tar.zst)..."
EUPHORIA_SRC_ROOT="$APP_SRC" PKGDEST="$OUT_DIR" makepkg -f --nodeps --skipinteg -D "$PKG_DIR"

rm -rf "$PKG_DIR/pkg" "$PKG_DIR/src"
echo "Arch package built in: $OUT_DIR"
ls -lh "$OUT_DIR"/*.pkg.tar.*

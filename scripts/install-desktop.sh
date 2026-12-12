#!/usr/bin/env bash
# Instala Social Graph para tu usuario: copia el AppImage a ~/Applications y crea el acceso
# en el menú de aplicaciones (con su icono). Desinstalar: scripts/install-desktop.sh --uninstall
set -euo pipefail

DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_DIR="$HOME/Applications"
APP="$APP_DIR/Social-Graph.AppImage"
ICON="$HOME/.local/share/icons/hicolor/256x256/apps/social-graph.png"
DESKTOP="$HOME/.local/share/applications/social-graph.desktop"

if [[ "${1:-}" == "--uninstall" ]]; then
  rm -f "$APP" "$ICON" "$DESKTOP"
  command -v update-desktop-database >/dev/null && update-desktop-database "$HOME/.local/share/applications" || true
  echo "Social Graph desinstalado (tus datos siguen en ~/.config/social-graph)."
  exit 0
fi

SOURCE="$(ls -t "$DIR"/dist/Social-Graph-*.AppImage 2>/dev/null | head -n1 || true)"
if [[ -z "$SOURCE" ]]; then
  echo "No hay AppImage. Genera uno con: npm run dist" >&2
  exit 1
fi

mkdir -p "$APP_DIR" "$(dirname "$ICON")" "$(dirname "$DESKTOP")"
cp "$SOURCE" "$APP"
chmod +x "$APP"
cp "$DIR/resources/icon.png" "$ICON"
cat > "$DESKTOP" <<DESKTOP_ENTRY
[Desktop Entry]
Type=Application
Name=Social Graph
Comment=Edita y entiende tu red de relaciones
Exec="$APP" %U
Icon=social-graph
Terminal=false
Categories=Office;
Keywords=grafo;red;familia;amigos;relaciones;
StartupWMClass=social-graph
DESKTOP_ENTRY
command -v update-desktop-database >/dev/null && update-desktop-database "$HOME/.local/share/applications" || true
echo "Instalado: busca «Social Graph» en tu menú de aplicaciones."

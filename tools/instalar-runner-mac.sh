#!/bin/bash
# Pasa la captura de La Curacao, RadioShack y Acosa de la Mac a GitHub Actions.
# Instala en la Mac un "runner" de GitHub Actions: GitHub programa la captura cada 3 horas (.github/workflows/captura-mac.yml),
# guarda los registros y avisa por correo si falla, y la Mac solo la ejecuta con su conexión normal. Quita la captura
# anterior (launchd com.vitrinahn.captura).
# Se corre una sola vez en Terminal (necesita gh conectado a GitHub con permiso de administrador del repo):
#   bash ~/vitrina-hn/tools/instalar-runner-mac.sh
# Para quitarlo:  cd ~/actions-runner-vitrina && ./svc.sh stop && ./svc.sh uninstall && ./config.sh remove --token "$(gh api -X POST repos/novawebstudio-HN/catalogo-tiendas-hn/actions/runners/remove-token -q .token)"
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
REPO="novawebstudio-HN/catalogo-tiendas-hn"
DIR="$HOME/actions-runner-vitrina"
NAME="mac-vitrina-$(scutil --get LocalHostName 2>/dev/null || hostname -s)"

paso() { printf '\n\033[1;32m▸ %s\033[0m\n' "$1"; }
falta() { printf '\n\033[1;31m✗ %s\033[0m\n' "$1"; exit 1; }

paso "Revisando lo necesario"
[ -d "/Applications/Google Chrome.app" ] || falta "Falta Google Chrome (lo usa la captura de Acosa)."
command -v brew >/dev/null || falta "Falta Homebrew (https://brew.sh)."
command -v node >/dev/null || brew install node
command -v gh >/dev/null || brew install gh
gh auth status >/dev/null 2>&1 || gh auth login --hostname github.com --git-protocol https --web

paso "Descargando el runner de GitHub Actions en $DIR"
case "$(uname -m)" in arm64) ARCH=arm64 ;; *) ARCH=x64 ;; esac
VER="$(gh api repos/actions/runner/releases/latest -q .tag_name | sed 's/^v//')"
mkdir -p "$DIR" && cd "$DIR"
if [ ! -f ./config.sh ]; then
  curl -fsSL -o runner.tar.gz "https://github.com/actions/runner/releases/download/v${VER}/actions-runner-osx-${ARCH}-${VER}.tar.gz"
  tar xzf runner.tar.gz && rm runner.tar.gz
fi

paso "Registrando la Mac como runner del repo (etiqueta vitrina-mac)"
if [ ! -f .runner ]; then
  TOKEN="$(gh api -X POST "repos/$REPO/actions/runners/registration-token" -q .token)" || falta "No se pudo pedir el permiso a GitHub (¿gh tiene acceso de administrador al repo?)."
  ./config.sh --unattended --url "https://github.com/$REPO" --token "$TOKEN" --name "$NAME" --labels vitrina-mac --work _work --replace
fi

paso "Dejándolo corriendo al iniciar sesión (como servicio de launchd)"
./svc.sh install >/dev/null 2>&1 || true
./svc.sh start

paso "Quitando la captura anterior (LaunchAgent com.vitrinahn.captura)"
launchctl bootout "gui/$(id -u)/com.vitrinahn.captura" >/dev/null 2>&1 || true
rm -f "$HOME/Library/LaunchAgents/com.vitrinahn.captura.plist"

paso "Primera captura desde GitHub"
gh workflow run captura-mac.yml --repo "$REPO" --ref main || true

printf '\n\033[1;32m✓ Listo.\033[0m GitHub programa la captura cada 3 horas y la Mac la ejecuta mientras esté encendida\ny con la sesión iniciada (Chrome se abre unos minutos para Acosa).\nRegistros: GitHub → Actions → "Captura desde la Mac". Estado del runner: GitHub → Settings → Actions → Runners.\n'

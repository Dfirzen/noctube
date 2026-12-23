#!/usr/bin/env bash
# Noctube — build no Linux.
# Fase 1: compila a interface e gera AppImage/tar.gz experimentais.
# O backend empacotado autônomo (PyInstaller) entra na Fase 2;
# até lá, o AppImage ainda depende de python3/ffmpeg do sistema.
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  npm install
fi

npm run dist:linux

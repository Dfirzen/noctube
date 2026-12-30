#!/usr/bin/env bash
# Noctube — build no Linux.
# Compila a interface, vendoriza as dependências Python em
# backend/vendor/ (scripts/prepare-linux-backend.cjs) e gera
# AppImage/tar.gz com o backend fora do app.asar, em
# resources/backend/. Em runtime o pacote usa o python3 e o ffmpeg
# do sistema (o ffmpeg da distro é o que tem VAAPI); o runtime
# JavaScript vem do próprio Electron. O backend autônomo
# (PyInstaller), sem depender do python3 do sistema, é a Fase 2.
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  npm install
fi

npm run dist:linux

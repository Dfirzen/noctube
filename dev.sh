#!/usr/bin/env bash
# Noctube — desenvolvimento no Linux (equivalente ao dev.bat do Windows)
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -x .venv/bin/python ]; then
  python3 -m venv .venv
fi
.venv/bin/python -m pip install -q -r backend/requirements.txt

if [ ! -d node_modules ]; then
  npm install
fi

npm run dev

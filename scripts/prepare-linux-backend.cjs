'use strict';
// Prepara as dependências Python do backend para o pacote Linux.
//
// O AppImage/tar.gz roda o backend com o python3 do sistema (o runtime
// embutido de backend/build_backend.py é só Windows), então yt-dlp e
// companhia precisam viajar junto: são instalados em backend/vendor/
// (fora do git) e o electron-builder copia backend/ inteiro para
// resources/backend via extraResources. Em runtime o main process
// aponta PYTHONPATH para resources/backend/vendor.
//
// Como a instalação usa o python3 da máquina que gera o pacote, os
// wheels binários (ex.: pycryptodomex) combinam com o python3 dela —
// gerar e rodar na mesma máquina/distro é o caminho suportado hoje.
// O backend autônomo (PyInstaller) continua sendo a Fase 2.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

if (process.platform === 'win32') {
  console.log('prepare-linux-backend: Windows usa o runtime embutido, nada a fazer.');
  process.exit(0);
}

const root = path.resolve(__dirname, '..');
const vendorDir = path.join(root, 'backend', 'vendor');
const requirements = path.join(root, 'backend', 'requirements.txt');
const python = process.env.PYTHON || 'python3';

function run(args, extraEnv = {}) {
  const result = spawnSync(python, args, {
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
  if (result.error) {
    console.error(`Não consegui executar "${python}": ${result.error.message}`);
    console.error('Instale o Python 3 do sistema (no Bazzite/Fedora ele já vem) e tente de novo.');
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

// imageio-ffmpeg fica de fora no Linux: são ~165 MB de ffmpeg
// estático sem VAAPI, e o pacote usa o ffmpeg do sistema de qualquer
// forma (é o da distro que acelera na GPU). O backend já trata a
// ausência do imageio-ffmpeg como fallback opcional.
const linuxRequirements = fs.readFileSync(requirements, 'utf8')
  .split('\n')
  .map(line => line.trim())
  .filter(line => line && !line.startsWith('#') && !line.toLowerCase().startsWith('imageio-ffmpeg'));

console.log(`Instalando dependências do backend em backend/vendor/ com ${python}...`);
run([
  '-m', 'pip', 'install',
  '--disable-pip-version-check',
  '--upgrade',
  '--target', vendorDir,
  ...linuxRequirements,
]);

// Prova que o vendor importa com o mesmo python3 que vai rodar o app.
run(['-c', 'import yt_dlp; print("backend/vendor ok: yt-dlp", yt_dlp.version.__version__)'], {
  PYTHONPATH: vendorDir,
});

if (!fs.existsSync(path.join(vendorDir, 'yt_dlp'))) {
  console.error('backend/vendor/yt_dlp não apareceu após a instalação.');
  process.exit(1);
}
console.log('Dependências do backend prontas para o pacote Linux.');

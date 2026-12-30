'use strict';
// Resolução do comando do backend Python (lógica pura, testável sem Electron).
//
// Empacotado, o backend NUNCA pode apontar para dentro do app.asar: o
// python externo enxerga o .asar como um arquivo, não um diretório, e
// morre com "[Errno 20] Not a directory". Por isso o código do backend
// viaja fora do asar, em resources/ (extraResources no package.json):
//   1. Windows: resources/backend_runtime/ com Python embutido
//      (gerado por backend/build_backend.py).
//   2. Linux (e fallback geral): resources/backend/main.py rodando no
//      python3 do sistema, com as dependências vendorizadas em
//      resources/backend/vendor via PYTHONPATH
//      (scripts/prepare-linux-backend.cjs roda no dist:linux).
// Em desenvolvimento continua valendo o .venv do projeto.
const path = require('path');

function resolveBackendCommand({ isPackaged, platform, resourcesPath, appDir, existsSync }) {
  const isWindows = platform === 'win32';
  const pathImpl = isWindows ? path.win32 : path.posix;

  if (isPackaged) {
    const runtimeDir = pathImpl.join(resourcesPath, 'backend_runtime');
    const bundledPython = pathImpl.join(runtimeDir, isWindows ? 'python.exe' : 'python');
    const bundledMain = pathImpl.join(runtimeDir, 'backend', 'main.py');
    if (existsSync(bundledPython) && existsSync(bundledMain)) {
      return { command: bundledPython, argsPrefix: [bundledMain], env: {} };
    }

    const backendDir = pathImpl.join(resourcesPath, 'backend');
    const mainPy = pathImpl.join(backendDir, 'main.py');
    const vendorDir = pathImpl.join(backendDir, 'vendor');
    const env = existsSync(vendorDir) ? { PYTHONPATH: vendorDir } : {};
    // Mesmo se main.py faltar, o caminho continua fora do asar: o erro
    // fica legível ("No such file") em vez do enganoso "Not a directory".
    return { command: isWindows ? 'python' : 'python3', argsPrefix: [mainPy], env };
  }

  const venvPython = isWindows
    ? pathImpl.join(appDir, '.venv', 'Scripts', 'python.exe')
    : pathImpl.join(appDir, '.venv', 'bin', 'python');
  const mainPy = pathImpl.join(appDir, 'backend', 'main.py');
  if (existsSync(venvPython)) {
    return { command: venvPython, argsPrefix: [mainPy], env: {} };
  }
  return { command: isWindows ? 'python' : 'python3', argsPrefix: [mainPy], env: {} };
}

module.exports = { resolveBackendCommand };

const { app, BrowserWindow, ipcMain, dialog, shell, screen } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');

let mainWindow = null;
let activeDownloadProcess = null;

function stopProcessTree(proc) {
  if (!proc || proc.exitCode !== null) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (process.platform === 'win32') {
      const killer = spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true });
      killer.once('error', reject);
      killer.once('close', code => code === 0 || proc.exitCode !== null ? resolve() : reject(new Error('Falha ao interromper o processo.')));
    } else {
      proc.kill('SIGTERM');
      resolve();
    }
  });
}

// Determine backend executable path
function getBackendCommand() {
  const isPackaged = app.isPackaged;
  const isWindows = process.platform === 'win32';

  if (isPackaged) {
    // Production: bundled Python runtime plus local backend source.
    const runtimeDir = path.join(process.resourcesPath, 'backend_runtime');
    const bundledPython = path.join(runtimeDir, isWindows ? 'python.exe' : 'python');
    const bundledMain = path.join(runtimeDir, 'backend', 'main.py');
    if (fs.existsSync(bundledPython) && fs.existsSync(bundledMain)) {
      return { command: bundledPython, argsPrefix: [bundledMain] };
    }
  }

  // Development: run python script from .venv
  const venvPython = isWindows
    ? path.resolve(__dirname, '..', '.venv', 'Scripts', 'python.exe')
    : path.resolve(__dirname, '..', '.venv', 'bin', 'python');
  const mainPy = path.resolve(__dirname, '..', 'backend', 'main.py');
  
  if (fs.existsSync(venvPython)) {
    return { command: venvPython, argsPrefix: [mainPy] };
  }

  // Fallback to system python
  return { command: isWindows ? 'python' : 'python3', argsPrefix: [mainPy] };
}

function runBackendJsonCommand(commandName) {
  return new Promise((resolve) => {
    const { command, argsPrefix } = getBackendCommand();
    const proc = spawn(command, [...argsPrefix, commandName], {
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
    });
    let stdoutData = '';
    let stderrData = '';
    proc.stdout.on('data', chunk => { stdoutData += chunk.toString('utf-8'); });
    proc.stderr.on('data', chunk => { stderrData += chunk.toString('utf-8'); });
    proc.on('close', () => {
      const lines = stdoutData.trim().split('\n');
      for (let index = lines.length - 1; index >= 0; index--) {
        try {
          const parsed = JSON.parse(lines[index].trim());
          resolve(parsed);
          return;
        } catch {}
      }
      resolve({ success: false, error: stderrData.trim() || 'O motor do aplicativo não respondeu.', code: 'EXECUTION_FAILED' });
    });
    proc.on('error', error => resolve({ success: false, error: error.message, code: 'SPAWN_ERROR' }));
  });
}

function createWindow() {
  const windowIcon = path.resolve(__dirname, '..', 'build-assets', 'icon.png');
  const workArea = screen.getPrimaryDisplay().workAreaSize;
  mainWindow = new BrowserWindow({
    width: Math.min(1024, workArea.width),
    height: Math.min(920, workArea.height),
    minWidth: Math.min(840, workArea.width),
    minHeight: Math.min(760, workArea.height),
    center: true,
    title: 'Noctube',
    backgroundColor: '#0a0d14',
    icon: windowIcon,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Load URL
  const devUrl = 'http://localhost:5173';
  if (!app.isPackaged && process.env.NODE_ENV !== 'production') {
    mainWindow.loadURL(devUrl).catch(() => {
      setTimeout(() => mainWindow.loadURL(devUrl), 1000);
    });
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Open external links in the real browser, http(s) only: other
  // schemes (file:, custom protocols) must never reach the OS handler.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // The renderer must never navigate away from the app itself: a
  // remote page would inherit the preload bridge. External http(s)
  // links go to the system browser instead.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = url.startsWith('file://') || url.startsWith('http://localhost:5173');
    if (!allowed) {
      event.preventDefault();
      if (isSafeExternalUrl(url)) shell.openExternal(url);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (activeDownloadProcess) {
      try {
        stopProcessTree(activeDownloadProcess).catch(() => {});
      } catch (e) {}
      activeDownloadProcess = null;
    }
  });
}

// App lifecycle
app.whenReady().then(() => {
  if (process.platform === 'win32') app.setAppUserModelId('com.ytdownloader.app');
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

function isSafeExternalUrl(url) {
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

const MEDIA_EXTENSIONS = new Set([
  '.mp4', '.mkv', '.webm', '.mov', '.avi', '.mp3', '.m4a', '.aac',
  '.flac', '.wav', '.opus', '.ogg',
]);

// IPC Handlers. Every handler only answers the app's own window, so a
// stray webContents can never drive the backend or the shell.
function handle(channel, fn) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) {
      throw new Error('IPC recusado: origem não reconhecida.');
    }
    return fn(event, ...args);
  });
}

// 1. Select Folder
handle('dialog:select-directory', async (event, defaultPath) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Selecione a pasta de destino',
    defaultPath: defaultPath || app.getPath('downloads'),
    properties: ['openDirectory', 'createDirectory'],
  });

  if (!result.canceled && result.filePaths.length > 0) {
    return result.filePaths[0];
  }
  return null;
});

// 1b. Select Cookie File (cookies.txt)
handle('dialog:select-cookie-file', async (event, defaultPath) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Selecione o arquivo de cookies (cookies.txt)',
    defaultPath: defaultPath || app.getPath('downloads'),
    filters: [
      { name: 'Arquivos de Texto / Cookies (*.txt)', extensions: ['txt'] },
      { name: 'Todos os Arquivos', extensions: ['*'] }
    ],
    properties: ['openFile'],
  });

  if (!result.canceled && result.filePaths.length > 0) {
    return result.filePaths[0];
  }
  return null;
});

// 1c. File Exists Check
handle('fs:file-exists', async (event, filePath) => {
  if (!filePath || typeof filePath !== 'string') return false;
  try {
    return fs.existsSync(filePath);
  } catch (e) {
    return false;
  }
});

// 2. Default Downloads Folder
handle('app:get-default-download-dir', () => {
  return app.getPath('downloads');
});

handle('app:get-version', () => app.getVersion());

handle('backend:get-capabilities', () => runBackendJsonCommand('capabilities'));

// 3. Open Folder in File Explorer
handle('shell:open-folder', async (event, folderPath) => {
  if (typeof folderPath === 'string' && fs.existsSync(folderPath)
      && fs.statSync(folderPath).isDirectory()) {
    return await shell.openPath(folderPath);
  }
  return false;
});

// 4. Open the file in its default player
handle('shell:open-file', async (event, filePath) => {
  // Media files only: openPath on an executable/script would run it.
  if (typeof filePath === 'string' && fs.existsSync(filePath)
      && MEDIA_EXTENSIONS.has(path.extname(filePath).toLowerCase())) {
    return await shell.openPath(filePath);
  }
  return false;
});

// 5. Open External Link
handle('shell:open-external', async (event, url) => {
  if (isSafeExternalUrl(url)) {
    shell.openExternal(url);
    return true;
  }
  return false;
});

// 6. Analyze URL (supports string url or options object)
handle('backend:analyze-url', async (event, payload) => {
  return new Promise((resolve) => {
    const { command, argsPrefix } = getBackendCommand();

    let url = '';
    let browser = '';
    let cookieFile = '';

    if (typeof payload === 'string') {
      url = payload;
    } else if (payload && typeof payload === 'object') {
      url = payload.url || '';
      browser = payload.browser || '';
      cookieFile = payload.cookie_file || '';
    }

    const payloadObj = { url, browser, cookie_file: cookieFile };
    const b64 = Buffer.from(JSON.stringify(payloadObj), 'utf-8').toString('base64');
    const args = [...argsPrefix, 'info', '--payload-b64', b64];

    let stdoutData = '';
    let stderrData = '';

    const proc = spawn(command, args, {
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
    });

    proc.stdout.on('data', (chunk) => {
      stdoutData += chunk.toString('utf-8');
    });

    proc.stderr.on('data', (chunk) => {
      stderrData += chunk.toString('utf-8');
    });

    proc.on('close', (code) => {
      const lines = stdoutData.trim().split('\n');
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i].trim();
        if (line.startsWith('{') && line.endsWith('}')) {
          try {
            const parsed = JSON.parse(line);
            resolve(parsed);
            return;
          } catch (e) {}
        }
      }

      resolve({
        success: false,
        error: stderrData.trim() || 'Erro ao comunicar com o analisador de vídeo.',
        code: 'EXECUTION_FAILED'
      });
    });

    proc.on('error', (err) => {
      resolve({
        success: false,
        error: `Falha ao iniciar motor de extração: ${err.message}`,
        code: 'SPAWN_ERROR'
      });
    });
  });
});

// 7. Download Media
handle('backend:download-media', async (event, options) => {
  return new Promise((resolve) => {
    if (activeDownloadProcess) {
      resolve({ success: false, error: 'Já existe um download em andamento.', code: 'DOWNLOAD_BUSY' });
      return;
    }

    const { command, argsPrefix } = getBackendCommand();
    const payloadStr = JSON.stringify(options);
    const b64Payload = Buffer.from(payloadStr, 'utf-8').toString('base64');
    const args = [...argsPrefix, 'download', '--payload-b64', b64Payload];

    const proc = spawn(command, args, {
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
    });

    activeDownloadProcess = proc;
    let stdoutBuffer = '';
    let stderrData = '';
    let completedResult = null;

    proc.stdout.on('data', (chunk) => {
      stdoutBuffer += chunk.toString('utf-8');
      const lines = stdoutBuffer.split('\n');
      stdoutBuffer = lines.pop();

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (line.startsWith('{') && line.endsWith('}')) {
          try {
            const data = JSON.parse(line);
            if (data.type === 'progress') {
              if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('download:progress', data.data);
              }
            } else if (data.type === 'complete') {
              completedResult = data;
            } else if (data.type === 'error') {
              completedResult = data;
            }
          } catch (e) {}
        }
      }
    });

    proc.stderr.on('data', (chunk) => {
      stderrData += chunk.toString('utf-8');
    });

    proc.on('close', (code) => {
      if (activeDownloadProcess === proc) activeDownloadProcess = null;
      if (proc.cancelled) {
        resolve({ success: false, code: 'CANCELLED', error: 'Download cancelado.' });
        return;
      }

      if (stdoutBuffer.trim().startsWith('{') && stdoutBuffer.trim().endsWith('}')) {
        try {
          const data = JSON.parse(stdoutBuffer.trim());
          if (data.type === 'complete' || data.type === 'error') {
            completedResult = data;
          }
        } catch (e) {}
      }

      if (completedResult) {
        resolve(completedResult);
      } else {
        resolve({
          success: false,
          error: stderrData.trim() || 'Processo de download foi interrompido.',
          code: 'DOWNLOAD_FAILED'
        });
      }
    });

    proc.on('error', (err) => {
      if (activeDownloadProcess === proc) activeDownloadProcess = null;
      resolve({
        success: false,
        error: `Erro ao iniciar download: ${err.message}`,
        code: 'SPAWN_ERROR'
      });
    });
  });
});

// 8. Cancel Active Download
handle('backend:cancel-download', async () => {
  if (activeDownloadProcess) {
    const proc = activeDownloadProcess;
    proc.cancelled = true;
    try { await stopProcessTree(proc); }
    catch (error) { proc.cancelled = false; throw error; }
    return { success: true, message: 'Download cancelado.' };
  }
  return { success: false, message: 'Nenhum download ativo no momento.' };
});

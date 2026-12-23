const fs = require('fs');
const path = require('path');

const target = path.resolve(
  __dirname,
  '..',
  'node_modules',
  'app-builder-lib',
  'out',
  'targets',
  'nsis',
  'NsisTarget.js',
);

if (!fs.existsSync(target)) {
  console.error('Electron Builder não encontrado. Execute npm install antes do build.');
  process.exit(1);
}

const marker = 'YT_DOWNLOADER_WINDOWS_UNINSTALLER_EXTRACTION';
let source = fs.readFileSync(target, 'utf8');
if (source.includes(marker)) {
  console.log('Preparação segura do NSIS já aplicada.');
  process.exit(0);
}

const original = 'if ((0, macosVersion_1.isMacOsCatalina)()) {';
if (!source.includes(original)) {
  console.error('A versão instalada do Electron Builder não possui o ponto de integração esperado.');
  process.exit(1);
}

const replacement = `if (isWin) {
            // ${marker}: extract the generated uninstaller without executing an unsigned temporary EXE.
            await nsisUtil_1.UninstallerReader.exec(installerPath, uninstallerPath);
        }
        else ${original}`;

source = source.replace(original, replacement);
fs.writeFileSync(target, source, 'utf8');
console.log('NSIS preparado para extrair o desinstalador sem executar binários temporários.');

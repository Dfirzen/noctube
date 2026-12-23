const fs = require('fs');
const path = require('path');

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version || '')) {
  console.error('Versao semantica invalida para o CHANGELOG:', version || '(vazia)');
  process.exit(1);
}

const changelogPath = process.env.CHANGELOG_PATH
  ? path.resolve(process.env.CHANGELOG_PATH)
  : path.resolve(__dirname, '..', 'CHANGELOG.md');
const today = new Date();
const date = [
  today.getFullYear(),
  String(today.getMonth() + 1).padStart(2, '0'),
  String(today.getDate()).padStart(2, '0'),
].join('-');

let changelog = fs.existsSync(changelogPath)
  ? fs.readFileSync(changelogPath, 'utf8').replace(/^\uFEFF/, '')
  : '# Changelog\n';

const escapedVersion = version.replace(/\./g, '\\.');
const existingEntry = new RegExp(`^## ${escapedVersion} - `, 'm');
if (existingEntry.test(changelog)) {
  console.log(`CHANGELOG.md ja contem a versao ${version}.`);
  process.exit(0);
}

const entry = `## ${version} - ${date}\n\n- _Preencher manualmente._\n\n`;
const title = '# Changelog';
if (changelog.startsWith(title)) {
  const previousEntries = changelog.slice(title.length).trimStart();
  changelog = `${title}\n\n${entry}${previousEntries}`;
} else {
  changelog = `${title}\n\n${entry}${changelog.trimStart()}`;
}

fs.writeFileSync(changelogPath, changelog.trimEnd() + '\n', 'utf8');
console.log(`CHANGELOG.md atualizado para ${version}.`);

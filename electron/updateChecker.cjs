// Atualização do próprio app pelo GitHub Releases (desktop).
//
// Ao abrir, no máximo 1x por dia, consulta a última release de
// Dfirzen/noctube. Se houver versão maior que a instalada, a tela mostra
// um banner discreto; "Atualizar" baixa o asset da plataforma (AppImage
// no Linux, instalador no Windows) e abre para a pessoa concluir.
// O botão "Verificar atualizações" força a consulta na hora.
//
// Segurança: nenhum token embutido; só aceita asset cuja URL seja
// github.com/Dfirzen/noctube/releases/download/… e confere o tamanho
// baixado com o tamanho informado pela API. Enquanto o repositório
// estiver privado, a consulta falha (404) e o app segue em silêncio —
// quando ele ficar público e houver Release, passa a funcionar.
//
// A lógica de decisão (versão, asset, banner/adiar) é pura e testável
// em Node (tests/update-checker.test.js); rede e disco ficam injetáveis.

const https = require('https');
const fs = require('fs');
const path = require('path');

const API_URL = 'https://api.github.com/repos/Dfirzen/noctube/releases/latest';
const RELEASE_PATH_PREFIX = '/Dfirzen/noctube/releases/download/';
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const DISMISS_MS = 3 * 24 * 60 * 60 * 1000;

function parseVersion(v) {
  if (typeof v !== 'string') return null;
  const parts = v.trim().replace(/^v/i, '').split('.');
  if (!parts.length || parts.length > 4) return null;
  const nums = parts.map(part => {
    const digits = part.match(/^\d+/);
    return digits ? Number(digits[0]) : NaN;
  });
  return nums.some(Number.isNaN) ? null : nums;
}

function isNewer(candidate, installed) {
  const c = parseVersion(candidate);
  const i = parseVersion(installed);
  if (!c || !i) return false;
  for (let idx = 0; idx < Math.max(c.length, i.length); idx++) {
    const cv = c[idx] || 0;
    const iv = i[idx] || 0;
    if (cv !== iv) return cv > iv;
  }
  return false;
}

/** Só asset da release oficial deste repositório. */
function isTrustedAssetUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:'
      && u.hostname.toLowerCase() === 'github.com'
      && u.pathname.startsWith(RELEASE_PATH_PREFIX);
  } catch {
    return false;
  }
}

/**
 * Escolhe o asset da plataforma: AppImage no Linux, instalador .exe no
 * Windows (preferindo o "Setup" ao portable). Sem asset da plataforma,
 * devolve null — nada de baixar o arquivo errado.
 */
function pickAsset(assets, platform) {
  if (!Array.isArray(assets)) return null;
  const trusted = assets.filter(a => a && typeof a.name === 'string'
    && isTrustedAssetUrl(a.browser_download_url || ''));
  const byPreference = list => list.find(a => a.name.toLowerCase().startsWith('noctube'))
    || list[0] || null;
  if (platform === 'linux') {
    return byPreference(trusted.filter(a => a.name.toLowerCase().endsWith('.appimage')));
  }
  if (platform === 'win32') {
    const exes = trusted.filter(a => a.name.toLowerCase().endsWith('.exe'));
    return exes.find(a => /setup/i.test(a.name)) || byPreference(exes);
  }
  return null;
}

/** Release da API -> { tag, version, assetName, assetUrl, assetSize } | null. */
function parseRelease(json, platform) {
  if (!json || typeof json !== 'object') return null;
  const tag = typeof json.tag_name === 'string' ? json.tag_name.trim() : '';
  const version = tag.replace(/^v/i, '');
  if (!version || !parseVersion(version)) return null;
  const asset = pickAsset(json.assets, platform);
  if (!asset) return null;
  return {
    tag,
    version,
    assetName: asset.name,
    assetUrl: asset.browser_download_url,
    assetSize: Number(asset.size) || 0,
  };
}

/** A consulta automática já venceu o intervalo de 1x por dia? */
function shouldCheck(lastCheckMs, now = Date.now()) {
  return now - (Number(lastCheckMs) || 0) >= CHECK_INTERVAL_MS;
}

/**
 * Decide se o banner aparece: precisa haver versão pendente maior que a
 * instalada e não adiada ("Depois" esconde aquela versão por 3 dias;
 * uma versão ainda mais nova volta a aparecer na hora).
 */
function decideBanner({ pending, installed, dismissedTag, dismissedUntilMs, now = Date.now() }) {
  if (!pending || !isNewer(pending.version, installed)) return null;
  if (dismissedTag === pending.tag && now < (Number(dismissedUntilMs) || 0)) return null;
  return pending;
}

function fetchJson(url, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Noctube-Desktop',
      },
    }, res => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      let body = '';
      res.setEncoding('utf-8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

/**
 * Consulta a última release. Devolve o info ou null em qualquer falha
 * (sem internet, repo privado, sem asset da plataforma) — quem chama
 * decide se o silêncio é o certo (automática) ou se avisa (manual).
 */
async function fetchLatest(platform, fetchImpl = fetchJson) {
  try {
    return parseRelease(await fetchImpl(API_URL), platform);
  } catch {
    return null;
  }
}

/**
 * Baixa o asset para destDir reportando 0..100 (ou -1 sem total),
 * seguindo os redirects do GitHub e conferindo o tamanho final com o
 * da API; divergiu, apaga e lança erro.
 */
function downloadAsset(info, destDir, onProgress = () => {}) {
  if (!isTrustedAssetUrl(info.assetUrl)) {
    return Promise.reject(new Error('URL de atualização não confiável'));
  }
  fs.mkdirSync(destDir, { recursive: true });
  // Nome seguro, sempre sem espaços (extensão intacta).
  const safeName = info.assetName.replace(/[^A-Za-z0-9._-]/g, '-')
    || `Noctube-${info.version}`;
  const target = path.join(destDir, safeName);
  const tmp = `${target}.part`;

  const attempt = (url, redirectsLeft) => new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'Noctube-Desktop' } }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        if (redirectsLeft <= 0) { reject(new Error('redirects demais')); return; }
        resolve(attempt(res.headers.location, redirectsLeft - 1));
        return;
      }
      if (res.statusCode < 200 || res.statusCode > 299) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      const total = info.assetSize > 0
        ? info.assetSize : Number(res.headers['content-length']) || 0;
      let downloaded = 0;
      let lastPercent = -1;
      const out = fs.createWriteStream(tmp);
      res.on('data', chunk => {
        downloaded += chunk.length;
        const percent = total > 0 ? Math.floor(downloaded * 100 / total) : -1;
        if (percent !== lastPercent) { lastPercent = percent; onProgress(percent); }
      });
      res.pipe(out);
      out.on('finish', () => out.close(() => resolve(downloaded)));
      out.on('error', reject);
      res.on('error', reject);
    });
    req.setTimeout(30000, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });

  return attempt(info.assetUrl, 5).then(downloaded => {
    if (info.assetSize > 0 && downloaded !== info.assetSize) {
      try { fs.unlinkSync(tmp); } catch {}
      throw new Error(`Tamanho baixado (${downloaded}) difere do esperado (${info.assetSize})`);
    }
    try { fs.unlinkSync(target); } catch {}
    fs.renameSync(tmp, target);
    onProgress(100);
    return target;
  }).catch(error => {
    try { fs.unlinkSync(tmp); } catch {}
    throw error;
  });
}

module.exports = {
  API_URL,
  CHECK_INTERVAL_MS,
  DISMISS_MS,
  parseVersion,
  isNewer,
  isTrustedAssetUrl,
  pickAsset,
  parseRelease,
  shouldCheck,
  decideBanner,
  fetchLatest,
  downloadAsset,
};

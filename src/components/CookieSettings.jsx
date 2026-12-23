import React, { useState } from 'react';
import { FolderOpen } from 'lucide-react';
export default function CookieSettings({ auth, setAuth }) {
  const [error, setError] = useState('');
  const set = (key, value) => setAuth(previous => ({ ...previous, [key]: value }));
  async function chooseFile() {
    try { const file = await window.api.selectCookieFile(auth.cookie_file); if (file) { set('cookie_file', file); setError(''); } }
    catch { setError('Não foi possível abrir o seletor de arquivos.'); }
  }
  return <div className="settings-group">
    <h3>Autenticação no YouTube</h3><p className="settings-help">Comece sem autenticação. Use uma sessão de navegador apenas se o YouTube exigir login para o vídeo.</p>
    <label className="settings-field"><span>Como conectar</span><select value={auth.mode} onChange={e => set('mode', e.target.value)}><option value="none">Sem cookies — recomendado</option><option value="file">Arquivo de cookies</option><option value="browser">Cookies do navegador</option></select></label>
    {auth.mode === 'browser' && <><label className="settings-field"><span>Navegador</span><select value={auth.browser} onChange={e => set('browser', e.target.value)}>{['chrome', 'edge', 'firefox', 'brave', 'opera', 'vivaldi', 'chromium', 'safari'].map(b => <option key={b} value={b}>{b[0].toUpperCase() + b.slice(1)}</option>)}</select></label><p className="settings-help">O acesso pode falhar por bloqueio ou criptografia do navegador. Nesse caso, tente sem autenticação ou selecione um arquivo exportado.</p></>}
    {auth.mode === 'file' && <><div className="settings-file"><span>{auth.cookie_file || 'Nenhum arquivo selecionado'}</span><button type="button" className="btn-secondary" onClick={chooseFile}><FolderOpen size={16} />Selecionar arquivo</button></div><p className="settings-help">Selecione um cookies.txt no formato Netscape exportado da sua sessão do YouTube. O arquivo pode ficar em qualquer pasta e pode precisar ser atualizado quando a sessão expirar.</p><p className="settings-help">O app guarda apenas o caminho. Os cookies são usados localmente nas requisições ao YouTube; não compartilhe o arquivo.</p></>}
    {error && <p role="alert" className="settings-notice">{error}</p>}
  </div>;
}

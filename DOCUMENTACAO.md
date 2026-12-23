# 🎬 YT Downloader — Guia e Visão Geral Técnica

Documento detalhado sobre a concepção, arquitetura, estado de implementação e próximos passos do **YT Downloader**.

---

## 📌 Sumário Executivo

- **Objetivo**: Fornecer uma ferramenta desktop para download e conversão de mídias do YouTube, com uma experiência direta para vídeos públicos e controle de codecs/contêineres quando necessário.
- **Stack**: Electron 35 + React 19 + Vite 6 + Vanilla CSS no Front-end; Python 3.12 + yt-dlp + FFmpeg 7.1 no Back-end.
- **Formato de Distribuição**: Instalador NSIS autônomo como saída principal, com atalhos e desinstalador, além de uma versão portátil opcional. Ambos incluem o runtime oficial do Python, Node, yt-dlp e FFmpeg.

---

## 🏗️ Arquitetura e Fluxo de Dados

1. **Front-end (React + Vite)**:
   - Gerencia estados de interface (`idle`, `analyzing`, `ready`, `downloading`, `completed`).
   - Interface com design escuro e Glassmorphism.
   - Comunicação assíncrona segura com o Electron via Context Bridge (`window.api`).

2. **Main Process (Electron)**:
   - Gerencia o ciclo de vida da aplicação e janelas nativas.
   - Abre diálogos nativos do sistema operacional para seleção de diretórios e arquivos de cookies.
   - Spawna o processo do motor Python passando parâmetros codificados em **Base64** para evitar problemas de escape de caracteres no Windows.
   - Transmite eventos de progresso do download em tempo real (`download:progress`) via IPC.

3. **Backend Engine (Python + yt-dlp + FFmpeg)**:
   - Padrão **Provider Registry**: Permite plugar novos extratores (Twitch, TikTok, etc.) sem modificar o núcleo.
   - `YouTubeProvider`: Utiliza `yt-dlp` com EJS e runtime JavaScript. A autenticação por navegador ou `cookies.txt` é opcional e só é ativada nas configurações.
   - `ffmpeg_helper`: Localiza e extrai dinamicamente o binário do FFmpeg 7.1 embutido.
   - Emite saída de progresso contínua via `stdout` em formato JSON.

---

## ✅ O Que Já Foi Implementado

| Categoria | Funcionalidade | Detalhes |
| :--- | :--- | :--- |
| **Análise** | Extração de Metadados | Título, thumbnail HD, duração formatada, autor, visualizações e data. |
| **Resoluções** | Detecção Dinâmica | Mapeamento das resoluções reais (144p até 4K/8K com taxas de FPS). |
| **Autenticação** | Opcional | O padrão não lê cookies; sessões de 8 navegadores ou `cookies.txt` podem ser ativadas para conteúdo que exige login. |
| **Preferências** | Persistência local | Perfil de mídia, autenticação e pasta de destino são lembrados entre execuções. |
| **Resiliência** | Tratamento de Erros | Mensagens amigáveis para bot detection, vídeos com restrição de idade, vídeos privados e geobloqueio. |
| **Vídeo** | Fusão DASH + Codecs | Mesclagem de vídeo e áudio em MP4, MKV e WebM; preset de maior compatibilidade e seleção independente de resolução, codec (Original, H.264, H.265, AV1, VP9), FPS (Original, 24, 25, 30, 50, 60) e áudio (Original, AAC, MP3, Opus, FLAC). |
| **Áudio** | Extração Dedicada | MP3, FLAC, WAV, AAC, M4A, Opus com bitrates de 128 kbps a 320 kbps e tags de metadados. |
| **Interface** | Monitoramento em Tempo Real | Barra de progresso com %, velocidade em MB/s, tempo restante (ETA) e bytes baixados. |
| **Controle** | Cancelamento Rápido | Interrupção imediata via SIGTERM sem travar a interface. |
| **Sistema** | Integração OS | Diálogo de pastas do Windows, abertura de arquivo ou pasta de destino com 1 clique e persistência via `localStorage`. |
| **Automação** | Scripts `dev.bat` e `build.bat` | Inicialização dev em 1 clique e compilação completa para executável autônomo. |

---

## 🗺️ Roadmap de Evolução

### 🎯 Curto Prazo (Fase 1)
- [ ] **Fila de Downloads (Queue Manager)** com downloads concorrentes ou sequenciais.
- [ ] **Suporte a Playlists e Canais** com seleção individual de itens.
- [ ] **Download de Legendas (.srt / .vtt)** com escolha de idiomas.
- [ ] **Corte de Trechos de Vídeo/Áudio (Time Trimming)** antes do download.
- [ ] **Aceleração de Download** com suporte opcional a `aria2c`.

### 🎯 Médio Prazo (Fase 2)
- [ ] **Expansão Multiplataforma**: Provedores para Twitch (VODs e Clipes), TikTok, Instagram Reels, Twitter (X) e SoundCloud.

### 🎯 Longo Prazo (Fase 3)
- [ ] **Histórico local de downloads** com busca e filtros.
- [ ] **Notificações nativas do Windows** ao concluir downloads em segundo plano.
- [ ] **Player embutido** para pré-visualização de mídias.
- [ ] **Atualização automática** do `yt-dlp` em segundo plano para proteção contra mudanças na API do YouTube.

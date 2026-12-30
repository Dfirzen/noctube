# 🎬 Noctube — Documentação Completa do Projeto

> **Aplicação desktop minimalista, moderna e de alto desempenho para download e conversão de vídeos e áudios do YouTube.**  
> Construída com **Electron + React** no Front-end e um motor autônomo em **Python + yt-dlp + FFmpeg** no Back-end.

---

## 📌 Sumário

1. [Visão Geral & Proposta de Valor](#-visão-geral--proposta-de-valor)
2. [Arquitetura do Sistema](#-arquitetura-do-sistema)
3. [Stack Tecnológica](#-stack-tecnológica)
4. [Estrutura de Pastas & Arquivos](#-estrutura-de-pastas--arquivos)
5. [O Que Foi Implementado Até Agora](#-o-que-foi-implementado-até-agora)
   - [Análise Inteligente de Metadados & Resoluções](#1-análise-inteligente-de-metadados--resoluções)
   - [Sistema Anti-Bot & Autenticação por Cookies](#2-sistema-anti-bot--autenticação-por-cookies)
   - [Download e Transcodificação de Vídeo](#3-download-e-transcodificação-de-vídeo)
   - [Extração & Conversão de Áudio de Alta Fidelidade](#4-extração--conversão-de-áudio-de-alta-fidelidade)
   - [Progresso em Tempo Real & Cancelamento Seguro](#5-progresso-em-tempo-real--cancelamento-seguro)
   - [Integração Nativa com o Sistema Operacional](#6-integração-nativa-com-o-sistema-operacional)
   - [Automação de Scripts de Dev e Compilação de Produção](#7-automação-de-scripts-de-dev-e-compilação-de-produção)
6. [Como Executar o Projeto](#-como-executar-o-projeto)
   - [Modo Desenvolvimento](#modo-desenvolvimento-devbat)
   - [Geração do Executável de Produção](#geração-do-executável-de-produção-buildbat)
7. [Extensibilidade: Como Adicionar Novos Provedores](#-extensibilidade-como-adicionar-novos-provedores)
8. [🗺️ Roadmap para o Futuro](#️-roadmap-para-o-futuro)

---

## 💡 Visão Geral & Proposta de Valor

### O que é o projeto?
O **Noctube** é um aplicativo desktop projetado para resolver as principais dores de cabeça ao baixar mídias da internet:
- **Sem anúncios intrusivos, pop-ups ou riscos de segurança** comuns em sites e conversores online.
- **Sem perda de qualidade**: utiliza o motor líder da indústria (`yt-dlp`) e transcodificação direta via `FFmpeg 7.1`, baixando fluxos em qualidade máxima nativa (incluindo 4K, 8K e 60 FPS).
- **Download público sem configuração de cookies**: o fluxo padrão usa `yt-dlp`, o resolvedor EJS e um runtime JavaScript empacotado. Cookies de navegador ou um arquivo `cookies.txt` ficam disponíveis nas configurações somente para vídeos que realmente exigem uma sessão autenticada.
- **Interface moderna e intuitiva**: construída com React e design escuro com efeitos *glassmorphism*, focada na agilidade com atalhos de colar automático, seleção de pasta nativa do Windows e abertura do arquivo com 1 clique.
- **Zero dependências para o usuário final**: o instalador final empacota o Electron, a interface web, o Python, Node, yt-dlp e o binário do FFmpeg. O usuário não precisa instalar esses componentes separadamente.

---

## 🏗️ Arquitetura do Sistema

A aplicação foi estruturada seguindo o padrão de **Processo Principal / Renderizador Isolado (Electron)** integrado a um **Subprocesso Motor CLI (Python)** via fluxo JSON em Base64, garantindo segurança, isolamento e resiliência contra caracteres especiais ou problemas de encoding no Windows.

```mermaid
flowchart TD
    subgraph Frontend ["🖥️ Front-end (React 19 + Vite)"]
        UI[Interface Glassmorphism]
        State[Gerenciador de Estado App.jsx]
        Components[Componentes: UrlInput, CookieSettings, FormatSelector, Progress, Complete]
    end

    subgraph IPC ["🔌 Context Bridge / IPC (Electron)"]
        Preload["preload.cjs (window.api)"]
        Main["main.cjs (IPC Handlers & Child Process Manager)"]
    end

    subgraph Backend ["⚙️ Back-end Engine (Python 3.12)"]
        CLI["backend/main.py (CLI & JSON Protocol)"]
        Registry["Registry de Provedores"]
        Provider["YouTubeProvider (yt-dlp)"]
        FFmpeg["FFmpeg 7.1 (Transcodificação e Mesclagem)"]
    end

    UI --> Components
    Components --> State
    State --> Preload
    Preload -->|IPC Seguro| Main
    Main -->|Spawn / Stream JSON| CLI
    CLI --> Registry
    Registry --> Provider
    Provider --> FFmpeg
    CLI -->|JSON de Progresso em Tempo Real| Main
    Main -->|download:progress| State
```

---

## 🛠️ Stack Tecnológica

| Camada | Tecnologias Utilizadas | Papel no Projeto |
| :--- | :--- | :--- |
| **Interface (Front-end)** | **React 19**, **Vite 6**, **Lucide React** | Renderização reativa rápida, componentes modulares e ícones consistentes. |
| **Estilização** | **CSS3 Puro (Vanilla CSS)** | Sistema de design personalizado com Glassmorphism, variáveis de cores escuras e animações fluidas. |
| **Desktop Shell** | **Electron 35** | Janela de desktop nativa, diálogos de arquivos (`dialog`), integração com shell (`shell.openPath`, `showItemInFolder`) e isolamento de contexto (`contextIsolation`). |
| **Motor de Extração** | **Python 3.12**, **yt-dlp**, **imageio-ffmpeg** | Extração de dados, resolução de streams DASH/HLS, download e extração de cookies. |
| **Processamento Multimídia**| **FFmpeg 7.1** | Mesclagem de fluxos de vídeo + áudio, conversão para MP3/FLAC/WAV/AAC/Opus e injeção de tags de metadados. |
| **Empacotamento (Build)** | **Python embutido oficial**, **electron-builder** | Montagem do motor autônomo com runtime assinado do Python e geração do executável portátil para Windows. |

---

## 📁 Estrutura de Pastas & Arquivos

```
YTdownloader/
├── backend/                      # Núcleo do motor em Python
│   ├── bin/                      # Binários locais (FFmpeg 7.1 autônomo)
│   ├── providers/                # Provedores modulares
│   │   ├── base.py               # Contratos abstratos (BaseProvider, DataClasses, Erros tipados)
│   │   ├── registry.py           # Gerenciador e roteador de provedores por URL
│   │   └── youtube.py            # Implementação completa do extrator do YouTube
│   ├── utils/                    # Utilitários
│   │   └── ffmpeg_helper.py      # Localização dinâmica e extração do binário do FFmpeg
│   ├── build_backend.py          # Monta o runtime oficial e autônomo do Python
│   ├── main.py                   # Ponto de entrada CLI (suporta Base64 e JSON streaming)
│   └── requirements.txt          # Dependências Python (yt-dlp, imageio-ffmpeg, pyinstaller)
│
├── electron/                     # Processo principal do Electron
│   ├── main.cjs                  # Gerenciamento de janelas, ciclo de vida e IPC Handlers
│   └── preload.cjs               # Ponte segura com contexto isolado (window.api)
│
├── src/                          # Interface de usuário (React)
│   ├── components/               # Componentes visuais desacoplados
│   │   ├── Header.jsx            # Barra de título com status e branding
│   │   ├── UrlInput.jsx          # Campo de URL com botões rápidos (Colar, Limpar, Analisar)
│   │   ├── CookieSettings.jsx    # Autenticação opcional dentro das configurações
│   │   ├── VideoCard.jsx         # Card com preview do vídeo (thumbnail, duração, canal, views)
│   │   ├── FormatSelector.jsx    # Seletor de Vídeo/Áudio, resoluções, contêineres e codecs
│   │   ├── DestinationSelector.jsx # Seletor de pasta de destino nativo com histórico
│   │   ├── DownloadProgress.jsx  # Barra de progresso com MB/s, ETA, bytes e cancelamento
│   │   ├── CompleteCard.jsx      # Tela de sucesso com atalhos para abrir arquivo/pasta
│   │   └── ErrorBanner.jsx       # Notificação de erros amigável e com instruções claras
│   ├── App.jsx                   # Máquina de estados principal do app
│   ├── index.css                 # Design System (Glassmorphism, temas, botões e cards)
│   └── main.jsx                  # Ponto de entrada do React DOM
│
├── dev.bat                       # Script de 1 clique para rodar em modo desenvolvimento
├── build.bat                     # Script de 1 clique para compilar o executável de produção
├── package.json                  # Dependências do Node, scripts e configurações do electron-builder
├── vite.config.js                # Configuração do Vite
└── .gitignore                    # Regras de exclusão do Git
```

---

## 🚀 O Que Foi Implementado Até Agora

### 1. Análise Inteligente de Metadados & Resoluções
- **Detecção Completa**: Identifica título, canal do criador, contagem de visualizações, data de postagem, duração formatada (`HH:MM:SS`) e thumbnail em alta resolução.
- **Mapeamento Real de Resoluções**: Lista dinamicamente apenas as resoluções que o vídeo realmente possui (ex: 4K Ultra HD, 2K Quad HD, 1080p60, 720p, 480p, etc.), identificando a taxa de quadros (FPS) e tamanho estimado em megabytes.
- **Seleção Padrão Inteligente**: Pré-seleciona automaticamente a melhor resolução Full HD (1080p) ou a mais alta disponível.

### 2. Download sem cookies e autenticação opcional
- **Padrão sem autenticação**: vídeos públicos são analisados e baixados sem tentar acessar dados do navegador.
- **Runtime JavaScript integrado**: o pacote de produção inclui Node e os componentes EJS exigidos pelo extrator atual do YouTube.
- **Suporte a Múltiplos Navegadores**: Extrai automaticamente a sessão de navegadores instalados:
  - Google Chrome, Microsoft Edge, Mozilla Firefox, Brave, Opera, Vivaldi, Chromium e Safari.
- **Modo Arquivo `cookies.txt`**:
  - Permite carregar um arquivo `cookies.txt` exportado via extensão de navegador (ex: *Get cookies.txt LOCALLY*).
  - Resolve problemas comuns do Windows onde o banco de cookies do navegador está travado (*"database is locked"*) ou bloqueado pela criptografia DPAPI quando o navegador está aberto.
- **Tratamento Específico de Erros Anti-Bot**:
  - Mensagens claras com instruções caso o YouTube exija login (*"Sign in to confirm you're not a bot"*).
  - Tratamento diferenciado para vídeos privados, restrição de idade, transmissões ao vivo em andamento e bloqueio geográfico.
- **Privacidade por padrão**: o aplicativo não acessa cookies até que o usuário ative explicitamente uma opção de autenticação.

### Preferências e organização da interface
- A tela principal mostra URL, vídeo analisado, resumo do perfil e pasta de destino.
- Formato, resolução e codecs ficam na janela **Configurações de mídia**.
- Autenticação fica na janela **Configurações do aplicativo**.
- Preferências de mídia, autenticação e destino são persistidas localmente em JSON pelo armazenamento do Electron.
- Se a resolução preferida não existir no vídeo, o app informa isso e pede uma escolha; não reduz a qualidade silenciosamente.

### 3. Download e Transcodificação de Vídeo
- **Fusão de Fluxos em Alta Resolução**: O YouTube separa o vídeo e áudio em resoluções acima de 720p (DASH). O app baixa os melhores fluxos separados e os funde perfeitamente com FFmpeg.
- **Escolha de Contêiner**: Suporte a **MP4**, **MKV** e **WebM**.
- **Controle de Codec de Vídeo**:
  - `Auto`: Utiliza o fluxo original mais eficiente disponível.
  - `H.264 (AVC)`: Máxima compatibilidade com reprodutores antigos, TVs e programas de edição (Premiere/DaVinci). Faz transcodificação automática se necessário.
  - `HEVC (H.265)`: Alta taxa de compressão e qualidade superior com codificação `libx265`.
  - `AV1` & `VP9`: Formatos modernos para alta fidelidade e streaming web.
- **Preset de maior compatibilidade**: aplica MP4 + H.264 + AAC, limita a resolução a 1080p e a taxa de quadros a 30 FPS para aparelhos mais antigos.
- **Configuração personalizada independente**: resolução, contêiner, codec de vídeo, taxa de quadros e codec de áudio podem ser combinados livremente. H.264 também pode ser usado em 4K/60 FPS quando essa for a escolha do usuário.
- **Controle de taxa de quadros**: preserva o FPS original ou converte explicitamente para 24, 25, 30, 50 ou 60 FPS.
- **Controle de Codec de Áudio no Vídeo**: opção de preservar o áudio original ou convertê-lo para **AAC (192k)**, **MP3 (320k)**, **Opus (160k)** ou **FLAC**.

### 4. Extração & Conversão de Áudio de Alta Fidelidade
- **Formatos Disponíveis**:
  - **MP3** (Universal)
  - **FLAC** (Lossless - Sem perdas)
  - **WAV** (Áudio não comprimido)
  - **AAC** (Alta eficiência)
  - **M4A** (Padrão Apple/YouTube)
  - **Opus** (Qualidade superior em taxas de bits baixas)
- **Seleção de Taxa de Bits (Bitrate)**: Opções entre **320 kbps**, **256 kbps**, **192 kbps** e **128 kbps**.
- **Metadados Embutidos**: Inserção automática de título, artista/canal e tags ID3/FFmpeg.

### 5. Progresso em Tempo Real & Cancelamento Seguro
- **Transmissão Contínua de Eventos (IPC Streaming)**:
  - Porcentagem precisa (`0.0%` a `100.0%`).
  - Velocidade de download em tempo real (ex: `12.4 MB/s`).
  - Estimativa de tempo restante (ETA formatado em minutos/segundos).
  - Total de megabytes baixados em relação ao total do arquivo.
- **Cancelamento Limpo**: Botão de cancelamento que envia sinal `SIGTERM` ao processo filho, limpando arquivos parciais e liberando recursos sem travar a interface.

### 6. Integração Nativa com o Sistema Operacional
- **Diálogo Nativo do Windows**: Seleção de pasta de destino com suporte à criação de novas pastas.
- **Memória Local (`localStorage`)**: Lembra a última pasta utilizada, o navegador configurado e o arquivo de cookies selecionado.
- **Ações Rápidas Pós-Download**:
  - **Abrir Arquivo**: Executa o arquivo no reprodutor de mídia padrão do Windows.
  - **Abrir Pasta**: Revela o arquivo diretamente dentro do Windows Explorer.

### 7. Atualização do próprio app (GitHub Releases)
- **Consulta silenciosa 1x/dia** ao abrir à última Release de
  `Dfirzen/noctube`; havendo versão maior, banner discreto
  "Nova versão do Noctube disponível 🌙" com **Atualizar** /
  **Depois** (adiar esconde aquela versão por 3 dias).
- **Botão "Verificar atualizações"** ao lado de Configurações — botão
  pill de verdade (fundo roxo, borda dourada, ícone ↻, hover claro;
  destaque reforçado na v2.1.1, feedback do Diego de que parecia um
  link simbólico), com a versão atual visível
  ("Noctube vX.Y.Z · Verificar atualizações"),
  força a consulta na hora com retorno amigável nos três casos
  (nova versão, já atualizado, não deu para verificar).
- "Atualizar" baixa o asset da plataforma (AppImage no Linux,
  instalador no Windows) para Downloads, confere o tamanho com o da
  API e abre para a pessoa concluir. Sem token embutido; só aceita
  URL de `github.com/Dfirzen/noctube/releases/download/…`.
- Repositório público desde 30/12/2026, com a Release v2.1.0
  publicada; a v2.1.1 (destaque do botão) é a prova do ciclo:
  clicar em "Verificar atualizações" na v2.1.0 deve mostrar o
  banner e baixar o AppImage novo.

### 8. Automação de Scripts de Dev e Compilação de Produção
- `dev.bat`: Cria o `.venv` caso não exista, instala os pacotes do `requirements.txt` e `package.json` e inicializa tanto o servidor do Vite quanto o Electron concorrentemente.
- `build.bat`: solicita o incremento semântico (patch, minor ou major), atualiza o changelog, monta o runtime oficial do Python com FFmpeg e Node e permite gerar o instalador NSIS recomendado ou uma versão portátil na pasta `dist-electron/`. Também pode criar o commit e a tag da release quando o repositório Git está limpo.

---

## 💻 Como Executar o Projeto

### Pré-requisitos (Apenas para Desenvolvimento)
- **Node.js** (versão 18 ou superior)
- **Python** (versão 3.10 ou superior)

### Modo Desenvolvimento (`dev.bat`)
Basta dar um **duplo clique no arquivo `dev.bat`** na raiz do projeto, ou executar no terminal:
```bash
# Executa o script automatizado
.\dev.bat
```
O script cuidará de toda a inicialização e abrirá a janela da aplicação.

### Geração do Executável de Produção (`build.bat`)
Basta dar um **duplo clique no arquivo `build.bat`**, ou executar no terminal:
```bash
# Compila o backend, o frontend e empacota o executável
.\build.bat
```
O instalador NSIS é a saída principal e será salvo como `dist-electron/Noctube Setup X.Y.Z.exe`. Ele cria atalhos, registra o aplicativo no Windows e inclui um desinstalador. A versão portátil continua disponível pela segunda opção do script ou pelo comando `npm run dist:portable`.

Antes da compilação, o script mostra a versão atual e permite incrementar `patch`, `minor` ou `major`, ou manter a versão para um rebuild local. Para versões incrementadas, ele também pergunta se deve criar um commit e uma tag Git no formato `vX.Y.Z`. A criação da release Git só acontece depois de um build bem-sucedido e apenas quando o repositório estava limpo antes da alteração de versão.

---

## 🔌 Extensibilidade: Como Adicionar Novos Provedores

A aplicação adota o padrão de projeto *Provider Pattern*. Para adicionar suporte a uma nova plataforma (por exemplo, Twitch, TikTok, SoundCloud):

1. Crie um novo arquivo em `backend/providers/<nome_plataforma>.py` herdando de `BaseProvider`:
```python
from .base import BaseProvider, VideoInfo, DownloadOptions
from typing import Dict, Any, Optional, Callable

class TwitchProvider(BaseProvider):
    def can_handle(self, url: str) -> bool:
        return "twitch.tv" in url.lower()

    def get_info(self, url: str, auth: Optional[Any] = None) -> VideoInfo:
        # Extrai título, thumbnail, durações e qualidades disponíveis
        ...

    def download(self, options: DownloadOptions, progress_hook: Optional[Callable] = None) -> Dict[str, Any]:
        # Executa o download com progress_hook
        ...
```

2. Registre o novo provedor em `backend/providers/registry.py`:
```python
from .twitch import TwitchProvider

class ProviderRegistry:
    def __init__(self):
        self._providers = [
            YouTubeProvider(),
            TwitchProvider(), # <-- Novo provedor adicionado
        ]
```
Pronto! A interface e o Electron detectarão a URL e processarão o download automaticamente.

---

## 🗺️ Roadmap para o Futuro

O planejamento de evolução do projeto está dividido em etapas estratégicas:

### 🎯 Fase 1 — Fila de Downloads e Recursos de Mídia (Curto Prazo)
- [ ] **Gerenciador de Fila de Downloads (Download Queue)**:
  - Permitir adicionar vários vídeos à fila e baixá-los sequencialmente ou em paralelo (configurável).
- [ ] **Download de Playlists Completas**:
  - Analisar URLs de listas de reprodução do YouTube, exibindo a lista de vídeos com caixas de seleção para escolher quais baixar.
- [ ] **Download de Legendas (.SRT / .VTT)**:
  - Opção para baixar legendas geradas automaticamente ou criadas pelo autor, com seleção de idioma.
- [ ] **Recorte de Trecho de Vídeo/Áudio (Time Trimming)**:
  - Seleção de tempo inicial (`01:20`) e final (`03:45`) para baixar apenas o trecho desejado via corte rápido do FFmpeg sem re-encoding desnecessário.
- [ ] **Aceleração de Download com Múltiplas Conexões**:
  - Integração opcional com `aria2c` para acelerar downloads em conexões de alta velocidade.

### 🎯 Fase 2 — Expansão de Plataformas & Provedores (Médio Prazo)
- [ ] **Twitch**: Suporte completo a VODs, transmissões gravadas e clipes.
- [ ] **TikTok & Instagram Reels**: Download direto de vídeos verticais sem marca d'água.
- [ ] **Twitter (X) / Reddit / Facebook**: Extração de vídeos nativos de postagens.
- [ ] **SoundCloud & Bandcamp**: Extração direta de faixas e álbuns de música com tags completas.

### 🎯 Fase 3 — Recursos Desktop Avançados & Experiência do Usuário (Longo Prazo)
- [ ] **Histórico Local de Downloads**:
  - Painel com histórico de downloads realizados, pesquisa por título/canal e atalhos para reabrir arquivos.
- [ ] **Notificações Nativas do Sistema Operacional**:
  - Notificação sonora e pop-up do Windows quando um download longo terminar com a janela minimizada.
- [ ] **Mini Player de Pré-Visualização Embutido**:
  - Pré-escuta de áudio ou pré-visualização de trechos do vídeo antes de confirmar o download.
- [ ] **Auto-Atualização do yt-dlp**:
  - Verificação e atualização transparente do módulo `yt-dlp` em segundo plano para garantir que mudanças na API do YouTube nunca quebrem o app.
- [ ] **Temas & Personalização**:
  - Suporte a temas de cores personalizáveis (Cyberpunk, Midnight Blue, Emerald, Minimalist Light).

---

<div align="center">
  <sub>Desenvolvido com foco em velocidade, estabilidade e design moderno.</sub>
</div>

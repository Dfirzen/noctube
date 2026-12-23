@echo off
setlocal enabledelayedexpansion
title YT Downloader - Build de Producao

echo ===================================================
echo     YT Downloader - Build de Producao
echo ===================================================
echo.

REM 1. Ler versao atual e escolher incremento sem alterar o dev.bat
where node >nul 2>nul
if %ERRORLEVEL% neq 0 goto :erro_node

for /f "delims=" %%V in ('node -p "require('./package.json').version"') do set "CURRENT_VERSION=%%V"
if not defined CURRENT_VERSION goto :erro_version_read

:version_prompt
echo Versao atual: %CURRENT_VERSION%
echo.
echo [1] Patch - correcao pequena
echo [2] Minor - nova funcionalidade compativel
echo [3] Major - mudanca grande
echo [4] Manter versao atual - rebuild local
echo.
set "VERSION_CHOICE="
set /p "VERSION_CHOICE=Escolha o tipo de versao [1-4]: "
if %ERRORLEVEL% neq 0 goto :erro_input
if "%VERSION_CHOICE%"=="1" goto :version_patch
if "%VERSION_CHOICE%"=="2" goto :version_minor
if "%VERSION_CHOICE%"=="3" goto :version_major
if "%VERSION_CHOICE%"=="4" goto :version_keep
echo [AVISO] Opcao invalida.
echo.
goto :version_prompt

:version_patch
set "VERSION_TYPE=patch"
goto :tag_prompt

:version_minor
set "VERSION_TYPE=minor"
goto :tag_prompt

:version_major
set "VERSION_TYPE=major"
goto :tag_prompt

:version_keep
set "VERSION_TYPE=keep"
set "NEW_VERSION=%CURRENT_VERSION%"
set "CREATE_GIT_RELEASE=0"
echo Rebuild da versao %NEW_VERSION%. Nenhum commit ou tag sera criado.
goto :update_changelog

:tag_prompt
echo.
set "TAG_CHOICE="
set /p "TAG_CHOICE=Criar commit e tag Git para a nova versao? [S/N]: "
if %ERRORLEVEL% neq 0 goto :erro_input
if /i "%TAG_CHOICE%"=="S" goto :check_git_release
if /i "%TAG_CHOICE%"=="N" goto :version_without_git
echo [AVISO] Responda S ou N.
goto :tag_prompt

:check_git_release
git rev-parse --is-inside-work-tree >nul 2>nul
if %ERRORLEVEL% neq 0 goto :git_unavailable
git status --porcelain | findstr . >nul
if %ERRORLEVEL% equ 0 goto :git_dirty
set "CREATE_GIT_RELEASE=1"
goto :apply_version

:git_unavailable
echo.
echo [AVISO] Este diretorio nao e um repositorio Git.
echo O build continuara sem commit e sem tag.
set "CREATE_GIT_RELEASE=0"
goto :apply_version

:git_dirty
echo.
echo [AVISO] O repositorio Git possui alteracoes nao commitadas.
echo Para proteger seu trabalho, o build continuara sem commit e sem tag.
set "CREATE_GIT_RELEASE=0"
goto :apply_version

:version_without_git
set "CREATE_GIT_RELEASE=0"
goto :apply_version

:apply_version
echo.
echo Atualizando versao %VERSION_TYPE%...
call npm.cmd version %VERSION_TYPE% --no-git-tag-version
if %ERRORLEVEL% neq 0 goto :erro_version_update
for /f "delims=" %%V in ('node -p "require('./package.json').version"') do set "NEW_VERSION=%%V"
if not defined NEW_VERSION goto :erro_version_read

:update_changelog
node scripts\update-changelog.cjs "%NEW_VERSION%"
if %ERRORLEVEL% neq 0 goto :erro_changelog
echo Versao selecionada: %NEW_VERSION%
echo.
goto :build_type_prompt

:build_type_prompt
echo [1] Instalador NSIS - recomendado
echo [2] Executavel portatil
echo.
set "BUILD_CHOICE="
set /p "BUILD_CHOICE=Escolha o formato do build [1-2]: "
if %ERRORLEVEL% neq 0 goto :erro_input
if "%BUILD_CHOICE%"=="1" goto :build_installer
if "%BUILD_CHOICE%"=="2" goto :build_portable
echo [AVISO] Opcao invalida.
echo.
goto :build_type_prompt

:build_installer
set "BUILD_SCRIPT=dist"
set "BUILD_LABEL=instalador NSIS"
set "ARTIFACT=dist-electron\YT Downloader Setup %NEW_VERSION%.exe"
goto :python_check

:build_portable
set "BUILD_SCRIPT=dist:portable"
set "BUILD_LABEL=executavel portatil"
set "ARTIFACT=dist-electron\YT Downloader %NEW_VERSION%.exe"
goto :python_check

REM 2. Verificar Python
:python_check
where python >nul 2>nul
if %ERRORLEVEL% neq 0 goto :erro_python
goto :python_ok

:erro_node
echo [ERRO] Node.js nao foi encontrado no sistema.
pause
exit /b 1

:erro_input
echo.
echo [ERRO] A entrada foi encerrada antes da escolha de versao.
exit /b 1

:erro_version_read
echo [ERRO] Nao foi possivel ler a versao do package.json.
pause
exit /b 1

:erro_version_update
echo [ERRO] Nao foi possivel atualizar a versao do projeto.
pause
exit /b 1

:erro_changelog
echo [ERRO] Nao foi possivel atualizar o CHANGELOG.md.
pause
exit /b 1

:erro_python
echo [ERRO] Python nao foi encontrado no sistema.
pause
exit /b 1

:python_ok

REM 3. Configurar venv e dependencias Python
if exist ".venv" goto :venv_ok

echo [1/4] Criando ambiente virtual Python...
python -m venv .venv
if %ERRORLEVEL% neq 0 goto :erro_venv
goto :venv_ok

:erro_venv
echo [ERRO] Falha ao criar o ambiente virtual Python.
pause
exit /b 1

:venv_ok
call .venv\Scripts\activate.bat
echo [2/4] Verificando dependencias do Python...
python -m pip install -q -r backend\requirements.txt
if %ERRORLEVEL% neq 0 goto :erro_dependencias

REM 4. Montar runtime autonomo do Python, Node e FFmpeg
echo.
echo [3/4] Montando motor Python independente (Python + Node + FFmpeg)...
python backend\build_backend.py
if %ERRORLEVEL% neq 0 goto :erro_backend
goto :backend_ok

:erro_dependencias
echo [ERRO] Falha ao instalar as dependencias do Python.
pause
exit /b 1

:erro_backend
echo [ERRO] Falha ao compilar o backend.
pause
exit /b 1

:backend_ok

REM 5. Compilar Frontend e Empacotar com Electron Builder
echo.
echo [4/4] Compilando React e gerando %BUILD_LABEL% %NEW_VERSION%...
call npm.cmd run %BUILD_SCRIPT%
if %ERRORLEVEL% neq 0 goto :erro_dist
if not exist "%ARTIFACT%" goto :erro_artifact
if "%CREATE_GIT_RELEASE%"=="1" goto :create_git_release
goto :dist_ok

:erro_dist
echo [ERRO] Falha no electron-builder. Nenhum commit ou tag de release foi criado.
pause
exit /b 1

:erro_artifact
echo [ERRO] O build terminou, mas o artefato esperado nao foi encontrado:
echo %ARTIFACT%
pause
exit /b 1

:create_git_release
echo.
echo Criando commit e tag v%NEW_VERSION%...
git add -- package.json package-lock.json CHANGELOG.md
if %ERRORLEVEL% neq 0 goto :erro_git_release
git commit -m "chore(release): v%NEW_VERSION%"
if %ERRORLEVEL% neq 0 goto :erro_git_release
git tag "v%NEW_VERSION%"
if %ERRORLEVEL% neq 0 goto :erro_git_tag
echo Release Git criada: v%NEW_VERSION%
goto :dist_ok

:erro_git_release
echo [ERRO] O executavel foi gerado, mas nao foi possivel criar o commit de release.
echo Build gerado: %ARTIFACT%
pause
exit /b 1

:erro_git_tag
echo [ERRO] O commit foi criado, mas nao foi possivel criar a tag v%NEW_VERSION%.
echo Build gerado: %ARTIFACT%
pause
exit /b 1

:dist_ok
echo.
echo ===================================================
echo      SUCESSO!
echo      Build gerado: %ARTIFACT%
echo ===================================================
echo.
pause
exit /b 0

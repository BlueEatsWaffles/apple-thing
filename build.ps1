# Builds dist\Orchard\Orchard.exe and the installer dist\installer\Orchard-Setup-<version>.exe
# Usage:  .\build.ps1            (add -SkipInstaller to only build the .exe folder)

param([switch]$SkipInstaller)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$py = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path $py)) {
    Write-Host 'Creating virtual environment...'
    $base = (Get-Command python -ErrorAction Stop).Source
    & $base -m venv .venv
    & $py -m pip install --upgrade pip
    & $py -m pip install -r requirements.txt
}

$version = (& $py -c 'import orchard; print(orchard.__version__)').Trim()
Write-Host "Building Orchard $version"

if (-not (Test-Path 'assets\orchard.ico')) { & $py assets\make_icon.py }

& $py -m PyInstaller `
    --noconfirm --clean --windowed `
    --name Orchard `
    --icon "$PSScriptRoot\assets\orchard.ico" `
    --distpath dist --workpath build\pyinstaller --specpath build `
    --add-data "$PSScriptRoot\orchard\ui;orchard\ui" `
    --collect-submodules pymobiledevice3 `
    --collect-data pymobiledevice3 `
    --recursive-copy-metadata pymobiledevice3 `
    run_orchard.py
if ($LASTEXITCODE -ne 0) { throw 'PyInstaller failed' }

if ($SkipInstaller) { Write-Host 'Built dist\Orchard\Orchard.exe'; return }

$iscc = @(
    "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
    "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
    "$env:ProgramFiles\Inno Setup 6\ISCC.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { throw 'Inno Setup 6 not found. Install it with: winget install JRSoftware.InnoSetup' }

& $iscc /Qp "/DAppVersion=$version" installer\Orchard.iss
if ($LASTEXITCODE -ne 0) { throw 'Inno Setup failed' }

Write-Host "Installer: dist\installer\Orchard-Setup-$version.exe"
